import * as THREE from 'three';
import { backhandStep, contactReach } from '../session/contactHeight';
import { GripArc, PairedReach } from './pairedReach';
import { OPPONENT_MOTION, type MotionEvent, type MotionSample } from '../session/opponentTimeline';

const turn = (axis: THREE.Vector3, angle: number) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
const smooth = THREE.MathUtils.smoothstep;
const forward = new THREE.Vector3(1, 0, 0), lateral = new THREE.Vector3(0, 0, 1);
const vertical = new THREE.Vector3(0, 1, 0);
const identity = new THREE.Quaternion();

type Frame = Readonly<{
  face: THREE.Vector3; trunk: THREE.Vector3; arm: THREE.Vector3;
  span: THREE.Vector3; guide: THREE.Vector3; chest: THREE.Quaternion;
  tip: THREE.Vector3; wrist: THREE.Quaternion;
  right: THREE.Quaternion;
}>;

type Fit = Readonly<{
  hinge: THREE.Quaternion; lift: THREE.Quaternion; arc?: number;
  wrist?: THREE.Quaternion; shift: THREE.Vector3;
}>;

/** A slice carries the hitting hand lower than a two-handed drive.
 * Start making room for its handle at a higher ball. */
export function lowPickup(event: MotionEvent) {
  if (event.clip.endsWith('slice')) return 1 - smooth(event.source.y, .30, .69);
  if (event.clip === 'backhand') return 1 - smooth(event.source.y, .27, .52);
  return 0;
}

/** Depth left for the two-handed grip on a low pickup, in metres. */
export function backhandSpace(event: MotionEvent) {
  return event.clip === 'backhand' ? .14 * lowPickup(event) : 0;
}

function local(turn: THREE.Quaternion, parent: THREE.Quaternion) {
  return parent.clone().invert().multiply(turn).multiply(parent);
}

/** The torso inclines toward the court while the handle can pitch
 * independently. Solve the remaining drop on the two-wrist circle at
 * impact, then use the same arc in the moving chest frame. */
function fitBackhand(frame: Frame, height: number, swing: number): Fit {
  const { trunk, arm, tip, face, span, guide, chest } = frame;
  const depth = swing * swing;
  const hinge = turn(forward, .4 * swing)
    .multiply(turn(lateral, -.2 * (swing + depth)))
    .multiply(turn(vertical, -.35 * depth));
  const pitch = 1.15 * swing + .23 * depth + 1.58 * Math.max(0, swing - .32) ** 2;
  const strings = turn(face, pitch);
  const lift = hinge.clone().invert().multiply(strings);
  const circle = new GripArc().set(span, arm.clone().sub(tip), guide, lift);
  const shift = trunk.clone().add(arm).sub(tip.clone().applyQuaternion(strings))
    .sub(trunk.clone().add(circle.centre).applyQuaternion(hinge));
  // Height on a tilted circle is a cos(t) + b sin(t). Use the branch
  // nearest the starting grip, before the arms pass under the shoulders.
  const a = circle.radial.clone().applyQuaternion(hinge).y;
  const b = circle.axis.clone().cross(circle.radial).applyQuaternion(hinge).y;
  const arc = Math.atan2(b, a) + Math.acos(THREE.MathUtils.clamp((shift.y - swing) / Math.hypot(a, b), -1, 1));
  shift.sub(circle.radial.applyAxisAngle(circle.axis, arc).applyQuaternion(hinge));
  const step = backhandStep(height);
  shift.x -= step.x;
  shift.z -= step.z;
  return { hinge, shift: shift.setY(0), lift: local(lift, chest), arc };
}

/** Rotate the strings around the face normal so changing the height
 * preserves the launch direction. Free the guide arm on one-hand shots. */
function fitReach(frame: Frame, event: MotionEvent, swing: number): Fit {
  const { face, trunk, arm } = frame;
  const { clip } = event;
  if (clip === 'backhand') return fitBackhand(frame, event.source.y, swing);
  const volley = clip.endsWith('volley'), slice = clip.endsWith('slice');
  const side = clip.startsWith('forehand') ? 1 : -1;
  const fold = (volley ? .33 : slice ? side > 0 ? .16 : .22 : .38) * swing;
  const bank = volley ? .32 + Math.max(0, swing - .32) : slice ? side > 0 ? .734 : .35 : .52;
  // At knee height, dropping the whole slicing arm would sweep the
  // handle through the outside leg. Tip the head under the hand about
  // the face normal, then solve with the new wrist-to-strings vector.
  const pickup = slice ? lowPickup(event) : 0;
  const hinge = turn(forward, fold + .035 * pickup).multiply(turn(lateral, side * swing * bank));
  const wrist = pickup ? turn(face, (side > 0 ? .72 : .76) * pickup) : undefined;
  const reach = wrist ? frame.tip.clone().applyQuaternion(wrist).sub(frame.tip).add(arm) : arm;
  const total = new THREE.Quaternion(), shift = new THREE.Vector3(), shoulder = new THREE.Vector3();
  const lift = new THREE.Quaternion();
  // Solve once per immutable stroke. The contact travels monotonically
  // down this arc, including on the shortest rising half-volleys.
  let low = 0, high = 1.32;
  for (let i = 0; i < 16; i++) {
    const angle = (low + high) * .5;
    total.setFromAxisAngle(face, angle);
    shift.copy(trunk).sub(shoulder.copy(trunk).applyQuaternion(hinge))
      .add(arm).sub(shoulder.copy(reach).applyQuaternion(total));
    if (shift.y < swing) low = angle;
    else high = angle;
  }
  lift.copy(hinge).invert().multiply(total);
  return { hinge, shift: shift.setY(0), lift: local(lift, frame.right), wrist: wrist && local(wrist, frame.wrist) };
}

