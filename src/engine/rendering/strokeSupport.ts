import * as THREE from 'three';
import library from '../../content/opponent-motion.json';
import { readyAnchor, type StepSupport } from '../session/opponentSteps';
import { supportSeconds } from '../session/opponentRecovery';
import type { MotionSample } from '../session/opponentTimeline';
import { rotateStanceSupport, stanceAngle, stanceFootStep, type StanceSupport } from './stanceTargets';

export type FootSupport = Readonly<{
  feet: StanceSupport;
  rotations: Readonly<Record<'left' | 'right', THREE.Quaternion>>;
}>;

export type Reach = Readonly<{ axis: THREE.Vector3; arm: THREE.Vector3 }>;
const up = new THREE.Vector3(0, 1, 0);
const across = new THREE.Vector3(1, 0, 0);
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
  const rotation = turn((step.yaw - sample.yaw) * sign);
  if (step.roll) rotation.multiply(new THREE.Quaternion().setFromAxisAngle(across, step.roll));
  rotation.multiply(supports.get('ready')!.rotations[side]);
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
    // A drop step under a lob already carries the change of direction.
    // Release the calibrated toe angle in that moving frame. Blending
    // back to the court-facing shoe can cross the 180° slerp boundary.
    const reference = phase === 'release' && sample.movement?.pattern === 'lob-chase' ? step.yaw : event.yaw;
    const yaw = (reference - sample.yaw) * sign + footTurn;
    rotation.slerp(turn(yaw).multiply(support.rotations[side]), weight);
  }
  // The foot-to-toe vector lies along local +Y. Use its fitted direction,
  // including the pivot into the stroke, for toe-to-heel clearance.
  const { x, y, z, w } = rotation;
  const yaw = sample.yaw + sign * Math.atan2(x * y - z * w, y * z + x * w);
  // Guide the opening thigh away from the midline as the lead shoe reaches.
  // Let it draw back under the hip when the trailing leg closes the gap.
  const outward = side === 'left' ? 1 : -1;
  const extension = (point.x - sample.root.x) * -sign * outward;
  const flare = (steps.spread ?? 0) * THREE.MathUtils.smoothstep(extension, .18, .53);
  return { point, rotation, yaw, open: ((steps.open ?? 0) + 1.35 * flare) * outward };
}

/** Separate swing shoes across the actual hips. A coiled runner can
 * already face the stroke during the last stride. Only a connecting
 * crossover temporarily needs the second lane in front of or behind the
 * planted foot. Never move the ground support to make room. */
type Shoe = Readonly<{ point: THREE.Vector3; yaw: number }>;
export function clearPassingFeet(steps: StepSupport, left: Shoe, right: Shoe,
  leftHip: THREE.Vector3, rightHip: THREE.Vector3) {
  const x = right.point.x - left.point.x, z = right.point.z - left.point.z;
  const radius2 = x * x + z * z;
  if (radius2 >= .81) return;
  const low = steps.lane?.cross ? .145 : .057;
  const high = steps.lane?.cross ? .44 : .39;
  const l = THREE.MathUtils.smoothstep(steps.left.lift, low, high);
  const r = THREE.MathUtils.smoothstep(steps.right.lift, low, high);
  if (!l && !r) return;
  const hx = rightHip.x - leftHip.x, hz = rightHip.z - leftHip.z;
  const across = Math.atan2(hz, hx);
  const lane = steps.lane;
  const angle = lane?.cross ? across + lane.cross * Math.atan2(hx * lane.z - hz * lane.x, hx * lane.x + hz * lane.z)
    : across;
  const a = Math.cos(angle), b = Math.sin(angle);
  const along = Math.abs(x * b - z * a);
  const gap = x * a + z * b;
  // Toe-to-heel passes use more space than side-by-side shoes.
  const facing = (yaw: number) => Math.sin(yaw) * a + Math.cos(yaw) * b;
  const clearance = .213 + .139 * Math.max(0, facing(left.yaw), -facing(right.yaw));
  if (along >= .78 || gap >= clearance) return;
  const fade = (1 - THREE.MathUtils.smoothstep(along, .26, .78)) * (1 - THREE.MathUtils.smoothstep(radius2, .36, .81));
  const offset = (clearance - gap) * fade / Math.max(1, l + r);
  left.point.x -= l * a * offset;
  left.point.z -= l * b * offset;
  right.point.x += r * a * offset;
  right.point.z += r * b * offset;
}
