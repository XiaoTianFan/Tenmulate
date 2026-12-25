import { netPost } from './courtPosts';
import { COURT } from './courtControls';
import { courtPaint, courtStripes, intersect, type Paint, type Stripe } from './courtPaint';
import { GROUND_KEYS, type CourtLine, type Line, type Point } from './types';

export type CourtSuggestion = { points: Line; span?: 'half' };
export type CourtSuggestions = Partial<Record<CourtLine, CourtSuggestion>>;
const depths = [0, COURT.nearService, COURT.farService, COURT.length];
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const finite = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y);
const mix = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
type Project = (x: number, y: number) => Point;
type Fit = { at: Project; score: number };

// Homography of two candidate singles sidelines and two transverse marks.
// X runs from 0 to 1 across the singles court, Y is distance in metres from
// the near baseline. The independent checks below use *other* markings.
function projection(a: Point, b: Point, c: Point, d: Point, start: number, end: number): Project {
  const dx = a.x - b.x - c.x + d.x,
    dy = a.y - b.y - c.y + d.y;
  const det = (b.x - d.x) * (c.y - d.y) - (b.y - d.y) * (c.x - d.x);
  const g = (dx * (c.y - d.y) - dy * (c.x - d.x)) / det;
  const h = ((b.x - d.x) * dy - (b.y - d.y) * dx) / det;
  return (x, depth) => {
    const y = (depth - start) / (end - start);
    const w = 1 + g * x + h * y;
    const u = (x * (1 + g)) / w,
      v = (y * (1 + h)) / w;
    return { x: a.x + u * (b.x - a.x) + v * (c.x - a.x), y: a.y + u * (b.y - a.y) + v * (c.y - a.y) };
  };
}

function support(paint: Paint, a: Point, b: Point, steps = 42, tolerance = 2) {
  const { width, height, mask } = paint;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const step = Math.abs(dx) > Math.abs(dy) ? width : 1;
  let seen = 0,
    sum = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const x = Math.round(a.x + t * dx),
      y = Math.round(a.y + t * dy);
    if (x < 8 || x >= width - 8 || y < 8 || y >= height - 8) continue;
    seen++;
    const k = x + y * width;
    let value = mask[k];
    for (let j = 1; j <= tolerance; j++)
      value = Math.max(value, (1 - j * 0.1) * Math.max(mask[k - j * step], mask[k + j * step]));
    sum += value / 255;
  }
  return sum / Math.max(seen, steps * 0.48);
}

const endpoints = (at: Project, depth: number): Line => [at(0, depth), at(1, depth)];
const alley = (COURT.doublesHalfWidth / COURT.halfWidth - 1) / 2;

function scoreCourt(paint: Paint, at: Project) {
  const { width, height } = paint;
  const [a, b] = endpoints(at, 0),
    [c, d] = endpoints(at, COURT.length);
  const near = b.x - a.x,
    far = d.x - c.x;
  if (
    !(
      near > width * 0.19 &&
      far > width * 0.075 &&
      far < near * 0.96 &&
      near < width * 3.6 &&
      near < 12 * far &&
      Math.abs(c.x + d.x - (a.x + b.x)) < 1.1 * (near - far) + 0.22 * far &&
      c.y > 0 &&
      d.y > 0 &&
      a.y > c.y + height * 0.09 &&
      b.y > d.y + height * 0.09 &&
      a.y < height * 2 &&
      b.y < height * 2 &&
      c.x > 0 &&
      d.x < width
    )
  )
    return 0;
  const left = support(paint, a, c),
    right = support(paint, b, d);
  if (Math.min(left, right) < 0.41) return 0;
  // Veto a doubles-width fit when both singles stripes run inside it.
  // Without this test a sideline hidden by a player can enlarge the court
  // by one third even though the remaining intersections look convincing.
  const inner = alley / (1 + 2 * alley);
  if ([inner, 1 - inner].every((x) => support(paint, at(x, 0), at(x, COURT.length), 40, 3) > 0.46)) return 0;
  const ground = depths.map((y) => support(paint, ...endpoints(at, y)));
  const centre = support(paint, at(0.5, COURT.nearService), at(0.5, COURT.farService), 36, 3);
  const doubles = [-alley, 1 + alley].map((x) => support(paint, at(x, 0), at(x, COURT.length), 32, 3));
  const corroborated = ground.filter((v) => v > 0.32).length;
  if (corroborated < 2 || (corroborated < 3 && centre < 0.28 && Math.min(...doubles) < 0.33)) return 0;
  if (centre < 0.26 && Math.min(...doubles) < 0.26) return 0;
  // Outer stripes are corroboration. A singles-only court remains valid.
  return left + right + ground.reduce((sum, v) => sum + v) + centre + (doubles[0] + doubles[1]) * 0.62;
}

