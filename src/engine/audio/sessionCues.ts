import { COURT } from '../../domain/court';
import type { Vec3 } from '../../domain/vector';
import type { CompiledSession } from '../session/compileSession';
import { feedPosition } from '../session/feedBall';
import { motionEvent, type MotionEvent } from '../session/opponentTimeline';
import { outgoingFlightEnd, returnFlightEnd } from '../session/sessionFlights';
import type { ResolvedTrajectory } from '../trajectory/physics';

export type TimedCue = Readonly<{ time: number; kind: 'contact' | 'bounce' | 'footwork' }>;
export type SpatialCue = TimedCue & Readonly<{
  id: string; position?: Vec3; speedKmh?: number; family?: string; spin?: string; secondaryBounce?: true;
}>;

/** Both playback and preview use the solved trajectory, never a guessed bounce time. */
export function appendFlightCues(cues: SpatialCue[], trajectory: ResolvedTrajectory, id: number | string, start: number, end = Infinity) {
  const { intent, resolved } = trajectory;
  cues.push({ id: `contact:${id}`, time: start, kind: 'contact', position: intent.source,
    family: intent.family ?? intent.shotType, spin: intent.spin, speedKmh: resolved.launchSpeedKmh });
  trajectory.events.forEach((event, index) => {
    const secondary = event.type === 'second-bounce';
    const time = start + event.time;
    // Relative flight ages can round the last bounce just beyond the absolute cutoff.
    if ((!secondary && event.type !== 'bounce') || time - end > 1e-8) return;
    const { position, speedKmh } = event;
    // The solver continues beyond the modeled court and has no wall collisions.
    if (secondary && (Math.abs(position.x) > COURT.doublesWidth / 2 + COURT.internationalSideRunoff
      || Math.abs(position.z) > COURT.halfLength + COURT.internationalBackRunoff)) return;
    cues.push({ id: `bounce:${id}:${index}`, time: Math.min(time, end), kind: 'bounce', position, speedKmh,
      ...(secondary ? { secondaryBounce: true } : {}) });
  });
}

/** The hand-fed ball shares the shot's contact, but has its own soft
 * court impact before any outgoing flight exists. */
export function feedBounceCue(event: MotionEvent, offset = 0): SpatialCue | undefined {
  if (!event.feed) return;
  const time = event.contactTime - event.feed.rise + offset;
  return { id: `feed:${event.index}:${Math.round(time * 1000)}`, kind: 'bounce', time,
    position: feedPosition(event, -event.feed.rise), speedKmh: event.feed.speedKmh };
}

/** Clip impacts to the same handoffs as sessionFlights. Independent feeds may overlap. */
export function spatialSessionCues(session: CompiledSession): SpatialCue[] {
  const cues: SpatialCue[] = [];
  for (const rep of session.repetitions ?? []) {
    if (!rep.openingFeed) continue;
    const bounce = feedBounceCue(motionEvent(rep));
    if (bounce) cues.push(bounce);
  }
  if (session.scheduledFlights) {
    session.scheduledFlights.forEach((flight, index) =>
      appendFlightCues(cues, flight.trajectory, index, flight.startTime, flight.endTime));
    session.playerEvents?.forEach((event, index) => cues.push({
      id: `footwork:${index}`, time: Math.max(0, event.startTime - .55), kind: 'footwork',
    }));
  } else {
    let flight = 0;
    session.repetitions.forEach((rep, index) => {
      const { trajectory, startTime, rallyReturn } = rep;
      appendFlightCues(cues, trajectory, flight++, startTime, outgoingFlightEnd(session, rep));
      if (rallyReturn) {
        const handoff = startTime + rallyReturn.contactTime;
        appendFlightCues(cues, rallyReturn.trajectory, flight++, handoff, returnFlightEnd(startTime, rallyReturn));
      }
      const response = rallyReturn?.contactTime ?? trajectory.events.find(event => event.type === 'receiver-plane')?.time;
      if (response !== undefined) cues.push({
        id: `footwork:${index}`, time: startTime + Math.max(.08, response - .55), kind: 'footwork',
      });
    });
  }
  return cues.sort((a, b) => a.time - b.time);
}

export const sessionCues = (session: CompiledSession): TimedCue[] =>
  spatialSessionCues(session).map(({ time, kind }) => ({ time, kind }));

const none: readonly never[] = [];
/** Timelines are sorted. Find the crossed interval without scanning every shot each frame. */
export function crossedCues<T extends TimedCue>(cues: readonly T[], previous: number, current: number, opening = false): readonly T[] {
  if (current < previous || (!opening && current === previous) || current - previous > .2) return none;
  let first = 0, end = cues.length;
  if (!opening) {
    while (first < end) {
      const mid = (first + end) >>> 1;
      if (cues[mid]!.time <= previous) first = mid + 1;
      else end = mid;
    }
  }
  end = first;
  while (end < cues.length && cues[end]!.time <= current) end++;
  return first === end ? none : cues.slice(first, end);
}
