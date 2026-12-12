import * as THREE from 'three';

type Side = 'l' | 'r';
type Plant = Readonly<{ point: THREE.Vector3; rotation?: THREE.Quaternion; softness?: number }>;
type Leg = Readonly<{
  thigh: THREE.Object3D; shin: THREE.Object3D; foot: THREE.Object3D;
  ankleRest: THREE.Quaternion; inverseFoot: THREE.Quaternion;
}>;
type Solution = Readonly<{
  leg: Leg; hip: THREE.Vector3; ankle: THREE.Vector3; axis: THREE.Vector3;
  joint: THREE.Vector3; radius: number; bend: THREE.Vector3; footRotation: THREE.Quaternion;
}>;

const up = new THREE.Vector3(0, 1, 0);
const forward = new THREE.Vector3(0, 0, 1);
const ankleTwist = THREE.MathUtils.degToRad(25);
const ankleSwing = Math.PI / 3;
const clamp = THREE.MathUtils.clamp;

function hingeFrame(hinge: THREE.Vector3, direction: THREE.Vector3) {
  const frame = new THREE.Matrix4().makeBasis(hinge, direction, new THREE.Vector3().crossVectors(hinge, direction));
  return new THREE.Quaternion().setFromRotationMatrix(frame);
}

/** Both knees travel on circles about their fixed hip-to-ankle axes. If
 * those circles put the legs through each other during a crossover, turn
 * the bend planes outward, leaving both shoe positions and lengths intact. */
function separateKnees(left: Solution, right: Solution, weight: number) {
  const across = left.hip.clone().sub(right.hip).normalize();
  const delta = left.joint.clone().sub(right.joint);
  const gap = delta.dot(across);
  if (gap >= .165) return;
  const depth = delta.addScaledVector(across, -gap).length();
  const need = (.165 - gap) * weight * (1 - THREE.MathUtils.smoothstep(depth, .08, .41));
  if (need <= 0) return;
  const tangent = (s: Solution) => new THREE.Vector3().crossVectors(s.axis, s.bend).dot(across) * s.radius;
  const l = tangent(left), r = tangent(right);
  const scale = need / Math.max(.012, l * l + r * r);
  const adjust = (s: Solution, angle: number) => {
    s.joint.addScaledVector(s.bend, -s.radius);
    s.bend.applyAxisAngle(s.axis, .78 * Math.tanh(angle / .78));
    s.joint.addScaledVector(s.bend, s.radius);
  };
  adjust(left, l * scale);
  adjust(right, -r * scale);
}

/** Solve in the unmirrored model frame. Bone references and bind rotations
 * are fixed for the asset's lifetime. No pose depends on a previous frame. */
export class OpponentLegs {
  private readonly legs: Record<Side, Leg>;
  private readonly inverseHip: THREE.Quaternion;
  private readonly inverse = new THREE.Matrix4();
  private readonly pelvis: THREE.Object3D;
  private readonly parent = new THREE.Quaternion();
  private readonly hipForward = new THREE.Vector3();

  constructor(private readonly model: THREE.Object3D, bind: ReadonlyMap<string, THREE.Quaternion>) {
    this.pelvis = model.getObjectByName('pelvis')!;
    this.inverseHip = bind.get('pelvis')!.clone().invert();
    const leg = (side: Side) => {
      const thigh = model.getObjectByName('thigh_' + side)!;
      const shin = model.getObjectByName('calf_' + side)!;
      const foot = model.getObjectByName('foot_' + side)!;
      const ankleRest = bind.get(shin.name)!.clone().invert().multiply(bind.get(foot.name)!);
      return { thigh, shin, foot, ankleRest, inverseFoot: bind.get(foot.name)!.clone().invert() };
    };
    this.legs = { l: leg('l'), r: leg('r') };
  }

  private rotation(bone: THREE.Object3D) {
    const result = new THREE.Quaternion();
    new THREE.Matrix4().multiplyMatrices(this.inverse, bone.matrixWorld)
      .decompose(new THREE.Vector3(), result, new THREE.Vector3());
    return result;
  }

  private prepare() {
    this.inverse.copy(this.model.matrixWorld).invert();
    this.parent.copy(this.rotation(this.pelvis));
    this.hipForward.copy(forward).applyQuaternion(this.inverseHip).applyQuaternion(this.parent);
  }

