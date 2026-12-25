import {
  closest,
  confidence,
  distance2,
  fitBranch,
  normalized,
  plausibleServe,
  risingRebound,
  tracks,
  type Hit,
  type Track,
  type View
} from './serveTracks';
import { leastSquares } from './projective';
import { continuousShots } from './serveTiming';
import type { Observation } from './serveMotion';
import type { BallMark, Point, ServeSetup } from './types';

export type ServeSuggestion = {
  contact: BallMark;
  bounce: BallMark;
  servingEnd: ServeSetup['servingEnd'];
  flight: BallMark[];
};
type Pair = { toss: Track; rebound: Track; ratio: number; start: number; end: number; a: Point; b: Point };
type Profile = { pair: Pair; curvature: number; side: number; drag: number };
type Match = Profile & { score: number; matches: Hit[] };

function distinct(traces: Track[], limit: number, toss: boolean) {
  const kept: Track[] = [];
  for (const trace of traces) {
    // Keep the best supported seed in a small space-time neighbourhood.
    if (
      kept.some(
        (other) =>
          other.end === trace.end &&
          Math.abs(other.seed.t - trace.seed.t) < (toss ? 0.054 : 0.076) &&
          distance2(other.seed.point, trace.seed.point) < (toss ? 12 : 19) ** 2
      )
    )
      continue;
    kept.push(trace);
    if (kept.length >= limit) break;
  }
  return kept;
}

/** The horizontal distance travelled under quadratic drag is logarithmic.
 * Interpolate in depth before dividing through by the camera projection.
 * The two extra bend terms only guide association, never set launch speed. */
function prediction({ pair, curvature, side, drag }: Profile, t: number) {
  const { a, b, start, end, ratio } = pair;
  const f = (t - start) / (end - start);
  const r = Math.log1p(f * Math.expm1(drag)) / drag;
  const z = 1 + (ratio - 1) * r;
  const q = (r * ratio) / z;
  const bend = (4 * r * (1 - r)) / z;
  return { x: a.x + (b.x - a.x) * q + side * bend, y: a.y + (b.y - a.y) * q - curvature * bend };
}

function score(profile: Profile, rows: Observation[], tolerance: number) {
  const {
    pair: { start, end, toss, rebound }
  } = profile;
  const matches: Hit[] = [];
  let sum = 0,
    total = 0,
    first = 0,
    last = 0,
    centre = 0;
  for (let i = Math.max(0, toss.seed.i - 3); i < rows.length; i++) {
    const r = rows[i],
      f = (r.time - start) / (end - start);
    if (f >= 0.985) break;
    if (f <= 0.025) continue;
    total++;
    const q = prediction(profile, r.time),
      p = closest(r, q, tolerance);
    if (!p) continue;
    const value = (0.76 + confidence(p)) * (1 - distance2(p, q) / tolerance ** 2);
    sum += value;
    if (value < 0.35) continue;
    matches.push({ i, point: p, t: r.time });
    if (f < 0.34) first++;
    else if (f > 0.66) last++;
    else centre++;
  }
  // A continuous, visible flight is required. The rebound must also be
  // substantial to rule out a ball that simply disappears in the net.
  const n = matches.length;
  const support = Math.min(1, first / 2) * Math.min(1, last / 2) * Math.min(1, centre / 2);
  const interval = (rows.at(-1)!.time - rows[0].time) / (rows.length - 1);
  const rate = Math.min(1, 0.02 / interval);
  const parts = Math.min(1, toss.weight / (21 * rate)) * Math.min(1, rebound.weight / (9 * rate));
  const spatial = Math.min(1, Math.sqrt(distance2(profile.pair.a, profile.pair.b)) / 140);
  const rank = total
    ? (sum / total) *
      (0.55 + 0.45 * support) *
      (0.56 + 0.44 * parts) *
      Math.min(1, n / Math.max(6, 13 * rate)) *
      (0.49 + 0.51 * spatial)
    : 0;
  return { ...profile, score: rank, matches };
}
function propose(rows: Observation[], view: View) {
  const byEnd = (list: Track[], limit: number, toss: boolean) =>
    (['near', 'far'] as const).flatMap((end) =>
      distinct(
        list.filter((t) => t.end === end),
        limit,
        toss
      )
    );
  const tosses = byEnd(tracks(rows, view, true), 26, true);
  if (!tosses.length) return [];
  const rebounds = byEnd(tracks(rows, view, false), 140, false);
  const proposals: Match[] = [];
  const tolerance = Math.max(10, view.width * 0.024);
  for (const toss of tosses) {
    for (const rebound of rebounds) {
      const start = toss.seed.t,
        end = rebound.seed.t,
        duration = end - start;
      if (toss.end !== rebound.end || duration < 0.215 || duration > 1.24) continue;
      const a = toss.seed.point,
        b = rebound.seed.point;
      if (b.y - a.y < view.height * 0.032 || Math.abs(b.x - a.x) > view.width * 0.68) continue;
      if ((b.x - a.x) * rebound.velocity.x < -(view.width ** 2) * 0.01) continue;
      const ratio = rebound.depth / toss.depth;
      if (ratio < 0.12 || ratio > 10) continue;
      const pair = { toss, rebound, start, end, a, b, ratio };
      const sag = (toss.gravity * duration ** 2) / 8;
      let best: Match | undefined;
      for (const curvature of [sag, sag + (0.26 * toss.gravity) / 9.81, 0]) {
        const attempt = score({ pair, curvature, side: 0, drag: 0.34 }, rows, tolerance);
        if (!best || best.score < attempt.score) best = attempt;
      }
      if (best && best.score > 0.31 && best.matches.length >= 5) proposals.push(best);
    }
  }
  return proposals.sort((a, b) => b.score - a.score).slice(0, 38);
}

