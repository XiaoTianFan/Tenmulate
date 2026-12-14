import * as THREE from 'three';
import { OPPONENT_MOTION, isServeMotion, type MotionSample } from '../session/opponentTimeline';
import { netHeading } from '../session/arrivalStance';
import { backhandSpace, lowPickup } from './strokeReach';
import { strokePhrases } from './strokePhrases';
import { contactReach } from '../session/contactHeight';

const smooth = THREE.MathUtils.smoothstep;
const shortest = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
const bell = (t: number, start: number, peak: number, end: number) =>
  smooth(t, start, peak) * (1 - smooth(t, peak, end));

/** A push through zero with continuous speed at impact. The hands can
 * slow down into recovery without easing to a stop on the ball itself. */
function through(t: number, lead: number, span: number, end: number) {
  return (2 * smooth(t, -span, span) - 1) * smooth(t, -lead, -span) * (1 - smooth(t, span, end));
}

// Positive part with a smooth knee either side of the threshold.
function excessTurn(value: number, width: number) {
  const taper = Math.max(0, width - Math.abs(value));
  return Math.max(0, value) + taper * taper / (4 * width);
}

type StepTargets = Readonly<Record<'left' | 'right', { point: THREE.Vector3 }>>;

/** A fast unit turn can lead the plant, especially with independent
 * movement and swing clocks. Limit how far the hips turn past the line
 * between the shoes while either foot is landing or pushing off. */
