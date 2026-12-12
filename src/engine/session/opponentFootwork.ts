import library from '../../content/opponent-motion.json';
import type { Vec3 } from '../../domain/vector';
import type { MotionEvent, MotionId, MotionLayers } from './opponentTimeline';
import type { TravelLeg } from './opponentRecovery';
import { horizontalDistance } from './opponentRecovery';
import { solveLocomotion } from './locomotion';
import { sampleCourtTravel, travelPeaks } from './courtTravel';

type Hand = 'left' | 'right';
export type StepPattern = 'adjust' | 'shuffle' | 'lateral-hop' | 'cross-front' | 'cross-back'
  | 'backpedal' | 'walk' | 'run' | 'lob-chase';
type FootPose = Readonly<{ point: Vec3; yaw: number; takeoff: number; landing: number; lift: number }>;
export type StepSupport = Readonly<{
  left: FootPose; right: FootPose; departure?: MotionEvent; arrival?: MotionEvent;
  lane?: Readonly<{ x: number; z: number }>;
  compression?: number;
}>;
type Step = Readonly<{
  start: number; end: number; fromDistance: number; toDistance: number; from: Vec3; to: Vec3; fromYaw: number; toYaw: number;
  height: number; pass: number;
}>;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const yawMix = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
export const point = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: mix(a.x, b.x, t), y: 0, z: mix(a.z, b.z, t) });

// Authored movement demonstrations use a fixed cadence envelope.
export function travelCurve(u: number) {
  u = clamp(u);
  const a = .26, b = .34, peak = 1 / (1 - (a + b) / 2);
  if (u < a) return {
    progress: peak / 2 * (u - a / Math.PI * Math.sin(Math.PI * u / a)),
    velocity: peak / 2 * (1 - Math.cos(Math.PI * u / a)),
    acceleration: peak * Math.PI / (2 * a) * Math.sin(Math.PI * u / a),
  };
  if (u <= 1 - b) return { progress: peak * (u - a / 2), velocity: peak, acceleration: 0 };
  const q = (u - 1 + b) / b;
  return {
    progress: peak * (1 - b - a / 2) + peak * b / 2 * (q + Math.sin(Math.PI * q) / Math.PI),
    velocity: peak / 2 * (1 + Math.cos(Math.PI * q)), acceleration: -peak * Math.PI / (2 * b) * Math.sin(Math.PI * q),
  };
}

export function readyAnchor(root: Vec3, yaw: number, hand: Hand, side: Hand): Vec3 {
  const x = (side === 'left' ? .26 : -.26) * library.scale * (hand === 'left' ? -1 : 1);
  const z = (side === 'left' ? .05 : -.025) * library.scale;
  return {
    x: root.x + x * Math.cos(yaw) + z * Math.sin(yaw), y: .087 * library.scale + library.floorOffset,
    z: root.z - x * Math.sin(yaw) + z * Math.cos(yaw),
  };
}

function choosePattern(leg: TravelLeg, d: number, lateral: number, forward: number, speed: number): StepPattern {
  if (leg.chaseLob) return 'lob-chase';
  if (d < .52) return 'adjust';
  if (speed < 1.06 && d > .78) return forward < -.65 ? 'backpedal' : 'walk';
  if (forward < -.7) return 'backpedal';
  if (lateral > .6) {
    if (d < 1.02) return speed > 1.8 ? 'lateral-hop' : 'shuffle';
    if (d < 1.55 || speed < 1.8) return 'shuffle';
    if (d < 3.8 || forward < -.08) {
      // Cross on the open side of a coiled hip. Crossing behind a hip
      // already turned out to meet a wide forehand tangles the knees.
      const incoming = leg.arrival;
      if (incoming?.incomingContact && incoming.stance) {
        const side = (incoming.clip.startsWith('forehand') ? 1 : -1) * (incoming.hand === 'right' ? 1 : -1);
        return (leg.to.x - leg.from.x) * side > 0 ? 'cross-front' : 'cross-back';
      }
      return forward < -.18 ? 'cross-back' : 'cross-front';
    }
  }
  return d < .85 ? 'adjust' : 'run';
}

/** Cache only the immutable steps of this leg. Sampling never advances a state
 * machine. World anchors stay the same across slow motion, frames and seeks. */