export class StrokeReach {
  private readonly frames = new Map<string, Frame>();
  private readonly fitted = new WeakMap<MotionEvent, Fit>();
  private readonly hand: THREE.Object3D;
  private readonly hips: THREE.Object3D;
  private readonly spine: THREE.Object3D;
  private readonly right: THREE.Object3D;
  private readonly left: THREE.Object3D;
  private readonly guide: THREE.Object3D;
  private readonly pair: PairedReach;
  private readonly follow = new THREE.Quaternion();
  private readonly root: THREE.Quaternion;
  private readonly parent = new THREE.Quaternion();
  private readonly rotation = new THREE.Quaternion();
  private readonly shift = new THREE.Vector3();

  constructor(model: THREE.Object3D) {
    this.hand = model.getObjectByName('hand_r')!;
    this.guide = model.getObjectByName('hand_l')!;
    this.pair = new PairedReach(model);
    this.hips = model.getObjectByName('pelvis')!;
    this.spine = model.getObjectByName('spine_01')!;
    this.right = model.getObjectByName('upperarm_r')!;
    this.left = model.getObjectByName('upperarm_l')!;
    this.root = this.hips.parent!.quaternion.clone();
  }

  /** Called with the unmirrored model on its exact calibrated contact. */
  capture(name: string, group: THREE.Object3D, racket: THREE.Object3D) {
    const position = (bone: THREE.Object3D) => group.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
    const orientation = (bone: THREE.Object3D) => group.getWorldQuaternion(new THREE.Quaternion())
      .invert().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    const pivot = position(this.right), contact = position(racket.getObjectByName('RacketContact')!);
    this.frames.set(name, {
      face: new THREE.Vector3(0, 0, 1).applyQuaternion(orientation(racket)),
      span: position(this.left).sub(pivot),
      guide: position(this.guide).sub(position(this.left)),
      chest: orientation(this.left.parent!.parent!),
      trunk: pivot.clone().sub(position(this.spine)),
      arm: contact.clone().sub(pivot),
      tip: contact.sub(position(this.hand)), wrist: orientation(this.hand.parent!),
      right: orientation(this.right.parent!),
    });
  }

  apply(sample: MotionSample) {
    if (sample.gripChange) {
      // Centre the ready grip before reflecting the rig. The calibrated
      // yaw and wrist arc put the shaft on the body's midplane.
      const weight = sample.gripChange * (1 - (sample.upperBody?.weight ?? 0));
      if (weight) this.pair.apply(this.rotation.setFromAxisAngle(vertical, -.216 * weight), -.044 * weight);
    }
    const event = sample.event ?? sample.upperBody?.event;
    if (!event?.stance) return;
    const layer = sample.layers[sample.layers.length - 1];
    if (!layer || layer.clip !== event.clip || !layer.weight) return;
    const t = layer.time - OPPONENT_MOTION.clips[event.clip].contact;
    if (t < -.52 || t > .65) return;
    let fit = this.fitted.get(event);
    if (!fit) {
      const frame = this.frames.get(event.clip);
      const { swing } = contactReach(event.clip, event.source.y);
      if (!frame || !swing) return;
      fit = fitReach(frame, event, swing);
      this.fitted.set(event, fit);
    }
    // Load with the last foot, sustain the lean through extension and
    // then unwind through recovery. The hands have a shorter clock.
    const bend = smooth(t, -.52, -.018) * (1 - smooth(t, .092, .65)) * layer.weight;
    const lower = smooth(t, -.36, -.012);
    const release = 1 - smooth(t, .012, .31);
    const parent = this.parent.copy(this.root).multiply(this.hips.quaternion);
    const q = this.rotation.slerpQuaternions(identity, fit.hinge, bend);
    if (fit.arc !== undefined) {
      // Turn under the ball before lifting the head and shoulders.
      const hold = (1 - smooth(event.source.y, .63, 1.05)) * (1 - smooth(t, .32, .62)) * layer.weight;
      q.premultiply(this.follow.setFromAxisAngle(lateral, -.101 * hold * smooth(t, .03, .34)));
      q.premultiply(this.follow.setFromAxisAngle(forward, .035 * hold * smooth(t, .018, .25)));
    }
    this.spine.quaternion.premultiply(q.multiply(parent).premultiply(parent.invert()));
    if (fit.arc !== undefined) {
      // Let the paired grip clear the outside knee before the drop.
      const drop = (.2 * lower + .8 * smooth(t, -.119, -.002)) * release * layer.weight;
      if (drop) this.pair.apply(q.slerpQuaternions(identity, fit.lift, drop), fit.arc * drop);
    } else {
      const drop = lower * release * layer.weight;
      this.right.quaternion.premultiply(q.slerpQuaternions(identity, fit.lift, drop));
      if (fit.wrist) this.hand.quaternion.premultiply(q.slerpQuaternions(identity, fit.wrist, drop));
    }
    return this.shift.copy(fit.shift).multiplyScalar(bend * (sample.upperBody?.support ?? 1));
  }
}
