import * as THREE from 'three';
import library from '../../content/opponent-motion.json';
import { readyAnchor, type StepSupport } from '../session/opponentFootwork';
import { supportSeconds } from '../session/opponentRecovery';
import type { MotionSample } from '../session/opponentTimeline';
import { rotateStanceSupport, stanceAngle, stanceFootStep, type StanceSupport } from './stanceTargets';

export type FootSupport = Readonly<{
  feet: StanceSupport;
  rotations: Readonly<Record<'left' | 'right', THREE.Quaternion>>;
}>;

export type Reach = Readonly<{ axis: THREE.Vector3; arm: THREE.Vector3 }>;
const up = new THREE.Vector3(0, 1, 0);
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
  const clip = sample.event?.clip ?? sample.upperBody?.clip;
  const support = clip && supports.get(clip);
  if (!support) return;
  const ready = supports.get('ready')!;
  const angle = THREE.MathUtils.clamp(sample.stance.angle, -75 * Math.PI / 180, 75 * Math.PI / 180);
  const anchors = rotateStanceSupport(support.feet, angle);
  const pivot = turn((angle - stanceAngle(support.feet)) * .5);
  const place = (side: 'left' | 'right') => {
    const step = stanceFootStep(weight, clip.startsWith('forehand') === (side === 'right'));
    const point = new THREE.Vector3().copy(ready.feet[side]).lerp(anchors[side], step.progress);
    point.y += step.lift;
    const rotation = ready.rotations[side].clone()
      .slerp(pivot.clone().multiply(support.rotations[side]), step.progress);
    return { point: group.localToWorld(point), rotation };
  };
  return { left: place('left'), right: place('right') };
}

/** Divide low-ball reach between leg flexion and trunk inclination. Rotate
 * about the delivered racket normal, preserving its direction at contact.
 * The translation compensates for the arc so the racket meets the exact
 * same 3-D point. All calibration data is in the unmirrored rig frame. */
export function lowReach(reach: Reach, correction: number) {
  if (correction >= -.19) return null;
  const { axis, arm } = reach;
  const lever = axis.z * arm.x - axis.x * arm.z;
  if (Math.abs(lever) < .3) return null;
  const angle = THREE.MathUtils.clamp((correction + .19) * .96 / lever, -.36, .36);
  const rotation = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  const translation = arm.clone().sub(arm.clone().applyQuaternion(rotation));
  return { rotation, translation };
}

/** Map first and last plants to the rig's calibrated supports. Only the
 * airborne fraction of a step releases that anchor. Service landings and
 * overhead takeoffs have their own asymmetrical foot positions. */
export function stepSupport(supports: ReadonlyMap<string, FootSupport>, sample: MotionSample, side: 'left' | 'right') {
  const steps = sample.steps!, step = steps[side];
  const point = new THREE.Vector3().copy(step.point);
  const sign = sample.hand === 'left' ? -1 : 1;
  const rotation = turn((step.yaw - sample.yaw) * sign).multiply(supports.get('ready')!.rotations[side]);
  for (const [event, weight, phase] of [[steps.departure, step.takeoff, 'release'], [steps.arrival, step.landing, 'entry']] as const) {
    if (!event || weight <= 0) continue;
    const support = supports.get(event.stance ? event.clip : phase + '-' + event.clip);
    if (!support) continue;
    const angle = event.stance ? THREE.MathUtils.clamp(event.stance.angle, -75 * Math.PI / 180, 75 * Math.PI / 180) : 0;
    const local = event.stance ? rotateStanceSupport(support.feet, angle)[side] : support.feet[side];
    const offset = new THREE.Vector3(local.x * sign, local.y, local.z).applyQuaternion(turn(event.yaw));
    offset.add(event.root).sub(readyAnchor(event.root, event.yaw, event.hand, side));
    point.addScaledVector(offset, weight);
    const footTurn = event.stance ? (angle - stanceAngle(support.feet)) * .5 : 0;
    const yaw = (event.yaw - sample.yaw) * sign + footTurn;
    rotation.slerp(turn(yaw).multiply(support.rotations[side]), weight);
  }
  return { point, rotation };
}

/** Separate passing shoes along the intended crossing lane. Only displace
 * airborne feet. A planted shoe remains fixed even when the other steps over. */
export function clearPassingFeet(steps: StepSupport, left: THREE.Vector3, right: THREE.Vector3) {
  const lane = steps.lane;
  if (!lane) return;
  const x = right.x - left.x, z = right.z - left.z;
  const along = Math.abs(x * lane.z - z * lane.x);
  const gap = x * lane.x + z * lane.z;
  if (along >= .48 || gap >= .215) return;
  const l = THREE.MathUtils.smoothstep(steps.left.lift, .07, .45);
  const r = THREE.MathUtils.smoothstep(steps.right.lift, .07, .45);
  const offset = (.215 - gap) * (1 - THREE.MathUtils.smoothstep(along, .14, .48)) / Math.max(1, l + r);
  left.x -= l * lane.x * offset;
  left.z -= l * lane.z * offset;
  right.x += r * lane.x * offset;
  right.z += r * lane.z * offset;
}
