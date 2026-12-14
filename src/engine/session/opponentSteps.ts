import library from '../../content/opponent-motion.json';
import type { Vec3 } from '../../domain/vector';
import type { MotionEvent } from './opponentTimeline';
import type { TravelLeg } from './opponentRecovery';
import { netHeading, plantHeading } from './arrivalStance';
import type { LocomotionPlan } from './locomotion';

export type Hand = 'left' | 'right';
export type StepPattern = 'adjust' | 'shuffle' | 'lateral-hop' | 'cross-front' | 'cross-back'
  | 'backpedal' | 'walk' | 'run' | 'lob-chase';
export type FootPose = Readonly<{ point: Vec3; yaw: number; takeoff: number; landing: number; lift: number; roll?: number }>;
export type StepSupport = Readonly<{
  left: FootPose; right: FootPose; departure?: MotionEvent; arrival?: MotionEvent;
  /** Hand used to lay out the path if this frame still shows the other arm. */
  routeHand?: Hand;
  lane?: Readonly<{ x: number; z: number; cross?: number }>;
  compression?: number;
  hip?: Readonly<{ yaw: number; weight: number }>;
  open?: number;
  /** Extra outward knee tracking as the thighs separate in a chasse. */
  spread?: number;
}>;
type Step = Readonly<{
  start: number; end: number; fromDistance: number; toDistance: number; from: Vec3; to: Vec3; fromYaw: number; toYaw: number;
  height: number; pass: number; curl: number; skew: number;
}>;
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const yawMix = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
export const point = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: mix(a.x, b.x, t), y: 0, z: mix(a.z, b.z, t) });

export function readyAnchor(root: Vec3, yaw: number, hand: Hand, side: Hand): Vec3 {
  const x = (side === 'left' ? .26 : -.26) * library.scale * (hand === 'left' ? -1 : 1);
  const z = (side === 'left' ? .05 : -.025) * library.scale;
  return {
    x: root.x + x * Math.cos(yaw) + z * Math.sin(yaw), y: .087 * library.scale + library.floorOffset,
    z: root.z - x * Math.sin(yaw) + z * Math.cos(yaw),
  };
}

const opposite = (side: Hand) => side === 'left' ? 'right' : 'left';
export const signOf = (side: Hand, hand: Hand) => side === hand ? 1 : -1;

/** Open from the hip. The lead knee and shoe can turn into the next move
 * while the other forefoot lands facing the court to push against it. */
export function splitAnchor(leg: TravelLeg, hand: Hand, side: Hand) {
  const sign = signOf(side, hand);
  const dx = leg.to.x - leg.from.x;
  const toward = ease((dx * sign - .06) / .99);
  // Land a little into a close lateral read. Both shoes share the drift,
  // preserving the split width and reducing the reach of the next step.
  const d = Math.hypot(dx, leg.to.z - leg.from.z);
  const drift = Math.sign(dx) * .089 * ease((Math.abs(dx) - .14) / .49) * (1 - ease((d - .94) / .94));
  const anchor = readyAnchor(leg.from, leg.fromYaw, hand, side);
  return {
    point: { ...anchor, x: anchor.x + drift + sign * (.085 + .021 * toward), z: anchor.z - .022 * toward },
    yaw: leg.fromYaw - sign * (.105 + .215 * toward),
  };
}

type StepRoute = Readonly<{
  to: Vec3; d: number; dx: number; dz: number; face: number; duration: number;
  direction: Hand; pattern: StepPattern; gait: LocomotionPlan; brakingTurn: number;
  curve: (u: number) => { progress: number };
  running?: { carry: number };
}>;

type Placement = Readonly<{ x?: number; z?: number; yaw?: number; curl?: number; pass?: number; skew?: number }>;

export const lateralStep = (pattern: StepPattern) =>
  pattern === 'shuffle' || pattern === 'lateral-hop' || pattern === 'adjust';