  private solve(leg: Leg, target: Plant, preserveBend: boolean, support: number): Solution {
    const point = (bone: THREE.Object3D) =>
      new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld).applyMatrix4(this.inverse);
    const hip = point(leg.thigh), knee = point(leg.shin), foot = point(leg.foot);
    const l1 = hip.distanceTo(knee), l2 = knee.distanceTo(foot);
    const axis = target.point.clone().applyMatrix4(this.inverse).sub(hip);
    // Airborne targets may yield a little at full extension. Soften the
    // distance limit to avoid the square-root velocity spike of a locked
    // knee. A planted foot always uses the exact, rigid solution.
    const max = l1 + l2 - .001, zone = target.softness ?? 0;
    const d = axis.length();
    const length = zone > 0 && d > max - zone ? max - zone * Math.exp((max - zone - d) / zone)
      : clamp(d, Math.abs(l1 - l2) + .001, max);
    axis.normalize();
    const ankle = hip.clone().addScaledVector(axis, length);
    const footRotation = target.rotation ?? this.rotation(leg.foot);
    const bend = preserveBend ? knee.sub(hip) : this.hipForward.clone();
    if (preserveBend && support < 1) {
      // Move the original knee plane with the leg. Projecting the old
      // knee directly onto a new axis can reverse the flexion midway
      // through an extended service landing as the ankle goes past it.
      const source = foot.sub(hip).normalize();
      bend.addScaledVector(source, -bend.dot(source));
      bend.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(source, axis));
    }
    bend.addScaledVector(axis, -bend.dot(axis)).normalize();
    if (support > 0) {
      // A consistent knee guide through lift and landing. Using a blended
      // gait knee alone can reverse the hinge as it passes behind the axis.
      const pole = forward.clone().applyQuaternion(leg.inverseFoot).applyQuaternion(footRotation)
        .lerp(this.hipForward, .38);
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      bend.lerp(pole, support).normalize();
    }
    const along = (l1 * l1 - l2 * l2 + length * length) / (2 * length);
    const radius = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const joint = hip.clone().addScaledVector(axis, along).addScaledVector(bend, radius);
    return { leg, hip, ankle, axis, joint, radius, bend, footRotation };
  }

  private apply({ leg, hip, joint, ankle, footRotation }: Solution) {
    const upper = joint.clone().sub(hip).normalize(), lower = ankle.clone().sub(joint).normalize();
    const hinge = new THREE.Vector3().crossVectors(upper, lower).normalize();
    const thigh = hingeFrame(hinge, upper), shin = hingeFrame(hinge, lower);
    // Parent frames are already known. Avoid updating the whole skinned mesh
    // once for each joint in both chains on every rendered frame.
    leg.thigh.quaternion.copy(this.parent).invert().multiply(thigh);
    leg.shin.quaternion.copy(thigh).invert().multiply(shin);
    const change = leg.ankleRest.clone().invert().multiply(shin.invert()).multiply(footRotation);
    if (change.w < 0) change.set(-change.x, -change.y, -change.z, -change.w);
    const twist = new THREE.Quaternion(0, change.y, 0, change.w).normalize();
    const angle = clamp(2 * Math.atan2(twist.y, twist.w), -ankleTwist, ankleTwist);
    const swing = change.multiply(twist.invert());
    const swingAngle = 2 * Math.acos(clamp(swing.w, -1, 1));
    if (swingAngle > ankleSwing) swing.slerp(new THREE.Quaternion(), 1 - ankleSwing / swingAngle);
    leg.foot.quaternion.copy(leg.ankleRest).multiply(swing).multiply(twist.setFromAxisAngle(up, angle));
    leg.thigh.updateMatrixWorld(true);
  }

  plant(left: Plant, right: Plant, preserveBend: boolean, weight = 0) {
    this.prepare();
    const a = this.solve(this.legs.l, left, preserveBend, weight);
    const b = this.solve(this.legs.r, right, preserveBend, weight);
    if (weight > 0) {
      separateKnees(a, b, weight);
      // The linearized correction undershoots on tight diagonal crossings.
      const gap = a.joint.distanceTo(b.joint);
      if (gap < .225) separateKnees(a, b, weight * (1 - THREE.MathUtils.smoothstep(gap, .04, .225)));
    }
    this.apply(a);
    this.apply(b);
  }
}
