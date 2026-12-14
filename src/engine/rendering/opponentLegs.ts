import * as THREE from 'three';

type Side = 'l' | 'r';
type Plant = Readonly<{ point: THREE.Vector3; rotation?: THREE.Quaternion; softness?: number; open?: number }>;
type Leg = Readonly<{
  thigh: THREE.Object3D; shin: THREE.Object3D; foot: THREE.Object3D;
  ankleRest: THREE.Quaternion; inverseFoot: THREE.Quaternion;
}>;

// Both chains must remain available for the clearance pass. Keep the
// working space with its rig, and overwrite every value for each new pose.
class Solution {
  readonly hip = new THREE.Vector3();
  readonly ankle = new THREE.Vector3();
  readonly axis = new THREE.Vector3();
  readonly joint = new THREE.Vector3();
  readonly bend = new THREE.Vector3();
  readonly footRotation = new THREE.Quaternion();
  radius = 0;

  constructor(readonly leg: Leg) {}
}

const up = new THREE.Vector3(0, 1, 0);
const forward = new THREE.Vector3(0, 0, 1);
const ankleTwist = THREE.MathUtils.degToRad(25);
const ankleSwing = Math.PI / 3;
const clamp = THREE.MathUtils.clamp;
const identity = new THREE.Quaternion();

function turnKnee(s: Solution, angle: number, limit = .78) {
  s.joint.addScaledVector(s.bend, -s.radius);
  s.bend.applyAxisAngle(s.axis, limit * Math.tanh(angle / limit));
  s.joint.addScaledVector(s.bend, s.radius);
}

/** Two knees can have enough clearance while one thigh still folds
 * across the other hip. Limit each leg's inward excursion while stepping.
 * Rotate around the hip-ankle line, preserving both segments and the shoe. */
function tangent(s: Solution, across: THREE.Vector3, temp: THREE.Vector3) {
  return temp.crossVectors(s.axis, s.bend).dot(across) * s.radius;
}

function guideThigh(s: Solution, across: THREE.Vector3, weight: number, temp: THREE.Vector3) {
  const inward = s.hip.dot(across) - s.joint.dot(across);
  if (inward <= .045) return;
  const slope = tangent(s, across, temp);
  // As the leg straightens its bend circle shrinks. Avoid trying to
  // recover the same lateral clearance with a rapid twist at the hip.
  const flex = THREE.MathUtils.smoothstep(s.radius, .047, .23);
  const excess = (inward - .045) * THREE.MathUtils.smoothstep(inward, .045, .19);
  const rotation = flex * weight * excess * slope / (.0049 + slope * slope);
  turnKnee(s, rotation, .32);
}

/** Keep a flexed knee tracking the toe through a change of direction.
 * The reference bend lies in the plane of the shoe and the leg axis.
 * Limit only the excess so the leg can still open out from the hip. */
function trackToe(s: Solution, weight: number, toe: THREE.Vector3, normal: THREE.Vector3) {
  // Local +Y points down the shoe. Remove heel lift, then project
  // onto the bend circle so a correction can only swivel the thigh.
  toe.copy(up).applyQuaternion(s.footRotation).setY(0);
  toe.addScaledVector(s.axis, -toe.dot(s.axis)).normalize();
  const cosine = s.bend.dot(toe);
  if (cosine > Math.cos(.18)) return;
  const angle = Math.atan2(normal.crossVectors(s.bend, toe).dot(s.axis), cosine);
  const excess = Math.abs(angle) - .18;
  turnKnee(s, THREE.MathUtils.smoothstep(weight, 0, .5) * Math.sign(angle) * (excess - .18 * Math.tanh(excess / .18)));
}

/** Both knees travel on circles about their fixed hip-to-ankle axes. If
 * those circles put the legs through each other during a crossover, turn
 * the bend planes outward, leaving both shoe positions and lengths intact. */
