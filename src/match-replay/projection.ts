import type { Point, Sample, Shot } from '../../collaboration/match/decode.mjs';
import type { ReviewPoint } from './reviewCues';

type Floor = { xyM: [number, number]; shiftM: number };
type Arc = {
  samples: Sample[]; observations: number; heldPx: number; rmsPx: number;
  depthShiftM: number; landingShiftM: number;
};
export type Projection = { feet: Floor | null; opponent: Floor | null; arc: Arc | null };

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid replay projection');
}
function shape(o: unknown, keys: string) {
  const fields = keys.split(' ');
  check(o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === fields.length &&
    fields.every(k => Object.hasOwn(o, k)));
}
const inRange = (n: number, upper: number) => Number.isFinite(n) && n >= 0 && n <= upper;

function ground(mark: Floor | null, sign: number) {
  if (mark === null) return;
  shape(mark, 'xyM shiftM');
  check(inRange(mark.shiftM, 1.5) && Array.isArray(mark.xyM) && mark.xyM.length === 2 && mark.xyM.every(Number.isFinite));
  const [x, y] = mark.xyM;
  check(Math.abs(x) <= 10 && Math.abs(y) <= 20 && y * sign > mark.shiftM);
}

export function validateProjection(p: Projection, shot: Shot, near: string | null, stop: number) {
  shape(p, 'feet opponent arc');
  check(near && (p.feet || p.opponent || p.arc) && !(p.feet && shot.feetM) && !(p.opponent && shot.opponentM));
  const sign = shot.playerId === near ? -1 : 1;
  ground(p.feet, sign); ground(p.opponent, -sign);
  const a = p.arc;
  if (a === null) return;
  shape(a, 'samples observations heldPx rmsPx depthShiftM landingShiftM');
  const bounce = shot.bounce;
  check(!shot.track && shot.result !== 'net' && shot.confidence !== 'low' && bounce && bounce.tMs < stop);
  check(Number.isSafeInteger(a.observations) && a.observations >= 12 && inRange(a.heldPx, 100) &&
    inRange(a.rmsPx, 100) && inRange(a.depthShiftM, 2.8) && inRange(a.landingShiftM, 2.1));
  check(Array.isArray(a.samples) && a.samples.length >= 5 && a.samples.length <= 51);
  let last: Sample | undefined;
  for (const k of a.samples) {
    check(Array.isArray(k) && k.length === 4 && k.every(Number.isFinite) && Number.isSafeInteger(k[0]) &&
      Math.abs(k[1]) <= 22 && Math.abs(k[2]) <= 22 && k[3] >= .032 && k[3] <= 12.001);
    if (last) {
      const dt = k[0] - last[0];
      check(dt > 0 && dt <= 51 && (last[2] - k[2]) * sign > 0 &&
        Math.hypot(k[1] - last[1], k[2] - last[2], k[3] - last[3]) <= .08 + .076 * dt);
    } else check(k[0] === shot.tMs && k[2] * sign > 0 && k[3] >= .1 && k[3] <= 4.2);
    last = k;
  }
  check(last && last[0] === bounce.tMs && last[2] * sign < 0 && last[3] < .04);
  if (bounce.xyM) check(Math.hypot(last[1] - bounce.xyM[0], last[2] - bounce.xyM[1]) <= .1);
}

export function hasProjections(cues?: readonly ReviewPoint[]) {
  return cues?.some(row => row.shots.some(s => s.projection)) ?? false;
}

/** A disposable drawing. Keep analysis, stats, audio, alternative-shot
 * anchors and the evidence inspector on the original package. */
export function drawing(point: Point, row?: ReviewPoint, enabled?: boolean): Point {
  if (!enabled || !row || !point.nearId) return point;
  return { ...point, shots: point.shots.map((s, i) => {
    const p = row.shots[i].projection;
    if (!p) return s;
    return { ...s, feetM: s.feetM ?? p.feet?.xyM ?? null, opponentM: s.opponentM ?? p.opponent?.xyM ?? null,
      track: s.track ?? (p.arc ? { samples: p.arc.samples, basis: 'estimated' as const } : null) };
  }) };
}

/** Discontinuities are edits, never an invitation to chase the other shot. */
export function linked(point: Point, i: number, row?: ReviewPoint) {
  const previous = point.shots[i - 1], current = point.shots[i];
  if (!previous || !current || previous.playerId === current.playerId || row?.shots[i]?.linked === false ||
      row?.shots[i - 1]?.secondBounceMs || current.stroke === 'serve') return false;
  const result = previous.result;
  if ((result === 'in' && point.coverage === 'complete') ||
      (row?.shots[i]?.linked && (result === 'in' || result === 'unknown'))) return true;
  return (result === 'in' || result === 'unknown') && (previous.track?.samples.at(-1)?.[0] ?? -Infinity) >= current.tMs - 100;
}

/** Split a motion plan only at a known break. A partial annotation by
 * itself does not prove a camera cut. */
export function breaksBefore(point: Point, i: number, row?: ReviewPoint) {
  const prev = point.shots[i - 1], shot = point.shots[i];
  return !!prev && !!shot && (row?.shots[i]?.linked === false || !!row?.shots[i - 1]?.secondBounceMs ||
    shot.stroke === 'serve' || prev.playerId === shot.playerId);
}

export function breakTime(point: Point, i: number, row?: ReviewPoint) {
  const prev = point.shots[i - 1], shot = point.shots[i];
  const cut = row?.cuts.find(w => shot.tMs >= w[0] && shot.tMs < w[1]);
  if (cut && cut[0] > prev.tMs) return cut[0];
  const last = Math.max(prev.tMs, prev.bounce?.tMs ?? 0, prev.track?.samples.at(-1)?.[0] ?? 0,
    row?.shots[i - 1]?.secondBounceMs ?? 0);
  return Math.min(shot.tMs, Math.max(last + 1, shot.tMs - (shot.stroke === 'serve' ? 1600 : 650)));
}
