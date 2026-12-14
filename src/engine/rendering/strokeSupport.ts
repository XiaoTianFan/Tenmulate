import * as THREE from 'three';
import library from '../../content/opponent-motion.json';
import { crossingStep, readyAnchor, type StepPattern, type StepSupport } from '../session/opponentSteps';
import { limitStanceAngle, netHeading, plantHeading } from '../session/arrivalStance';
import { supportSeconds } from '../session/opponentRecovery';
import type { MotionEvent, MotionSample } from '../session/opponentTimeline';
import { backhandSpace } from './strokeReach';
import { rotateStanceSupport, stanceFootStep, type StanceSupport } from './stanceTargets';

export type FootSupport = Readonly<{
  feet: StanceSupport;
  rotations: Readonly<Record<'left' | 'right', THREE.Quaternion>>;
}>;

const up = new THREE.Vector3(0, 1, 0);
const across = new THREE.Vector3(1, 0, 0);
// The positive Y axis of the foot joint runs along the shoe to the toe.
function toeAngle({ x, y, z, w }: THREE.Quaternion) {
  return Math.atan2(x * y - z * w, y * z + x * w);
}
const turn = (angle: number) => new THREE.Quaternion().setFromAxisAngle(up, angle);

/** Step into a high backhand, hold the whole base through contact, then
 * free the front shoe. Moving drills use the same base at both boundaries. */
function highBackhand(t: number, supports: ReadonlyMap<string, FootSupport>, group: THREE.Object3D) {
  const ready = supports.get('ready')!, high = supports.get('entry-backhand-overhead')!;
  const release = supportSeconds('backhand-overhead');
  const phase = t < 0 ? THREE.MathUtils.clamp((t + .83) / .477, 0, 1)
    : 1 - THREE.MathUtils.clamp((t - release) / .473, 0, 1);
  const weight = THREE.MathUtils.smoothstep(phase, .095, .905);
  const foot = (side: 'left' | 'right') => {
    const point = new THREE.Vector3().copy(ready.feet[side]).lerp(high.feet[side], weight);
    if (side === 'right') point.y += .082 * Math.sin(Math.PI * phase) ** 2;
    const rotation = ready.rotations[side].clone().slerp(high.rotations[side], weight);
    return { point: group.localToWorld(point), rotation };
  };
  return { left: foot('left'), right: foot('right') };
}

// Give both hands space to pass the outside knee on a low backhand.
// Keep the same foot line on entry, through impact and into recovery.
function plant(feet: StanceSupport, angle: number, event: MotionEvent) {
  const anchors = rotateStanceSupport(feet, angle, backhandSpace(event));
  if (event.clip !== 'forehand' && event.clip !== 'backhand') return anchors;
  // Closing the step turns the shoe line downcourt. Bring its midpoint
  // underneath the reaching torso without narrowing the base or changing
  // its angle. The two-handed swing already steps closer to the ball.
  const neutral = netHeading(event);
  const side = event.clip === 'forehand' ? 1 : -1;
  const closed = THREE.MathUtils.smoothstep((neutral - angle) * side, .9, 1.55);
  if (!closed) return anchors;
  const low = 1 - THREE.MathUtils.smoothstep(event.source.y, .61, 1.11);
  const shift = closed * side * (side === 1 ? .047 + .081 * low : .016 + .027 * low);
  const dx = -shift * Math.cos(neutral), dz = shift * Math.sin(neutral);
  const move = (p: StanceSupport['left']) => ({ x: p.x + dx, y: p.y, z: p.z + dz });
  return { left: move(anchors.left), right: move(anchors.right) };
}

/** Stationary feeds and demonstrations use two fixed endpoints, just like
 * the last steps of a moving approach. Blending towards an animated ankle
 * makes even the supporting shoe follow the rotating pelvis across court. */
export function stanceSupport(supports: ReadonlyMap<string, FootSupport>, sample: MotionSample,
  group: THREE.Object3D, weight: number) {
  if (sample.event?.clip === 'backhand-overhead') {
    const t = sample.layers[0].time - library.clips['backhand-overhead'].contact;
    return highBackhand(t, supports, group);
  }
  if (!sample.stance || !weight) return;
  const event = sample.event ?? sample.upperBody?.event;
  if (!event) return;
  const { clip } = event;
  const support = supports.get(clip);
  if (!support) return;
  const ready = supports.get('ready')!;
  const angle = limitStanceAngle(sample.stance.angle);
  const anchors = plant(support.feet, angle, event);
  const place = (side: 'left' | 'right') => {
    const outside = clip.startsWith('forehand') === (side === 'right');
    const step = stanceFootStep(event.feed && sample.feedTime !== undefined && outside
      ? Math.min(1, 1.5 * weight) : weight, outside);
    const point = new THREE.Vector3().copy(ready.feet[side]).lerp(anchors[side], step.progress);
    point.y += step.lift;
    const pivot = plantHeading(event, side, angle) - toeAngle(support.rotations[side]);
    const rotation = ready.rotations[side].clone()
      .slerp(turn(pivot).multiply(support.rotations[side]), step.progress);
    return { point: group.localToWorld(point), rotation };
  };
  return { left: place('left'), right: place('right') };
}