function separateKnees(left: Solution, right: Solution, weight: number, across: THREE.Vector3, temp: THREE.Vector3) {
  const delta = temp.subVectors(left.joint, right.joint);
  const gap = delta.dot(across);
  if (gap >= .165) return;
  const depth = delta.addScaledVector(across, -gap).length();
  const need = (.165 - gap) * weight * (1 - THREE.MathUtils.smoothstep(depth, .08, .41));
  if (need <= 0) return;
  const l = tangent(left, across, temp), r = tangent(right, across, temp);
  const scale = need / Math.max(.012, l * l + r * r);
  turnKnee(left, l * scale);
  turnKnee(right, -r * scale);
}

/** Solve in the unmirrored model frame. Bone references and bind rotations
 * are fixed for the asset's lifetime. No pose depends on a previous frame. */
export class OpponentLegs {
  private readonly legs: Record<Side, Solution>;
  private readonly inverseHip: THREE.Quaternion;
  private readonly inverse = new THREE.Matrix4();
  private readonly pelvis: THREE.Object3D;
  private readonly parent = new THREE.Quaternion();
  private readonly hipForward = new THREE.Vector3();
  private readonly frame = new THREE.Matrix4();
  private readonly across = new THREE.Vector3();
  private readonly temp = new THREE.Vector3();
  private readonly upper = new THREE.Vector3();
  private readonly lower = new THREE.Vector3();
  private readonly hinge = new THREE.Vector3();
  private readonly thigh = new THREE.Quaternion();
  private readonly shin = new THREE.Quaternion();
  private readonly change = new THREE.Quaternion();
  private readonly twist = new THREE.Quaternion();

  constructor(private readonly model: THREE.Object3D, bind: ReadonlyMap<string, THREE.Quaternion>) {
    this.pelvis = model.getObjectByName('pelvis')!;
    this.inverseHip = bind.get('pelvis')!.clone().invert();
    const leg = (side: Side) => {
      const thigh = model.getObjectByName('thigh_' + side)!;
      const shin = model.getObjectByName('calf_' + side)!;
      const foot = model.getObjectByName('foot_' + side)!;
      const ankleRest = bind.get(shin.name)!.clone().invert().multiply(bind.get(foot.name)!);
      return new Solution({ thigh, shin, foot, ankleRest, inverseFoot: bind.get(foot.name)!.clone().invert() });
    };
    this.legs = { l: leg('l'), r: leg('r') };
  }

  private rotation(bone: THREE.Object3D, result: THREE.Quaternion) {
    this.frame.multiplyMatrices(this.inverse, bone.matrixWorld).decompose(this.temp, result, this.upper);
  }

  private prepare() {
    this.inverse.copy(this.model.matrixWorld).invert();
    this.rotation(this.pelvis, this.parent);
    this.hipForward.copy(forward).applyQuaternion(this.inverseHip).applyQuaternion(this.parent);
  }

