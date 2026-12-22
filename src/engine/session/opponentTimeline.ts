import { movementRelease, overheadEntry, planRecovery, sampleRecovery, sampleTravel } from './opponentMovement';
import { feedClock, feedLead, feedPlant, feedPosition, planFeed, type FeedBall } from './feedBall';
import { runningContact } from './runningContact';
import type { MovementStage, RecoveryPlan } from './opponentMovement';
import { RECEIVE_REACTION_SECONDS, recoveryTiming, type TravelLeg } from './opponentRecovery';
import type { StepPattern, StepSupport } from './opponentSteps';
import { prepareOverhead, sampleTransition } from './opponentTransition';
import { reachableDistance } from './courtTravel';
export { MAX_OPPONENT_SPEED } from './opponentMovement';
import library from '../../content/opponent-motion.json';
import type { ShotDefinitionV1 } from '../../content/types';
import type { Vec3 } from '../../domain/vector';
import type { IncomingContact } from './bounceContact';
import type { ResolvedTrajectory } from '../trajectory/physics';
import { backhandStep } from './contactHeight';
import { contactOffset, planShotStance, sampleShotStance } from './opponentStance';

export const OPPONENT_MOTION = library;
export type StrokeId = 'forehand' | 'backhand' | 'forehand-slice' | 'backhand-slice' | 'forehand-volley' | 'backhand-volley' | 'backhand-overhead' | 'serve' | 'serve-compact';
export const isServeMotion = (clip: string): boolean => clip === 'serve' || clip === 'serve-compact';
export type MotionId = keyof typeof library.clips;
export type ClipMetadata = Readonly<{ duration: number; contact?: number; contactLocal?: readonly number[]; launchDirectionLocal?: readonly number[]; tossRelease?: number; tossLocal?: readonly number[]; recovery: number; loop: boolean; preparedEntry?: Readonly<{ time: number; blendSeconds: number }> }>;
export const motionClip = (id: MotionId): ClipMetadata => library.clips[id];
export const smoothStep = (value: number): number => { const x = Math.min(1, Math.max(0, value)); return x * x * (3 - 2 * x); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export type MotionEvent = Readonly<{
  index: number; clip: StrokeId; contactTime: number; start: number; end: number;
  rate: number; hand: 'left' | 'right'; yaw: number; root: Vec3; source: Vec3;
  /** Outgoing placement is available before the receiver commits to a reply. */
  target: Readonly<{ x: number; z: number }>;
  spin?: ShotDefinitionV1['spin'];
  movementRate?: number;
  replay?: boolean;
  /** A reviewed recording can require an early push under the finish. */
  releaseBy?: number;
  entryTime?: number;
  /** Start of a stand-alone receive. It does not fix recovery after the hit. */
  previewOrigin?: Vec3;
  home?: Vec3; recoveryPolicy?: 'home' | 'auto' | 'recover' | 'direct';
  tossEnabled?: boolean;
  feed?: FeedBall;
  incomingContact?: IncomingContact;
  stance?: Readonly<{ angle: number; kind: 'open' | 'semi-open' | 'step-in' | 'closed';
    /** Preserve the directional cue when fitting a timed, graded step. */
    preferredAngle?: number; stepIn?: number;
    /** Braking feet settle partway between impact and the end of the run. */
    offset?: Pick<Vec3, 'x' | 'z'> }>;
}>;
export type MotionRepetition = Readonly<{ index: number; startTime: number; shot: ShotDefinitionV1;
  trajectory?: Pick<ResolvedTrajectory, 'launchVelocity'>;
  motionRate?: number; movementRate?: number; home?: Vec3; recoveryPolicy?: MotionEvent['recoveryPolicy']; preparedApproach?: boolean;
  incomingContact?: IncomingContact; previewOrigin?: Vec3; openingFeed?: boolean }>;

export const strokeForShot = (shot: Pick<ShotDefinitionV1, 'family' | 'spin' | 'source' | 'opponentHand' | 'stroke' | 'backhandStyle' | 'serveRhythm'>, _index: number): StrokeId => {
  if (shot.family === 'serve') return shot.serveRhythm === 'compact' ? 'serve-compact' : 'serve';
  const relativeSide = shot.source.x * (shot.opponentHand === 'left' ? -1 : 1);
  const side = shot.stroke ?? (shot.backhandStyle ? 'backhand' : relativeSide < -.4 ? 'backhand' : 'forehand');
  if (shot.family === 'overhead') return side === 'backhand' ? 'backhand-overhead' : 'serve';
  if (shot.family === 'volley') return `${side}-volley`;
  return shot.spin === 'slice' ? `${side}-slice` : side;
};

export const rotateMotionPoint = (point: readonly number[], yaw: number, hand: 'left' | 'right'): Vec3 => {
  const x = (point[0] ?? 0) * library.scale * (hand === 'left' ? -1 : 1), z = (point[2] ?? 0) * library.scale;
  return { x: x * Math.cos(yaw) + z * Math.sin(yaw), y: (point[1] ?? 0) * library.scale + library.floorOffset, z: -x * Math.sin(yaw) + z * Math.cos(yaw) };
};

/** The same contact radius drives feed placement, footwork cost and playback. */
export function strokeOffset(clip: StrokeId, yaw: number, hand: 'left' | 'right', height: number): Vec3 {
  const point = motionClip(clip).contactLocal!;
  if (clip !== 'backhand') return rotateMotionPoint(point, yaw, hand);
  const step = backhandStep(height);
  return rotateMotionPoint([point[0] - step.x / library.scale, point[1], point[2] - step.z / library.scale], yaw, hand);
}

export const motionEvent = (repetition: MotionRepetition): MotionEvent => {
  const { shot, index, startTime } = repetition, clip = strokeForShot(shot, index), metadata = motionClip(clip);
  // A self-feed gets a separate gather and bounce clock. The strike
  // and follow-through keep the selected stroke rate.
  const rate = repetition.motionRate ?? 1;
  const velocity = repetition.trajectory?.launchVelocity;
  const launch = velocity && Number.isFinite(velocity.x) && Number.isFinite(velocity.z) && Math.hypot(velocity.x, velocity.z) > 1e-6
    ? velocity : { x: shot.target.x - shot.source.x, z: shot.target.z - shot.source.z };
  // Each stroke's horizontal racket-face normal is calibrated at its authored
  // contact. Mirror that axis with the rig, then aim it at the solved launch
  // velocity (wind/spin can make that differ from the line to the landing).
  const nominalHeading = Math.atan2(metadata.launchDirectionLocal?.[0] ?? 0, metadata.launchDirectionLocal?.[2] ?? 1);
  const yaw = Math.atan2(launch.x, launch.z) - nominalHeading * (shot.opponentHand === 'left' ? -1 : 1);
  const local = strokeOffset(clip, yaw, shot.opponentHand, shot.source.y);
  // Overheads borrow the elevated strike, never a service toss or its wind-up.
  const receive = repetition.incomingContact && shot.family !== 'serve';
  const entryTime = receive || (repetition.preparedApproach && !repetition.openingFeed)
    ? metadata.preparedEntry?.time ?? (shot.family === 'overhead' ? overheadEntry(clip) : 0)
    : 0;
  const feed = repetition.openingFeed && !repetition.incomingContact && shot.family !== 'serve'
    ? planFeed(shot, clip, strokeOffset(clip, 0, 'right', shot.source.y)) : undefined;
  const lead = feed ? feedLead(feed, rate) : (metadata.contact! - entryTime) / rate;
  return { index, clip, entryTime, feed, contactTime: startTime, start: startTime - lead,
    end: startTime + (metadata.duration - metadata.contact!) / rate, rate, yaw, hand: shot.opponentHand, target: shot.target, spin: shot.spin,
    root: { x: shot.source.x - local.x, y: 0, z: shot.source.z - local.z }, source: shot.source,
    movementRate: repetition.movementRate, home: repetition.home, recoveryPolicy: repetition.recoveryPolicy, tossEnabled: shot.family === 'serve',
    incomingContact: repetition.incomingContact, previewOrigin: repetition.previewOrigin,
    stance: planShotStance(clip, shot.source, launch, shot.opponentHand, nominalHeading, !!feed) };
};

/** Linked returns use the incoming flight. Standalone preparations use the planned approach. */
export function withPreparedApproach<T extends MotionRepetition>(previous: MotionRepetition | null, next: T): T {
  // Even a body ball requires a unit turn. Receiving time belongs to the
  // flight, independent of how many centimetres the player needs to move.
  if (next.incomingContact) return { ...next, openingFeed: false, preparedApproach: next.shot.family !== 'serve' };
  if (next.openingFeed) return { ...next, preparedApproach: false };
  const event = motionEvent({ ...next, preparedApproach: false });
  if (!motionClip(event.clip).preparedEntry || (!previous && !next.home)) return { ...next, preparedApproach: false };
  const from = previous ? motionEvent(previous) : { ...event, root: next.home!, yaw: Math.PI, end: 0, recoveryPolicy: 'direct' as const };
  const plan = recoveryTiming(from, event), leg = plan.kind === 'direct' ? plan.recover : plan.approach;
  return { ...next, preparedApproach: !!leg && Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z) > .05 };
}

