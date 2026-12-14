import * as THREE from 'three';
import { COURT } from '../../domain/court';
import { isServeMotion, motionClip, type MotionSample } from '../session/opponentTimeline';
import { overheadEntry, supportSeconds } from '../session/opponentRecovery';
import { contactOffset } from '../session/opponentStance';
import type { FootSupport } from './strokeSupport';

const smooth = THREE.MathUtils.smoothstep;
const up = new THREE.Vector3(0, 1, 0);
const lift = (phase: number, height: number) => height * Math.sin(Math.PI * phase) ** 2;
// Unweight the shoe before sliding its target across the court.
const stride = (phase: number) => smooth(phase, .095, .905);
const stepPhase = (time: number, from: number, to: number) => THREE.MathUtils.clamp((time - from) / (to - from), 0, 1);

export function servicePlatform(ready: FootSupport): FootSupport {
  const toe = (yaw: number, start: THREE.Quaternion) => new THREE.Quaternion().setFromAxisAngle(up, yaw).multiply(start);
  return {
    feet: {
      left: { x: -.122, y: ready.feet.left.y, z: .226 },
      right: { x: .109, y: ready.feet.right.y, z: -.21 },
    },
    rotations: { left: toe(-.94, ready.rotations.left), right: toe(-1.34, ready.rotations.right) },
  };
}

/** Use the rig's own stance and landing poses at the boundaries. Inside
 * the service motion, step into a platform or bring the rear foot up.
 * Solve in the same model frame as leg IK, before the handedness mirror. */