export const crossingStep = (pattern: StepPattern) => pattern === 'cross-front' || pattern === 'cross-back';

/** Generate a finite sequence of world-space supports for one leg of the
 * route. Start, end and station are fractions of distance. Offset, pass
 * and height are in metres. Each station gets an absolute time on the
 * same clock as the body, so seeking does not depend on frame history. */
export function planSteps(leg: TravelLeg, hand: Hand, route: StepRoute) {
  const { to, d, dx, dz, face, duration, direction, pattern, gait, curve, running } = route;
  const lateral = Math.abs(dx), forward = -dz, mirror = hand === 'right' ? 1 : -1;
  const { gather } = leg;
  const steps: Record<Hand, Step[]> = { left: [], right: [] };
  const at = (progress: number) => {
    if (progress <= 0 || progress >= 1) return clamp(progress);
    let lo = 0, hi = 1;
    for (let i = 0; i < 16; ++i) {
      const m = (lo + hi) / 2;
      if (curve(m).progress < progress) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  };
  const stepIn = leg.arrival?.stance?.stepIn ?? 0;
  const outside = leg.arrival?.clip.startsWith('forehand') ? 'right' : 'left';
  const enter = stepIn > .3;
  // On a small adjustment, open the outside foot first. A longer
  // lateral approach must still lead with the shoe nearest the ball.
  const diagonal = lateralStep(pattern) && forward > .18 && stepIn > .12;
  const openFirst = diagonal || (enter && (d < .38 || lateral < .33 || (forward > .68 && lateral * d < .72)));
  const lead = openFirst ? outside
    : lateral > .28 ? direction : (forward > 0 ? 'right' : 'left');
  const rear = opposite(lead);
  const pace = ease((gait.peakSpeed - 1) / 3.9);
  const place = (side: Hand, start: number, end: number, station: number, height: number,
    { x = 0, z = 0, yaw = face, curl = 0, pass = 0, skew = 0 }: Placement = {},
    startTime = at(start), endTime = at(end)) => {
    const prev = steps[side].at(-1);
    const anchor = !prev && leg.launch && splitAnchor(leg, hand, side);
    const target = station >= 1 ? readyAnchor(to, leg.toYaw, hand, side) :
      { x: leg.from.x + station * dx * d + x, z: leg.from.z + station * dz * d + z,
        y: .087 * library.scale + library.floorOffset };
    steps[side].push({
      start: startTime, end: endTime, fromDistance: start, toDistance: end, height, pass, curl, skew,
      from: prev?.to ?? (anchor ? anchor.point : readyAnchor(leg.from, leg.fromYaw, hand, side)),
      fromYaw: prev?.toYaw ?? (anchor ? anchor.yaw : leg.fromYaw),
      to: target, toYaw: station >= 1 ? leg.toYaw : yaw,
    });
  };
  let lane: StepSupport['lane'];
  if (lateralStep(pattern) || d < .55) {
    const hop = pattern === 'lateral-hop';
    // Each cycle already moves *both* feet. Use one low placement pair
    // within reach and lengthen an urgent side step before adding another.
    const slow = hop ? 0 : ease((1.42 - d / duration) / .76);
    const reach = .88 + .08 * pace - .13 * slow * ease((d - .95) / .55);
    const cycles = hop ? 1 : Math.max(1, Math.ceil(d / reach));
    const height = hop ? .061 : .019 + .023 * ease(d / .95) + .009 * pace;
    // Stay on the balls of the feet. Open, then draw up, leaving the
    // ankles under the shoulders even at the narrowest part of a chasse.
    const edge = (i: number) => i === 0 ? 0 : gather && cycles === 2 && i === 1 ? Math.min(.58, .89 / d) : i / cycles;
    for (let i = 0; i < cycles; ++i) {
      const s = edge(i), t = edge(i + 1);
      // Release sooner from a wide split or a stroke support. Holding
      // that shoe for half a cycle pulls the hip down abruptly. Limit
      // the time both shoes are up when there is less pace on the ball.
      const departing = i === 0 && !!leg.departure;
      const arriving = i === cycles - 1 && !!leg.arrival;
      const slide = ease((d * (t - s) - .34) / .36);
      const overlap = mix(hop ? .205 : mix(.334, .475, slow), .125, slide);
      const a = departing ? .11 : i === 0 && leg.launch && cycles > 1 ? Math.min(overlap, .25) : overlap;
      const b = arriving ? Math.min(overlap, mix(.11, .32, slow)) : overlap;
      const take = at(mix(s, t, a)), land = at(mix(s, t, 1 - b));
      const start = at(s), end = at(t);
      const maxAir = (hop ? .14 : .116) / duration + (.133 + .072 * slide) * (end - start);
      const excess = Math.max(0, land - take - maxAir);
      // Preserve the push from the previous stance or the reach into
      // the next one. Between neutral steps share the correction evenly.
      const share = .5 + .24 * (Number(arriving && (cycles === 1 || diagonal)) - Number(departing));
      const release = take + excess * share, plant = land - excess * (1 - share);
      for (const side of [lead, rear] as const) {
        const sign = signOf(side, hand);
        // The leading leg opens from the hip. It never crosses the other
        // ankle on a diagonal adjustment or a short backward step.
        const width = .258 + (side === lead ? .026 : .011) * lateral;
        place(side, side === lead ? s : curve(release).progress,
          side === lead ? curve(plant).progress : t,
          t, height * (side === lead ? 1 : .91) + (arriving && side !== outside ? .026 * stepIn : 0), {
            x: sign * width, z: .032 * sign, yaw: Math.PI - sign * (side === lead ? .315 : .145),
            skew: arriving && cycles > 1 && !diagonal ? (side === lead ? -.11 : .25) * slide : 0,
          }, side === lead ? start : release, side === lead ? plant : end);
      }
    }
  } else if (crossingStep(pattern)) {
    const back = pattern === 'cross-back', toward = back ? 1 : -1;
    lane = { x: mirror * dz * toward, z: -mirror * dx * toward };
    // One opening, one exchange of lanes and an open braking step.
    // First free the leading shoe, even when leaving a planted shot.
    // Offset the pass perpendicular to the travel, including diagonals.
    const across = (advance: number, amount: number): Placement => ({
      x: dx * advance + dz * toward * amount * Math.sign(dx),
      z: dz * advance - lateral * toward * amount, yaw: face,
    });
    place(lead, 0, .168, .16, .054, across(.249, .217));
    place(rear, .055, .39, .447, .092, { ...across(0, -.23), curl: .14 });
    place(lead, .236, .604, .63, .085, { ...across(.081, .21), curl: .13 });
    // Set the inside shoe under the hips before stepping out to brake.
    place(rear, .46, .697, .702, .062, across(-.22, -.235));
    place(lead, .66, .945, 1, .067);
    // Begin gathering before the trunk drops into the shot. A
    // decelerating body would otherwise pull the rear leg straight.
    place(rear, .755, 1, 1, .046, { skew: .42 });
  } else if (pattern === 'run' && (lateral > .42 || (running && enter)) && d > 2.38) {
    // A sideline save catches on the outside leg. On a forward drive
    // the opposite shoe can land straight from the run. Reserve that
    // foot in the stride sequence instead of tacking on another beat.
    const strideIn = enter && forward > .52;
    const catchFoot = strideIn ? opposite(outside) : lead;
    const pushFoot = opposite(catchFoot);
    const impact = d - (running?.carry ?? 0);
    // Shorten the penultimate stride as the receiver brakes. A retreat
    // needs the push foot farther underneath the hips than a lateral run.
    const spread = catchFoot === outside && !leg.arrival?.clip.endsWith('volley')
      ? .048 * ease((lateral - .59) / .25) : 0;
    const first = .47, last = impact - (running ? .35 + spread - .045 * stepIn - .084 * ease(dz / .56) : .55);
    const count = 2 * Math.max(2, Math.ceil(((last - first) / .98 + 1) * .5 - .05));
    const spacing = (last - first) / (count - 1);
    // In a diagonal retreat the heel has to clear the other toe while
    // turning back to the ball. Release it earlier as depth increases.
    const cadence = Math.min(.232, spacing * (.31 - .1 * ease((dz - .46) / .18)));
    const angle = Math.atan2(dx, Math.max(.13, -dz));
    lane = { x: mirror * Math.cos(angle), z: mirror * Math.sin(angle) };
    // Start opening the braking leg as soon as it comes free. Its
    // partner must stay behind it when converting a sprint to an open base.
    const { brakingTurn } = route;
    const cut = running && catchFoot === direction ? ease((lateral - .06) / .75) : 0;
    for (let i = 0; i < count; ++i) {
      const side = i % 2 ? pushFoot : catchFoot;
      const sign = side === 'right' ? 1 : -1;
      const station = first + spacing * i;
      const entry = leg.departure ? .03 : .117;
      const start = i === 0 ? 0 : i === 1 ? entry : station - 2 * spacing + cadence;
      const end = i === 0 && leg.departure ? .128 : station - cadence;
      const curl = i === 0 ? .07 : (.46 + .54 * pace) * (i === count - 1 ? .66 - .17 * cut : 1);
      const width = i === 0 ? .216 : i === count - 1 ? .128 : .213;
      const final = i === count - 1 && leg.arrival?.stance && leg.arrival;
      let yaw = i === 0 ? yawMix(leg.fromYaw, face, .56) : face;
      let x = lane.x * width * sign, z = lane.z * width * sign;
      if (final && final.stance) {
        // Point the penultimate shoe into the load *before* it lands.
        // A pivot through the planted foot would torque the flexed knee.
        yaw = yawMix(face, final.yaw + mirror * plantHeading(final, side, final.stance.angle), .73 - .22 * brakingTurn);
        // Shorten the penultimate step under the turning hip. Leave the
        // next shoe a clear path to the outside, even on a retreat.
        x -= dx * .15 * brakingTurn;
        z -= (dz * .15 + .045) * brakingTurn;
        const entry = running ? ease((forward + .12) / .81) : 0;
        // A run into the court spreads into the two lanes of the shot.
        // Set the push foot behind the ball instead of under the other hip.
        const behind = impact - station;
        const onSide = sign * mirror;
        const atPlant = behind + cadence;
        const advance = Math.max(0, dx * onSide) * atPlant;
        const lunge = ease((-onSide * dx - .1) / .48) * ease((.91 - final.source.y) / .5);
        x = mix(x, dx * behind + onSide * (.352 - .81 * advance + .128 * lunge), entry);
        z = mix(z, dz * behind + (side === outside ? .234 : -.04), entry);
        if (running) x -= dx * .047 * ease(dz / .43);
      }
      const height = (.052 + .122 * curl) * (final ? 1 - .27 * brakingTurn : 1);
      place(side, start / d, end / d, station / d, height,
        { x, z, yaw, curl, skew: final ? (running && catchFoot !== direction ? -.31 : -.48 * cut) : 0 });
    }
    // The push foot bears the load through impact. Keep both shoes
    // low on a wide cut as the catching leg comes forward to brake.
    const hit = (leg.arrival?.contactTime ?? leg.end) - leg.start;
    const outsideDown = running ? curve((hit + .24 * (duration - hit)) / duration).progress : 1 - .105 / d;
    const insideUp = running ? curve((hit - .024) / duration).progress : 1 - .335 / d;
    // On shorter strides release the outside shoe earlier. A long
    // stride already has enough time in the air to clear the other leg.
    const release = last - spacing + cadence - .22 * cut - .19 * ease((1.05 - spacing) / .31) * brakingTurn;
    place(catchFoot, release / d, outsideDown, 1, .091 - .021 * cut - .016 * brakingTurn,
      { curl: .32, skew: .87 * cut + .12 * brakingTurn });
    place(pushFoot, insideUp, 1, 1, .06);
  } else {
    const reverse = pattern === 'backpedal';
    const lob = pattern === 'lob-chase', run = pattern === 'run' || lob;
    const stride = run ? .63 + .33 * pace : reverse ? .54 + .16 * pace : .58;
    // A lob past a closing player requires two turns. Start with a drop
    // step near the centre line. Reserve the opposite shoe to turn back
    // under the overhead, regardless of the length of the chase.
    const intervals = lob ? 1 + 2 * Math.ceil((d - .542) / (2 * stride)) : Math.max(2, Math.round(d / stride + .46));
    const firstStride = Math.min(.542, d / intervals);
    const spacing = (d - firstStride) / (intervals - 1);
    // A quick retreat uses short, frequent contacts. Leaving the shoe
    // planted too long forces it to whip past the support leg.
    const duty = reverse ? mix(.43, .205, ease((gait.peakSpeed - 2) / 2)) : .43;
    const sprint = lob ? ease((gait.peakSpeed - 3.8) / 2.65) : 0;
    const stance = Math.min(duty * spacing, gait.stance * spacing, .255 - .121 * sprint);
    // Free the front leg first when backing out of a deep step-in.
    // Otherwise the back shoe retreats with the hips, leaving the front
    // toe fixed too far forward and forcing a second squat.
    const retreat = reverse ? leg.departure : undefined;
    const closed = retreat?.stance ? ease((Math.abs(retreat.stance.angle - netHeading(retreat)) - .84) / .86) : 0;
    const leadShoe = retreat?.clip.startsWith('forehand') ? 'left' : 'right';
    const front = retreat && retreat.hand !== hand ? opposite(leadShoe) : leadShoe;
    const entry = Math.min(stance, retreat ? .024 + .056 * closed : leg.departure ? .108 : .18);
    // On a step into the court the rear foot can land a little
    // earlier. Leave room for it behind the hips on a short stride.
    const forwardPlant = run && !lob && enter ? .35 * stepIn * ease((forward - .4) / .54) : 0;
    const exit = Math.min(stance, leg.arrival ? .13 : .18) + Math.min(forwardPlant, Math.max(0, (spacing - .65) * .72));
    const first = closed > .32 ? front : lob ? opposite(direction)
      : enter && forward > .4 ? (intervals % 2 ? outside : opposite(outside))
      : lateral > .46 && !reverse ? rear : lead;
    lane = { x: mirror * (reverse ? dz : -dz), z: mirror * (reverse ? -dx : dx) };
    // The retreat stays net-facing. Give a short drop step room for
    // the incoming plant. On diagonals keep some width across the court
    // as well as perpendicular to the path of travel.
    const retreating = reverse && leg.arrival?.stance;
    const width = .205 + (retreating ? .105 * (1 - ease((d - .62) / .53)) : 0);
    const lateralRoom = retreating ? .13 * ease((lateral - .24) / .41) * ease((d - .77) / 1.39) : 0;
    for (let i = 0; i <= intervals; ++i) {
      const side = i % 2 ? opposite(first) : first;
      const mark = firstStride + i * spacing;
      const dropStep = lob && i === 0;
      const pivot = lob && i === intervals - 2;
      // Release the drop step early, then shorten ground time through
      // both halves of the return pivot. All offsets are in metres.
      let lift = stance;
      if (lob && i === 2) lift = -Math.min(.105, stance);
      else if (lob && i === intervals) lift = .11 - .17 * sprint;
      else if (pivot) lift -= .12 * sprint;
      const start = i === 0 ? 0 : (i === 1 ? entry : mark - 2 * spacing + lift) / d;
      const plant = mark - (i === intervals - 1 ? exit : stance);
      const end = i === intervals ? 1 : (retreat && !i ? Math.min(.24, plant) : plant) / d;
      const station = i >= intervals - 1 ? 1 : mark / d;
      const sign = side === 'right' ? 1 : -1;
      const heel = dropStep ? .17 : run ? (.42 + .58 * pace) * (i === 0 || i === intervals ? .58 : 1) : 0;
      const height = run ? .057 + .114 * heel : reverse ? .06 + .024 * pace : Math.min(.069, gait.lift);
      // Cross back to the court-facing track as the hips unwind. Keeping
      // the rear-facing track through the last plant would tangle the knees.
      const across = lob && i === 1 ? .31 : pivot ? -.228
        : reverse ? width : run ? .213 : .19;
      // Let both toes lead the braking pivot. Leaving them facing the
      // fence while the pelvis unwinds can flip the knees across each other.
      const yaw = dropStep ? yawMix(leg.fromYaw, face, .55)
        : lob && i >= intervals - 3 ? yawMix(face, leg.toYaw, .30) : face;
      // Place the drop step just behind the departing hip before
      // switching to the two paths on either side of the run.
      place(side, start, end, station, height, {
        x: dropStep ? .209 * mirror * sign - .33 * dx : (lane.x * across + mirror * lateralRoom) * sign + (pivot ? -.025 * dx : 0),
        z: dropStep ? -.45 * dz : lane.z * across * sign + (pivot ? -.025 * dz : 0), yaw, curl: heel,
        skew: i === 0 && side === front ? -.1 * closed : 0,
      });
    }
  }
  const glide = lateralStep(pattern) ? 7 : pattern === 'backpedal' || pattern === 'lob-chase' ? 4 : 0;
  return {
    lane,
    phaseOffset: steps.left[0].start === 0 ? .5 : 0,
    sample(time: number, progress: number) {
      return { left: footAt(steps.left, time, progress, glide), right: footAt(steps.right, time, progress, glide) };
    },
  };
}

function footAt(steps: Step[], time: number, progress: number, glide: number): FootPose {
  let index = 0;
  while (index + 1 < steps.length && time >= steps[index + 1].start) index++;
  const step = steps[index];
  const byTime = clamp((time - step.start) / (step.end - step.start));
  const byDistance = clamp((progress - step.fromDistance) / (step.toDistance - step.fromDistance));
  const swing = mix(byTime, byDistance, .4);
  // A running heel folds early behind the hip, then comes down under it.
  // Clear the floor before moving a planted anchor horizontally.
  const margin = Math.asin(Math.sqrt(.004 / step.height)) / Math.PI;
  const u = clamp((swing - margin) / (1 - 2 * margin));
  // Begin drawing the trailing shoe in as soon as it clears the ground.
  // Ease the final reach of the leading shoe, keeping both plants still.
  const w = ease(u + step.skew * u * (1 - u)) + glide * u * u * (1 - u) ** 2 * (.5 - u);
  const curl = step.curl * (1 - ease((swing - .4) / .46));
  const early = swing + .16 * curl * 4 * swing * (1 - swing);
  const lift = Math.sin(Math.PI * early) ** 2;
  const point = {
    x: mix(step.from.x, step.to.x, w),
    y: mix(step.from.y, step.to.y, w) + lift * step.height,
    z: mix(step.from.z, step.to.z, w) + step.pass * 4 * w * (1 - w),
  };
  const roll = (.055 + .56 * step.curl) * lift * (1 - ease((swing - .31) / .41));
  return { point, yaw: yawMix(step.fromYaw, step.toYaw, w), lift, roll,
    takeoff: index === 0 ? 1 - w : 0, landing: index === steps.length - 1 ? w : 0 };
}