export const minimumMotionGap = (previous: MotionRepetition, next: MotionRepetition): number => {
  const a = motionEvent(previous), b = motionEvent(next);
  return movementRelease(a) - a.contactTime + b.contactTime - b.start + recoveryTiming(a, b).requiredDuration;
};

export type MotionLayers = readonly Readonly<{ clip: MotionId; time: number; weight: number }>[];
export type BallFocus = Readonly<{
  target: Vec3; weight: number;
  intercept?: Readonly<{ point: Vec3; amount: number }>;
}>;
export type MotionSample = Readonly<{
  root: Vec3; yaw: number; hand: 'left' | 'right';
  /** Shared ready grip when a drill changes racket hand between feeds. */
  gripChange?: number;
  layers: MotionLayers;
  legLayers?: MotionLayers;
  steps?: StepSupport;
  /** Last approach into this strike, including its direction and duration. */
  approach?: Pick<TravelLeg, 'from' | 'to' | 'start' | 'end'>;
  upperBody?: Readonly<{ event: MotionEvent; clip: StrokeId; phase: 'prepare' | 'finish'; weight: number; time: number; support: number }>;
  event: MotionEvent | null; verticalCorrection: number;
  movement?: Readonly<{stage:MovementStage;speed:number;acceleration?:number;distance:number;phase:number;heading:number;
    pattern?: StepPattern; gait?:'adjust'|'walk'|'jog'|'run'|'authored';stride?:number;runWeight?:number;cadenceHz?:number;shortRun?:number;sourcePhase?:number}>;
  footTargets?: Readonly<{ left: Vec3; right: Vec3 }>;
  footTargetWeight?: number;
  stance?: Readonly<{ angle: number; weight: number }>;
  /** Local head counter-turn keeps the gaze toward play during lateral running. */
  lookYaw?: number;
  travelLean?: number;
  /** Seconds relative to the free hand releasing a fresh feed. */
  feedTime?: number;
  /** In flight only. Until release the ball is attached to the animated palm. */
  feedBall?: Vec3;
  carryBall?: boolean;
  toss: Vec3 | null;
}>;