/** Intersect the toss and the rebound with the outgoing flight. Refine
 * both change times continuously rather than rounding a blurred frame.
 * The final mark always points to an actual source picture. */
function refine(proposal: Match, rows: Observation[], view: View) {
  const { toss, rebound } = proposal.pair;
  const begin = fitBranch(toss),
    finish = fitBranch(rebound);
  const originalStart = toss.seed.t,
    originalEnd = rebound.seed.t;
  const scale = view.width / 1280;
  let best = proposal;
  for (const [timeStep, shift, band] of [
    [0.021, 10, 24],
    [0.01, 6, 14],
    [0.005, 3, 9],
    [0.002, 1.5, 6.5]
  ]) {
    const tolerance = Math.max(3.5, scale * band);
    const test = (start: number, end: number, curvature: number, side: number, drag: number) => {
      if (
        start < originalStart - 0.056 ||
        start > originalStart + 0.075 ||
        end < originalEnd - 0.065 ||
        end > originalEnd + 0.045 ||
        end - start < 0.2
      )
        return;
      const a = begin(start),
        b = finish(end);
      const pair = { ...proposal.pair, start, end, a, b };
      const match = score({ pair, curvature, side, drag }, rows, tolerance);
      if (best.score < match.score) best = match;
    };
    const initial = best;
    best = { ...best, score: -1 };
    for (let m = -2; m <= 2; m++)
      for (let n = -2; n <= 2; n++)
        test(
          initial.pair.start + m * timeStep,
          initial.pair.end + n * timeStep,
          initial.curvature,
          initial.side,
          initial.drag
        );
    for (let j = 0; j < 2; j++) {
      const v = best;
      for (let m = -2; m <= 2; m++)
        for (let n = -2; n <= 2; n++) {
          const curve = v.curvature + m * shift * scale,
            side = v.side + n * shift * scale;
          if (curve >= -7 * scale && Math.abs(side) < 32 * scale)
            test(v.pair.start, v.pair.end, curve, side, v.drag);
        }
      const w = best;
      for (let m = -1; m <= 1; m++)
        for (let n = -1; n <= 1; n++)
          test(w.pair.start + m * timeStep, w.pair.end + n * timeStep, w.curvature, w.side, w.drag);
    }
  }
  return best;
}

function flights(rows: Observation[], view: View) {
  const coarse = propose(rows, view)
    .map((p) => refine(p, rows, view))
    .sort((a, b) => b.score - a.score);
  const diverse: Match[] = [];
  // Reserve places for distinct tosses. A long uninterrupted rally arc can
  // otherwise crowd an earlier, briefer serve out of the final refinement.
  for (const candidate of coarse) {
    if (diverse.filter((other) => Math.abs(other.pair.start - candidate.pair.start) < 0.23).length >= 3)
      continue;
    diverse.push(candidate);
    if (diverse.length === 9) break;
  }
  return diverse.map((p) => join(p, rows, view)).sort((a, b) => b.score - a.score);
}

