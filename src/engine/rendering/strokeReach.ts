import * as THREE from 'three';
import { contactReach } from '../session/contactHeight';
import { OPPONENT_MOTION, type MotionEvent, type MotionSample } from '../session/opponentTimeline';

const turn = (axis: THREE.Vector3, angle: number) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
const smooth = THREE.MathUtils.smoothstep;
const forward = new THREE.Vector3(1, 0, 0), lateral = new THREE.Vector3(0, 0, 1);
const identity = new THREE.Quaternion();

type Frame = Readonly<{
  face: THREE.Vector3; shoulders: THREE.Vector3; trunk: THREE.Vector3; arm: THREE.Vector3;
  tip: THREE.Vector3; wrist: THREE.Quaternion;
  right: THREE.Quaternion; left: THREE.Quaternion;
}>;

type Fit = Readonly<{
  hinge: THREE.Quaternion; right: THREE.Quaternion; left?: THREE.Quaternion;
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
  return event.clip === 'backhand' ? .184 * lowPickup(event) : 0;
}

function local(turn: THREE.Quaternion, parent: THREE.Quaternion) {
  return parent.clone().invert().multiply(turn).multiply(parent);
}

/** Rotate the whole hitting chain about the actual face normal, so that
 * lowering the strings changes neither the grip nor the launch direction.
 * Share the rotation across two pivots, at the waist and at the shoulder.
 * For a two-handed drive the second pivot MUST be the line joining both
 * shoulder joints. This moves both hands together even between keyframes. */
function fitReach(frame: Frame, event: MotionEvent, swing: number): Fit {
  const { face, shoulders, trunk, arm } = frame;
  const { clip } = event;
  const two = clip === 'backhand', volley = clip.endsWith('volley'), slice = clip.endsWith('slice');
  const side = clip.startsWith('forehand') ? 1 : -1;
  const fold = (volley ? .33 : slice ? .27 : .46) * swing;
  const bank = (volley ? .32 : clip === 'forehand-slice' ? .81 : .58) + Math.max(0, swing - .32);
  // At knee height, dropping the whole slicing arm would sweep the
  // handle through the outside leg. Tip the head under the hand about
  // the face normal, then solve with the new wrist-to-strings vector.
  const pickup = slice ? lowPickup(event) : 0;
  const hinge = turn(forward, fold + .172 * pickup).multiply(turn(lateral, side * swing * bank));
  const wrist = pickup ? turn(face, .55 * pickup) : undefined;
  const reach = wrist ? frame.tip.clone().applyQuaternion(wrist).sub(frame.tip).add(arm) : arm;
  const total = new THREE.Quaternion(), shift = new THREE.Vector3(), shoulder = new THREE.Vector3();
  const lift = new THREE.Quaternion();
  // Solve once per immutable stroke. The contact travels monotonically
  // down this arc, including on the shortest rising half-volleys.
  let low = 0, high = 1.32;
  for (let i = 0; i < 16; i++) {
    const angle = (low + high) * .5;
    total.setFromAxisAngle(face, angle);
    if (two) hinge.copy(total).multiply(lift.setFromAxisAngle(shoulders, -.26 * angle));
    shift.copy(trunk).sub(shoulder.copy(trunk).applyQuaternion(hinge))
      .add(arm).sub(shoulder.copy(reach).applyQuaternion(total));
    if (shift.y < swing) low = angle;
    else high = angle;
  }
  lift.copy(hinge).invert().multiply(total);
  return { hinge, shift: shift.setY(0), right: local(lift, frame.right),
    left: two ? local(lift, frame.left) : undefined, wrist: wrist && local(wrist, frame.wrist) };
}

export class StrokeReach {
  private readonly frames = new Map<string, Frame>();
  private readonly fitted = new WeakMap<MotionEvent, Fit>();
  private readonly hand: THREE.Object3D;
  private readonly hips: THREE.Object3D;
  private readonly spine: THREE.Object3D;
  private readonly right: THREE.Object3D;
  private readonly left: THREE.Object3D;
  private readonly root: THREE.Quaternion;
  private readonly parent = new THREE.Quaternion();
  private readonly rotation = new THREE.Quaternion();
  private readonly shift = new THREE.Vector3();

  constructor(model: THREE.Object3D) {
    this.hand = model.getObjectByName('hand_r')!;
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
      shoulders: position(this.left).sub(pivot).normalize(),
      trunk: pivot.clone().sub(position(this.spine)),
      arm: contact.clone().sub(pivot),
      tip: contact.sub(position(this.hand)), wrist: orientation(this.hand.parent!),
      right: orientation(this.right.parent!), left: orientation(this.left.parent!),
    });
  }

  apply(sample: MotionSample) {
    const event = sample.event ?? sample.upperBody?.event;
    if (!event?.stance) return;
    const layer = sample.layers[sample.layers.length - 1];
    if (!layer || layer.clip !== event.clip || !layer.weight) return;
    const t = layer.time - OPPONENT_MOTION.clips[event.clip].contact;
    if (t < -.59 || t > .39) return;
    let fit = this.fitted.get(event);
    if (!fit) {
      const frame = this.frames.get(event.clip);
      const { swing } = contactReach(event.clip, event.source.y);
      if (!frame || !swing) return;
      fit = fitReach(frame, event, swing);
      this.fitted.set(event, fit);
    }
    const bend = smooth(t, -.59, -.04) * (1 - smooth(t, .013, .39)) * layer.weight;
    const drop = smooth(t, -.36, -.012) * (1 - smooth(t, .012, .28)) * layer.weight;
    // Reuse scratch objects on the render path. Only the pelvis
    // frame changes as the player turns into a moving contact.
    const parent = this.parent.copy(this.root).multiply(this.hips.quaternion);
    const q = this.rotation.slerpQuaternions(identity, fit.hinge, bend);
    this.spine.quaternion.premultiply(q.multiply(parent).premultiply(parent.invert()));
    this.right.quaternion.premultiply(q.slerpQuaternions(identity, fit.right, drop));
    if (fit.wrist) this.hand.quaternion.premultiply(q.slerpQuaternions(identity, fit.wrist, drop));
    if (fit.left) this.left.quaternion.premultiply(q.slerpQuaternions(identity, fit.left, drop));
    return this.shift.copy(fit.shift).multiplyScalar(bend * (sample.upperBody?.support ?? 1));
  }
}