/** Follow the actual incoming ball, then settle the gaze on the intercept.
 * A short fixation through impact avoids chasing the departing ball with
 * the head. Keep this in flight seconds even when a fast stroke has already
 * released its support and the legs are recovering. */
export function receivingFocus(sample: MotionSample, time: number, ball?: Vec3): BallFocus | undefined {
  const event = sample.event ?? sample.upperBody?.event;
  if (event?.tossEnabled) {
    const release = motionClip(event.clip).tossRelease!;
    const age = (time - event.contactTime) * event.rate;
    const rise = sample.layers[0].time - release;
    if (rise <= 0 || age >= .18) return;
    return { target: sample.toss ?? event.source,
      weight: smoothStep(rise / .19) * (1 - smoothStep((age - .016) / .164)) };
  }
  if (!event) return;
  const live = event.incomingContact;
  const age = (time - event.contactTime) * (live || event.feed ? 1 : event.rate);
  if (age >= .26) return;
  const weight = (sample.upperBody?.weight ?? 1) * (1 - smoothStep((age - .03) / .23));
  // Stay with the incoming ball longer on a live receive. A feed has
  // no approach to track and can settle into the strike a little earlier.
  const amount = live ? smoothStep((age + .244) / .238) : smoothStep((age + .312) / .27);
  if (event.feed && sample.feedTime !== undefined) {
    const tracking = smoothStep((sample.feedTime + .43) / .41);
    if (!tracking) return;
    return { target: sample.feedBall ?? feedPosition(event, age), weight: tracking * weight,
      intercept: { point: event.source, amount } };
  }
  if (!live) return amount ? { target: event.source, weight: weight * amount } : undefined;
  if (amount === 1) return { target: event.source, weight };
  if (!ball) {
    // A scrubbed pose can lack the visible ball. Use the incoming line
    // across the net for gaze only, never to relocate the actual ball.
    const net = live.netPoint ?? { x: 0, y: 1.3, z: 0 };
    const from = live.netTime ?? time;
    const t = Math.max(0, (time - from) / Math.max(.01, event.contactTime - from));
    ball = { x: mix(net.x, event.source.x, t), y: mix(net.y, event.source.y, t), z: mix(net.z, event.source.z, t) };
  }
  if (!amount) return { target: ball, weight };
  return { target: ball, weight, intercept: { point: event.source, amount } };
}

