import library from '../../content/opponent-motion.json';
import type { Vec3 } from '../../domain/vector';
import type { MotionId, MotionLayers } from './opponentTimeline';
import { horizontalDistance, type TravelLeg } from './opponentRecovery';
import { solveLocomotion } from './locomotion';
import { gatherTravel, sampleCourtTravel, spacingTravel, travelPeaks } from './courtTravel';
import { runningContact } from './runningContact';
import { clamp, crossingStep, ease, lateralStep, mix, planSteps, point, readyAnchor, signOf, splitAnchor,
  yawMix, type FootPose, type Hand, type StepPattern, type StepSupport } from './opponentSteps';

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

function choosePattern(leg: TravelLeg, d: number, lateral: number, forward: number, speed: number): StepPattern {
  if (leg.chaseLob) return 'lob-chase';
  if (d < .43) return 'adjust';
  if (!leg.launch && speed < 1.06 && d > .78) return forward < -.5 ? 'backpedal' : 'walk';
  const sideways = lateral > .52 || (lateral > .36 && d < 1.85);
  if (forward < -.72 && (!sideways || d > 2.55)) return 'backpedal';
  // Keep a diagonal recovery square when most of it is lateral.
  // A backpedal would send the front foot behind the planted one.
  if (leg.departure?.stance && lateral > .76 && forward < -.36) return 'shuffle';
  if (forward < -.4 && d > 2.35) return d < 3.45 ? 'shuffle' : 'backpedal';
  if (sideways) {
    if (d < .98 && speed > 1.84 && !leg.gather) return 'lateral-hop';
    if (d < 1.96 || speed < 2.1 || ((leg.gather || lateral <= .69) && d < 2.68)) return 'shuffle';
    if (d < 2.68 && lateral > .69) {
      // Retreating into the hitting side calls for a shuffle. A reverse
      // crossover would turn the hips against the chosen unit turn.
      if (leg.arrival?.incomingContact && leg.arrival.stance && forward < -.36) return 'shuffle';
      // A single connecting step. Pick the free side of the coiled hips.
      const release = leg.departure;
      if (release?.stance) {
        const side = (release.clip.startsWith('forehand') ? 1 : -1) * (release.hand === 'right' ? 1 : -1);
        // The off foot of a closed drive occupies the forward lane.
        // Recover behind it instead of swinging the rear leg through it.
        if ((leg.to.x - leg.from.x) * side < 0 && forward < .33) return 'cross-back';
        if (forward > -.32) return 'cross-front';
      }
      if (Math.abs(forward) > .36) return forward < 0 ? 'cross-back' : 'cross-front';
      const event = leg.arrival;
      if (event?.incomingContact && event.stance) {
        const sign = (event.clip.startsWith('forehand') ? 1 : -1) * (event.hand === 'right' ? 1 : -1);
        return (leg.to.x - leg.from.x) * sign > 0 ? 'cross-front' : 'cross-back';
      }
      return forward < -.18 ? 'cross-back' : 'cross-front';
    }
  }
  return d < 1.15 || (leg.gather && d < 1.94) ? 'adjust' : 'run';
}

/** Restrict one analytic recovery to the part before the split. The
 * remaining distance belongs to the same curve during the flight. */
function movingSplit(leg: TravelLeg) {
  const duration = leg.splitLanding! - leg.start;
  const portion = (leg.end - leg.start) / duration;
  const ramp = leg.ramp!;
  const d = horizontalDistance(leg.from, leg.to);
  const covered = sampleCourtTravel(portion, ramp).progress;
  return {
    ...travelPeaks(d, duration, ramp),
    takeoff: point(leg.from, leg.to, covered),
    curve: (u: number) => {
      const p = sampleCourtTravel(u * portion, ramp);
      return { progress: p.progress / covered, velocity: p.velocity * portion / covered,
        acceleration: p.acceleration * portion * portion / covered };
    },
    at: (time: number) => {
      const p = sampleCourtTravel((time - leg.start) / duration, ramp);
      return { root: point(leg.from, leg.to, p.progress), speed: p.velocity * d / duration,
        acceleration: p.acceleration * d / (duration * duration), distance: p.progress * d };
    },
  };
}

/** Immutable placements. Distances select where to land. The inverse of
 * the root clock supplies takeoff and landing times, so a short braking
 * step cannot become a full stride when cadence changes. */
