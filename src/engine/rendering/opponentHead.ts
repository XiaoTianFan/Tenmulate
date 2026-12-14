import * as THREE from 'three';
import type { BallFocus } from '../session/opponentTimeline';

/** Blend sight directions in the neck frame. Mixing positions would make
 * the distant ball dominate until the last few frames of the swing.
 * Leave part of the angle for the eyes as the head settles on contact. */
export function followBall(head: THREE.Object3D, bind: THREE.Quaternion, focus: BallFocus, overhead: boolean) {
  const neck = head.parent!;
  const inverse = new THREE.Matrix4().copy(neck.matrixWorld).invert();
  const sight = new THREE.Vector3().copy(focus.target).applyMatrix4(inverse).sub(head.position);
  const near = overhead ? 0 : 1 - THREE.MathUtils.smoothstep(sight.length(), 1.65, 4.5);
  sight.normalize();
  if (focus.intercept) {
    const aim = new THREE.Vector3().copy(focus.intercept.point).applyMatrix4(inverse).sub(head.position).normalize();
    sight.lerp(aim, focus.intercept.amount).normalize();
  }
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(bind.clone().invert()).applyQuaternion(head.quaternion);
  const angle = forward.angleTo(sight);
  if (angle < 1e-6) return;
  // Allow the neck to counter the unit turn on the run. Preserve the
  // authored upward track of the toss and overheads.
  const limit = overhead ? .4 : .85 + .43 * near;
  const amount = limit * Math.tanh((overhead ? .81 : .92) * angle / limit) * focus.weight / angle;
  const turn = new THREE.Quaternion().setFromUnitVectors(forward, sight);
  neck.quaternion.multiply(new THREE.Quaternion().slerp(turn, amount * .4));
  head.quaternion.premultiply(new THREE.Quaternion().slerp(turn, amount * .6));
}
