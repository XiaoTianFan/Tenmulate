import * as THREE from 'three';
import { OPPONENT_MOTION, isServeMotion, type MotionSample } from '../session/opponentTimeline';
import { strokePhrases } from './strokePhrases';

const smooth = THREE.MathUtils.smoothstep;
const bell = (t: number, start: number, peak: number, end: number) =>
  smooth(t, start, peak) * (1 - smooth(t, peak, end));

/** A push through zero with continuous speed at impact. The hands can
 * slow down into recovery without easing to a stop on the ball itself. */
function through(t: number, lead: number, span: number, end: number) {
  return (2 * smooth(t, -span, span) - 1) * smooth(t, -lead, -span) * (1 - smooth(t, span, end));
}

type Transfer = Readonly<{ x: number; y: number; z: number }>;

// Radians ahead of the planted stroke. Load, turn and then bleed off
// the lead as the base catches up, first through the strike and then
// through the wrap. A single ease-out reverses the hips between the two.
function hipLead(t: number, forehand: boolean) {
  if (forehand) return .818 * smooth(t, -.178, .034)
    * (1 - .5 * smooth(t, -.035, .151) - .5 * smooth(t, .09, .391));
  return .754 * smooth(t, -.179, .013)
    * (1 - .27 * smooth(t, .003, .127) - .73 * smooth(t, .171, .357));
}

/** For a planted stroke the outside leg still absorbs residual momentum.
 * A running contact already carries this movement on its own clock. */
function braking(sample: MotionSample, t: number) {
  const leg = sample.approach;
  if (sample.movement || !leg || t <= -.17 || t >= .17) return;
  const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
  const distance = Math.hypot(dx, dz);
  const effort = smooth(distance, .4, 3.8) * smooth(distance / Math.max(.01, leg.end - leg.start), .65, 3.6);
  if (!effort) return;
  const load = effort * bell(t, -.17, -.096, 0);
  const carry = (load + .44 * effort * bell(t, 0, .078, .17)) / distance;
  const c = Math.cos(sample.yaw), s = Math.sin(sample.yaw);
  return { x: (dx * c - dz * s) * carry * (sample.hand === 'left' ? -1 : 1),
    z: (dx * s + dz * c) * carry, load };
}

/** Small, situational additions over the independent stroke tracks. All axes
 * are inside the unmirrored model. Right and left use the same swing geometry. */
export class StrokeBody {
  private readonly hips: THREE.Object3D;
  private readonly vertical: THREE.Vector3;
  private readonly spine: THREE.Object3D;
  private readonly chest: THREE.Object3D;
  private readonly arms: { upper: THREE.Object3D; axis: THREE.Vector3; up: THREE.Vector3 }[];

  constructor(model: THREE.Object3D) {
    this.hips = model.getObjectByName('pelvis')!;
    this.vertical = new THREE.Vector3(0, 1, 0).applyQuaternion(this.hips.parent!.quaternion.clone().invert());
    this.spine = model.getObjectByName('spine_01')!;
    this.chest = model.getObjectByName('spine_03')!;
    this.arms = ['r', 'l'].map(side => {
      const upper = model.getObjectByName('upperarm_' + side)!;
      const collar = upper.parent!.quaternion.clone().invert();
      return { upper, axis: new THREE.Vector3(1, 0, 0).applyQuaternion(collar),
        up: new THREE.Vector3(0, 1, 0).applyQuaternion(collar) };
    });
  }

  /** Turn the hips about the base of the spine. Keep that joint fixed in
   * the model frame so the chest, hands and contact point stay on their arcs. */
  private pivot(angle: number) {
    if (!angle) return;
    const { hips, spine } = this;
    const before = hips.quaternion.clone();
    const offset = spine.position.clone().applyQuaternion(before);
    hips.rotateOnWorldAxis(this.vertical, angle);
    hips.position.add(offset.sub(spine.position.clone().applyQuaternion(hips.quaternion)));
    spine.quaternion.premultiply(hips.quaternion.clone().invert().multiply(before));
  }

  /** Steer the pelvis under the independently coiled trunk. Extract the
   * current twist relative to ready, leaving the authored tilt and roll
   * intact. Limit the extra separation on an inside-out approach. */
  steer(sample: MotionSample, ready: THREE.Quaternion) {
    const intent = sample.steps?.hip;
    if (!intent?.weight) return;
    const v = this.vertical;
    const q = this.hips.quaternion.clone().multiply(ready.clone().invert());
    const twist = 2 * Math.atan2(v.x * q.x + v.y * q.y + v.z * q.z, q.w);
    const target = (intent.yaw - sample.yaw) * (sample.hand === 'right' ? 1 : -1);
    const delta = Math.atan2(Math.sin(target - twist), Math.cos(target - twist));
    this.pivot(THREE.MathUtils.clamp(delta * intent.weight, -.78, .78));
  }