function buildSteps(leg: TravelLeg, hand: Hand) {
  const running = runningContact(leg);
  const split = leg.splitLanding ? movingSplit(leg) : undefined;
  const to = running?.stop ?? split?.takeoff ?? leg.to;
  const d = horizontalDistance(leg.from, to), duration = running?.duration ?? leg.end - leg.start;
  const dx = d ? (to.x - leg.from.x) / d : 0, dz = d ? (to.z - leg.from.z) / d : 0;
  const heading = Math.atan2(dx, dz);
  const lateral = Math.abs(dx), forward = -dz;
  const mirror = hand === 'right' ? 1 : -1;
  const ramp = leg.ramp, gather = leg.gather;
  const spacing = leg.launch && ramp && !running && !split && !gather
    ? spacingTravel(d, duration, ramp, leg.movementRate ?? leg.arrival?.movementRate ?? 1) : undefined;
  const curve = running?.curve ?? split?.curve ?? (ramp && gather ? (u: number) => gatherTravel(u, ramp, gather)
    : ramp ? (u: number) => sampleCourtTravel(u, ramp, leg.launch) : travelCurve);
  const peaks = running ?? split ?? spacing ?? (ramp ? travelPeaks(d, duration, ramp) : undefined);
  const gait = solveLocomotion(d, duration, lateral, peaks);
  // Circle a body ball chest-on. Running against a committed unit turn
  // would point the belt line at the wrong sideline until the last step.
  const arrival = leg.arrival;
  const around = arrival?.incomingContact && arrival.stance && !leg.chaseLob
    && dx * mirror * (arrival.clip.startsWith('forehand') ? 1 : -1) < 0;
  const pattern = around && lateral > .42 && d > 1.05 ? 'shuffle'
    : running && d > 2.38 && forward > -.72 ? 'run'
    : spacing && lateral > .52 ? d < .43 ? 'adjust' : 'shuffle'
    : !gather && gait.shortRun > .5 && lateral > .66 && d < 1.02
    ? 'lateral-hop' : choosePattern(leg, d, lateral, forward, gait.peakSpeed);
  const cross = crossingStep(pattern);
  const sideStep = lateralStep(pattern);
  const direction = dx * mirror >= 0 ? 'right' : 'left';
  const adjustment: MotionId = lateral > Math.abs(forward) ? (direction === 'right' ? 'move-right' : 'move-left')
    : forward > 0 ? 'move-forward' : 'move-backward';
  const turn = pattern === 'lob-chase' ? 2.535 : pattern === 'run' ? 1.29
    : pattern === 'walk' ? .75 : cross ? .74 : sideStep ? .11 : .26;
  // Shoulder rotation can be committed to the shot before the last
  // foot is set. Steer the belt line separately towards a long chase.
  // Allow the legs to retreat or advance underneath the prepared chest.
  // An ordinary recovery, before the read, can turn farther with the feet.
  const retreatTurn = arrival?.incomingContact && arrival.stance ? .035 : .31 + .56 * ease((lateral - .62) / .31);
  const face = pattern === 'cross-back' ? Math.PI + .67 * Math.sign(dx)
    : pattern === 'backpedal' ? Math.PI + retreatTurn * dx
    : around && pattern === 'run' ? Math.PI + .095 * dx
    : Math.PI - Math.max(-turn, Math.min(turn, Math.atan2(dx, forward)));
  const pivot = leg.arrival?.incomingContact && !leg.chaseLob;
  const plantAt = (leg.end - leg.start) / duration;
  // For a long run ending in a plant, turn into the sprint over the
  // first stride and square up over the last. On a slow diagonal the
  // same fraction of the whole route could span several steps.
  const brakingTurn = pattern === 'run' && !running && leg.arrival?.stance
    ? ease((d - 2.74) / 1.73) * ease((lateral - .47) / .33) : 0;
  // At either end of a sprint, distance grows roughly as time squared.
  const pivotOver = (metres: number, lead: number, span: number) => ease((Math.sqrt(Math.max(0, metres)) - lead) / span);
  const drive = (u: number, covered: number) => {
    if (pattern === 'lob-chase') return pivotOver(covered, .26, 1.24) * pivotOver(d - covered, .29, 1.36);
    const clock = ease(u / .31) * ease((plantAt - u) / .32);
    if (!brakingTurn) return clock;
    return mix(clock, pivotOver(covered, 0, .97) * pivotOver(d - covered, 0, 1.33), brakingTurn);
  };
  const facing = (u: number, weight: number) => {
    const base = yawMix(leg.fromYaw, leg.toYaw, ease(u / plantAt));
    return yawMix(base, face, weight * (pivot ? .105 : gait.headingWeight));
  };
  const steps = planSteps(leg, hand, { to, d, dx, dz, face, duration: spacing?.active ?? duration,
    direction, pattern, gait, brakingTurn, curve: spacing?.step ?? curve, running });
  return { d, to, duration, heading, pattern, gait, adjustment, direction, cross, curve, facing,
    drive, face, steps, sideStep, split, running, spacing, lateral };
}

