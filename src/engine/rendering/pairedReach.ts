import { Object3D, Quaternion, Vector3 } from 'three';

/** The wrists stay a fixed distance apart on a two-handed grip. After
 * rotating the handle both shoulder-to-wrist lengths must be preserved.
 * The possible wrist positions form a circle at the intersection of the
 * two reach spheres. Sliding around it doesn't change either elbow bend. */
export class GripArc {
  readonly axis = new Vector3();
  readonly centre = new Vector3();
  readonly radial = new Vector3();
  readonly across = new Vector3();
  set(span: Vector3, r: Vector3, l: Vector3, rotation: Quaternion) {
    // Relative to the hitting shoulder. Translate the other shoulder by
    // the new grip offset to express both constraints on the hitting wrist.
    const delta = this.across.copy(span).add(l).sub(r).applyQuaternion(rotation).negate().add(span);
    const distance = Math.max(1e-8, delta.length());
    this.axis.copy(delta).divideScalar(distance);
    const radius = r.lengthSq();
    const along = (distance * distance + radius - l.lengthSq()) / (2 * distance);
    this.centre.copy(this.axis).multiplyScalar(along);
    this.radial.copy(r).add(l).projectOnPlane(this.axis)
      .setLength(Math.sqrt(Math.max(0, radius - along * along)));
    return this;
  }
  position(angle: number, target: Vector3) {
    return target.copy(this.radial).applyAxisAngle(this.axis, angle).add(this.centre);
  }
}

class ReachingArm {
  private readonly upper: Object3D;
  private readonly elbow: Object3D;
  private readonly wrist: Object3D;
  readonly origin = new Vector3();
  private readonly reach = new Vector3();
  private readonly forearm = new Quaternion();
  private readonly correction = new Quaternion();
  private readonly applied = new Quaternion();
  private readonly point = new Vector3();

  constructor(model: Object3D, side: 'l' | 'r') {
    this.upper = model.getObjectByName('upperarm_' + side)!;
    this.elbow = model.getObjectByName('lowerarm_' + side)!;
    this.wrist = model.getObjectByName('hand_' + side)!;
    const collar = this.upper.parent!;
    this.origin.copy(this.upper.position).applyQuaternion(collar.quaternion).add(collar.position);
  }

  measure() {
    const q = this.forearm.copy(this.upper.parent!.quaternion).multiply(this.upper.quaternion);
    this.reach.copy(this.elbow.position).applyQuaternion(q);
    q.multiply(this.elbow.quaternion);
    return this.reach.add(this.point.copy(this.wrist.position).applyQuaternion(q));
  }

  pivot(target: Vector3, grip: Quaternion) {
    const collar = this.upper.parent!.quaternion;
    const before = this.reach.normalize();
    // First take the arm with the grip. Correct just enough at the
    // shoulder to reach the wrist and cancel that correction at the hand.
    const correction = this.correction.setFromUnitVectors(before.applyQuaternion(grip), this.point.copy(target).normalize());
    const total = this.applied.copy(correction).multiply(grip);
    this.wrist.quaternion.premultiply(correction.copy(total).multiply(this.forearm)
      .invert().multiply(grip).multiply(this.forearm));
    this.upper.quaternion.premultiply(total.multiply(collar).premultiply(correction.copy(collar).invert()));
  }
}

export class PairedReach {
  private readonly arc = new GripArc();
  private readonly right: ReachingArm;
  private readonly left: ReachingArm;
  private readonly span = new Vector3();
  private readonly target = new Vector3();

  constructor(model: Object3D) {
    this.right = new ReachingArm(model, 'r');
    this.left = new ReachingArm(model, 'l');
    this.span.subVectors(this.left.origin, this.right.origin);
  }

  apply(turn: Quaternion, angle: number) {
    const arc = this.arc.set(this.span, this.right.measure(), this.left.measure(), turn);
    arc.position(angle, this.target);
    this.right.pivot(this.target, turn);
    this.left.pivot(this.target.sub(arc.across), turn);
  }
}