/** Fit the three pieces together, with one shared centre at each impact.
 * Regress both axes for each trial pair of knot times. A physical toss and
 * a short post-bounce arc constrain the otherwise ambiguous exposure. */
function join(candidate: Match, rows: Observation[], view: View) {
  const pair = candidate.pair;
  const { toss, rebound, ratio } = pair;
  const samples = new Map<number, Hit>();
  for (const p of [...toss.points, ...rebound.points, ...candidate.matches]) samples.set(p.i, p);
  const points = Array.from(samples.values());
  const step = view.width / 1280;
  const lossScale = Math.max(1, step * 1.45);
  let optimum = Infinity,
    result = candidate;
  const tryTimes = (start: number, end: number) => {
    if (
      end - start < 0.205 ||
      start < toss.seed.t - 0.145 ||
      start > toss.seed.t + 0.145 ||
      end < rebound.seed.t - 0.065 ||
      end > rebound.seed.t + 0.065
    )
      return;
    const matrix: number[][] = [],
      xs: number[] = [],
      ys: number[] = [];
    let before = 0,
      after = 0;
    for (const { t, point } of points) {
      const f = (t - start) / (end - start);
      const pre = Math.min(0, t - start),
        post = Math.max(0, t - end);
      if (pre < 0) before++;
      if (post > 0) after++;
      const r = f < 0 ? 0 : f > 1 ? 1 : Math.log1p(f * Math.expm1(candidate.drag)) / candidate.drag;
      const z = 1 + (ratio - 1) * r;
      const q = (r * ratio) / z;
      matrix.push([1 - q, q, pre, post, (4 * r * (1 - r)) / z]);
      xs.push(point.x);
      ys.push(point.y - 0.5 * (pre * pre * toss.gravity + post * post * rebound.gravity));
    }
    if (before < 3 || after < 3) return;
    const x = leastSquares(matrix, xs, 1e-7),
      y = leastSquares(matrix, ys, 1e-7);
    if (y[2] < 0 || y[3] >= (toss.end === 'far' ? 0.24 * view.height : 0) || Math.abs(x[2]) > y[2] + 35)
      return;
    let loss = 0;
    for (let j = 0; j < matrix.length; j++) {
      const m = matrix[j];
      let dx = -xs[j],
        dy = -ys[j];
      for (let k = 0; k < 5; k++) {
        dx += m[k] * x[k];
        dy += m[k] * y[k];
      }
      loss += Math.log1p((dx * dx + dy * dy) / lossScale ** 2);
    }
    const a = { x: x[0], y: y[0] },
      b = { x: x[1], y: y[1] };
    loss += (x[4] / (24 * step)) ** 2;
    if (loss >= optimum) return;
    optimum = loss;
    const next = { ...pair, start, end, a, b };
    result = score(
      { pair: next, curvature: -y[4], side: x[4], drag: candidate.drag },
      rows,
      Math.max(3.5, step * 7)
    );
  };
  for (const [delta, n, m] of [
    [0.012, 8, 4],
    [0.002, 5, 4],
    [0.0006, 2, 2]
  ]) {
    const { start, end } = result.pair;
    for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) tryTimes(start + delta * i, end + delta * j);
  }
  return result;
}

/** A usable suggestion needs a toss, distinct evidence in each third of
 * flight and an actual rebound. An uncertain point stays a manual task. */