const plans = new WeakMap<TravelLeg, Partial<Record<Hand, ReturnType<typeof buildSteps>>>>();

function routeFor(leg: TravelLeg, hand: Hand) {
  let pair = plans.get(leg);
  if (!pair) { pair = {}; plans.set(leg, pair); }
  return pair[hand] ??= buildSteps(leg, hand);
}

/** Keep both feet grounded while preparation runs ahead of the legs. */
export function readySupport(root: Vec3, yaw: number, hand: Hand): StepSupport {
  const pose = (side: Hand): FootPose => ({
    point: readyAnchor(root, yaw, hand, side), yaw, takeoff: 0, landing: 0, lift: 0,
  });
  return { left: pose('left'), right: pose('right') };
}

const launchLoad = .048;

/** Take off neutrally. Only use ball direction on the way down. The
 * outside shoe meets the ground first, just before the compression that
 * the first step releases. Both poses meet on the same world anchors. */
export function splitSupport(recovery: TravelLeg, leg: TravelLeg, hand: Hand, time: number, phase: number, fromHand = hand) {
  const route = recovery.splitLanding ? routeFor(recovery, hand) : undefined;
  const split = route?.split;
  const open = ease((phase - .34) / .51);
  const read = ease((phase - .745) / .162);
  const foot = (side: Hand) => {
    const sign = signOf(side, hand);
    // In a mixed-handed drill take off on the previous ready stance.
    // Transfer the stagger to the other foot only while airborne.
    const takeoffSide = fromHand === hand ? side : side === 'left' ? 'right' : 'left';
    const from = readyAnchor(split?.takeoff ?? leg.from, leg.fromYaw, fromHand, takeoffSide);
    const target = splitAnchor(leg, hand, side);
    const neutral = readyAnchor(leg.from, leg.fromYaw, hand, side);
    const wide = neutral.x + sign * .085;
    const x = mix(from.x, wide, open) + read * (target.point.x - wide);
    const z = mix(from.z, neutral.z, open) + read * (target.point.z - neutral.z);
    const lead = clamp(sign * (leg.to.x - leg.from.x) / .52);
    const flight = clamp((phase - .29) / (.64 + .056 * lead * read));
    const lift = Math.sin(Math.PI * flight) ** 1.4;
    const yaw = yawMix(leg.fromYaw, leg.fromYaw - sign * .105, open);
    return { point: { x, y: from.y + .054 * lift, z }, lift, roll: .085 * lift,
      yaw: yawMix(yaw, target.yaw, read), takeoff: 0, landing: 0 };
  };
  const compression = .032 * Math.sin(Math.PI * phase) ** 2 + launchLoad * ease((phase - .77) / .23);
  const { root, ...velocity } = split?.at(time) ?? { root: leg.from, speed: 0, acceleration: 0, distance: 0 };
  return { root, steps: { left: foot('left'), right: foot('right'), compression, open },
    movement: { stage: 'split' as const, phase, ...velocity, heading: route?.heading ?? leg.fromYaw } };
}

/** Between fixed feeds a player can pivot several degrees without taking
 * a travelling stride. Release each shoe in turn instead of dragging both
 * ready anchors along with the rotating body. */