function findCourt(paint: Paint): Fit | undefined {
  const { across, sides } = courtStripes(paint);
  const { width, height } = paint;
  const yAt = (s: Stripe) => (s.r - (width / 2) * s.nx) / s.ny;
  across.sort((p, q) => yAt(q) - yAt(p));
  let best: Fit | undefined;
  for (let i = 0; i < across.length; i++) {
    const near = across[i];
    if (yAt(near) < 0.33 * height) continue;
    for (const far of across.slice(i + 1)) {
      if (yAt(near) - yAt(far) < 0.045 * height || Math.abs(near.nx - far.nx) > 0.09) continue;
      const pairs = sides
        .map((s) => [intersect(near, s), intersect(far, s)] as Line)
        .filter(
          ([a, b]) =>
            finite(a) &&
            finite(b) &&
            b.y < a.y &&
            b.x > -width * 0.3 &&
            b.x < 1.3 * width &&
            support(paint, a, b, 28) > 0.32
        )
        .sort((p, q) => p[0].x - q[0].x);
      for (let j = 0; j < pairs.length; j++) {
        const [a, c] = pairs[j];
        for (const [b, d] of pairs.slice(j + 1)) {
          if (
            !(
              b.x - a.x > width * 0.14 &&
              d.x - c.x > width * 0.075 &&
              d.x - c.x < b.x - a.x &&
              support(paint, a, b, 36) > 0.32 &&
              support(paint, c, d, 36) > 0.3
            )
          )
            continue;
          for (const [lo, hi] of [
            [0, 1],
            [0, 2],
            [0, 3],
            [1, 2],
            [1, 3]
          ]) {
            const at = projection(a, b, c, d, depths[lo], depths[hi]);
            const score = scoreCourt(paint, at);
            if (score > (best?.score ?? 4.3)) best = { at, score };
            // The two most distinct sidelines can be the doubles pair.
            // Re-evaluate the inner singles layout with the same paint tests.
            if (!score) {
              const singles: Project = (x, y) => at((x + alley) / (1 + 2 * alley), y);
              const nested = scoreCourt(paint, singles);
              if (nested > (best?.score ?? 4.3)) best = { at: singles, score: nested };
            }
          }
        }
      }
    }
  }
  return best;
}

function visible(paint: Paint, p: Point) {
  return p.x >= 2 && p.y >= 2 && p.x < paint.width - 2 && p.y < paint.height - 2;
}