function eligible(match: Match, rows: Observation[], view: View) {
  const {
    pair: { a, b, start, end, toss, rebound },
    score,
    matches
  } = match;
  // Extending the pre-contact arc should miss the outgoing flight.
  // A high lob that simply continues falling has no racket impulse.
  const continued = fitBranch(toss)(start + 0.15);
  const struck = prediction(match, start + 0.15);
  if (distance2(continued, struck) < Math.max(4, view.width * 0.0075) ** 2) return false;
  if (!plausibleServe(view, toss.end, a, b, end - start)) return false;
  if (score < 0.81 || end - start < 0.23 || start < rows[0].time || end > rows.at(-1)!.time) return false;
  if (a.y < 0 || a.x < 0 || b.y >= view.height || a.x >= view.width || b.x < 0 || b.x >= view.width)
    return false;
  if (toss.points.filter((p) => p.t < start).length < 4 || rebound.points.filter((p) => p.t > end).length < 3)
    return false;
  if (Math.sqrt(distance2(fitBranch(rebound)(end), b)) > Math.max(5, 0.008 * view.width)) return false;
  if (toss.points.reduce((n, p) => n + confidence(p.point), 0) / toss.points.length < 0.8) return false;
  const approach = (b.y - prediction(match, end - 0.05).y) / 0.05;
  if (toss.weight < 6 || rebound.weight < 3.5 || !risingRebound(view, rebound, a, b, end - start, approach))
    return false;
  const sag = (toss.gravity * (end - start) ** 2) / 8;
  if (
    match.curvature < -sag * 0.45 ||
    match.curvature > 3.8 * sag ||
    Math.abs(match.side) > 0.035 * view.width
  )
    return false;
  if (Math.sqrt(distance2(a, b)) < view.height * 0.12) return false;
  const thirds = [0, 0, 0];
  let bright = 0;
  for (const h of matches) {
    thirds[Math.floor(((h.t - start) * 3) / (end - start))]++;
    if (h.point.yellow > 0.37 || h.point.strength >= 300) bright++;
  }
  if (!thirds.every((n) => n > 0) || matches.length < 6) return false;
  const visible = bright >= Math.max(2, matches.length * 0.14);
  // At broadcast rates a single frame can span most of a metre. A sparse
  // cluster of weak spots off the actual flight is an unreliable rebound.
  const interval = (rows.at(-1)!.time - rows[0].time) / (rows.length - 1);
  if (interval < 1 / 36) return visible;
  const post = rebound.points.filter((p) => p.t > end);
  const strongPost = post.filter((p) => confidence(p.point) >= 0.8).length;
  if (post.length < 5 && strongPost < 2) return false;
  if (visible) return true;

  // A fast incoming ball can lose chroma against the court. Require a
  // densely sampled flight flanked by a clear toss and a sustained rebound.
  const pre = toss.points.filter((p) => p.t < start && confidence(p.point) >= 0.8);
  const observations = rows.filter((r) => r.time > start && r.time < end).length;
  return (
    toss.end === 'far' &&
    pre.length >= 5 &&
    strongPost >= 4 &&
    matches.length >= Math.max(8, observations * 0.75) &&
    thirds.every((n) => n >= 2)
  );
}

export function detectServe(
  observations: Observation[],
  view: View,
  focus: number,
  sourceWidth: number,
  slowdown = 1
): ServeSuggestion | undefined {
  if (!view.camera || view.width < 240 || view.height < 135) return;
  let best: { rows: Observation[]; match: Match; rank: number } | undefined;
  for (const rows of continuousShots(observations)) {
    if (rows.length < 13 || rows.at(-1)!.time - rows[0].time < 0.35) continue;
    for (const match of flights(rows, view)) {
      if (!eligible(match, rows, view)) continue;
      // Score competing fits of the same contact on evidence. Proximity
      // distinguishes separate shots, not individual frames of one toss.
      const rank = match.score - 0.65 * Math.abs(match.pair.start - focus);
      if (best && Math.abs(match.pair.start - best.match.pair.start) < 0.2) {
        if (best.match.score < match.score) best = { rows, match, rank };
        continue;
      }
      if (!best || best.rank < rank) best = { rows, match, rank };
    }
  }
  if (!best) return;
  const { rows, match } = best;
  const { a, b, start, end, toss } = match.pair;
  const nearest = (t: number) =>
    observations.reduce((a, b) => (Math.abs(a.time - t) <= Math.abs(b.time - t) ? a : b));
  const mark = (t: number, p: Point, radius: number, frame = nearest(t).frame): BallMark => {
    const offset = (t - observations.find((o) => o.frame === frame)!.time) * slowdown;
    return {
      ...normalized(view, p),
      frame,
      radius: Math.ceil(Math.max(2, (radius * sourceWidth) / view.width)),
      offsetSeconds: offset
    };
  };
  const contact = mark(start, a, 3),
    bounce = mark(end, b, 3.5);
  const flight: BallMark[] = [];
  for (let i = 1; i <= 5; i++) {
    const target = start + ((end - start) * i) / 6;
    const hits = match.matches.filter(
      (o) =>
        Math.abs(o.t - target) < (end - start) / 12 &&
        rows[o.i].frame > contact.frame &&
        rows[o.i].frame < bounce.frame
    );
    hits.sort((a, b) => confidence(b.point) - confidence(a.point));
    if (!hits.length) continue;
    const h = hits[0];
    flight.push(mark(h.t, h.point, 5, rows[h.i].frame));
  }
  return { contact, bounce, flight, servingEnd: toss.end };
}
