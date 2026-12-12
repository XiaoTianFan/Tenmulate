import * as THREE from 'three';
import type { GuideGrip } from './strokePhrases';

const smooth = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;
const x = new THREE.Vector3(1, 0, 0), y = new THREE.Vector3(0, 1, 0);
const limit = THREE.MathUtils.degToRad(88);

/** Fit one arm in the common chest frame. All six rotation tracks share
 * the delivered sample grid. Position tracks and bone lengths stay fixed. */
function arm(model: THREE.Object3D, tracks: THREE.KeyframeTrack[], side: 'l' | 'r') {
  const track = (name: string) => {
    const node = name + '_' + side;
    const channel = tracks.find(t => t.name === node + '.quaternion');
    if (!channel) throw new Error('Missing rotation track for backhand grip on ' + node + '.');
    return channel;
  };
  const upper = track('upperarm'), lower = track('lowerarm'), hand = track('hand');
  const shoulder = model.getObjectByName('upperarm_' + side)!;
  const collar = shoulder.parent!;
  const origin = shoulder.position.clone().applyQuaternion(collar.quaternion).add(collar.position);
  const elbow = model.getObjectByName('lowerarm_' + side)!.position;
  const wrist = model.getObjectByName('hand_' + side)!.position;
  const sample = (i: number) => {
    const q = collar.quaternion.clone().multiply(new THREE.Quaternion().fromArray(upper.values, i));
    const point = elbow.clone().applyQuaternion(q).add(origin);
    q.multiply(new THREE.Quaternion().fromArray(lower.values, i));
    point.add(wrist.clone().applyQuaternion(q));
    q.multiply(new THREE.Quaternion().fromArray(hand.values, i));
    return { point, q };
  };
  return { upper, lower, hand, origin, collar, elbow, wrist, sample };
}

/** Independent smooth arcs can separate the hands even if their key poses
 * agree. Bake the calibrated two-hand grasp into the support arm. It can
 * release again after the wrap. No per-frame constraint solver is needed. */
export function holdBackhand(model: THREE.Object3D, tracks: THREE.KeyframeTrack[], hit: number,
  constraint: GuideGrip) {
  const primary = arm(model, tracks, 'r'), guide = arm(model, tracks, 'l');
  const { upper, lower, hand, origin, collar, elbow, wrist } = guide;
  const frame = upper.times.findIndex(t => Math.abs(t - hit - constraint.reference) < 1e-6);
  if (frame < 0 || [primary.upper, primary.lower, primary.hand, lower, hand].some(track =>
    track.times.length !== upper.times.length || track.times.some((t, i) => t !== upper.times[i]))) {
    throw new Error('The backhand guide needs aligned arm tracks and a calibrated grip frame.');
  }
  const base = primary.sample(frame * 4), support = guide.sample(frame * 4);
  const inverse = base.q.invert();
  const offset = support.point.sub(base.point).applyQuaternion(inverse);
  const grip = inverse.multiply(support.q);
  if (constraint.knuckle) {
    const racket = model.getObjectByName('TennisRacket')!;
    const finger = model.getObjectByName('index_01_l')!.position;
    offset.set(...constraint.knuckle).applyQuaternion(racket.quaternion).add(racket.position)
      .sub(finger.clone().applyQuaternion(grip));
  }
  const a = elbow.length(), b = wrist.length();
  const read = (track: THREE.KeyframeTrack, i: number) => new THREE.Quaternion().fromArray(track.values, i);
  const local = collar.quaternion.clone().invert();
  upper.times.forEach((time, frame) => {
    const t = time - hit, i = frame * 4;
    const weight = smooth(t, ...constraint.take) * (1 - smooth(t, ...constraint.release));
    if (!weight || Math.abs(t) < 1e-6) return;
    const target = primary.sample(i);
    const reach = offset.clone().applyQuaternion(target.q).add(target.point).sub(origin);
    // The guiding hand can slide down the throat a little at the limit
    // of its reach. Keep a soft elbow through that transition.
    const length = reach.length(), full = a + b;
    const d = constraint.knuckle && length > full - .024
      ? full - .024 * Math.exp((full - .024 - length) / .024) : length;
    const bend = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1));
    const hinge = new THREE.Quaternion().setFromAxisAngle(x, bend);

    // Aim the entire bent chain at the wrist, preserving the animated
    // elbow plane with the smallest possible change at the shoulder.
    const shoulder = collar.quaternion.clone().multiply(read(upper, i));
    const direction = wrist.clone().applyQuaternion(hinge).add(elbow).applyQuaternion(shoulder);
    shoulder.premultiply(new THREE.Quaternion().setFromUnitVectors(direction.normalize(), reach.normalize()));
    const residual = shoulder.clone().multiply(hinge).invert().multiply(target.q).multiply(grip);
    const roll = clamp(new THREE.Euler().setFromQuaternion(residual, 'YXZ').y, -limit, limit);
    read(upper, i).slerp(shoulder.premultiply(local), weight).toArray(upper.values, i);
    const angles = new THREE.Euler().setFromQuaternion(read(lower, i));
    angles.set(THREE.MathUtils.lerp(angles.x, bend, weight), THREE.MathUtils.lerp(angles.y, roll, weight), 0);
    new THREE.Quaternion().setFromEuler(angles).toArray(lower.values, i);
    const untwist = new THREE.Quaternion().setFromAxisAngle(y, -roll);
    read(hand, i).slerp(residual.premultiply(untwist), weight).toArray(hand.values, i);
  });
}
