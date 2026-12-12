import * as THREE from 'three';
import { motionClip, type StrokeId } from '../session/opponentTimeline';
import { strokePhrases, type ArmPose } from './strokePhrases';
import { holdBackhand } from './backhandGrip';

/** Remove a binding only when every action and the loaded rest transform
 * agree. In particular, the closed fingers are constant but differ from rest. */
export function restTracks(model: THREE.Object3D, clips: readonly THREE.AnimationClip[]): Set<string> {
  const candidates = new Map<string, number[]>();
  for (const { name } of clips[0]?.tracks ?? []) {
    const [node, property] = name.split('.');
    const object = model.getObjectByName(node);
    if (object && (property === 'position' || property === 'quaternion' || property === 'scale')) {
      candidates.set(name, object[property].toArray());
    }
  }
  for (const clip of clips) for (const track of clip.tracks) {
    const rest = candidates.get(track.name);
    if (!rest) continue;
    if (track.times.length !== 2 || track.values.length !== rest.length * 2 ||
      track.values.some((v, i) => Math.abs(v - rest[i % rest.length]) > 1e-6)) candidates.delete(track.name);
  }
  return new Set(candidates.keys());
}

const radians = Math.PI / 180;
const cubic = (a: number, b: number, outgoing: number, incoming: number, u: number) =>
  a + (b - a) * u * u * (3 - 2 * u) + u * (1 - u) * ((1 - u) * outgoing - u * incoming);

type Channel = 'base' | 'body' | 'upperarm' | 'lowerarm' | 'hand';

/** Sparse posture guides form a continuous arc through impact. Interpolate
 * rotations on one quaternion hemisphere, but use hinge + roll coordinates
 * for the elbow. This avoids manufacturing a third elbow axis during a loop. */
function poseArc(track: THREE.KeyframeTrack, hit: number, poses: readonly ArmPose[],
  joint: Channel, shoulder?: THREE.Quaternion) {
  const source = joint === 'base' ? new THREE.LinearInterpolant(track.times, track.values, 3)
    : new THREE.QuaternionLinearInterpolant(track.times, track.values, 4);
  const start = poses[0][0], end = poses[poses.length - 1][0];
  const keys: ArmPose[] = [[start - 1 / 60, start - 1 / 60], ...poses, [end + 1 / 60, end + 1 / 60]];
  let previous: THREE.Quaternion | undefined;
  const values = keys.map(([, from, edit]) => {
    if (joint === 'base') return new THREE.Vector3().fromArray(source.evaluate(hit + from)).toArray();
    const q = new THREE.Quaternion().fromArray(source.evaluate(hit + from));
    if (joint === 'lowerarm') {
      const angles = new THREE.Euler().setFromQuaternion(q);
      return [edit?.bend === undefined ? angles.x : edit.bend * radians,
        edit?.roll === undefined ? angles.y : edit.roll * radians];
    }
    if (edit && joint === 'upperarm' && shoulder) {
      // Guides are in chest space. The clavicle basis differs on the two sides.
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        -(edit.lift ?? 0) * radians, (edit.sweep ?? 0) * radians, (edit.bank ?? 0) * radians));
      q.premultiply(shoulder.clone().invert().multiply(turn).multiply(shoulder));
    }
    if (previous && q.dot(previous) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    previous = q;
    return q.toArray();
  });
  const slopes = values.map((v, i) => v.map((value, k) => {
    if (!i || i === values.length - 1) return 0;
    const before = keys[i][0] - keys[i - 1][0], after = keys[i + 1][0] - keys[i][0];
    const left = (value - values[i - 1][k]) / before, right = (values[i + 1][k] - value) / after;
    if (i === 1) return left;
    if (i === values.length - 2) return right;
    return (left * after + right * before) / (before + after);
  }));
  const result = track.clone(), point: number[] = [];
  const q = new THREE.Quaternion(), angles = new THREE.Euler();
  let j = 1;
  result.times.forEach((time, i) => {
    const t = time - hit;
    if (t <= start || t >= end || (Math.abs(t) < 1e-6 && track.name.endsWith('_r.quaternion'))) return;
    while (keys[j + 1][0] < t) ++j;
    const span = keys[j + 1][0] - keys[j][0], u = (t - keys[j][0]) / span;
    for (let k = 0; k < values[j].length; ++k) point[k] = cubic(values[j][k], values[j + 1][k],
      slopes[j][k] * span, slopes[j + 1][k] * span, u);
    if (joint === 'base') {
      result.values.set(point, i * 3);
      return;
    }
    if (joint === 'lowerarm') q.setFromEuler(angles.set(THREE.MathUtils.clamp(point[0], 0, 150 * radians),
      THREE.MathUtils.clamp(point[1], -88 * radians, 88 * radians), 0));
    else q.fromArray(point).normalize();
    q.toArray(result.values, 4 * i);
  });
  return result;
}