export function pivotSupport(leg: Pick<TravelLeg, 'from' | 'to' | 'fromYaw' | 'toYaw' | 'arrival'>,
  hand: Hand, progress: number): StepSupport {
  const turn = Math.atan2(Math.sin(leg.toYaw - leg.fromYaw), Math.cos(leg.toYaw - leg.fromYaw));
  const first = (leg.arrival?.stance?.stepIn ?? 0) > .3
    ? leg.arrival!.clip.startsWith('forehand') ? 'right' : 'left'
    : (turn > 0) === (hand === 'right') ? 'left' : 'right';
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
  const route = routeFor(leg, hand);
  const { d, duration, gait, pattern, heading, steps } = route;
  const u = clamp((time - leg.start) / duration);
  const spacing = route.spacing?.curve(u);
  const curve = spacing ?? route.curve(u), covered = curve.progress * d;
  const speed = curve.velocity * d / duration;
  const acceleration = curve.acceleration * d / (duration * duration);
  const blend = ease(Math.min(time - leg.start, leg.end - time) / Math.min(.16, duration * .26)) * ease(d / .25);
  const phase = gait.stride > 0 ? covered / gait.stride : 0;
  const sourcePhase = phase + steps.phaseOffset;
  const cross = route.cross ? ease(curve.progress / .17) * (1 - ease((curve.progress - .37) / .28)) : 0;
  const reverse = pattern === 'backpedal';
  const shuffle = route.sideStep || route.cross;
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
  const { left, right } = steps.sample(spacing?.placement ?? u, spacing?.stepProgress ?? curve.progress);
  const drive = route.drive(u, covered);
  const yaw = route.facing(u, drive);
  const pitch = Math.atan2(acceleration, 9.81) * .25 + speed * .008;
  // A push back from the net starts under the hips. Throwing the
  // shoulders back with it would reverse the follow-through.
  const lean = reverse && pitch > 0 ? .24 * pitch : pitch;
  // Stand taller on a shuffle. Opening the hips and drawing up the
  // trailing leg change the width of the base. The leg solver supplies
  // the remaining flexion where a longer reach calls for it.
  const launch = leg.launch ? 1 - ease((time - leg.start) / .18) : 0;
  const span = ease((horizontalDistance(left.point, right.point) - .48) / .47);
  const braking = ease(-acceleration / 10);
  const airborne = Math.min(left.lift, right.lift);
  const spread = route.sideStep ? ease((route.lateral + .12) / .58) * blend : 0;
  const load = route.sideStep ? -.026 + .01 * span - .011 * airborne
    : route.cross ? .007 + .052 * span - .043 * airborne
    : reverse ? .026 + .02 * span : pattern === 'walk' ? 0 : .016 - .032 * Math.max(left.lift, right.lift);
  const compression = launchLoad * launch + (load + (route.sideStep ? .008 : .016) * braking) * blend;
  const open = Math.max(launch, blend * (shuffle ? 1 : reverse ? .46 : .09));
  // In a moving retreat the legs are still coming under the player when
  // the swing starts. Release the hip turn on the strike, not on entry.
  const remaining = reverse && route.running ? leg.arrival!.contactTime - time : 0;
  const retreat = .66 * ease(remaining / .29) * ease((time - leg.start) / .3);
  // On a running stroke the swing starts before the landing shoe
  // passes the push foot. Keep the pelvis on course until that plant.
  const landing = Math.max(left.landing, right.landing);
  const cut = route.running && pattern === 'run' ? (1 - landing) * ease(covered / .93) : 0;
  // On a lob chase turn the target back with the body. A fixed
  // fence-facing target can reverse the pivot in a single frame.
  const hip = { yaw: pattern === 'lob-chase' ? yawMix(yaw, route.face, drive) : route.face,
    weight: Math.max(retreat, .84 * cut, .91 * cross, drive * (shuffle ? .55 : reverse ? .82 : .92)) };
  // Steer the passing lane by the remaining metres. A slice can
  // enter its swing with a complete running stride still to go.
  const runway = d - covered - (route.running?.carry ?? 0);
  const turning = route.running ? ease(covered / .82) * ease((runway - .47) / 1.09) : drive;
  const line = yawMix(Math.PI, route.face, turning);
  const side = hand === 'right' ? -1 : 1;
  const lane = steps.lane && cross ? { ...steps.lane, cross }
    : pattern === 'run' ? { x: side * Math.cos(line), z: -side * Math.sin(line) } : steps.lane;
  return {
    root: point(leg.from, route.to, curve.progress), yaw, layers,
    movement: { stage: leg.stage, speed, acceleration, distance: covered, phase, heading, pattern,
      gait: gait.gait, stride: gait.stride, runWeight: gait.run, cadenceHz: gait.stride > 0 ? speed / gait.stride : 0, shortRun: gait.shortRun, sourcePhase },
    footTargets: { left: left.point, right: right.point },
    steps: { left, right, lane, compression, hip, open, spread, departure: leg.departure,
      arrival: route.running?.support ?? leg.arrival },
    travelLean: Math.max(-.2, Math.min(.2, lean)) * blend,
    lookYaw: Math.max(-1, Math.min(1, yawMix(yaw, Math.PI, 1) - yaw)) * blend,
  };
}
