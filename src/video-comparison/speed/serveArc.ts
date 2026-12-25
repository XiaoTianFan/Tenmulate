import type { FlightObservation } from './flightFit';
import type { Point } from './types';

/** Horizontal circular arc through the two fixed ends. Bend is signed
 * displacement at halfway in the (-dy, dx) direction, in metres. Using
 * arc length in the speed solver keeps its launch direction and path
 * consistent. This is an approximation of lateral curvature, not RPM. */
export function serveArc(dx: number, dy: number, bend: number) {
  const chord = Math.hypot(dx, dy),
    ux = dx / chord,
    uy = dy / chord;
  const half = 2 * Math.atan((2 * bend) / chord);
  const co = Math.cos(half),
    si = Math.sin(half);
  const radius = bend ? chord / (2 * si) : 0;
  const distance = bend ? radius * 2 * half : chord;
  const tangent: [number, number] = [ux * co - uy * si, uy * co + ux * si];
  return {
    distance,
    tangent,
    step: (travel: number) => {
      const angle = ((2 * travel) / distance - 1) * half;
      const along = bend ? chord / 2 + radius * Math.sin(angle) : travel;
      const across = bend ? radius * (Math.cos(angle) - co) : 0;
      return [ux * along - uy * across, uy * along + ux * across];
    }
  };
}

function xAt(path: Point[], f: number) {
  const k = Math.max(0, Math.min(path.length - 1, f * (path.length - 1)));
  const i = Math.floor(k);
  return path[i].x + (path[Math.ceil(k)].x - path[i].x) * (k - i);
}

/** Each intermediate mark independently votes for the signed bend
 * using the camera's local sensitivity to a 25 cm deflection.
 * Require distributed support, not a single misplaced pixel or two.
 * The lift solver still checks the complete two-axis residual. */
export function lateralBend(
  make: (bend: number) => { path: Point[]; distance: number },
  observations: FlightObservation[],
  width: number
) {
  if (observations.length < 4) return 0;
  const flat = make(0),
    probe = make(0.25);
  const votes = observations.flatMap((p) => {
    if (p.fraction < 0.06 || p.fraction > 0.94) return [];
    const origin = xAt(flat.path, p.fraction);
    const slope = (xAt(probe.path, p.fraction) - origin) * width * 4;
    if (Math.abs(slope) < 8) return [];
    const residual = (p.x - origin) * width;
    return [{ bend: residual / slope, slope, residual, p }];
  });
  if (votes.length < 4) return 0;
  votes.sort((a, b) => a.bend - b.bend);
  const median =
    (votes[Math.floor(votes.length / 2)].bend + votes[Math.floor((votes.length - 1) / 2)].bend) / 2;
  const consistent = votes.filter(
    (v) => v.bend * median > 0 && Math.abs(v.residual - v.slope * median) < 2 * v.p.sigma
  );
  const times = consistent.map((v) => v.p.fraction);
  if (
    new Set(consistent.map((v) => v.p.frame)).size < Math.max(4, observations.length * 0.7) ||
    Math.min(...times) > 0.35 ||
    Math.max(...times) < 0.65
  )
    return 0;
  let numerator = 0,
    denominator = 0;
  for (const { slope, residual, p } of consistent) {
    numerator += (slope * residual) / p.sigma ** 2;
    denominator += (slope / p.sigma) ** 2;
  }
  const bend = numerator / denominator;
  if (
    Math.abs(bend) > Math.min(0.9, flat.distance * 0.05) ||
    Math.abs(bend) < 0.04 ||
    bend * bend * denominator < 9
  )
    return 0;
  return bend;
}