// Plans live only as long as their immutable event pair. Repeated frames and
// seeks do not re-run the interval solver or retain expired preview batches.
const transitions = new WeakMap<MotionEvent, { next?: MotionEvent; plan: RecoveryPlan }>();
function transition(previous: MotionEvent, next?: MotionEvent) {
  const cached = transitions.get(previous);
  if (cached && cached.next === next) return cached.plan;
  const plan = planRecovery(previous, next);
  transitions.set(previous, { next, plan });
  return plan;
}

// A single player-shot preview has a return but no preceding feed. Start in
// a reachable receiving position; the editor must show the same read and turn.
const openingBases = new WeakMap<MotionEvent, MotionEvent>();
function previewStart(next: MotionEvent): MotionEvent {
  const existing = openingBases.get(next);
  if (existing) return existing;
  if (!next.incomingContact) {
    const base = { ...next, root: next.home!, yaw: Math.PI, end: 0, recoveryPolicy: 'direct' as const };
    openingBases.set(next, base);
    return base;
  }
  const start = next.incomingContact.releaseTime;
  const center = next.previewOrigin ?? { x: 0, y: 0, z: Math.max(3, Math.min(13, next.root.z)) };
  const d = Math.hypot(next.root.x - center.x, next.root.z - center.z);
  const available = next.start - start - RECEIVE_REACTION_SECONDS;
  const fraction = d ? Math.min(1, reachableDistance(available, next.movementRate ?? 1, next.replay) / d) : 0;
  const root = { x: mix(next.root.x, center.x, fraction), y: 0, z: mix(next.root.z, center.z, fraction) };
  const opening = { ...next, root, home: root, yaw: Math.PI, end: 0, tossEnabled: false };
  openingBases.set(next, opening);
  return opening;
}

function approachTo(event: MotionEvent, previous?: MotionEvent) {
  if (!event.entryTime || !(previous || event.incomingContact || event.home)) return;
  const plan = transition(previous ?? previewStart(event), event);
  return plan.approach ?? plan.recover;
}