  private solve(s: Solution, target: Plant, preserveBend: boolean, support: number) {
    const { leg, hip, joint, ankle, bend, axis, footRotation } = s;
    hip.setFromMatrixPosition(leg.thigh.matrixWorld).applyMatrix4(this.inverse);
    joint.setFromMatrixPosition(leg.shin.matrixWorld).applyMatrix4(this.inverse);
    ankle.setFromMatrixPosition(leg.foot.matrixWorld).applyMatrix4(this.inverse);
    const l1 = hip.distanceTo(joint), l2 = joint.distanceTo(ankle);
    axis.copy(target.point).applyMatrix4(this.inverse).sub(hip);
    // Airborne targets may yield a little at full extension. Soften the
    // distance limit to avoid the square-root velocity spike of a locked
    // knee. A planted foot always uses the exact, rigid solution.
    const max = l1 + l2 - .001, zone = target.softness ?? 0;
    const d = axis.length();
    const length = zone > 0 && d > max - zone ? max - zone * Math.exp((max - zone - d) / zone)
      : clamp(d, Math.abs(l1 - l2) + .001, max);
    axis.normalize();
    if (target.rotation) footRotation.copy(target.rotation);
    else this.rotation(leg.foot, footRotation);
    if (preserveBend) bend.subVectors(joint, hip);
    else bend.copy(this.hipForward);
    if (preserveBend && support < 1) {
      // Move the original knee plane with the leg. Projecting the old
      // knee directly onto a new axis can reverse the flexion midway
      // through an extended service landing as the ankle goes past it.
      const source = this.temp.subVectors(ankle, hip).normalize();
      bend.addScaledVector(source, -bend.dot(source));
      bend.applyQuaternion(this.change.setFromUnitVectors(source, axis));
    }
    bend.addScaledVector(axis, -bend.dot(axis)).normalize();
    if (support > 0) {
      // A consistent knee guide through lift and landing. Using a blended
      // gait knee alone can reverse the hinge as it passes behind the axis.
      const pole = this.temp.copy(forward).applyQuaternion(leg.inverseFoot).applyQuaternion(footRotation)
        .lerp(this.hipForward, .25);
      if (target.open) pole.applyAxisAngle(up, .155 * target.open);
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      bend.lerp(pole, support).normalize();
    }
    const along = (l1 * l1 - l2 * l2 + length * length) / (2 * length);
    s.radius = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    ankle.copy(hip).addScaledVector(axis, length);
    joint.copy(hip).addScaledVector(axis, along).addScaledVector(bend, s.radius);
    return s;
  }

  private apply({ leg, hip, joint, ankle, footRotation }: Solution) {
    const { upper, lower, hinge, thigh, shin, frame, temp } = this;
    upper.subVectors(joint, hip).normalize();
    lower.subVectors(ankle, joint).normalize();
    hinge.crossVectors(upper, lower).normalize();
    thigh.setFromRotationMatrix(frame.makeBasis(hinge, upper, temp.crossVectors(hinge, upper)));
    shin.setFromRotationMatrix(frame.makeBasis(hinge, lower, temp.crossVectors(hinge, lower)));
    // Parent frames are already known. Avoid updating the whole skinned mesh
    // once for each joint in both chains on every rendered frame.
    leg.thigh.quaternion.copy(this.parent).invert().multiply(thigh);
    leg.shin.quaternion.copy(thigh).invert().multiply(shin);
    const change = this.change.copy(leg.ankleRest).invert().multiply(shin.invert()).multiply(footRotation);
    if (change.w < 0) change.set(-change.x, -change.y, -change.z, -change.w);
    const twist = this.twist.set(0, change.y, 0, change.w).normalize();
    const angle = clamp(2 * Math.atan2(twist.y, twist.w), -ankleTwist, ankleTwist);
    const swing = change.multiply(twist.invert());
    const swingAngle = 2 * Math.acos(clamp(swing.w, -1, 1));
    if (swingAngle > ankleSwing) swing.slerp(identity, 1 - ankleSwing / swingAngle);
    leg.foot.quaternion.copy(leg.ankleRest).multiply(swing).multiply(twist.setFromAxisAngle(up, angle));
    leg.thigh.updateMatrixWorld(true);
  }

  plant(left: Plant, right: Plant, preserveBend: boolean, weight = 0, stride = 0) {
    this.prepare();
    const a = this.solve(this.legs.l, left, preserveBend, weight);
    const b = this.solve(this.legs.r, right, preserveBend, weight);
    if (weight > 0) {
      const across = this.across.subVectors(a.hip, b.hip).normalize();
      if (stride > 0) {
        guideThigh(a, across, weight * stride, this.temp);
        guideThigh(b, this.upper.copy(across).negate(), weight * stride, this.temp);
      }
      trackToe(a, weight, this.temp, this.upper);
      trackToe(b, weight, this.temp, this.upper);
      separateKnees(a, b, weight, across, this.temp);
      // The linearized correction undershoots on tight diagonal crossings.
      const gap = a.joint.distanceTo(b.joint);
      if (gap < .225) separateKnees(a, b, weight * (1 - THREE.MathUtils.smoothstep(gap, .04, .225)), across, this.temp);
    }
    this.apply(a);
    this.apply(b);
  }
}
