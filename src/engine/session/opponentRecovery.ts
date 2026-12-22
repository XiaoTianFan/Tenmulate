import { COURT } from '../../domain/court';
import { arriveInStance } from './arrivalStance';
import type { Vec3 } from '../../domain/vector';
import type { MotionEvent, MotionId } from './opponentTimeline';
import { courtTravel, reachableDistance } from './courtTravel';

export type MovementStage = 'recover' | 'split' | 'approach' | 'ready' | 'drill';
export type TravelLeg = Readonly<{
  from: Vec3; to: Vec3; start: number; end: number;
  fromYaw: number; toYaw: number; stage: MovementStage;
  crossover?: boolean; clip?: MotionId; arrival?: MotionEvent; departure?: MotionEvent;
  /** Resolved pace, including inheritance when the next shot omits it. */
  movementRate?: number;
  ramp?: number;
  /** Land the split on the first support of this approach. */
  launch?: boolean;
  /** Fraction of available time for the first push on a slower reply. */
  gather?: number;
  /** When the split interrupts recovery the centre of mass keeps moving. */
  splitLanding?: number;
  /** Only chasing an overhead from the forecourt permits a turn away. */
  chaseLob?: boolean;
}>;
export type RecoveryPlan = Readonly<{
  kind: 'recovery' | 'direct'; center: Vec3; recover: TravelLeg; approach: TravelLeg | null;
  splitStart: number; splitEnd: number; end: number; requiredDuration: number;
  reception?: 'react' | 'continue';
}>;

export const SPLIT_SECONDS = .6;
export const RECEIVE_REACTION_SECONDS = .125;
export const RECEIVE_SPLIT_SECONDS = .17 + RECEIVE_REACTION_SECONDS;

export const horizontalDistance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
const between = (a: Vec3, b: Vec3, t: number) => t >= 1 ? b : t <= 0 ? a
  : { x: a.x + (b.x - a.x) * t, y: 0, z: a.z + (b.z - a.z) * t };
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** End of the contact support, not the end of the upper-body clip. Keep an
 * isolated authored clip or a fixed-home feed on its full demonstration clock. */
export const supportSeconds = (clip: string) => clip.startsWith('serve') ? .49
  : clip.endsWith('volley') ? .2 : clip === 'backhand-overhead' ? .35 : .26;
export const overheadEntry = (clip: string) => clip === 'backhand-overhead' ? .88 : 1.4;

export function movementRelease(event: MotionEvent): number {
  if (event.home || (!event.recoveryPolicy && !event.incomingContact)) return event.end;
  return Math.min(event.end, event.releaseBy ?? Infinity, event.contactTime + supportSeconds(event.clip) / event.rate);
}

/** Approximate Cochet's bisector of possible replies. Extend the outgoing
 * bearing beyond the bounce to estimate a receiver. Short cross-court balls
 * can clear a nearer sideline than a ball played down the line. Use only the
 * outgoing shot here: the return direction isn't known until the split. */
export function recoveryCenter(event: MotionEvent): Vec3 {
  if (event.home) return event.home;
  const { root, target, source } = event;
  // Fade from covering the net to defending just behind the baseline.
  // A few centimetres of contact depth mustn't change recovery by metres.
  const net = Math.max(2.6, Math.min(4.3, .55 * root.z + 1.3));
  const baseline = COURT.halfLength + 1.18;
  const depth = Math.max(0, Math.min(1, (root.z - COURT.serviceLineFromNet) / (COURT.halfLength - COURT.serviceLineFromNet)));
  const z = net + (baseline - net) * depth * depth * (3 - 2 * depth);
  const receiverZ = Math.min(-7, target.z - 3.25);
  const dx = (target.x - source.x) * (target.z - receiverZ) / Math.max(.5, source.z - target.z);
  const receiverX = Math.max(-5.8, Math.min(5.8, target.x + dx));
  const spread = Math.min(1, Math.abs(receiverX) / 3.5);
  const limit = (side: number) => {
    const depth = side * receiverX < 0
      ? COURT.halfLength - spread * (COURT.halfLength - COURT.serviceLineFromNet)
      : COURT.halfLength;
    return Math.atan2(side * COURT.singlesWidth / 2 - receiverX, depth - receiverZ);
  };
  const x = receiverX + (z - receiverZ) * Math.tan((limit(-1) + limit(1)) / 2);
  const targetPoint = { x: Math.max(-2.5, Math.min(2.5, x)), y: 0, z };
  // Absorb tiny offsets in the split rather than shuffling to a point and back.
  return horizontalDistance(root, targetPoint) < .55 ? root : targetPoint;
}

