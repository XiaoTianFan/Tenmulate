import { Euler, MathUtils, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { MotionSample } from '../session/opponentTimeline';

const smooth = MathUtils.smoothstep;
const up = new Vector3(0, 1, 0);
const palm = new Vector3(.05, .099, .008);

/** Solve the free arm in the player's unreflected frame. The endpoint is
 * the centre of the held ball, so no offset is introduced at release.
 * The elbow bends about X and the forearm rolls about its long Y axis. */
export class FeedArm {
  private readonly relative = new Matrix4();
  private readonly basis = new Matrix4();
  private readonly rotation = new Quaternion();
  private readonly twist = new Quaternion();
  private readonly angles = new Euler();
  private readonly reach = new Vector3();
  private readonly shoulder = new Vector3();
  private readonly pole = new Vector3();
  private readonly x = new Vector3();
  private readonly y = new Vector3();
  private readonly z = new Vector3();
  private readonly tip = new Vector3();

  constructor(private readonly upper: Object3D, private readonly elbow: Object3D, private readonly wrist: Object3D) {}

  apply(group: Object3D, sample: MotionSample) {
    const event = sample.event, t = sample.feedTime;
    if (!event?.feed || t === undefined) return;
    const { release, velocity, fall, rise } = event.feed;
    const gather = event.contactTime - event.start - fall - rise;
    const phase = 1 + t / gather;
    const turn = smooth(phase, 0, .72);
    const end = event.clip === 'serve' ? .285 : .42;
    const hold = turn * (1 - smooth(t, .044, Math.min(end, .76 * (fall + rise))));
    if (!hold) return;

    const { upper, elbow, wrist, reach, shoulder, pole, x, y, z, tip, rotation, twist, angles } = this;
    const collar = upper.parent!;
    collar.updateWorldMatrix(true, false);
    this.relative.copy(group.matrixWorld).invert().multiply(collar.matrixWorld);
    shoulder.copy(upper.position).applyMatrix4(this.relative);
    const forehand = event.clip.startsWith('forehand');
    // Lift through the turn, push down, then let the arm continue a few
    // centimetres past release. Match the velocity at the instant it opens.
    const span = t < 0 ? .41 : .24;
    const k = t * Math.exp(-Math.abs(t) * Math.max(3, -velocity.y) / span);
    reach.copy(release).addScaledVector(velocity, k).sub(shoulder);
    reach.y += .13 * (1 - smooth(t, -.32, -.02));
    // Finish the downward gesture before lifting the guide hand into
    // its balance position. Keep the extension inside a bent elbow.
    if (forehand && t > 0) {
      const follow = smooth(t, 0, .125) * (1 - smooth(t, .125, .37));
      reach.y -= .115 * follow;
      reach.x += .048 * follow;
    }
    // Let the racket clear the carrying hand on its way back. Bring the
    // ball across the body from the front, then extend for the release.
    if (forehand) {
      const arc = 1 - smooth(phase, .31, .88);
      reach.x += .54 * arc;
      reach.z += .16 * arc;
      reach.y -= .2 * arc;
    }
    const distance = reach.length() / this.relative.getMaxScaleOnAxis();
    reach.normalize();

    // Close the shoulder-elbow-ball triangle, including the palm's
    // displacement off the forearm axis. Keep a little flex at full reach.
    const roll = forehand ? -.31 : .47;
    tip.copy(palm).applyAxisAngle(up, roll).add(wrist.position);
    const length = elbow.position.y;
    const cosine = (distance ** 2 - length ** 2 - tip.lengthSq()) / (2 * length * Math.hypot(tip.y, tip.z));
    const bend = MathUtils.clamp(Math.acos(MathUtils.clamp(cosine, -1, 1)) - Math.atan2(tip.z, tip.y), .38, 2.53);
    tip.applyAxisAngle(x.set(1, 0, 0), bend);
    const angle = Math.atan2(Math.hypot(tip.x, tip.z), length + tip.y);
    if (forehand) pole.set(.62, -.82, .68);
    else pole.set(.9, -.8, -.18);
    pole.projectOnPlane(reach).normalize();
    y.copy(reach).multiplyScalar(Math.cos(angle)).addScaledVector(pole, Math.sin(angle));
    x.crossVectors(pole, reach).normalize();
    z.crossVectors(x, y);
    rotation.setFromRotationMatrix(this.basis.extractRotation(this.relative)).invert()
      .multiply(twist.setFromRotationMatrix(this.basis.makeBasis(x, y, z)))
      .multiply(twist.setFromAxisAngle(up, -Math.atan2(tip.x, tip.z)));
    upper.quaternion.slerp(rotation, hold);
    angles.setFromQuaternion(elbow.quaternion, 'XYZ');
    angles.set(MathUtils.lerp(angles.x, bend, hold), MathUtils.lerp(angles.y, roll, hold), 0);
    elbow.quaternion.setFromEuler(angles);
    wrist.quaternion.slerp(twist.identity(), hold);
  }

  heldBall(sample: MotionSample, cradle: Vector3) {
    const { fall, rise } = sample.event!.feed!;
    const gather = sample.event!.contactTime - sample.event!.start - fall - rise;
    return this.wrist.localToWorld(cradle.clone().lerp(palm, smooth(sample.feedTime! / gather, -1, -.28)));
  }
}
