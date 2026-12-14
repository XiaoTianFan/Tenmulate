import { COURT } from '../../domain/court';
import type { OpponentContactTiming, ReturnShotConfiguration, ShotFamily } from '../../content/types';
import type { Vec3 } from '../../domain/vector';
import { bounceInLandingZone, type LandingZone } from '../trajectory/landingZone';
import { netHeightAt, type FlightSample, type ResolvedTrajectory } from '../trajectory/physics';
import { familyContact, resolveCourtFlight } from './courtFlight';
import { resolveReturnShot, RETURN_SHOT_PROFILES, returnShotContacts } from './returnShot';
import { bounceContactCost, bounceContactPreference, contactsForTiming } from './bounceContact';
import { CONTACT_COURT_LIMITS } from './playerCoverage';
import { fitDriveFlight, groundedOpponentContacts } from './opponentContact';
export type RallyReturn = Readonly<{ trajectory: ResolvedTrajectory; contactTime: number;
  duration: number; contactErrorM: number; speedRatio: number }>;

export type ReturnCandidate = Readonly<{ rally: RallyReturn; contact: FlightSample; source: Vec3; gap: number }>;

/** Deterministic alternatives inside the authored zone. The random point is
 * preferred, never a new constraint that makes the whole zone infeasible. */
export function* rallyZoneTargets(zone: LandingZone, preferred: { x: number; z: number }) {
  const seen = new Set<string>();
  for (const point of [preferred, ...[.5, .25, .75, 0, 1].flatMap(z =>
    [.5, .25, .75, 0, 1].map(x => ({ x: zone.minX + (zone.maxX - zone.minX) * x,
      z: zone.minZ + (zone.maxZ - zone.minZ) * z })))]) {
    const key = `${point.x}:${point.z}`;
    if (!seen.has(key)) { seen.add(key); yield point; }
  }
}

/** Solve in the trajectory solver's canonical half, then rotate the complete
 * physical flight 180 degrees. No endpoint snapping or retiming of the ball. */
function returnFlight(incoming: ResolvedTrajectory, contact: FlightSample, target: { x: number; z: number },
  zone: LandingZone, pace: number, shot: ReturnShotConfiguration, accepts: (flight: ResolvedTrajectory) => boolean): ResolvedTrajectory {
  const profile = RETURN_SHOT_PROFILES[shot.type];
  return resolveCourtFlight({ source: contact.position, target, landingZone: zone,
    family: shot.type, spin: shot.spin, spinRateRpm: shot.spinRateRpm ?? profile.rpm,
    launchSpeedKmh: pace, trajectoryMode: 'natural', minimumNetClearanceM: profile.clearance,
    surface: incoming.intent.surface, windVelocity: incoming.intent.windVelocity,
    bounceFactor: incoming.intent.bounceFactor,
  }, accepts);
}

/** Bounded flight search. The compiler checks opponent/camera feasibility before
 * accepting a contact. The sampled bounce target stays fixed across candidates. */
