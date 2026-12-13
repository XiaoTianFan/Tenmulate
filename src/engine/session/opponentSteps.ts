import library from '../../content/opponent-motion.json';
import type { Vec3 } from '../../domain/vector';
import type { MotionEvent } from './opponentTimeline';
import type { TravelLeg } from './opponentRecovery';
import type { LocomotionPlan } from './locomotion';

export type Hand = 'left' | 'right';
export type StepPattern = 'adjust' | 'shuffle' | 'lateral-hop' | 'cross-front' | 'cross-back'
  | 'backpedal' | 'walk' | 'run' | 'lob-chase';
export type FootPose = Readonly<{ point: Vec3; yaw: number; takeoff: number; landing: number; lift: number; roll?: number }>;
export type StepSupport = Readonly<{
  left: FootPose; right: FootPose; departure?: MotionEvent; arrival?: MotionEvent;
  lane?: Readonly<{ x: number; z: number; cross?: number }>;
  compression?: number;
  hip?: Readonly<{ yaw: number; weight: number }>;
  open?: number;
  /** Extra outward knee tracking as the thighs separate in a chasse. */
  spread?: number;
}>;
type Step = Readonly<{
  start: number; end: number; fromDistance: number; toDistance: number; from: Vec3; to: Vec3; fromYaw: number; toYaw: number;
  height: number; pass: number; curl: number;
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
  direction: Hand; pattern: StepPattern; gait: LocomotionPlan;
  curve: (u: number) => { progress: number };
  running?: { carry: number };
}>;

