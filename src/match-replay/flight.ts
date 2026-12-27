import type { Position, ViewShot } from '../../collaboration/match/view.mjs';
import type { Vec3 } from '../domain/vector';

export type Knot = readonly [ms: number, ...Position];
export type Flight = Pick<ViewShot, 'samples' | 'bounce' | 'basis'> & {
  /** A short inferred rebound may join two confirmed contacts in a complete rally. */
  rebound?: Knot;
};
export type BallState = {
  ball: Vec3 | null;
  evidence: 'sample' | 'estimate' | 'rebound' | 'missing';
};
export const vec = ([x, y, z]: Position): Vec3 => ({ x, y, z });
export const knotPosition = (k: Knot): Vec3 => ({ x: k[1], y: k[2], z: k[3] });

/** Half-open shot intervals. At the exact next contact the new shot owns the ball. */
export function lastAt<T>(items: readonly T[], ms: number, time: (item: T) => number): number {
  let lo = 0, hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (time(items[mid]) <= ms) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

export function originalFlight(hit: ViewShot, next?: ViewShot): Flight {
  const end = hit.samples?.at(-1), contact = next?.samples?.[0];
  if (!end || !contact || hit.actor === next?.actor) return hit;
  return reboundsTo(end, hit.samples?.at(-2), contact, hit.bounce?.tMs)
    ? { ...hit, rebound: contact } : hit;
}

export function reboundsTo(end: Knot, prior: Knot | undefined, contact: Knot, bounce?: number) {
  const dt = (contact[0] - end[0]) / 1000;
  // Dense calibrated tracks stop just short of the next impact because
  // the next stroke owns that instant. Reject a reversal or an edit.
  if (bounce !== undefined && end[0] > bounce && dt > 0 && dt <= .08 && end[3] * contact[3] >= 0) {
    if (!prior || prior[0] < bounce || end[0] - prior[0] > 100) return false;
    const scale = (contact[0] - end[0]) / (end[0] - prior[0]);
    const residual = ([1, 2, 3] as const).map(d => contact[d] - end[d] - (end[d] - prior[d]) * scale);
    if (Math.hypot(...residual) <= .16 + 6 * dt * dt &&
        Math.hypot(contact[1] - end[1], contact[2] - end[2], contact[3] - end[3]) <= 52 * dt + .02) {
      return true;
    }
    return false;
  }
  if (end[0] !== bounce) return false;
  // Do not join an edit, an implausible jump, or a return on the wrong half.
  if (dt < .05 || dt > .85 || end[3] * contact[3] < 0 ||
      Math.hypot(contact[1] - end[1], contact[3] - end[3]) > 48 * dt ||
      Math.abs(contact[2] - end[2]) > 12 * dt) return false;
  return true;
}

// Preserve each anchor and avoid overshoots at extrema. A bounce is a corner,
// so slopes on opposite sides of the floor never influence each other.
const knotTime = (p: Knot) => p[0];
const maxSpanMs = 400;
const continuous = (a: Knot, b: Knot) => b[0] - a[0] <= maxSpanMs;
function interpolate(knots: readonly Knot[], i: number, ms: number, bounce?: number): Vec3 {
  const a = knots[i], b = knots[i + 1], before = knots[i - 1], after = knots[i + 2];
  const span = b[0] - a[0], t = (ms - a[0]) / span;
  const tangent = (m: number, n: number) => m * n <= 0 ? 0 : 2 * m * n / (m + n);
  const axis = (d: 1 | 2 | 3) => {
    const slope = (b[d] - a[d]) / span;
    const m = before && a[0] !== bounce && continuous(before, a)
      ? tangent(slope, (a[d] - before[d]) / (a[0] - before[0])) : slope;
    const n = after && b[0] !== bounce && continuous(b, after)
      ? tangent(slope, (after[d] - b[d]) / (after[0] - b[0])) : slope;
    return a[d] + (b[d] - a[d]) * t * t * (3 - 2 * t)
      + span * t * (1 - t) * (m * (1 - t) - n * t);
  };
  return { x: axis(1), y: axis(2), z: axis(3) };
}

function reboundAt(a: Knot, b: Knot, ms: number): Vec3 {
  const t = (ms - a[0]) / (b[0] - a[0]);
  return {
    x: a[1] + t * (b[1] - a[1]),
    y: a[2] + t * (b[2] - a[2]) + 4.905e-6 * (ms - a[0]) * (b[0] - ms),
    z: a[3] + t * (b[3] - a[3]),
  };
}

const missing: BallState = { ball: null, evidence: 'missing' };

export function ballAt(flight: Flight | undefined, ms: number): BallState {
  const samples = flight?.samples;
  if (!samples) return missing;
  const i = lastAt(samples, ms, knotTime), a = samples[i], b = samples[i + 1];
  if (!a) return missing;
  if (ms === a[0]) return { ball: knotPosition(a), evidence: flight.basis === 'measured' ? 'sample' : 'estimate' };
  if (b && continuous(a, b)) return { ball: interpolate(samples, i, ms, flight.bounce?.tMs), evidence: 'estimate' };
  if (!b && flight.rebound && ms < flight.rebound[0]) {
    return { ball: reboundAt(a, flight.rebound, ms), evidence: 'rebound' };
  }
  return missing;
}

/** Build the guide once per stroke using the exact same curve as playback.
 * A sparse, disconnected track must never be drawn as one continuous line. */
export function flightPath(flight: Flight): Float32Array | null {
  const samples = flight.samples;
  if (!samples || samples.length < 2) return null;
  const path: number[] = [];
  const add = ({ x, y, z }: Vec3) => path.push(x, y, z);
  add(knotPosition(samples[0]));
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    if (!continuous(a, b)) return null;
    const parts = Math.ceil((b[0] - a[0]) / 14);
    for (let j = 1; j < parts; j++) add(interpolate(samples, i - 1, a[0] + (b[0] - a[0]) * j / parts, flight.bounce?.tMs));
    add(knotPosition(b));
  }
  if (flight.rebound) {
    const last = samples[samples.length - 1], next = flight.rebound;
    for (let i = 1; i <= 20; i++) add(reboundAt(last, next, last[0] + (next[0] - last[0]) * i / 20));
  }
  return new Float32Array(path);
}