/** Turn the palm up under the ball as the tossing arm rises. Share this
 * between forearm supination and shoulder rotation around the line to the
 * wrist, so the release does not move and the elbow remains a hinge. */
function facePalmUp(tracks: THREE.KeyframeTrack[], model: THREE.Object3D, release: number) {
  const upper = tracks.find(t => t.name === 'upperarm_l.quaternion');
  const lower = tracks.find(t => t.name === 'lowerarm_l.quaternion');
  if (!upper || !lower || upper.times.length !== lower.times.length ||
    upper.times.some((t, i) => t !== lower.times[i])) {
    throw new Error('The service toss needs aligned shoulder and forearm tracks.');
  }
  const elbow = model.getObjectByName('lowerarm_l')!.position;
  const hand = model.getObjectByName('hand_l')!.position;
  const q = new THREE.Quaternion(), turn = new THREE.Quaternion();
  const axis = new THREE.Vector3(), angles = new THREE.Euler();
  const smooth = THREE.MathUtils.smoothstep;
  upper.times.forEach((time, i) => {
    const t = time - release;
    const weight = smooth(t, -.383, -.068) * (1 - smooth(t, .044, .361));
    if (!weight) return;
    const index = i * 4;
    q.fromArray(lower.values, index);
    axis.copy(hand).applyQuaternion(q).add(elbow).normalize();
    angles.setFromQuaternion(q);
    angles.y = Math.max(-88 * radians, angles.y - 79 * radians * weight);
    q.setFromEuler(angles).toArray(lower.values, index);
    turn.setFromAxisAngle(axis, -61 * radians * weight);
    q.fromArray(upper.values, index).multiply(turn).toArray(upper.values, index);
  });
}

/** Compile once per rig. The original animations remain available for raw
 * clip playback, with no runtime curve fitting or per-frame track allocation. */
export function strokeTracks(clip: THREE.AnimationClip, model: THREE.Object3D, rest: ReadonlySet<string>) {
  const tracks = clip.tracks.filter(t => !rest.has(t.name));
  const id = clip.name as StrokeId, phrase = strokePhrases[id];
  if (!phrase) return tracks;
  const metadata = motionClip(id), hit = metadata.contact!;
  const result = tracks.map(track => {
    if (phrase.base && track.name === 'pelvis.position') return poseArc(track, hit, phrase.base, 'base');
    if (!track.name.endsWith('.quaternion') || track.times.length < 3) return track;
    // Reconstruct the complete trunk turn together. Timing a local
    // spine curve against an unrelated pelvis curve doubles the rotation
    // at the neck during the uncoil.
    if (phrase.body && /^(pelvis|spine_|neck_|Head)/.test(track.name)) return poseArc(track, hit, phrase.body, 'body');
    const arm = /^(upperarm|lowerarm|hand)_([lr])\./.exec(track.name);
    if (!arm) return track;
    if (phrase.together) return poseArc(track, hit, phrase.together, arm[1] as Channel);
    if (arm[1] === 'hand' && arm[2] === 'r' && phrase.wrist) return poseArc(track, hit, phrase.wrist, 'hand');
    const poses = arm[2] === 'r' ? phrase.swing : phrase.balance;
    if (!poses) return track;
    return poseArc(track, hit, poses, arm[1] as Channel, model.getObjectByName('clavicle_' + arm[2])!.quaternion);
  });
  if (metadata.tossRelease !== undefined) facePalmUp(result, model, metadata.tossRelease);
  if (phrase.grip) holdBackhand(model, result, hit, phrase.grip);
  return result;
}