/** Map first and last plants to the rig's calibrated supports. Only the
 * airborne fraction of a step releases that anchor. Service landings and
 * overhead takeoffs have their own asymmetrical foot positions. */
export function stepSupport(supports: ReadonlyMap<string, FootSupport>, sample: MotionSample, side: 'left' | 'right') {
  const steps = sample.steps!, step = steps[side];
  const point = new THREE.Vector3().copy(step.point);
  const sign = sample.hand === 'left' ? -1 : 1;
  const rotation = turn((step.yaw - sample.yaw) * sign);
  if (step.roll) rotation.multiply(new THREE.Quaternion().setFromAxisAngle(across, step.roll));
  rotation.multiply(supports.get('ready')!.rotations[side]);
  for (const [event, weight, phase] of [[steps.departure, step.takeoff, 'release'], [steps.arrival, step.landing, 'entry']] as const) {
    if (!event || weight <= 0) continue;
    const support = supports.get(event.stance ? event.clip : phase + '-' + event.clip);
    if (!support) continue;
    const angle = event.stance ? limitStanceAngle(event.stance.angle) : 0;
    // A drill can prescribe a different racket hand on the next feed.
    // Resolve each plant in its own frame, then match the physical shoe
    // on the current rig to the one on the original path.
    const opposite = side === 'left' ? 'right' : 'left';
    const swap = event.hand !== sample.hand;
    const foot = swap ? opposite : side;
    const local = event.stance ? plant(support.feet, angle, event)[foot] : support.feet[foot];
    const offset = new THREE.Vector3(local.x * (swap ? -sign : sign), local.y, local.z).applyQuaternion(turn(event.yaw));
    const brake = event.stance?.offset;
    if (brake) {
      // Plant the leading foot early. The other one comes through
      // after impact and sets closer to the final centre of mass.
      const along = (offset.x * brake.x + offset.z * brake.z) / Math.max(.001, Math.hypot(brake.x, brake.z));
      const load = 1 - .68 * THREE.MathUtils.smoothstep(along, -.07, .28);
      offset.x += brake.x * load;
      offset.z += brake.z * load;
    }
    const routeHand = steps.routeHand ?? sample.hand;
    offset.add(event.root).sub(readyAnchor(event.root, event.yaw, routeHand, routeHand === sample.hand ? side : opposite));
    point.addScaledVector(offset, weight);
    const footTurn = event.stance ? plantHeading(event, foot, angle) * (swap ? -1 : 1) - toeAngle(support.rotations[side]) : 0;
    // Both pivots under a lob already carry the change of direction.
    // Fit the toe in that moving frame. Interpolating directly toward
    // the court-facing shoe can cross the 180° slerp boundary midstep.
    const reference = sample.movement?.pattern === 'lob-chase' ? step.yaw : event.yaw;
    const yaw = (reference - sample.yaw) * sign + footTurn;
    rotation.slerp(turn(yaw).multiply(support.rotations[side]), weight);
  }
  // The foot-to-toe vector lies along local +Y. Use its fitted direction,
  // including the pivot into the stroke, for toe-to-heel clearance.
  const yaw = sample.yaw + sign * toeAngle(rotation);
  // Guide the opening thigh away from the midline as the lead shoe reaches.
  // Let it draw back under the hip when the trailing leg closes the gap.
  const outward = side === 'left' ? 1 : -1;
  const extension = (point.x - sample.root.x) * -sign * outward;
  const flare = (steps.spread ?? 0) * THREE.MathUtils.smoothstep(extension, .18, .53);
  // A swing ankle can yield a few centimetres near full extension.
  // The contact end of the same step stays a rigid court-space plant.
  const softness = sample.movement?.pattern === 'run' ? .04 * THREE.MathUtils.smoothstep(step.lift, .07, .83) : 0;
  return { point, rotation, yaw, softness, open: ((steps.open ?? 0) + 1.35 * flare) * outward };
}

