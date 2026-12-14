import * as THREE from 'three';
import type { StrokeId } from '../session/opponentTimeline';

const radians = Math.PI / 180;
const x = new THREE.Vector3(1, 0, 0), y = new THREE.Vector3(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep;

// Release the ready grip into each unit turn and take it up again as
// the hands meet. Times in seconds from the start and end of each clip.
const blend: Record<StrokeId, readonly [number, number, number, number]> = {
  forehand: [0, .176, .25, .51], backhand: [.205, .437, .09, .36],
  'forehand-slice': [0, .26, .045, .27], 'backhand-slice': [.067, .303, .044, .45],
  'forehand-volley': [.12, .34, .43, .68], 'backhand-volley': [.02, .23, .42, .72],
  'backhand-overhead': [.08, .38, .16, .5],
  serve: [.03, .33, .1, .49], 'serve-compact': [0, .25, .045, .46],
};

/** Roll the racket onto its edge together with the hand. Bake the arm
 * once at load time. Solve for each key so the throat stays under the
 * guide hand while changing grip, even as the elbows begin to separate. */
export function readyGrip(model: THREE.Object3D, clip: THREE.AnimationClip, tracks: THREE.KeyframeTrack[]) {
  const racket = model.getObjectByName('TennisRacket')!;
  const elbow = model.getObjectByName('lowerarm_r')!.position;
  const wrist = model.getObjectByName('hand_r')!.position;
  const shaft = y.clone().applyQuaternion(racket.quaternion);
  const a = elbow.length(), b = wrist.length();
  const windows = blend[clip.name as StrokeId];
  const edit = (joint: string) => {
    const index = tracks.findIndex(t => t.name === joint + '_r.quaternion');
    if (index < 0) throw new Error('Missing hitting arm track for ' + joint + ' on ' + clip.name);
    tracks[index] = tracks[index].clone();
    return tracks[index];
  };
  const upper = edit('upperarm'), lower = edit('lowerarm'), hand = edit('hand');
  if ([lower, hand].some(track => track.times.length !== upper.times.length ||
    track.times.some((t, i) => t !== upper.times[i]))) {
    throw new Error('Ready grip needs aligned arm tracks on ' + clip.name);
  }
  const forearm = new THREE.Quaternion(), palm = new THREE.Quaternion(), goal = new THREE.Quaternion();
  const q = new THREE.Quaternion(), hinge = new THREE.Quaternion(), swivel = new THREE.Quaternion();
  const target = new THREE.Vector3(), axis = new THREE.Vector3(), angles = new THREE.Euler();
  upper.times.forEach((time, i) => {
    const weight = windows ? 2 - smooth(time, windows[0], windows[1])
      - smooth(clip.duration - time, windows[2], windows[3]) : 1;
    if (!weight) return;
    const j = 4 * i;
    forearm.fromArray(lower.values, j);
    q.fromArray(hand.values, j);
    const twist = angles.setFromQuaternion(q, 'YXZ').y;
    palm.copy(forearm).multiply(q);
    goal.copy(palm).multiply(q.setFromAxisAngle(shaft, -75.6 * radians * weight));
    // Match the original handle origin with a bent elbow. The arm
    // can swivel freely around the shoulder-to-wrist line.
    target.copy(wrist).applyQuaternion(forearm).add(elbow)
      .add(axis.copy(racket.position).applyQuaternion(palm)).sub(axis.copy(racket.position).applyQuaternion(goal));
    const bend = Math.acos(THREE.MathUtils.clamp((target.lengthSq() - a * a - b * b) / (2 * a * b), -1, 1));
    hinge.setFromAxisAngle(x, bend);
    axis.copy(wrist).applyQuaternion(hinge).add(elbow);
    swivel.setFromUnitVectors(axis.normalize(), target.normalize())
      .premultiply(q.setFromAxisAngle(target, 38 * radians * weight));
    q.fromArray(upper.values, j).multiply(swivel).toArray(upper.values, j);
    // Share pronation between forearm and wrist. Keep the elbow a
    // hinge and preserve the authored wrist twist as this layer fades.
    palm.copy(swivel).multiply(hinge).invert().multiply(goal);
    const roll = THREE.MathUtils.clamp(angles.setFromQuaternion(palm, 'YXZ').y
      - (1 - weight) * twist, -88 * radians, 88 * radians);
    hinge.multiply(q.setFromAxisAngle(y, roll)).toArray(lower.values, j);
    q.setFromAxisAngle(y, -roll).multiply(palm).toArray(hand.values, j);
  });
}