  apply(sample: MotionSample): Transfer | undefined {
    const overlay = sample.upperBody;
    const event = sample.event ?? overlay?.event;
    if (!event) return;
    const layer = sample.layers[sample.layers.length - 1];
    const { clip, incomingContact: incoming } = event;
    if (!layer || layer.clip !== clip || !layer.weight) return;
    const meta = OPPONENT_MOTION.clips[clip];
    const t = layer.time - meta.contact;
    if (t > .78) return;

    if (isServeMotion(clip)) {
      if (t > 0) {
        this.spine.rotateX(.126 * bell(t, .016, .243, .494) * layer.weight);
        return;
      }
      if (!event.tossEnabled || t >= -.15) return;
      // The service load begins after the toss has left the fingers. Leave
      // the same elevated strike available for an overhead with no windup.
      const short = clip === 'serve-compact';
      const load = short ? bell(t, -.585, -.302, -.156) : bell(t, -.79, -.345, -.16);
      if (!load) return;
      return { x: -.019 * load, y: -(short ? .048 : .071) * load, z: .021 * load };
    }
    const overhead = clip === 'backhand-overhead', volley = clip.endsWith('volley');
    const slice = clip.endsWith('slice');
    const side = clip.startsWith('forehand') ? 1 : -1;
    const height = event.source.y - (meta.contactLocal[1] * OPPONENT_MOTION.scale + OPPONENT_MOTION.floorOffset);
    const low = smooth(-height, .04, .42);
    const high = smooth(height, 0, .09);
    const open = 1 - smooth(Math.abs(event.stance?.angle ?? 0), .08, 1);
    // Decision time is measured on the incoming ball. Outgoing ball pace
    // never controls the animation clock or the player's movement rate.
    const rush = incoming ? 1 - smooth(event.contactTime - incoming.releaseTime,
      volley ? .36 : .72, volley ? .9 : 1.52) : 0;
    const rising = incoming?.phase === 'rise'
      ? 1 - smooth(event.contactTime - (incoming.bounceTime ?? event.contactTime - .24), .09, .49) : 0;
    const pressed = Math.max(rush, rising);
    const spin = event.spin === 'flat' ? 0 : 1;
    const { weight } = layer;
    const support = overlay?.support ?? weight;
    const wind = bell(t, volley ? -.5 : -.87, volley ? -.19 : -.33, 0) * weight;
    const drive = through(t, volley ? .33 : .325, volley ? .118 : .088, volley ? .355 : .424) * weight;
    const wrap = bell(t, 0, volley ? .122 : .25, volley ? .39 : .72) * weight;
    const room = 1 - .36 * pressed;
    const brake = overhead ? undefined : braking(sample, t);
    let turn: number, bank: number, lift: number;
    if (overhead) {
      turn = -.15 * drive;
      bank = -.12 * drive;
      lift = -.27 * drive;
    } else if (volley) {
      turn = side * (.126 * room * drive + .041 * wind);
      bank = side * (.032 * drive + .044 * wind);
      lift = (.028 * low - .014) * drive + .06 * wrap;
    } else if (slice) {
      turn = side * (.19 * room * drive - .065 * wind);
      bank = side * (.068 * drive + .035 * wind);
      lift = -.024 * drive + .045 * wrap;
    } else {
      // An early counter has less room behind the body. Open the chest
      // a little sooner and shorten the loop, leaving the strike intact.
      const block = pressed * weight * bell(t, -.546, -.204, -.025);
      if (clip === 'forehand') {
        const arm = this.arms[0];
        arm.upper.rotateOnWorldAxis(arm.up, .29 * block);
      }
      const coil = smooth(t, -.9, -.586) * (1 - smooth(t, -.248, -.075)) * weight;
      turn = side * (.108 * drive + (.14 * open + .055) * room * wrap + .205 * coil
        + .072 * pressed * wind + (clip === 'backhand' ? .15 : .068) * block);
      bank = -side * ((.02 + .053 * spin + .03 * low) * drive - .044 * wind);
      const finish = clip === 'backhand' ? .374 + .211 * spin : -.115 + .139 * spin;
      lift = finish * room * wrap
        + (.035 * spin + .055 * low - .04 * high) * drive - .04 * wind;
      // A moving return drives off the outside leg. A long run delays
      // hip separation slightly while the player takes the load.
      const push = incoming || event.recoveryPolicy ? 1 : 1 - smooth(Math.abs(event.stance?.angle ?? 0), .34, .79);
      const lead = hipLead(t, clip === 'forehand') * push * weight - .065 * (brake?.load ?? 0);
      this.pivot(side * (-.14 * wind + lead + .089 * bell(t, 0, .13, .35) * weight) * support);
    }
    if (Math.abs(t) < 1e-6) return;
    this.spine.rotateY(turn * .56);
    this.spine.rotateX((.071 + .06 * low) * wind + .038 * wrap);
    if (brake) {
      this.spine.rotateZ(-.044 * brake.x);
      this.spine.rotateX(.039 * brake.z);
    }
    this.chest.rotateY(turn * .44);
    this.chest.rotateZ(bank);
    // Both shoulder centres lie on the same chest-local line. Rotating
    // about it as a pair lifts the two-handed finish without pulling the
    // guide hand off the handle. Single-handed strokes free the other arm.
    const [racket, guide] = this.arms;
    racket.upper.rotateOnWorldAxis(racket.axis, -lift);
    const grip = strokePhrases[clip]?.grip;
    if (grip) {
      const held = smooth(t, ...grip.take) * (1 - smooth(t, ...grip.release));
      guide.upper.rotateOnWorldAxis(guide.axis, -lift * held);
    }

    if (!support || overhead) return;
    // Transfer from the outside foot to the opposite support. Closed bases
    // step through the shot, open ones push more across the court. The IK
    // pass below keeps the feet on their existing anchors while the hips move.
    const plant = volley ? bell(t, -.424, -.139, 0) : bell(t, -.543, -.193, 0);
    const inStride = sample.event && sample.movement ? bell(t, -.145, 0, .194) : 0;
    const shift = drive * support * room * (1 - .84 * inStride);
    const sink = plant * support * (1 - .57 * low);
    return {
      x: side * (.014 + .046 * open) * shift + .035 * (brake?.x ?? 0),
      y: -(volley ? .046 : .055) * sink - .024 * (brake?.load ?? 0),
      z: ((volley ? .083 : .055) - .02 * open) * shift + .04 * (brake?.z ?? 0),
    };
  }
}