export const sampleOpponentTimeline = (events: readonly MotionEvent[], time: number): MotionSample | null => {
  if (!events.length) return null;
  // Search by strike, since an upper-body finish can overlap footwork.
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const middle = (lo + hi) >>> 1;
    if (events[middle].contactTime <= time) lo = middle + 1;
    else hi = middle;
  }
  const previous = events[lo - 1], next = events[lo];
  const event = next && time >= next.start ? next
    : previous && time <= movementRelease(previous) ? previous : undefined;
  if (event) {
    const clip = motionClip(event.clip), age = time - event.contactTime;
    const feed = age < 0 ? event.feed : undefined;
    const clock = event.feed ? feedClock(event, time, clip.contact!)
      : (event.entryTime ?? 0) + (time - event.start) * event.rate;
    const localTime = Math.max(0, Math.min(clip.duration, clock));
    const feedTime = feed && age + feed.fall + feed.rise;
    const feedBall = feedTime !== undefined && feedTime >= 0 ? feedPosition(event, age) : undefined;
    if (event.clip === 'serve' && event.tossEnabled === false && !event.entryTime && localTime < overheadEntry(event.clip)) {
      const pose = prepareOverhead(event, localTime);
      return feed ? { ...pose, feedTime, feedBall } : pose;
    }
    const verticalCorrection = contactOffset(event, localTime);
    let toss: Vec3 | null = null;
    if (isServeMotion(event.clip) && event.tossEnabled !== false && clip.tossRelease !== undefined && localTime >= clip.tossRelease && time < event.contactTime) {
      const release = rotateMotionPoint(clip.tossLocal!, event.yaw, event.hand);
      const start = { x: event.root.x + release.x, y: release.y + contactOffset(event, clip.tossRelease), z: event.root.z + release.z };
      // The toss belongs to the service motion. Changing rhythm plays back
      // the same parabola, without changing gravity or outgoing ball pace.
      const duration = clip.contact! - clip.tossRelease, t = localTime - clip.tossRelease;
      const alpha = t / duration;
      const initialY = (event.source.y - start.y + .5 * 9.81 * duration * duration) / duration;
      toss = { x: mix(start.x, event.source.x, alpha), y: start.y + initialY * t - .5 * 9.81 * t * t, z: mix(start.z, event.source.z, alpha) };
    }
    // The binary search changes sides at contact. Use the same approach
    // before and after the strike, including on a direct seek to the finish.
    const approach = approachTo(event, events[event === next ? lo - 1 : lo - 2]);
    // On a stretch the hands have joined the authored swing while the
    // feet are still on the approach clock. Use that clock past impact.
    // Older compiled drills can hand the arms off a fraction before
    // their final plant. Complete any reachable step under the swing.
    const finishingStep = approach?.launch && time < approach.end && approach.end <= event.contactTime;
    const planted = approach?.arrival ?? event;
    const stance = feed && planted.stance
      ? { angle: planted.stance.angle, weight: feedPlant(feed, age, event.contactTime - event.start) }
      : sampleShotStance(planted, localTime);
    const strike: MotionSample = {
      root: event.root, yaw: event.yaw, hand: event.hand, event: planted, verticalCorrection, approach,
      layers: [{ clip: event.clip, time: localTime, weight: 1 }], stance, toss, feedTime, feedBall,
    };
    if (!approach || (!finishingStep && !runningContact(approach))) return strike;
    const travel = sampleTravel(approach, time, event.hand);
    // Keep the authored pelvis translation and racket path. Only the
    // continuing foot plants and court translation carry through impact.
    return { ...strike, verticalCorrection: contactOffset(event, localTime, 1, travel.steps),
      root: time === event.contactTime ? event.root : travel.root,
      yaw: finishingStep ? travel.yaw : event.yaw, movement: travel.movement,
      steps: travel.steps, footTargets: travel.footTargets };
  }
  if (previous || next?.home || next?.incomingContact) {
    const from = previous ?? previewStart(next);
    const plan = transition(from, next);
    const incoming = previous?.entryTime && time < Math.max(previous.end, plan.splitEnd, plan.recover.end)
      ? approachTo(previous, events[lo - 2]) : undefined;
    const base = sampleRecovery(plan, time, next?.hand ?? previous.hand, incoming, from.hand);
    const arrival = (plan.approach ?? plan.recover).arrival;
    const pose = sampleTransition(base, plan, incoming?.arrival ?? previous, arrival ?? next, time);
    return !previous && next?.feed ? { ...pose, carryBall: true } : pose;
  }
  // An isolated opening feed has no read, travel or push-off to support.
  // Stay on the ready feet until the actual preparation or service toss.
  return { root: next.root, yaw: next.yaw, hand: next.hand, carryBall: !!next.feed, event: null, verticalCorrection: 0, toss: null,
    layers: [{ clip: 'ready', time: 0, weight: 1 }] };
};
