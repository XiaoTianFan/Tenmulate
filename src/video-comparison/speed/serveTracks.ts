import { atDepth, atHeight, COURT, project } from './geometry';
import { cameraPoint, projectImage } from './lens';
import { leastSquares } from './projective';
import type { Observation, Spot } from './serveMotion';
import type { Camera, Point, ServeSetup } from './types';

export type View = { width: number; height: number; camera?: Camera; contactDepth: number };
export type Hit = { i: number; t: number; point: Spot };
export type Track = {
  seed: Hit;
  points: Hit[];
  weight: number;
  velocity: Point;
  gravity: number;
  end: ServeSetup['servingEnd'];
  depth: number;
};
export const distance2 = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
export const confidence = (p: Spot) => Math.min(1, Math.log(1 + p.strength / 50) * 0.42) + p.yellow * 0.55;
export const normalized = ({ width, height }: View, p: Point) => ({ x: p.x / width, y: p.y / height });
const depth = (camera: Camera, [x, y, z]: number[]) => {
  const d = camera.p[2];
  return d[0] * x + d[1] * y + d[2] * z + d[3];
};

/** Gate on the *fitted* centres as well as on the initial pixels.
 * Projecting a return as if it were an overhead toss can otherwise
 * produce an exceptionally smooth track with a totally spurious speed. */
export function plausibleServe(view: View, end: Track['end'], a: Point, b: Point, seconds: number) {
  const { camera, contactDepth } = view;
  if (!camera) return false;
  try {
    const far = end === 'far';
    const [sx, sy, z] = atDepth(
      camera.p,
      cameraPoint(camera, normalized(view, a)),
      far ? COURT.length - contactDepth : contactDepth
    );
    const [x, y] = atHeight(camera.p, cameraPoint(camera, normalized(view, b)), COURT.ballRadius);
    const depth = far ? COURT.net - y : y - COURT.net;
    const mean = Math.hypot(x - sx, y - sy) / seconds;
    // Allow faults just outside the box, junior overheads and wide stances.
    // Underarm serves and ambiguous same-side tracks need manual review.
    return (
      z >= 1.85 &&
      z <= 3.9 &&
      Math.abs(sx) <= 5.6 &&
      Math.abs(x) <= 5.4 &&
      depth > 0.35 &&
      depth < 7.9 &&
      (Math.sign(sx) !== Math.sign(x) || Math.min(Math.abs(sx), Math.abs(x)) < 0.95) &&
      mean > 8 &&
      mean < 61
    );
  } catch {
    return false;
  }
}

// A ball coming toward a low camera can rebound without moving up
// in the image. Compare its motion with the local ground projection.
// Only accept such cases with a visible change in approach slope.
export function risingRebound(view: View, tr: Track, a: Point, b: Point, seconds: number, incoming: number) {
  const vy = tr.velocity.y;
  if (vy < -0.086 * view.height) return true;
  const { camera } = view;
  if (!camera || tr.end !== 'far' || incoming - vy < 0.24 * view.height) return false;
  try {
    const [x, y] = atHeight(camera.p, cameraPoint(camera, normalized(view, b)), COURT.ballRadius);
    const [sx, sy] = atDepth(
      camera.p,
      cameraPoint(camera, normalized(view, a)),
      COURT.length - view.contactDepth
    );
    const f = (0.06 * 0.6) / seconds;
    const ground = projectImage(camera, [x + f * (x - sx), y + f * (y - sy), COURT.ballRadius]);
    const rise = ground.y * view.height - b.y - vy * 0.06;
    const sideways = ground.x * view.width - b.x - tr.velocity.x * 0.06;
    return rise > Math.max(3, 0.009 * view.height) && Math.abs(sideways) < 0.025 * view.width;
  } catch {
    return false;
  }
}

function region(view: View, p: Point, end: Track['end'], toss: boolean) {
  const { camera, height, contactDepth } = view;
  const far = end === 'far',
    point = normalized(view, p);
  if (!camera) return;
  try {
    const image = cameraPoint(camera, point);
    const world = toss
      ? atDepth(camera.p, image, far ? COURT.length - contactDepth : contactDepth)
      : atHeight(camera.p, image, COURT.ballRadius);
    const [x, y, z] = world;
    if (toss) {
      if (Math.abs(x) > 5.6 || z < 1.76 || z > 4.0) return;
    } else if (Math.abs(x) > 5.65 || (far ? y < 2.3 || y > 11.55 : y < 12.2 || y > 21.5)) return;
    return {
      depth: depth(camera, world),
      gravity: 9.81 * height * (image.y - project(camera.p, [x, y, z + 1]).y)
    };
  } catch {
    return;
  }
}

export function closest(frame: Observation, q: Point, radius: number): Spot | undefined {
  let best: Spot | undefined,
    limit = radius * radius;
  for (const p of frame.spots) {
    const d = distance2(p, q);
    if (d < limit) {
      best = p;
      limit = d;
    }
  }
  return best;
}

/** Follow the descending toss backwards or the rising rebound forwards.
 * Pairs seed a short ballistic track. Score support across distinct pictures,
 * including weak returns against the white lines. */