type Placement = Readonly<{ x?: number; z?: number; yaw?: number; curl?: number; pass?: number }>;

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
  const lead = lateral > .28 ? direction : (forward > 0 ? 'right' : 'left');
  const rear = opposite(lead);
  const pace = ease((gait.peakSpeed - 1) / 3.9);
  const place = (side: Hand, start: number, end: number, station: number, height: number,
    { x = 0, z = 0, yaw = face, curl = 0, pass = 0 }: Placement = {},
    startTime = at(start), endTime = at(end)) => {
    const prev = steps[side].at(-1);
    const anchor = !prev && leg.launch && splitAnchor(leg, hand, side);
    const target = station >= 1 ? readyAnchor(to, leg.toYaw, hand, side) :
      { x: leg.from.x + station * dx * d + x, z: leg.from.z + station * dz * d + z,
        y: .087 * library.scale + library.floorOffset };
    steps[side].push({
      start: startTime, end: endTime, fromDistance: start, toDistance: end, height, pass, curl,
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
    const reach = .88 + .08 * pace;
    const cycles = hop ? 1 : Math.max(1, Math.ceil(d / reach));
    const slow = hop ? 0 : ease((1.42 - d / duration) / .76);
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
      const maxAir = (hop ? .14 : .116) / duration + .133 * (end - start);
      const excess = Math.max(0, land - take - maxAir);
      // Preserve the push from the previous stance or the reach into
      // the next one. Between neutral steps share the correction evenly.
      const share = .5 + .24 * (Number(arriving) - Number(departing));
      const release = take + excess * share, plant = land - excess * (1 - share);
      for (const side of [lead, rear] as const) {
        const sign = signOf(side, hand);
        // The leading leg opens from the hip. It never crosses the other
        // ankle on a diagonal adjustment or a short backward step.
        const width = .258 + (side === lead ? .026 : .011) * lateral;
        place(side, side === lead ? s : curve(release).progress,
          side === lead ? curve(plant).progress : t,
          t, height * (side === lead ? 1 : .91), {
            x: sign * width, z: .032 * sign, yaw: Math.PI - sign * (side === lead ? .315 : .145),
          }, side === lead ? start : release, side === lead ? plant : end);
      }
    }
  } else if (crossingStep(pattern)) {
    const back = pattern === 'cross-back', toward = back ? 1 : -1;
    const side = Math.sign(dx);
    lane = { x: mirror * dz * toward, z: -mirror * dx * toward };
    // One opening, one exchange of lanes and an open braking step.
    // Never loop the crossing clip to fill an arbitrarily long route.
    if (!leg.departure) place(lead, 0, .178, .16, .048, { x: side * .29, z: -toward * .073 });
    const exchange = { z: toward * .18, curl: .22, pass: toward * .13 };
    if (leg.departure) place(rear, 0, .30, .38, .094, exchange);
    else place(rear, .06, .39, .45, .094, exchange);
    place(lead, leg.departure ? .066 : .255, .61, .64, .089, {
      x: side * .094, z: -toward * .14, curl: .18, pass: -toward * .08,
    });
    // Set the inside shoe under the hips before stepping out to brake.
    // A single long closing stride would leave both shoes in the air
    // while the outside foot is still swinging to the stroke support.
    place(rear, .49, .693, .697, .062, { x: -side * .198, z: toward * .14, pass: toward * .06 });
    place(lead, .66, .945, 1, .067);
    place(rear, .823, 1, 1, .046);
  } else if (pattern === 'run' && lateral > .42 && d > 2.38) {
    // Open towards the sideline first. Turn the belt and alternate strides
    // on separate tracks. Reserve the outside leg for the wide plant, so
    // changing the length of a run never reverses the final foot order.
    const impact = d - (running?.carry ?? 0);
    const first = .47, last = impact - (running ? .42 : .55);
    const count = 2 * Math.max(2, Math.ceil(((last - first) / .98 + 1) * .5 - .05));
    const spacing = (last - first) / (count - 1);
    // In a diagonal retreat the heel has to clear the other toe while
    // turning back to the ball. Release it earlier as depth increases.
    const cadence = Math.min(.232, spacing * (.31 - .1 * ease((dz - .46) / .18)));
    const angle = Math.atan2(dx, Math.max(.13, -dz));
    lane = { x: mirror * Math.cos(angle), z: mirror * Math.sin(angle) };
    for (let i = 0; i < count; ++i) {
      const side = i % 2 ? rear : lead;
      const sign = side === 'right' ? 1 : -1;
      const station = first + spacing * i;
      const entry = leg.departure ? .03 : .117;
      const start = i === 0 ? 0 : i === 1 ? entry : station - 2 * spacing + cadence;
      const end = i === 0 && leg.departure ? .128 : station - cadence;
      const curl = i === 0 ? .07 : (.46 + .54 * pace) * (i === count - 1 ? .66 : 1);
      const width = i === 0 ? .19 : .128;
      const yaw = i === 0 ? yawMix(leg.fromYaw, face, .56) : face;
      place(side, start / d, end / d, station / d, .052 + .122 * curl,
        { x: lane.x * width * sign, z: lane.z * width * sign, yaw, curl });
    }
    // Rear foot bears the load through impact. The outside shoe reaches
    // forwards and brakes. The other catches up during the follow-through.
    const hit = (leg.arrival?.contactTime ?? leg.end) - leg.start;
    const outsideDown = running ? curve((hit + .24 * (duration - hit)) / duration).progress : 1 - .105 / d;
    const insideUp = running ? curve((hit - .024) / duration).progress : 1 - .335 / d;
    place(lead, (last - spacing + cadence) / d, outsideDown, 1, .091, { curl: .32 });
    place(rear, insideUp, 1, 1, .06);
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
    const stance = Math.min(duty * spacing, gait.stance * spacing, .255);
    const retreat = reverse && leg.departure;
    const entry = Math.min(stance, retreat ? .024 : leg.departure ? .108 : .18);
    const exit = Math.min(stance, leg.arrival ? .13 : .18);
    const first = lob ? opposite(direction) : lateral > .46 && !reverse ? rear : lead;
    lane = { x: mirror * (reverse ? dz : -dz), z: mirror * (reverse ? -dx : dx) };
    for (let i = 0; i <= intervals; ++i) {
      const side = i % 2 ? opposite(first) : first;
      const mark = firstStride + i * spacing;
      const start = i === 0 ? 0 : (i === 1 ? entry : mark - 2 * spacing + stance) / d;
      const plant = mark - (i === intervals - 1 ? exit : stance);
      const end = i === intervals ? 1 : (retreat && !i ? Math.min(.24, plant) : plant) / d;
      const station = i >= intervals - 1 ? 1 : mark / d;
      const sign = side === 'right' ? 1 : -1;
      const heel = run ? (.42 + .58 * pace) * (i === 0 || i === intervals ? .58 : 1) : 0;
      const height = run ? .057 + .114 * heel : reverse ? .06 + .024 * pace : Math.min(.069, gait.lift);
      // Cross back to the court-facing track as the hips unwind. Keeping
      // the rear-facing track through the last plant would tangle the knees.
      const across = lob && i < 2 ? (i ? .34 : -.10) : lob && i === intervals - 2 ? -.18
        : reverse ? .174 : run ? .113 : .139;
      // Let both toes lead the braking pivot. Leaving them facing the
      // fence while the pelvis unwinds can flip the knees across each other.
      const yaw = lob && !i ? yawMix(leg.fromYaw, face, .55)
        : lob && i >= intervals - 3 ? yawMix(face, leg.toYaw, .30) : face;
      place(side, start, end, station, height, {
        x: lane.x * across * sign, z: lane.z * across * sign, yaw, curl: heel,
      });
    }
  }
  const glide = lateralStep(pattern) ? 7 : pattern === 'backpedal' ? 4 : 0;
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
  const w = ease(u) + glide * u * u * (1 - u) ** 2 * (.5 - u);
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