function buildSteps(leg: TravelLeg, hand: Hand) {
  const d = horizontalDistance(leg.from, leg.to), duration = leg.end - leg.start;
  const dx = d ? (leg.to.x - leg.from.x) / d : 0, dz = d ? (leg.to.z - leg.from.z) / d : 0;
  const heading = Math.atan2(dx, dz);
  const lateral = Math.abs(dx), forward = -dz;
  const mirror = hand === 'right' ? 1 : -1;
  const gait = solveLocomotion(d, duration, lateral, leg.ramp ? travelPeaks(d, duration, leg.ramp) : undefined);
  const pattern = gait.shortRun > .5 && lateral > .66 && d < 1.02
    ? 'lateral-hop' : choosePattern(leg, d, lateral, forward, gait.peakSpeed);
  const cross = pattern === 'cross-front' || pattern === 'cross-back';
  const sideStep = pattern === 'shuffle' || pattern === 'lateral-hop' || pattern === 'adjust';
  const direction = dx * mirror >= 0 ? 'right' : 'left';
  const adjustment: MotionId = lateral > Math.abs(forward) ? (direction === 'right' ? 'move-right' : 'move-left')
    : forward > 0 ? 'move-forward' : 'move-backward';
  const curve = (u: number) => leg.ramp ? sampleCourtTravel(u, leg.ramp) : travelCurve(u);
  const turn = pattern === 'lob-chase' ? 2.35 : pattern === 'run' ? 1.25
    : pattern === 'walk' ? .75 : cross ? .55 : pattern === 'backpedal' ? .26 : 0;
  // Face play, independently of route heading. A player stepping back is
  // never rotated 180 degrees just to reuse a forward-running animation.
  const face = pattern === 'cross-back' ? Math.PI + .32 * Math.sign(dx)
    : Math.PI - Math.max(-turn, Math.min(turn, Math.atan2(dx, forward)));
  const facing = (u: number) => {
    const t = ease(u);
    const base = yawMix(leg.fromYaw, leg.toYaw, t);
    const drive = ease(u / .32) * ease((1 - u) / .36);
    const receiving = leg.arrival?.incomingContact && !leg.chaseLob;
    return yawMix(base, face, drive * (receiving ? .12 : gait.headingWeight));
  };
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
  const height = pattern === 'lateral-hop' ? .16 : pattern === 'shuffle' ? .095
    : pattern === 'cross-back' ? .115 : pattern === 'cross-front' ? .15
    : pattern === 'backpedal' ? Math.min(.125, gait.lift) : gait.lift;
  const add = (side: Hand, start: number, end: number, to: Vec3, yaw: number, pass = 0) => {
    const prev = steps[side].at(-1);
    steps[side].push({
      start: at(start), end: at(end), fromDistance: start, toDistance: end, height, pass,
      from: prev?.to ?? readyAnchor(leg.from, leg.fromYaw, hand, side),
      fromYaw: prev?.toYaw ?? leg.fromYaw, to, toYaw: yaw,
    });
  };
  const opposite = (side: Hand) => side === 'left' ? 'right' : 'left';
  const lead = lateral > .45 ? direction : (forward > 0 ? 'right' : 'left');
  if (sideStep || d < .55) {
    // A chasse opens the leading foot, then draws the trailing foot in.
    // In a lateral hop the two swings overlap for a short flight phase.
    const cycles = pattern === 'lateral-hop' ? 1 : Math.max(1, Math.ceil(d / .59));
    const overlap = pattern === 'lateral-hop' ? .22 : .44;
    for (let i = 0; i < cycles; i++) {
      const s = (i + 1) / cycles, center = point(leg.from, leg.to, s), yaw = facing(at(s));
      for (const side of [lead, opposite(lead)] as const) {
        const takeoff = i === 0 && leg.departure ? Math.min(.17, overlap) : overlap;
        const landing = i === cycles - 1 && leg.arrival ? Math.min(.17, overlap) : overlap;
        const start = (i + (side === lead ? 0 : takeoff)) / cycles;
        const end = (i + 1 - (side === lead ? landing : 0)) / cycles;
        add(side, start, end, readyAnchor(center, yaw, hand, side), yaw);
      }
    }
  } else {
    // Alternate finite placements. The last two feet settle in the new base
    // rather than blending a partial gait cycle across stationary ankles.
    const stride = Math.min(cross ? .74 : .94, Math.max(.49, gait.stride / 2));
    const intervals = Math.max(2, Math.round(d / stride));
    const first = lateral > .45 ? opposite(lead) : lead;
    const spacing = d / intervals;
    const stance = Math.min(.44, gait.stance, .255 / spacing);
    // A wide stance already consumes most of the reach on the first and
    // last steps. Release the trailing foot earlier and set down later.
    const entry = Math.min(stance, (leg.departure ? .095 : .185) / spacing);
    const exit = Math.min(stance, (leg.arrival ? .095 : .185) / spacing);
    for (let i = 0; i <= intervals; i++) {
      const side = i % 2 ? opposite(first) : first;
      const start = i === 0 ? 0 : (i - 1 + (i === 1 ? entry : stance)) / intervals;
      const end = i === intervals ? 1 : (i + 1 - (i === intervals - 1 ? exit : stance)) / intervals;
      const final = i >= intervals - 1;
      const s = Math.min(1, (i + 1) / intervals), center = point(leg.from, leg.to, s);
      const yaw = final ? leg.toYaw : facing(at(s));
      const anchor = { ...readyAnchor(center, yaw, hand, side) };
      if (!final) {
        // At a crossover the trailing leg passes the support leg on a
        // separate lane. For a retreat the knees and toes still face play.
        const sign = side === 'right' ? mirror : -mirror;
        const lane = cross && side === first ? (pattern === 'cross-back' ? .14 : -.14)
          : cross ? (pattern === 'cross-back' ? -.09 : .09) : 0;
        const across = pattern === 'backpedal' ? .17 : .12;
        anchor.x = center.x + sign * across * Math.abs(dz);
        anchor.z = center.z + (cross ? lane : sign * dx * across * (forward < 0 ? -1 : 1));
      }
      const clearance = cross && side === first ? (pattern === 'cross-back' ? .14 : -.14) : 0;
      add(side, start, end, anchor, yaw, clearance);
    }
  }
  // Lateral crossovers need clearance in depth, forward running needs
  // clearance across the body. The lane is fixed for the whole stride.
  const lane = sideStep ? undefined : {
    x: mirror * (cross ? (pattern === 'cross-front' ? -dz : dz) : Math.abs(dz)),
    z: mirror * dx * (pattern === 'cross-back' || (!cross && forward < 0) ? -1 : 1),
  };
  return { d, duration, heading, pattern, gait, adjustment, direction, cross, curve, facing, steps, lane };
}