export function returnPlanCandidates(incoming: ResolvedTrajectory, family: ShotFamily, zone: LandingZone,
  target: { x: number; z: number }, preferredGap: number, configuration?: ReturnShotConfiguration, opponentTiming: OpponentContactTiming = 'descent',
  search: { accepts?: (candidate: ReturnCandidate) => boolean; contactCeiling?: number; driveFloor?: number; allContacts?: boolean;
    effort?: (candidate: ReturnCandidate) => number } = {}): ReturnCandidate[] {
  const { accepts, contactCeiling = Infinity, driveFloor = 0, allContacts, effort } = search;
  if (family === 'serve') return [];
  // A return landing must intersect the opponent's playable court. Avoid a
  // costly candidate scan for an explicitly impossible zone.
  if (zone.maxZ <= 0 || zone.minZ > COURT.halfLength || zone.minX > COURT.singlesWidth / 2
    || zone.maxX < -COURT.singlesWidth / 2) return [];
  const shot = resolveReturnShot(configuration, family), profile = RETURN_SHOT_PROFILES[shot.type];
  const contacts = contactsForTiming(incoming, shot.type, returnShotContacts(incoming, shot.type), shot.contactTiming);
  if (!contacts.length) return [];
  const playerPreference = bounceContactPreference(incoming, shot.type, shot.contactTiming);
  const playerCosts = new Map(contacts.map(contact => [contact.time, bounceContactCost(contact, playerPreference)]));
  const rank = (contact: FlightSample) => playerCosts.get(contact.time)! + Math.abs(contact.position.y - profile.height) * .15;
  const ranked = [...contacts].sort((a, b) => rank(a) - rank(b));
  // Nearby samples in one phase lead to nearly identical expensive flight fits.
  // Keep the preferred contact, plus the window's start when it is distinct.
  const selected = [ranked[0]!];
  if (Math.abs(contacts[0]!.time - selected[0]!.time) > .1) selected.push(contacts[0]!);
  if (allContacts) selected.push(...ranked.filter(contact => !selected.includes(contact)));
  const preferred = shot.paceKmh ?? profile.pace;
  const results: { candidate: ReturnCandidate; score: number; pickup: number }[] = [];
  for (const contact of selected) {
    const candidatesForFlight = (flight: ResolvedTrajectory): ReturnCandidate[] => {
      if (flight.solution?.status === 'unreachable') return [];
      const net = flight.events.find(e => e.type === 'net-crossing');
      const bounce = flight.events.find(e => e.type === 'bounce');
      if (!net || net.position.y < netHeightAt(net.position.x) + COURT.ballRadius + .05 || !bounce
        || bounce.position.z <= 0 || bounce.position.z > COURT.halfLength || Math.abs(bounce.position.x) > COURT.singlesWidth / 2
        || !bounceInLandingZone(zone, bounce.position)) return [];
      const end = flight.events.find(e => e.type === 'second-bounce')?.time ?? Infinity;
      const eligible = (s: FlightSample) => s.time > net.time && s.time < end && s.position.z > .3
        && s.position.z <= CONTACT_COURT_LIMITS.halfLength && Math.abs(s.position.x) <= CONTACT_COURT_LIMITS.halfWidth
        && familyContact(s, family) && (family !== 'volley' || s.position.z < COURT.serviceLineFromNet);
      const samples = flight.samples.filter(eligible);
      // Include the precise requested clock when it lies inside a legal segment.
      const desired = preferredGap - contact.time;
      const upper = flight.samples.findIndex(s => s.time >= desired);
      if (upper > 0) {
        const a = flight.samples[upper - 1]!, b = flight.samples[upper]!;
        if (eligible(a) && eligible(b)) {
          const t = (desired - a.time) / (b.time - a.time);
          const mix = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
          samples.push({ time: desired, position: mix(a.position, b.position), velocity: mix(a.velocity, b.velocity), bounced: a.bounced });
        }
      }
      return groundedOpponentContacts(flight, family, samples, opponentTiming, contactCeiling).map(sample => {
        // A later sample is a genuine intercept along this flight, not a new emitter.
        return { source: sample.position, contact: sample, gap: contact.time + sample.time,
          rally: { contactTime: contact.time, duration: sample.time, contactErrorM: 0,
            speedRatio: flight.resolved.launchSpeedKmh / preferred,
            trajectory: flight } };
      });
    };
    // Timing selects a real intercept; it cannot lower the requested launch
    // energy again and turn a groundstroke into a lob just to fill an interval.
    for (const factor of shot.type === 'groundstroke' ? [1] : [1, .8, 1.2]) {
      const playable = (f: ResolvedTrajectory, minimum: number) => candidatesForFlight(f)
        .some(c => c.source.y >= minimum && (!accepts || accepts(c)));
      const flight = fitDriveFlight(driveFloor, minimum => returnFlight(incoming, contact, target, zone,
        preferred * factor, shot, f => playable(f, minimum)), playable);
      const preference = bounceContactPreference(flight, family, opponentTiming);
      // Evaluate the body route once per intercept, never inside a sort comparator.
      const ranked = candidatesForFlight(flight).map(candidate => {
        // Choose any connected drive above a defensive pickup. Keep the
        // low candidates in reserve when the next shot cannot connect.
        const pickup = candidate.source.y < driveFloor ? 1 : 0;
        const score = Math.abs(candidate.gap - preferredGap) * .2 + Math.abs(1 - candidate.rally.speedRatio) * .12
          + (playerCosts.get(candidate.rally.contactTime) ?? 0)
          + bounceContactCost(candidate.contact, preference)
          + (effort ? effort(candidate)
            : Math.abs(candidate.source.y - (family === 'overhead' ? 2.3 : family === 'half-volley' ? .5 : 1.05)) * .04);
        return { candidate, score, pickup };
      });
      if (!accepts) results.push(...ranked);
      else {
        // The full-link fallback can require a physics solve per contact.
        const best = ranked.sort((a, b) => a.pickup - b.pickup || a.score - b.score).find(r => accepts(r.candidate));
        if (best) results.push(best);
      }
    }
    // The complete fallback scans every legal simulation sample if necessary,
    // stopping as soon as a flight satisfies the caller's full link contract.
    if (allContacts && results.length) break;
  }
  return results.sort((a, b) => a.pickup - b.pickup || a.score - b.score).map(r => r.candidate);
}

/** Trim only the accepted flight. Candidate scans share immutable simulation data. */
export function finishReturn(candidate: ReturnCandidate): RallyReturn {
  const { rally, contact } = candidate, flight = rally.trajectory;
  return { ...rally, trajectory: { ...flight,
    samples: [...flight.samples.filter(s => s.time < contact.time), contact],
    events: flight.events.filter(e => e.time <= contact.time) } };
}
