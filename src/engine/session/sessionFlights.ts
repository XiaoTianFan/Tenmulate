import type { CompiledRepetition, CompiledSession } from './compileSession';
import type { ScheduledDrillFlight } from './compilePlayerDrill';
import type { RallyReturn } from './returnFlight';
import type { ResolvedTrajectory } from '../trajectory/physics';

export type SessionFlight = Readonly<{
  trajectory: ResolvedTrajectory; time: number; endTime: number; phase: 'outgoing' | 'return'; index: number;
}>;

/** Repetitions and scheduled flights both have ordered absolute launch
 * times. Read from that timeline even on a seek across multiple shots. */
function after(entries: readonly { startTime: number }[], time: number) {
  let lo = 0, hi = entries.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (entries[mid].startTime <= time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function lastStarted<T extends { startTime: number }>(entries: readonly T[], time: number): T | undefined {
  return entries[after(entries, time) - 1];
}

const markerDuration = .6, markerFade = .2;

/** Sample an actual first impact on the simulation clock. Keep the mark for
 * 400 ms, then fade for 200 ms. A volley can cut off the predicted bounce. */
export function bounceMarkerAt(trajectory: ResolvedTrajectory, start: number, time: number, end = Infinity) {
  const bounce = trajectory.events.find(event => event.type === 'bounce');
  if (!bounce) return null;
  const impact = start + bounce.time;
  if (impact > end + 1e-8 || time < impact || time >= impact + markerDuration) return null;
  return { point: bounce.position, zone: trajectory.intent.landingZone ?? null,
    opacity: Math.min(1, (impact + markerDuration - time) / markerFade) };
}

/** A mark can outlive a short hop into a half-volley. Look back to the
 * launch, independent of the trajectory line or currently visible ball. */
export function sessionBounceMarker(session: CompiledSession, time: number, rep: CompiledRepetition | undefined,
  owner: ScheduledDrillFlight['owner'] = 'opponent') {
  const flights = session.scheduledFlights;
  if (flights) {
    for (let i = after(flights, time) - 1; i >= 0; i--) {
      const flight = flights[i]!;
      if (flight.endTime + markerDuration <= time) break;
      if (flight.owner === owner) return bounceMarkerAt(flight.trajectory, flight.startTime, time, flight.endTime);
    }
    return null;
  }
  if (!rep || owner !== 'opponent') return null;
  return bounceMarkerAt(rep.trajectory, rep.startTime, time, outgoingFlightEnd(session, rep));
}

/** The stadium board holds the resolved launch pace, including the
 * player-side reply, until another ball leaves the strings. */
export function lastLaunchSpeed(session: CompiledSession, time: number, repetition?: CompiledRepetition) {
  if (session.scheduledFlights) return lastStarted(session.scheduledFlights, time)?.trajectory.resolved.launchSpeedKmh;
  if (!repetition || repetition.startTime > time) return;
  const reply = repetition.rallyReturn;
  const shot = reply && time >= repetition.startTime + reply.contactTime ? reply : repetition;
  return shot.trajectory.resolved.launchSpeedKmh;
}

/** Absolute cutoff for a rendered feed, including a volley before its first bounce. */
export function outgoingFlightEnd(session: CompiledSession, rep: CompiledRepetition) {
  const end = rep.startTime + (rep.rallyReturn?.contactTime ?? rep.trajectory.samples.at(-1)!.time);
  return session.mode === 'drill' ? Math.min(end, session.repetitions[rep.index + 1]?.startTime ?? Infinity) : end;
}

/** Keep the compiler's grouping so a terminal landing cannot fall just past session.duration. */
export function returnFlightEnd(startTime: number, rally: RallyReturn) {
  return startTime + (rally.contactTime + rally.duration);
}

// Two independently shifted timestamps can differ by a few ulps. Use
// the new flight's start as the shared, half-open boundary. Subtracting a
// tolerance from every end hides the ball for one frame on exact-rate seeks.
function handoff(end: number, next?: number) {
  return next !== undefined && Math.abs(next - end) < 1e-8 ? next : end;
}

// A long, slow feed can still be visible after a later short one ends.
// Bound the search by the longest flight (including the return) in this
// immutable batch. Launch times are sorted, landing times need not be.
type Launches = readonly (ScheduledDrillFlight | CompiledRepetition)[];
const windows = new WeakMap<Launches, number>();
function firstPossible(entries: Launches, time: number) {
  if (entries.length < 16) return 0;
  let window = windows.get(entries);
  if (window === undefined) {
    window = 0;
    for (const launch of entries) {
      const duration = 'endTime' in launch ? launch.endTime - launch.startTime
        : launch.rallyReturn ? launch.rallyReturn.contactTime + launch.rallyReturn.duration
        : launch.trajectory.samples.at(-1)!.time;
      window = Math.max(window, duration);
    }
    windows.set(entries, window);
  }
  return after(entries, time - window - 2e-8);
}

export function sessionFlights(session: CompiledSession, time: number): SessionFlight[] {
  const flights: SessionFlight[] = [];
  const scheduled = session.scheduledFlights;
  if (scheduled) {
    for (let i = firstPossible(scheduled, time); i < scheduled.length; i++) {
      const flight = scheduled[i]!;
      if (time < flight.startTime) break;
      if (time >= flight.endTime + 1e-8) continue;
      const endTime = handoff(flight.endTime, scheduled[i + 1]?.startTime);
      if (time < endTime) flights.push({ trajectory: flight.trajectory, time: time - flight.startTime,
        endTime, phase: flight.owner === 'player' ? 'return' : 'outgoing', index: flight.eventIndex });
    }
    return flights;
  }
  for (let i = firstPossible(session.repetitions, time); i < session.repetitions.length; i++) {
    const rep = session.repetitions[i]!;
    const age = time - rep.startTime, rally = rep.rallyReturn;
    if (age < 0) break;
    if (rally && time >= rep.startTime + rally.contactTime) {
      const endTime = handoff(returnFlightEnd(rep.startTime, rally), session.repetitions[rep.index + 1]?.startTime);
      if (time < endTime) flights.unshift({
        trajectory: rally.trajectory, time: Math.max(0, age - rally.contactTime), endTime, phase: 'return', index: rep.index,
      });
    } else if (age <= (rally?.contactTime ?? rep.trajectory.samples.at(-1)!.time)) {
      if (session.mode === 'drill' && time >= (session.repetitions[rep.index + 1]?.startTime ?? Infinity)) continue;
      flights.unshift({ trajectory: rep.trajectory, time: age, endTime: outgoingFlightEnd(session, rep), phase: 'outgoing', index: rep.index });
    }
  }
  return flights;
}