const plans = new WeakMap<TravelLeg, Partial<Record<Hand, ReturnType<typeof buildSteps>>>>();

function footAt(steps: Step[], time: number, progress: number): FootPose {
  let index = 0;
  while (index + 1 < steps.length && time >= steps[index + 1].start) index++;
  const step = steps[index];
  const byTime = clamp((time - step.start) / (step.end - step.start));
  const byDistance = clamp((progress - step.fromDistance) / (step.toDistance - step.fromDistance));
  const swing = mix(byTime, byDistance, .38);
  // Lift before swinging the shoe across the court, then stop before
  // touchdown. This also prevents a visible skid at low playback rates.
  const margin = Math.asin(Math.sqrt(.004 / step.height)) / Math.PI;
  const w = ease((swing - margin) / (1 - 2 * margin));
  const lift = Math.sin(Math.PI * swing) ** 2;
  const point = {
    x: mix(step.from.x, step.to.x, w),
    y: mix(step.from.y, step.to.y, w) + lift * step.height,
    z: mix(step.from.z, step.to.z, w) + step.pass * 4 * w * (1 - w),
  };
  return { point, yaw: yawMix(step.fromYaw, step.toYaw, w), lift,
    takeoff: index === 0 ? 1 - w : 0, landing: index === steps.length - 1 ? w : 0 };
}

/** Ground the ready feet while the upper-body clock is already running.
 * During the split, clear the ground together and land on the same base. */
export function readySupport(root: Vec3, yaw: number, hand: Hand, lift = 0): StepSupport {
  const pose = (side: Hand): FootPose => {
    const p = readyAnchor(root, yaw, hand, side);
    return { point: { ...p, y: p.y + lift }, yaw, takeoff: 0, landing: 0, lift };
  };
  return { left: pose('left'), right: pose('right') };
}

/** Between fixed feeds a player can pivot several degrees without taking
 * a travelling stride. Release each shoe in turn instead of dragging both
 * ready anchors along with the rotating body. */