function leg(from: Vec3, to: Vec3, fromYaw: number, toYaw: number, rate: number, stage: MovementStage,
  start: number, arrival?: MotionEvent, minimum = 0, replay = arrival?.replay): TravelLeg {
  const d = horizontalDistance(from, to);
  const profile = courtTravel(d, rate, replay);
  const angle = Math.abs(turn(fromYaw, toYaw));
  const pivot = angle > 1e-4 ? Math.max(.18 / rate, angle / (2.8 * Math.min(2, rate))) : 0;
  const settle = arrival?.incomingContact ? .36 / Math.min(1.5, rate) : 0;
  const duration = Math.max(minimum, settle, d < .015 ? 0 : profile.duration, pivot);
  const chaseLob = !!arrival && from.z < COURT.serviceLineFromNet + .5 && to.z - from.z > 3.5
    && (arrival.incomingContact?.fromLob || arrival.clip === 'backhand-overhead' || (arrival.clip === 'serve' && !arrival.tossEnabled));
  return {
    from, to, fromYaw, toYaw, stage, start, end: start + duration, arrival, movementRate: rate, ramp: profile.ramp,
    crossover: Math.abs(to.x - from.x) > 1.4, chaseLob,
  };
}

const duration = (l: TravelLeg) => l.end - l.start;
const ending = (l: TravelLeg, end: number): TravelLeg => ({ ...l, start: end - duration(l), end });

/** Ease a small reset into the follow-through when there is time in hand.
 * Only spend slack, so the next split and the minimum legal gap stay fixed. */
function quietRecovery(recover: TravelLeg, splitStart: number, rate: number): TravelLeg {
  if (recover.end <= recover.start || recover.end >= splitStart) return recover;
  const d = horizontalDistance(recover.from, recover.to);
  if (d < .015 && !recover.departure) return recover;
  const seconds = (.62 + .34 * Math.sqrt(d)) / Math.sqrt(rate);
  const end = Math.min(splitStart, recover.start + seconds);
  return end > recover.end ? { ...recover, end } : recover;
}

/** Position at the split derived from the previous stroke and the time of
 * player contact. Both candidate sides start the decision from the same base. */
export function receivingBase(previous: MotionEvent, releaseTime: number, next?: MotionEvent) {
  const start = movementRelease(previous);
  const landing = releaseTime + RECEIVE_REACTION_SECONDS;
  const reset = start < previous.end ? .22 / Math.min(1.5, previous.movementRate ?? 1) : 0;
  const splitStart = Math.max(landing - RECEIVE_SPLIT_SECONDS, start + reset);
  const splitEnd = Math.max(landing, splitStart + .21);
  let target = recoveryCenter(previous);
  // In a fixed-side exercise the player knows the feeding lane in
  // advance. Make space on recovery instead of running through the
  // bounce and reversing the unit turn. Never use the sampled bounce
  // or the eventual intercept to anticipate an automatic return.
  const lane = next?.incomingContact?.practiceLaneX;
  if (lane !== undefined && next?.stance && !previous.home) {
    const side = (next.hand === 'right' ? 1 : -1) * (next.clip.startsWith('forehand') ? 1 : -1);
    const space = (lane - target.x) * side;
    if (space < .68) target = { ...target, x: lane - side * .68 };
  }
  const d = horizontalDistance(previous.root, target);
  const distance = reachableDistance(splitStart - start, previous.movementRate ?? 1, previous.replay);
  const center = d > 0 ? between(previous.root, target, distance / d) : target;
  return { center, splitStart, splitEnd };
}

function receive(previous: MotionEvent, next: MotionEvent, arrival: MotionEvent | undefined): RecoveryPlan {
  const cue = next.incomingContact!.releaseTime;
  const start = movementRelease(previous);
  const rate = previous.movementRate ?? 1, approachRate = next.movementRate ?? rate;
  const { center, splitStart, splitEnd } = receivingBase(previous, cue, next);
  const recover = leg(previous.root, center, previous.yaw, Math.PI, rate, 'recover', start,
    undefined, start < previous.end ? .4 / Math.min(1.5, rate) : 0, previous.replay);
  // A player still covering the angle can split on the move. Take the
  // last fraction of the route in flight, independent of the next side.
  const moving = recover.end > splitStart - .22 && horizontalDistance(previous.root, center) > .42;
  const recovery = quietRecovery({ ...recover, departure: start < previous.end ? previous : undefined,
    end: moving ? splitStart : Math.min(recover.end, splitStart),
    splitLanding: moving ? splitEnd : undefined }, splitStart, rate);
  const approach = leg(center, next.root, Math.PI, next.yaw, approachRate, 'approach', splitEnd, arrival, 0, next.replay);
  const turnTime = (next.clip.endsWith('volley') ? .21 : .33) / next.rate;
  const earliest = splitEnd + Math.max(duration(approach), turnTime);
  const end = Math.max(earliest, next.start);
  // Only a longer run needs a second push. On a body ball the player can
  // absorb the landing, read the bounce and make one spacing adjustment.
  const move = duration(approach);
  const room = end - splitEnd;
  const gather = horizontalDistance(center, next.root) > 1.3 && room > 1.31 * move && room - move > .25
    ? Math.max(.3, .88 * move / room) : undefined;

  // A few interceptions (notably serve-and-volley) require continuing an
  // attack. Only allow this route if even a maximum-effort split cannot reach
  // the chosen point. Keep the physical deadline and the same committed side.
  const attack = previous.clip.startsWith('serve') && previous.tossEnabled && next.root.z < previous.root.z - 3;
  if (attack || earliest > next.start + 1e-8) {
    const fast = receivingBase({ ...previous, movementRate: 3, rate: 3 }, cue, next);
    const sourceTime = (next.contactTime - next.start) * next.rate;
    const available = next.contactTime - sourceTime / 3 - fast.splitEnd;
    if (attack || courtTravel(horizontalDistance(fast.center, next.root), 3, next.replay).duration > available + 1e-8) {
      const path = leg(previous.root, next.root, previous.yaw, next.yaw, approachRate, 'approach', start, arrival, turnTime, next.replay);
      const end = Math.max(start + duration(path), cue + turnTime, next.start);
      const depart = attack || start < previous.end ? start : Math.max(start, Math.min(cue - .15, end - duration(path)));
      return {
        kind: 'direct', reception: 'continue', center: next.root,
        recover: { ...path, start: depart, end, departure: start < previous.end ? previous : undefined }, approach: null,
        splitStart: Math.max(depart, cue - .15), splitEnd: Math.min(end, cue + .15), end,
        requiredDuration: Math.max(duration(path), cue + turnTime - start),
      };
    }
  }
  return {
    kind: 'recovery', reception: 'react', center, splitStart, splitEnd, recover: recovery,
    approach: { ...approach, launch: true, gather, end }, end, requiredDuration: earliest - start,
  };
}