function courtMarks(paint: Paint, at: Project) {
  const result: CourtSuggestions = {};
  const normal = (p: Point) => ({ x: (p.x + 0.5) / paint.width, y: (p.y + 0.5) / paint.height });
  const add = (kind: CourtLine, a: Point, b: Point, half = false) => {
    if (visible(paint, a) && visible(paint, b))
      result[kind] = { points: [normal(a), normal(b)], ...(half ? { span: 'half' } : {}) };
  };
  const serviceT = at(0.5, COURT.nearService),
    foot = at(0.5, COURT.net);
  const centre = support(paint, serviceT, foot, 32, 3);
  if (centre > 0.43 && distance(serviceT, foot) > 10) add('nearCenter', serviceT, foot);
  for (let i = 0; i < depths.length; i++) {
    const y = depths[i],
      [a, b] = endpoints(at, y);
    if (support(paint, a, b) < 0.4) continue;
    // Do not clip a projected full line at the video border. A half span
    // is usable only with a supported centre T or a visible centre tick.
    const mid = at(0.5, y);
    const ok = (p: Point) =>
      visible(paint, p) &&
      support(paint, p, mix(p, mid, 0.34), 20, 3) > 0.27 &&
      support(paint, p, mix(p, mid, 0.9), 28) > 0.32;
    const l = ok(a),
      r = ok(b);
    if (l && r) add(GROUND_KEYS[i], a, b);
    else if (
      (l || r) &&
      (i === 1 || i === 2
        ? support(paint, mid, foot, 20, 3) > 0.4
        : centreTick(paint, mid, foot, distance(a, b)))
    )
      add(GROUND_KEYS[i], l ? a : mid, r ? b : mid, true);
  }
  const net = centreStrap(paint, at, foot);
  const [l, r] = endpoints(at, COURT.net);
  const tilt = (r.y - l.y) / (r.x - l.x);
  for (const side of [-1, 1]) {
    const x = 0.5 + (side * COURT.doublesPost) / (2 * COURT.halfWidth);
    const expected =
      (distance(at(x - 0.5, COURT.net), at(x + 0.5, COURT.net)) * COURT.postHeight) / (2 * COURT.halfWidth);
    const post = netPost(paint, at(x, COURT.net), expected, tilt, -side);
    if (post) add(side === -1 ? 'netA' : 'netB', ...post);
  }
  if (net) add('netCenter', net, foot);
  // A single mark is not enough to identify a court orientation reliably.
  return Object.keys(result).length >= 2 ? result : {};
}

/** Input is an oriented, lens-corrected local preview. Only observed control
 * segments are returned, never the extrapolated court used for scoring. */
export function detectCourt(frame: ImageData): CourtSuggestions {
  if (frame.width < 160 || frame.height < 120) return {};
  const paint = courtPaint(frame);
  const fit = findCourt(paint);
  if (!fit) return {};
  return courtMarks(paint, fit.at);
}

// A cropped baseline needs a real tick, not the inferred midpoint of an
// unbroken stripe. Check the short perpendicular extension into the court.
function centreTick(paint: Paint, mid: Point, foot: Point, width: number) {
  if (width < 380 || !visible(paint, mid)) return false;
  const { grey, height, width: w } = paint;
  const y = Math.round(mid.y + Math.sign(foot.y - mid.y) * Math.max(3, width * 0.004));
  const x = Math.round(mid.x),
    shift = Math.round(width * 0.012);
  if (y < 0 || y >= height || x < shift || x + shift >= w) return false;
  const k = y * w + x;
  const peak = Math.max(grey[k - 1], grey[k], grey[k + 1]);
  return peak - Math.max(grey[k - shift], grey[k + shift]) > 22;
}

// Search independently for the tape and the centre strap. The net height
// bounds the search window only; do not manufacture a vertical for the fit.
function centreStrap(paint: Paint, at: Project, foot: Point) {
  const [l, r] = endpoints(at, COURT.net);
  const expected = (distance(l, r) * COURT.centerHeight) / (2 * COURT.halfWidth);
  const tilt = (r.y - l.y) / (r.x - l.x);
  if (!Number.isFinite(expected) || expected < 11 || !visible(paint, foot)) return;
  let best = 0,
    top: Point | undefined;
  for (let d = Math.floor(0.73 * expected); d <= 1.21 * expected; d++) {
    const p = { x: foot.x + d * tilt, y: foot.y - d };
    if (!visible(paint, p)) continue;
    const end = (s: number) => ({ x: p.x + d * s, y: p.y + d * s * tilt });
    const tape =
      0.6 * support(paint, end(-1.85), end(1.85), 48, 2) + 0.4 * support(paint, end(-4.8), end(4.8), 54, 3);
    if (tape < 0.28) continue;
    for (let j = -3; j <= 3; j++) {
      const tip = { x: p.x + j, y: p.y };
      const vertical = support(paint, mix(tip, foot, 0.09), mix(tip, foot, 0.94), 30, 2);
      if (vertical < 0.4) continue;
      const score = tape + vertical - 1.65 * Math.abs(1 - d / expected) - 0.018 * Math.abs(j);
      if (score > Math.max(0.93, best)) {
        best = score;
        top = tip;
      }
    }
  }
  return top;
}