export function pivotSupport(leg: Pick<TravelLeg, 'from' | 'to' | 'fromYaw' | 'toYaw' | 'arrival'>,
  hand: Hand, progress: number): StepSupport {
  const turn = Math.atan2(Math.sin(leg.toYaw - leg.fromYaw), Math.cos(leg.toYaw - leg.fromYaw));
  const first = (turn > 0) === (hand === 'right') ? 'left' : 'right';
  const placing = !!leg.arrival;
  const foot = (side: Hand): FootPose => {
    const from = readyAnchor(leg.from, leg.fromYaw, hand, side);
    const to = readyAnchor(leg.to, leg.toYaw, hand, side);
    const distance = horizontalDistance(from, to);
    const phase = clamp((progress - (side === first ? 0 : .4)) / .6);
    const w = ease((phase - .17) / .66);
    const lift = Math.sin(Math.PI * phase) ** 2;
    const height = placing ? .068 : Math.min(.033, .007 + .23 * distance);
    const p = { x: mix(from.x, to.x, w), y: from.y + height * lift, z: mix(from.z, to.z, w) };
    return { point: p, yaw: yawMix(leg.fromYaw, leg.toYaw, w), lift, takeoff: 0, landing: w };
  };
  return { left: foot('left'), right: foot('right'), arrival: leg.arrival };
}

export function footwork(leg: TravelLeg, time: number, hand: Hand) {
  let pair = plans.get(leg);
  if (!pair) { pair = {}; plans.set(leg, pair); }
  const route = pair[hand] ??= buildSteps(leg, hand);
  const { d, duration, gait, pattern, heading, steps } = route;
  const u = clamp((time - leg.start) / duration);
  const curve = route.curve(u), covered = curve.progress * d;
  const speed = curve.velocity * d / duration;
  const acceleration = curve.acceleration * d / (duration * duration);
  const blend = ease(Math.min(time - leg.start, leg.end - time) / Math.min(.16, duration * .26)) * ease(d / .25);
  const phase = gait.stride > 0 ? covered / gait.stride : 0;
  const sourcePhase = phase + (steps.left[0].start === 0 ? .5 : 0);
  const cross = route.cross ? (1 - ease((curve.progress - .24) / .45)) : 0;
  const reverse = pattern === 'backpedal';
  const shuffle = pattern === 'shuffle' || pattern === 'lateral-hop';
  const adjustment = reverse ? 'move-backward' : route.adjustment;
  const cycle = sourcePhase % 1;
  const layers: MotionLayers = [
    { clip: 'ready', time: 0, weight: 1 - blend },
    ...([{
      clip: 'run-forward', time: cycle * library.clips['run-forward'].duration,
      weight: blend * (1 - cross) * (reverse || shuffle ? 0 : gait.run),
    }, {
      clip: 'walk-forward', time: cycle * library.clips['walk-forward'].duration,
      weight: blend * (1 - cross) * (reverse || shuffle ? 0 : gait.walk),
    }, {
      clip: adjustment, time: cycle * library.clips[adjustment].duration,
      weight: blend * (1 - cross) * (reverse || shuffle ? 1 : gait.adjust),
    }, {
      clip: (pattern === 'cross-back' ? 'cross-back-' : 'cross-front-') + route.direction as MotionId,
      time: clamp(curve.progress / .6) * library.clips['cross-front-left'].duration, weight: blend * cross,
    }] as MotionLayers).filter(l => l.weight > 0),
  ];
  const left = footAt(steps.left, u, curve.progress), right = footAt(steps.right, u, curve.progress);
  const yaw = route.facing(u);
  const lean = Math.atan2(acceleration, 9.81) * .25 + speed * .008;
  // A low base leaves room to push laterally without locking the support
  // knee. Carry momentum over the airborne portion of a side hop.
  const crouch = route.cross ? .064 : reverse ? .038 : shuffle ? .035 : pattern === 'run' ? .018 : 0;
  const hop = pattern === 'lateral-hop' ? .095 * Math.min(left.lift, right.lift) : 0;
  const compression = (crouch - hop) * blend;
  return {
    root: point(leg.from, leg.to, curve.progress), yaw, layers,
    movement: { stage: leg.stage, speed, acceleration, distance: covered, phase, heading, pattern,
      gait: gait.gait, stride: gait.stride, runWeight: gait.run, cadenceHz: gait.stride > 0 ? speed / gait.stride : 0, shortRun: gait.shortRun, sourcePhase },
    footTargets: { left: left.point, right: right.point },
    steps: { left, right, lane: route.lane, compression, departure: leg.departure, arrival: leg.arrival },
    travelLean: Math.max(-.2, Math.min(.2, lean)) * blend,
    lookYaw: Math.max(-1, Math.min(1, yawMix(yaw, Math.PI, 1) - yaw)) * blend,
  };
}