function branch(rows: Observation[], view: View, seed: Hit, end: Track['end'], toss: boolean) {
  const { height, width } = view,
    { point: p, t, i } = seed;
  const area = region(view, p, end, toss);
  if (!area) return;
  const sign = toss ? -1 : 1,
    gravity = area.gravity;
  // Keep a little extra time on the far side. The first post-bounce
  // pictures often coincide with a white line or the top of the net.
  const reach = toss ? 0.25 : end === 'near' ? 0.208 : 0.165;
  const tol = Math.max(3, width * (toss ? 0.004 : 0.005));
  const towards = !toss && end === 'far';
  const neighbours: Hit[] = [];
  let near = i;
  for (let j = i + sign; rows[j]; j += sign) {
    const delta = rows[j].time - t;
    if (Math.abs(delta) > reach) break;
    near = j;
    if (Math.abs(delta) < 0.052 || Math.abs(delta) > (toss ? 0.21 : end === 'near' ? 0.19 : 0.14)) continue;
    for (const b of rows[j].spots) {
      const dx = b.x - p.x,
        dy = b.y - p.y;
      if (
        dy > (towards ? 0.24 * delta : toss ? -0.004 : -0.009) * height ||
        Math.abs(dx) > width * Math.abs(delta) * (toss ? 0.31 : 1.05)
      )
        continue;
      if (dy < -height * Math.abs(delta) * (toss ? 1.55 : 2.4)) continue;
      if (toss && confidence(b) < 0.39) continue;
      neighbours.push({ i: j, t: rows[j].time, point: b });
    }
  }
  let best: Track | undefined;
  for (const n of neighbours.slice(0, 35)) {
    const dt = n.t - t,
      vx = (n.point.x - p.x) / dt,
      vy = (n.point.y - p.y) / dt - 0.5 * gravity * dt;
    if (towards && vy > -0.086 * height && (Math.abs(vx) < 0.06 * width || confidence(p) < 0.7)) continue;
    if (toss && (vy < 0.055 * height || Math.abs(vx) > vy * 0.95 + 20)) continue;
    const hits = [seed];
    let score = confidence(p);
    for (let j = i + sign; j * sign <= near * sign; j += sign) {
      const frame = rows[j],
        d = frame.time - t;
      const q = { x: p.x + d * vx, y: p.y + d * (vy + 0.5 * d * gravity) };
      const b = closest(frame, q, tol);
      if (!b) continue;
      hits.push({ i: j, t: frame.time, point: b });
      score += (0.55 + confidence(b)) * (1 - (0.6 * distance2(b, q)) / tol ** 2);
    }
    const last = hits.at(-1)!;
    const span = Math.abs(last.t - t);
    if (
      hits.length < (toss ? 4 : 3) ||
      span < (toss ? 0.078 : 0.049) ||
      hits.length - 1 < Math.abs(i - last.i) * (toss ? 0.42 : 0.34)
    )
      continue;
    if (toss && hits.filter((h) => h.point.yellow > 0.28 || h.point.strength >= 275).length < 2) continue;
    if (best && best.weight >= score) continue;
    best = { seed, points: hits, weight: score, velocity: { x: vx, y: vy }, gravity, end, depth: area.depth };
  }
  if (!best) return;
  // The descending portion of a toss should be roughly vertical.
  if (toss && Math.abs(best.velocity.x) > Math.abs(best.velocity.y) * 0.69 + 12) return;

  // Reject the middle of a longer toss or rebound. A change of direction
  // can occur between two frames, so keep a one-picture overlap.
  const other = rows[i - 2 * sign];
  if (other && !toss) {
    const delta = other.time - t;
    const q = {
      x: p.x + delta * best.velocity.x,
      y: p.y + delta * (best.velocity.y + 0.5 * gravity * delta)
    };
    if (closest(other, q, tol * 0.95)) return;
  }
  return best;
}

export function tracks(rows: Observation[], view: View, toss: boolean) {
  const found: Track[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    for (const point of row.spots.slice(0, toss ? 18 : 42)) {
      if (toss ? point.y > view.height * 0.65 || confidence(point) < 0.42 : point.y < view.height * 0.21)
        continue;
      if (point.x < 0.04 * view.width || point.x > 0.96 * view.width) continue;
      for (const end of ['near', 'far'] as const) {
        const tr = branch(rows, view, { i, t: row.time, point }, end, toss);
        if (tr) found.push(tr);
      }
    }
  }
  // A short visible toss in the distance must not compete with every
  // moving shirt and racket on the near side for a place on the shortlist.
  const merit = (t: Track) =>
    toss ? (t.weight / Math.sqrt(t.points.length)) * confidence(t.seed.point) : t.weight;
  return found.sort((a, b) => merit(b) - merit(a)).slice(0, 1000);
}

export function fitBranch(tr: Track) {
  const points = tr.points;
  const times = points.map((p) => p.t - tr.seed.t);
  const m = times.map((t) => [1, t]);
  const [x, vx] = leastSquares(
    m,
    points.map((p) => p.point.x)
  );
  const [y, vy] = leastSquares(
    m,
    points.map((p, i) => p.point.y - 0.5 * times[i] ** 2 * tr.gravity)
  );
  return (t: number) => {
    const d = t - tr.seed.t;
    return { x: x + vx * d, y: y + d * (vy + 0.5 * tr.gravity * d) };
  };
}