type Shoe = Readonly<{ point: THREE.Vector3; yaw: number }>;

// Feather the release at both ends, keeping a nearly linear transfer
// while the running feet pass. A second full ease here can shift the
// entire correction to the other leg over just one or two frames.
function runningFreedom(lift: number) {
  const t = Math.max(0, lift - .057) / .943;
  const edge = .041;
  if (t <= edge) return t * t / (2 * edge * (1 - edge));
  if (t >= 1 - edge) return 1 - (1 - t) ** 2 / (2 * edge * (1 - edge));
  return (t - .5 * edge) / (1 - edge);
}

/** Separate swing shoes across the actual hips. A coiled runner can
 * already face the stroke during the last stride. Only a connecting
 * crossover temporarily needs the second lane in front of or behind the
 * planted foot. Never move the ground support to make room. */
export function clearPassingFeet(steps: StepSupport, left: Shoe, right: Shoe,
  leftHip: THREE.Vector3, rightHip: THREE.Vector3, pattern?: StepPattern) {
  const lane = steps.lane;
  const run = pattern === 'run', lob = pattern === 'lob-chase';
  // Keep the same clearance envelope until the brake is complete.
  // The lane's crossing angle reaches zero while a shoe is still aloft.
  const cross = pattern && crossingStep(pattern);
  const low = cross ? .093 : .057;
  const high = cross ? .73 : lob ? .52 : .245;
  const l = run ? runningFreedom(steps.left.lift) : THREE.MathUtils.smoothstep(steps.left.lift, low, high);
  const r = run ? runningFreedom(steps.right.lift) : THREE.MathUtils.smoothstep(steps.right.lift, low, high);
  if (!l && !r) return;
  const landing = Math.max(steps.left.landing, steps.right.landing);
  if (run && lane) {
    const cx = (leftHip.x + rightHip.x) * .5, cz = (leftHip.z + rightHip.z) * .5;
    // Once the braking foot bears weight, let the other shoe close to
    // its final support. Pulling it out to a running lane again creates
    // an extra sideways kick in the middle of a fast follow-through.
    const running = 1 - THREE.MathUtils.smoothstep(landing, .73, 1);
    const steer = (shoe: Shoe, freedom: number, side: number) => {
      const lateral = ((shoe.point.x - cx) * lane.x + (shoe.point.z - cz) * lane.z) * side;
      const correction = running * freedom * Math.max(0, .198 - lateral);
      shoe.point.x += lane.x * side * correction;
      shoe.point.z += lane.z * side * correction;
    };
    steer(left, l, -1);
    steer(right, r, 1);
  }
  const x = right.point.x - left.point.x, z = right.point.z - left.point.z;
  const radius2 = x * x + z * z;
  if (radius2 >= .76) return;
  const hx = rightHip.x - leftHip.x, hz = rightHip.z - leftHip.z;
  const across = Math.atan2(hz, hx);
  const angle = lane && (run || pattern === 'backpedal') ? Math.atan2(lane.z, lane.x)
    : lane?.cross ? across + lane.cross * Math.atan2(hx * lane.z - hz * lane.x, hx * lane.x + hz * lane.z) : across;
  const a = Math.cos(angle), b = Math.sin(angle);
  const along = Math.abs(x * b - z * a);
  if (along >= .7) return;
  const gap = x * a + z * b;
  // Toe-to-heel passes use more space than side-by-side shoes.
  const facing = (yaw: number) => Math.sin(yaw) * a + Math.cos(yaw) * b;
  const plant = run && steps.arrival?.stance ? THREE.MathUtils.smoothstep(landing, 0, .34) : 0;
  const load = 1 - THREE.MathUtils.smoothstep(steps.arrival?.source.y ?? 1, .49, .91);
  const clearance = (lane ? .406 + (.014 + .071 * load) * plant : .435) + .042 * Math.max(0, facing(left.yaw), -facing(right.yaw));
  if (gap >= clearance) return;
  const fade = (1 - THREE.MathUtils.smoothstep(along, .17, .7)) * (1 - THREE.MathUtils.smoothstep(radius2, .32, .76));
  const release = run ? .34 : lob || cross ? 1 : .72;
  const offset = (clearance - gap) * fade / Math.max(release, l + r);
  left.point.x -= l * a * offset;
  left.point.z -= l * b * offset;
  right.point.x += r * a * offset;
  right.point.z += r * b * offset;
}