function plantLag(steps: NonNullable<MotionSample['steps']>, shoes: StepTargets, heading: number, mirror: number) {
  const arriving = steps.arrival?.stance ? Math.max(steps.left.landing, steps.right.landing) : 0;
  const leaving = steps.departure?.stance ? Math.max(steps.left.takeoff, steps.right.takeoff) : 0;
  if (!arriving && !leaving) return 0;
  const x = mirror * (shoes.right.point.x - shoes.left.point.x);
  const z = shoes.right.point.z - shoes.left.point.z;
  const lead = shortest(heading - Math.atan2(z, x));
  // Give the back foot a little more freedom as it comes through.
  const excess = excessTurn(Math.abs(lead) - (leaving > arriving ? 1.245 : 1.183), .2);
  // Only delay the pivot. Following a passing shoe beyond square would
  // turn the shoulders and gaze away from the incoming ball.
  const limit = Math.min(.64, Math.max(0, heading * Math.sign(lead)));
  if (!excess || !limit) return 0;
  const blend = smooth(Math.max(arriving, leaving), .01, .66) * smooth(Math.hypot(x, z), .25, .56);
  return Math.sign(lead) * blend * limit * Math.tanh(excess / limit);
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
  private readonly belt = new THREE.Vector3();
  private readonly shoulders = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly before = new THREE.Quaternion();
  private readonly inverse = new THREE.Quaternion();
  private readonly spine: THREE.Object3D;
  private readonly chest: THREE.Object3D;
  private readonly armLength: number;
  private readonly arms: { upper: THREE.Object3D; axis: THREE.Vector3; up: THREE.Vector3; forward: THREE.Vector3 }[];

  constructor(model: THREE.Object3D) {
    this.hips = model.getObjectByName('pelvis')!;
    this.vertical = new THREE.Vector3(0, 1, 0).applyQuaternion(this.hips.parent!.quaternion.clone().invert());
    this.spine = model.getObjectByName('spine_01')!;
    this.chest = model.getObjectByName('spine_03')!;
    this.armLength = (model.getObjectByName('lowerarm_r')!.position.length()
      + model.getObjectByName('hand_r')!.position.length()) * OPPONENT_MOTION.scale;
    this.arms = ['r', 'l'].map(side => {
      const upper = model.getObjectByName('upperarm_' + side)!;
      const collar = upper.parent!.quaternion.clone().invert();
      return { upper, axis: new THREE.Vector3(1, 0, 0).applyQuaternion(collar),
        up: new THREE.Vector3(0, 1, 0).applyQuaternion(collar),
        forward: new THREE.Vector3(0, 0, 1).applyQuaternion(collar) };
    });
  }

  /** Turn the hips about the base of the spine. Keep that joint fixed in
   * the model frame so the chest, hands and contact point stay on their arcs. */
  private pivot(angle: number) {
    if (!angle) return;
    const { hips, spine, before, inverse } = this;
    before.copy(hips.quaternion);
    const offset = this.belt.copy(spine.position).applyQuaternion(before);
    hips.rotateOnWorldAxis(this.vertical, angle);
    hips.position.add(offset.sub(this.axis.copy(spine.position).applyQuaternion(hips.quaternion)));
    spine.quaternion.premultiply(inverse.copy(hips.quaternion).invert().multiply(before));
  }

  /** Steer the pelvis under the independently coiled trunk. Extract the
   * current twist relative to ready, leaving the authored tilt and roll
   * intact. Limit the extra separation on an inside-out approach. */
  steer(sample: MotionSample, ready: THREE.Quaternion, shoes?: StepTargets) {
    const intent = sample.steps?.hip;
    const event = sample.event ?? sample.upperBody?.event;
    if (!intent?.weight && !event?.stance) return;
    const v = this.vertical;
    const q = this.before.copy(this.hips.quaternion).multiply(this.inverse.copy(ready).invert());
    const twist = 2 * Math.atan2(v.x * q.x + v.y * q.y + v.z * q.z, q.w);
    const mirror = sample.hand === 'right' ? 1 : -1;
    const layer = sample.layers[sample.layers.length - 1];
    const stance = event?.stance;
    const side = event?.clip.startsWith('forehand') ? -1 : 1;
    const base = event && stance ? shortest(event.yaw - sample.yaw) * mirror + stance.angle : 0;
    let pivot = 0;
    if (event && stance && layer?.clip === event.clip) {
      // Leave the trunk coiled while an open stance loads. Driving the
      // pelvis all the way to the shoulder angle crosses the legs.
      const neutral = shortest(Math.PI - sample.yaw) * mirror;
      const allowance = .29 + .13 * Math.abs(shortest(base - neutral));
      const excess = shortest(twist - base) * side - allowance;
      pivot = -side * .55 * excessTurn(excess, .32) * layer.weight;
    }
    if (intent?.weight) {
      const target = (intent.yaw - sample.yaw) * mirror;
      pivot += shortest(target - twist - pivot) * intent.weight;
    }
    if (event && stance && sample.stance && layer?.clip === event.clip) {
      // On a closed plant the front foot is across the rear foot. Do not
      // unwind the pelvis through the planted knee. Gradually free it as
      // the weight transfers and the shoes release into recovery.
      const closed = smooth(side * (stance.angle - netHeading(event)), 1.05, 1.56);
      const t = layer.time - OPPONENT_MOTION.clips[event.clip].contact;
      const allowance = .858 + .345 * smooth(t, -.08, .308);
      const uncoil = side * shortest(base - twist - pivot);
      pivot += side * closed * excessTurn(uncoil - allowance, .24) * sample.stance.weight;
    }
    if (shoes && sample.steps) {
      const heading = shortest(shortest(Math.PI - sample.yaw) * mirror - twist - pivot);
      pivot += plantLag(sample.steps, shoes, heading, mirror);
    }
    this.pivot(pivot);
    if (event && (stance || sample.movement?.pattern === 'lob-chase')) this.limitCoil(sample, event);
  }

  /** During a run around the ball or a chase under a lob, the belt
   * cannot turn with the shoulders yet. Hold a partial unit turn until
   * the last stride passes, then complete the coil as the feet brake. */
  private limitCoil(sample: MotionSample, event: NonNullable<MotionSample['event']>) {
    const layer = sample.layers[sample.layers.length - 1];
    if (layer?.clip !== event.clip || !layer.weight) return;
    const t = layer.time - OPPONENT_MOTION.clips[event.clip].contact;
    if (t >= 0) return;
    // X runs along both the hip and shoulder joints in the source rig.
    const q = this.hips.quaternion, up = this.vertical;
    const belt = this.belt.set(1, 0, 0).applyQuaternion(q).projectOnPlane(up);
    const chest = this.shoulders.set(1, 0, 0).applyQuaternion(this.chest.quaternion)
      .applyQuaternion(this.chest.parent!.quaternion).applyQuaternion(this.spine.quaternion)
      .applyQuaternion(q).projectOnPlane(up);
    const twist = Math.atan2(this.axis.crossVectors(belt, chest).dot(up), belt.dot(chest));
    const excess = Math.abs(twist) - .82;
    const relax = excess > 0 ? excess - .21 * Math.tanh(excess / .21) : 0;
    let correction = -Math.sign(twist) * relax * (1 - smooth(t, -.14, 0)) * layer.weight;
    if (event.stance) {
      // The shoulders face the hitting sideline. Leave the neck room to
      // look back at the incoming line, including on a diagonal sprint.
      // Use the scheduled crossing so rendering without a ball or seeking
      // cannot change the swing. The strike itself is calibrated.
      const side = event.clip.startsWith('forehand') ? 1 : -1;
      const hand = event.hand === 'left' ? -1 : 1;
      chest.applyQuaternion(this.hips.parent!.quaternion);
      const heading = Math.atan2(chest.z, chest.x) + hand * (Math.PI - sample.yaw) - correction;
      const turn = side * Math.atan2(Math.sin(heading), Math.cos(heading));
      const net = event.incomingContact?.netPoint;
      const sight = net ? side * hand * Math.atan2(net.x - sample.root.x, Math.max(1, sample.root.z)) : 0;
      const follow = 1.472 + Math.max(-.42, sight) + .238 * smooth(t, -.374, -.187);
      const limit = Math.min(side === 1 ? 1.67 : 1.78, net ? follow : Infinity);
      const over = turn - limit + .275;
      if (over > 0) {
        const soften = over - .275 * Math.tanh(over / .275);
        correction += side * soften * (1 - smooth(t, -.115, -.024)) * layer.weight;
      }
    }
    if (!correction) return;
    this.axis.copy(up).applyQuaternion(this.inverse.copy(q).invert());
    this.spine.rotateOnWorldAxis(this.axis, correction);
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
    if (t > .86) return;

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
    // The timed step is relative to the net. A cross-court launch
    // rotates the rig, even when the player's feet stay square.
    const open = 1 - (event.stance?.stepIn ?? smooth(Math.abs(event.stance?.angle ?? 0), .08, 1));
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
    const compressed = Math.max(0, 1 - 1.1 / event.rate);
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
      // Share a compressed drive across more of the shoulder turn.
      // Release before the drop and carry the turn through the finish.
      // Both terms are zero at contact, with a continuous velocity.
      const pace = compressed * weight * (clip === 'backhand' ? 1 : .61);
      turn -= side * pace * (.382 * through(t, .26, .082, .242) - .352 * bell(t, -.275, -.084, 0));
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
    if (!overhead && height < 0) {
      const { swing, legs } = contactReach(clip, event.source.y);
      // Measure contact below the player's natural strike zone *after*
      // lowering the hips. A low pickup drives forward instead of taking
      // the full shoulder-high wrap. Retain a higher arc for topspin.
      const depth = Math.min(1.14, swing / this.armLength);
      // Sustain the two-handed finish until the racket starts to come
      // forward again. Releasing under a held wrap makes the hands bob.
      const release = volley ? smooth(t, .285, .5)
        : clip === 'backhand' ? smooth(t, .39, .86) : smooth(t, .38, .69);
      const finish = smooth(t, .018, volley ? .2 : .175) * (1 - release) * weight * depth;
      if (volley || slice) {
        lift -= (volley ? .19 : .235) * finish;
        // Carry the handle over the leg before settling into the finish.
        if (slice) {
          const forehand = clip === 'forehand-slice';
          // Cut down through contact and carry the handle clear of the
          // catching leg before letting the slicing arm settle.
          const sweep = .34 * bell(t, 0, forehand ? .151 : .12, .425);
          const clear = (forehand ? .04 : .115) * bell(t, 0, .049, .157);
          lift += (sweep + clear) * lowPickup(event) * weight;
        }
      } else {
        // Shorten the dip into a very low rising ball. Preserve a
        // through velocity at contact and leave clearance under the rim.
        lift -= (clip === 'backhand' ? .275 : .164) * smooth(legs, .09, .24) * through(t, .18, .079, .197) * weight;
        lift -= (clip === 'forehand' ? .195 : .758) * (1.1 - .1 * spin) * finish;
        if (clip === 'forehand') {
          const arm = this.arms[0];
          arm.upper.rotateOnWorldAxis(arm.forward, -.325 * finish);
          // Leave room under the rim on an explicitly low angled pickup.
          const skid = 1 - smooth(event.source.y, .22, .447);
          const turnLift = .26 * compressed * bell(t, -.186, -.061, 0);
          lift += skid * (.38 * smooth(netHeading(event), .34, 1.39) * bell(t, -.213, -.091, 0) + turnLift) * weight;
        } else {
          // Keep both hands on the grip as they clear the knee. A
          // cross-body drop needs room earlier than a straight pickup.
          // Both corrections vanish at the calibrated impact frame.
          const pickup = lowPickup(event);
          const across = smooth(netHeading(event), -.16, .59) * (1 - smooth(event.source.y, .52, .87));
          const clear = bell(t, -.25, -.07, 0) + .56 * bell(t, 0, .068, .16);
          lift += (.31 * pickup * clear + .35 * (1 - .6 * pickup) * across * bell(t, -.266, -.102, -.006)) * weight;
          // Carry the finish around the far shoulder with a small side bend.
          bank += .175 * finish;
        }
      }
    }
    this.spine.rotateY(turn * .56);
    // The reach already loads the torso. Keep a little of that forward
    // inclination under the wrap instead of doubling it in the takeback.
    this.spine.rotateX((.051 - .036 * low) * wind + (.052 + .06 * low) * wrap);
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
    // The source already flexes both knees on the plant. Soften that
    // flexion for a quiet adjustment. Do not add a second squat over
    // the height correction and the braking load.
    const settle = plant * support * (volley ? 0 : .024) * (1 - .54 * pressed);
    // Bring the pelvis back over the deeper plant as the hands clear
    // the front leg. A closed base otherwise locks the trailing knee.
    const recenter = backhandSpace(event) * (.47 - .25 * open) * bell(t, .018, .242, .555) * support;
    return {
      x: side * (.014 + .046 * open) * shift + .035 * (brake?.x ?? 0),
      y: settle - .024 * (brake?.load ?? 0),
      z: ((volley ? .083 : .055) - .02 * open) * shift + .04 * (brake?.z ?? 0) - recenter,
    };
  }
}