export function serviceSteps(sample: MotionSample, supports: ReadonlyMap<string, FootSupport>,
  feet: { foot_l: THREE.Object3D; foot_r: THREE.Object3D }, model: THREE.Object3D, group: THREE.Object3D) {
  const event = sample.event;
  if (!event || sample.steps || !isServeMotion(event.clip)) return;
  const short = event.clip === 'serve-compact';
  const local = sample.layers[0].time;
  const hit = motionClip(event.clip).contact!, t = local - hit;
  const release = supportSeconds(event.clip);
  const ready = supports.get('ready')!, landing = supports.get('release-' + event.clip)!;
  const flight = supports.get('flight-' + event.clip)!.feet.left;
  const height = Math.max(.01, flight.y + contactOffset(event, hit) - landing.feet.left.y);
  // At a wide service angle the outer toe can reach the baseline before
  // push-off. Project the fitted shoe's front corner onto the court and
  // set the platform once, while the feet are still stepping into it.
  const across = Math.sin(event.yaw) * (event.hand === 'left' ? 1 : -1);
  const down = -Math.cos(event.yaw);
  const margin = event.root.z - COURT.halfLength - .019;
  // Envelope of the rounded toe box through heel lift, in the stance frame.
  const toeReach = .388 * down + .284 * across;
  const setback = event.tossEnabled ? THREE.MathUtils.clamp(toeReach - margin, 0, .16) : 0;
  // A lob chase comes off a wider base than the service jump. Keep
  // a small fore-aft split through the airborne change of feet.
  const scissor = event.tossEnabled === false
    ? .034 * smooth(t, -.183, -.096) * (1 - smooth(t, .009, .136)) : 0;
  const split = scissor ? new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion) : undefined;
  const inverse = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const orientation = (ankle: THREE.Object3D) => {
    const rotation = new THREE.Quaternion();
    new THREE.Matrix4().multiplyMatrices(inverse, ankle.matrixWorld)
      .decompose(new THREE.Vector3(), rotation, new THREE.Vector3());
    return rotation;
  };
  // Stay extended through takeoff, then let the trailing heel fold back
  // as the hitting shoulder comes through. The lead foot levels out first.
  // Work in the shoe's own toe direction so the ankle can unwind in yaw.
  function flightFoot(front: boolean, point: THREE.Vector3, rotation: THREE.Quaternion, softness = 0) {
    if (t > -.195 && t < release) {
      // Set the amplitude from the jump at impact. Following a fast
      // rising heel frame by frame can flick the ankle on a low toss.
      const airborne = smooth(height, .004, .155);
      // Even on a low toss, unweight the shoes while changing their
      // horizontal position. Keep the airborne reach of higher serves.
      point.y += .033 * (1 - smooth(height, .036, .102)) * smooth(t, -.193, -.125)
        * (1 - smooth(t, .036, short ? .161 : .185));
      if (split) point.addScaledVector(split, front ? scissor : -scissor);
      const unwind = airborne + (1 - airborne) * smooth(t, 0, short ? .148 : .181);
      if (!front) {
        const kick = unwind * smooth(t, -.123, short ? .156 : .202) * (1 - smooth(t, .263, release));
        point.addScaledVector(new THREE.Vector3(0, .047, -.147).applyQuaternion(group.quaternion), kick);
        softness += .012 * airborne * smooth(t, -.146, -.084) * (1 - smooth(t, 0, .094));
      }
      const clearance = point.y - ready.feet[front ? 'left' : 'right'].y;
      const roll = front ? .42 * (1 - smooth(t, .02, short ? .186 : .215))
        : .58 * (1 - smooth(t, short ? .068 : .092, short ? .25 : .313));
      const pitch = roll * airborne * smooth(t, -.195, -.051) * smooth(clearance, .01, .146);
      if (pitch > 0) {
        const toe = new THREE.Vector3(0, 1, 0).applyQuaternion(rotation);
        const axle = toe.set(toe.z, 0, -toe.x).normalize();
        rotation.premultiply(new THREE.Quaternion().setFromAxisAngle(axle, pitch));
      }
    }
    return { point, rotation, softness };
  }
  if (t >= 0 && t <= release) {
    const ankle = feet.foot_l;
    const left = new THREE.Vector3().setFromMatrixPosition(ankle.matrixWorld);
    const right = new THREE.Vector3().setFromMatrixPosition(feet.foot_r.matrixWorld);
    // The front shoe lands once, then holds while the rear leg follows.
    // Lower contacts mean a shorter flight, never a second hop.
    const touch = (short ? .174 : .198) + .062 * smooth(height, .03, .225) + .046 * smooth(height, .248, .50);
    const phase = stepPhase(t, 0, touch);
    const target = new THREE.Vector3().copy(flight).lerp(landing.feet.left, stride(phase));
    target.y = landing.feet.left.y + height * (1 - phase ** 2) * (1 - smooth(phase, .86, 1));
    left.lerp(group.localToWorld(target), smooth(t, .024, .111));
    const rotation = orientation(ankle);
    rotation.slerp(landing.rotations.left, smooth(t, .024, touch));
    const softness = .043 * smooth(t, .024, .115) * (1 - smooth(t, touch - .068, touch));
    return { left: flightFoot(true, left, rotation, softness),
      right: flightFoot(false, right, orientation(feet.foot_r)), kneeGuide: 0 };
  }
  const airborne = smooth(t, -.199, -.036);
  const foot = (side: 'left' | 'right') => {
    const front = side === 'left';
    const ankle = front ? feet.foot_l : feet.foot_r;
    const current = new THREE.Vector3().setFromMatrixPosition(ankle.matrixWorld);
    const rotation = orientation(ankle);
    const point = new THREE.Vector3().copy(ready.feet[side]);
    const rest = ready.rotations[side];
    if (t > release) {
      // Isolated demonstrations finish the landing in place. During play
      // the recovery planner already owns the next steps from 'release'.
      if (front) {
        const phase = stepPhase(t, short ? .72 : .88, short ? 1.068 : 1.31);
        point.lerp(landing.feet.left, 1 - stride(phase));
        point.y += lift(phase, .078);
        rotation.copy(landing.rotations.left).slerp(rest, stride(phase));
      } else {
        const step = smooth(t, release, short ? .72 : .88);
        point.lerp(group.worldToLocal(current), 1 - step);
        rotation.slerp(rest, step);
      }
      return { point: group.localToWorld(point), rotation };
    }

    const phase = !front ? stepPhase(local, .014, short ? .222 : .323)
      : stepPhase(local, short ? .178 : .281, short ? .415 : .598);
    const step = stride(phase);
    const advance = !front && short ? stepPhase(t, -.635, -.35) : 0;
    const upStep = stride(advance);
    const platform = supports.get('entry-serve')!;
    point.lerp(platform.feet[side], step);
    point.x -= upStep * .205;
    point.z += upStep * .212;
    point.y += lift(phase, .066) + lift(advance, .049);
    const planted = rest.clone().slerp(platform.rotations[side], step);

    // Drive off the forefoot. Rotate the heel around the toe instead of
    // translating both shoes together as the pelvis unwinds.
    const push = smooth(t, -.354, -.185);
    if (push > 0) {
      const sole = new THREE.Vector3(0, .198, 0).applyQuaternion(planted);
      const axle = new THREE.Vector3(sole.z, 0, -sole.x).normalize();
      const roll = new THREE.Quaternion().setFromAxisAngle(axle, (front ? .24 : .32) * push);
      point.add(sole).sub(sole.applyQuaternion(roll));
      planted.premultiply(roll);
    }
    const softness = .046 * smooth(t, -.286, -.208) * (1 - smooth(t, -.146, -.036));
    // Unwind both legs over the whole flight. Following the moving ankle
    // too early packs a quarter turn into the last few frames of takeoff.
    if (airborne > 0) {
      const flight = supports.get('flight-' + event.clip)!;
      const drift = smooth(t, -.199, 0);
      const follow = smooth(t, -.053, 0);
      const arc = new THREE.Vector3().copy(flight.feet[side]);
      arc.y = current.y;
      arc.lerp(group.worldToLocal(current), follow);
      point.y += (arc.y - point.y) * airborne;
      point.lerp(arc.setY(point.y), drift);
      rotation.slerp(flight.rotations[side], 1 - follow);
      planted.slerp(rotation, drift);
    }
    group.localToWorld(point);
    // Keep the trailing shoe under its hip on a platform serve. In a
    // pinpoint stance it must follow the front foot all the way up.
    point.z += step * (front ? setback : Math.min(.022, setback) + upStep * Math.max(0, setback - .022))
      * (1 - smooth(t, -.192, -.058));
    return flightFoot(front, point, planted, softness);
  };
  return {
    left: foot('left'), right: foot('right'),
    kneeGuide: t > release ? smooth(t, release, release + .16) * (1 - smooth(t, .85, 1.065))
      : smooth(local - (event.tossEnabled === false ? overheadEntry(event.clip) : 0), 0, .1) * (1 - airborne),
  };
}
