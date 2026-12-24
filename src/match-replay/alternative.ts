import type { MatchPackage, Point, Shot } from '../../collaboration/match/decode.mjs';
import { simulationAnchor, type SimulationAnchor, type ViewShot } from '../../collaboration/match/view.mjs';
import { COURT, type SurfaceId } from '../domain/court';
import { resolveCourtFlight } from '../engine/session/courtFlight';
import { netHeightAt } from '../engine/trajectory/physics';
import { validFeet } from './camera';
import { vec, type Flight, type Knot } from './flight';

export type Choice = 'cross' | 'line' | 'wide' | 't';
export type Alternative = {
  anchor: SimulationAnchor;
  choice: Choice;
  flight: Flight;
  durationMs: number;
  paceKmh: number;
};

export function options(shot: Shot, hit: ViewShot | undefined, viewer: string, surface: string): readonly Choice[] {
  return hit?.actor === viewer ? hitterChoices(shot, hit, viewer, surface) : [];
}

// Also check the far player's evidence before inviting a switch of viewpoint.
// Horizontal distances are invariant to switching ends. Depth changes sign.
export function hitterChoices(shot: Shot, hit: ViewShot | undefined, viewer: string, surface: string): readonly Choice[] {
  const contact = hit?.samples?.[0];
  // A local opening has no shared simulation anchor.
  if (shot.stroke === 'serve' && shot.attempt === null) return [];
  if (!hit || !contact || surface === 'other' || surface === 'unknown') return [];
  const near = hit.actor === viewer;
  const feet = near ? hit.viewer : hit.opponent;
  if (!validFeet(feet, near)) return [];
  const [, x, y, depth] = contact;
  const z = near ? depth : -depth;
  if (z > -.3 || z < -19 || Math.abs(x) > 10 || y < .15 || y > 3.8 ||
      Math.hypot(x - feet[0], depth - feet[2]) > 2.5) return [];
  if (shot.stroke === 'serve') {
    // The server's feet determine the service box, even on a toss across the centre line.
    return Math.abs(feet[0]) > .02 && z < -9 && y >= 1.8 ? ['wide', 't'] : [];
  }
  return ['forehand', 'backhand', 'overhead'].includes(shot.stroke) ? ['cross', 'line'] : [];
}

/** A branch only simulates the chosen stroke. Neither a reply nor an outcome
 * can be inferred after a different placement. All times use the anchor clock. */
export function simulate(bundle: MatchPackage, point: Point, index: number, hit: ViewShot, viewer: string, choice: Choice): Alternative | null {
  const shot = point.shots[index], surface = bundle.data.surface;
  if (!shot || hit.shotId !== shot.shotId || !options(shot, hit, viewer, surface).includes(choice)) return null;
  const anchor = simulationAnchor(bundle, viewer, point.pointId, shot.shotId);
  const source = vec(anchor.contact);
  const serve = shot.stroke === 'serve';
  const side = Math.sign((serve ? hit.viewer![0] : source.x) || hit.viewer![0] || 1);
  const target = serve ? { x: -side * (choice === 'wide' ? 3.55 : .42), z: 5.75 }
    : { x: (choice === 'cross' ? -side : side) * 3.25, z: choice === 'cross' ? 9.65 : 10.25 };
  const distance = Math.hypot(target.x - source.x, target.z - source.z);
  const speeds = serve ? [155, 132, 176] : [Math.max(60, Math.min(118, distance * 4.7)), 82, 110];
  for (const launchSpeedKmh of speeds) {
    const resolved = resolveCourtFlight({
      source, target, surface: surface as SurfaceId, launchSpeedKmh, trajectoryMode: 'natural',
      shotType: serve ? 'serve' : 'groundstroke', spin: serve ? 'flat' : 'topspin',
    }, undefined, 'first-playable');
    const net = resolved.events.find(e => e.type === 'net-crossing');
    const bounce = resolved.events.find(e => e.type === 'bounce');
    if (!net || !bounce || net.time >= bounce.time || net.position.y < netHeightAt(net.position.x) + COURT.ballRadius ||
        Math.hypot(target.x - bounce.position.x, target.z - bounce.position.z) > .32) continue;
    const tMs = anchor.tMs + bounce.time * 1000;
    const { x, y, z } = bounce.position;
    // Insert the solver's exact crossing of the floor between integrator ticks.
    const samples: Knot[] = resolved.samples.filter(s => s.time < bounce.time + .32 && Math.abs(s.time - bounce.time) > 1e-6)
      .map(({ time, position: p }) => [anchor.tMs + time * 1000, p.x, p.y, p.z]);
    samples.push([tMs, x, y, z]);
    samples.sort((a, b) => a[0] - b[0]);
    return {
      anchor, choice, durationMs: Math.ceil(bounce.time * 1000 + 540),
      paceKmh: Math.round(resolved.resolved.launchSpeedKmh),
      flight: { basis: null, samples, bounce: { tMs, floor: [x, 0, z] } },
    };
  }
  return null;
}
