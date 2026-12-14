import type { ContactTiming, OpponentContactTiming, ShotFamily, StrokeChoice } from '../../content/types';
import type { FlightSample, ResolvedTrajectory } from '../trajectory/physics';

export type BounceContactPhase = 'rise' | 'apex' | 'descent' | 'air';
export type BounceContactPreference = Readonly<{ phase: BounceContactPhase; time: number }>;
/** Absolute exchange clock shared by flight playback and the receiving motion.
 * It is built before trimming, so the original bounce apex remains available. */
export type IncomingContact = Readonly<{
  releaseTime: number; contactTime: number; bounceTime?: number; apexTime?: number;
  /** First time the incoming ball crosses the net, on the same clock as release. */
  netTime?: number;
  /** Reference for the shoulder turn and a preview without a visible ball. */
  netPoint?: FlightSample['position'];
  fromLob?: boolean;
  /** Centre of a rehearsed feed zone, only for a prescribed racket side. */
  practiceLaneX?: number;
  phase: BounceContactPhase;
}>;

// A solve can test many intercepts on the same immutable flight. Retain
// relative times only, so each candidate can still use its own release clock.
type FlightTimes = Readonly<{ crossing?: ResolvedTrajectory['events'][number]; bounce?: number; apex?: number; end: number }>;
const timings = new WeakMap<ResolvedTrajectory, FlightTimes>();
function flightTimes(flight: ResolvedTrajectory): FlightTimes {
  const cached = timings.get(flight);
  if (cached) return cached;
  const crossing = flight.events.find(event => event.type === 'net-crossing');
  const bounce = flight.events.find(event => event.type === 'bounce')?.time;
  const end = flight.events.find(event => event.type === 'second-bounce')?.time ?? Infinity;
  let apex: FlightSample | undefined;
  for (const sample of flight.samples) {
    if (sample.time >= end) break;
    if (sample.bounced && (!apex || sample.position.y > apex.position.y)) apex = sample;
  }
  const times = { crossing, bounce, apex: apex?.time, end };
  timings.set(flight, times);
  return times;
}

export function incomingContact(flight: ResolvedTrajectory, contact: FlightSample, releaseTime: number,
  choice: StrokeChoice = 'auto'): IncomingContact {
  const { crossing, bounce, apex } = flightTimes(flight);
  const zone = choice !== 'auto' && flight.intent.landingZone;
  return { releaseTime, contactTime: releaseTime + contact.time, phase: bounceContactPhase(contact),
    ...(zone ? { practiceLaneX: (zone.minX + zone.maxX) / 2 } : {}),
    ...(crossing ? { netTime: releaseTime + crossing.time, netPoint: crossing.position } : {}),
    ...(flight.intent.family === 'lob' ? { fromLob: true } : {}),
    ...(bounce !== undefined ? { bounceTime: releaseTime + bounce } : {}),
    ...(apex !== undefined ? { apexTime: releaseTime + apex } : {}) };
}

export const normalizeContactTiming = (value: unknown): ContactTiming => value === 'rise' || value === 'apex' ? value : 'descent';
export const normalizeOpponentContactTiming = (value: unknown): OpponentContactTiming =>
  value === 'auto' ? 'auto' : normalizeContactTiming(value);
export const usesBounceContact = (family: ShotFamily): boolean => !['serve', 'volley', 'overhead'].includes(family);

/** Prefer the configured phase, defaulting to early descent. Times come
 * from the actual first bounce, before the second bounce; no flight is retimed. */
export function bounceContactPreference(flight: ResolvedTrajectory, family: ShotFamily, timing: OpponentContactTiming = 'descent'): BounceContactPreference | null {
  if (!usesBounceContact(family) || (timing === 'auto' && family !== 'half-volley')) return null;
  const { bounce, apex } = flightTimes(flight);
  if (bounce === undefined || apex === undefined) return null;
  const rise = apex - bounce;
  if (family === 'half-volley') return { phase: 'rise', time: bounce + Math.min(.1, rise * .25) };
  return timing === 'rise' ? { phase: 'rise', time: bounce + rise * .65 }
    : timing === 'apex' ? { phase: 'apex', time: apex }
      : { phase: 'descent', time: apex + Math.min(.2, rise * .28) };
}
/** Phase is a contact constraint; interval fitting cannot switch to an early
 * rebound to meet a short requested interval. Family-specific eligibility is
 * still enforced by the caller (half volleys have a fixed rising contact). */
export function contactsForTiming(flight: ResolvedTrajectory, family: ShotFamily, contacts: readonly FlightSample[], timing: OpponentContactTiming = 'descent'): FlightSample[] {
  if (!usesBounceContact(family)) return [...contacts];
  const phase = family === 'half-volley' ? 'rise' : timing;
  const { end } = flightTimes(flight);
  return contacts.filter(sample => sample.time < end
    && (phase === 'auto' ? sample.bounced : bounceContactPhase(sample) === phase));
}
export const bounceContactCost = (sample: FlightSample, preference: BounceContactPreference | null): number =>
  preference ? Math.abs(sample.time - preference.time) * 3 : 0;
export const bounceContactPhase = (sample: FlightSample): BounceContactPhase => !sample.bounced ? 'air'
  : Math.abs(sample.velocity.y) < .45 ? 'apex' : sample.velocity.y > 0 ? 'rise' : 'descent';