/** One planner for the interval solver and absolute-time playback. */
export function planRecovery(previous: MotionEvent, next?: MotionEvent): RecoveryPlan {
  const plan = recoveryTiming(previous, next);
  if (!next?.stance || !next.entryTime) return plan;
  // A demonstration can wait at home before a short approach. That
  // time is available to set up the feet. A live return has to be read
  // first, so only its actual approach can fund another step.
  const spare = next.incomingContact ? 0 : next.start - movementRelease(previous) - plan.requiredDuration;
  return plan.approach ? { ...plan, approach: arriveInStance(plan.approach, spare) }
    : { ...plan, recover: arriveInStance(plan.recover, spare) };
}

/** The interval and bounce searches need only the route and deadline.
 * Fit the feet once on the chosen route, after both clocks are final. */
export function recoveryTiming(previous: MotionEvent, next?: MotionEvent): RecoveryPlan {
  const start = movementRelease(previous);
  const arrival = next?.entryTime ? next : undefined;
  if (next?.incomingContact) return receive(previous, next, arrival);
  const rate = previous.movementRate ?? 1;
  const approachRate = next?.movementRate ?? rate;
  const splitSeconds = SPLIT_SECONDS / rate;
  const center = recoveryCenter(previous);
  const recover = { ...leg(previous.root, center, previous.yaw, Math.PI, rate, 'recover', start,
    undefined, start < previous.end ? .4 / Math.min(1.5, rate) : 0, previous.replay),
    departure: start < previous.end ? previous : undefined };
  const minPrep = arrival ? (arrival.clip.endsWith('volley') ? .4 : .48) / arrival.rate : 0;
  const approach = next ? leg(center, next.root, Math.PI, next.yaw, approachRate, 'approach', 0, arrival, minPrep, next.replay) : null;
  const requiredDuration = duration(recover) + splitSeconds + (approach ? duration(approach) : 0);
  const advance = next && previous.clip.startsWith('serve') && previous.tossEnabled && next.root.z < previous.root.z - 3;
  if (next && (previous.recoveryPolicy === 'direct' ||
    previous.recoveryPolicy === 'auto' && (advance || next.start - start + 1e-7 < requiredDuration))) {
    const direct = leg(previous.root, next.root, previous.yaw, next.yaw, approachRate, 'approach', start, arrival, minPrep, next.replay);
    const end = Math.max(next.start, direct.end);
    const early = start < previous.end;
    return { kind: 'direct', center: next.root,
      recover: early || advance ? { ...direct, end, departure: early ? previous : undefined } : ending(direct, end),
      approach: null, splitStart: end, splitEnd: end, end, requiredDuration: duration(direct) };
  }
  const end = Math.max(start + requiredDuration, next?.start ?? 0, next ? 0 : previous.end);
  const splitEnd = end - (approach ? duration(approach) : 0);
  // The reset interval also covers unlinked demonstration feeds. Don't
  // bounce in place on the way to serve or stretch a hop to a whole second.
  const moving = approach && horizontalDistance(center, approach.to) >= .015;
  const split = moving && !next?.tossEnabled ? Math.min(.39, splitSeconds) : 0;
  return { kind: 'recovery', center, requiredDuration, end, recover: quietRecovery(recover, splitEnd - split, rate),
    splitStart: splitEnd - split, splitEnd,
    approach: approach && { ...ending(approach, end), launch: !!split } };
}
