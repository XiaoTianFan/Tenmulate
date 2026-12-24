import type { Point } from '../../collaboration/match/decode.mjs';
import type { ViewShot } from '../../collaboration/match/view.mjs';
import { validFeet } from './camera';
import type { ReviewPoint } from './reviewCues';
import type { Vec3 } from '../domain/vector';

type Mark = { t: number; x: number; z: number };
const speed = (a: Mark, b: Mark) => 1000 * Math.hypot(b.x - a.x, b.z - a.z) / (b.t - a.t);
const tangent = (a: number, b: number) => a * b <= 0 ? 0 : 2 * a * b / (a + b);

/** Foot supports are not measured eye positions. Use a bounded correction
 * to the stance path only between linked, positioned contacts. Ignore a
 * contradictory or mistimed mark instead of dragging the camera to it. */
export function reviewedMovement(point: Point, viewer: string, hits: readonly ViewShot[], row: ReviewPoint | undefined,
  connected: (index: number) => boolean) {
  const sign = point.nearId === viewer ? 1 : -1;
  const paths = row?.shots.map((cue, i) => {
    const hit = hits[i], next = hits[i + 1];
    if (!next || !connected(i + 1) || !validFeet(hit.viewer, true) || !validFeet(next.viewer, true)) return;
    const a = { t: hit.tMs, x: hit.viewer[0], z: hit.viewer[2] };
    const b = { t: next.tMs, x: next.viewer[0], z: next.viewer[2] };
    if (speed(a, b) > 8) return;
    const marks: Mark[] = [a];
    const response = hit.actor === viewer ? null : cue.response;
    if (response?.action === 'starts' && (response.timingErrorMs ?? 0) <= 120) {
      const ready = { ...a, t: response.tMs };
      if (b.t - ready.t > 240 && speed(ready, b) < 6) marks.push(ready);
    }
    const steps = cue.support.filter(mark => mark.playerId === viewer).sort((p, q) => p.tMs - q.tMs);
    for (const step of steps) {
      const t = step.tMs, last = marks.at(-1)!;
      if (t - last.t < 120 || b.t - t < 120) continue;
      const x = -sign * step.xyM[0], z = sign * step.xyM[1];
      if (!validFeet([x, 0, z], true)) continue;
      const f = (t - last.t) / (b.t - last.t);
      const u = last.x + f * (b.x - last.x), v = last.z + f * (b.z - last.z);
      const error = Math.hypot(x - u, z - v);
      if (error > 1.7) continue;
      const w = Math.min(.55, .48 / Math.max(.001, error));
      const m = { t, x: u + w * (x - u), z: v + w * (z - v) };
      if (speed(last, m) <= 7 && speed(m, b) <= 7) marks.push(m);
    }
    if (marks.length === 1) return;
    marks.push(b);
    return marks;
  });
  return (ms: number, index: number, pose: Vec3) => {
    const marks = paths?.[index];
    if (!marks) return pose;
    const k = marks.findIndex(m => m.t > ms);
    if (k <= 0) return pose;
    const a = marks[k - 1], b = marks[k], dt = b.t - a.t, t = (ms - a.t) / dt;
    const axis = (d: 'x' | 'z') => {
      const slope = (i: number) => (marks[i][d] - marks[i - 1][d]) / (marks[i].t - marks[i - 1].t);
      const from = k > 1 ? tangent(slope(k - 1), slope(k)) : 0;
      const to = k + 1 < marks.length ? tangent(slope(k), slope(k + 1)) : 0;
      return a[d] + (b[d] - a[d]) * t * t * (3 - 2 * t) + dt * t * (1 - t) * (from * (1 - t) - to * t);
    };
    return { x: axis('x'), y: pose.y, z: axis('z') };
  };
}
