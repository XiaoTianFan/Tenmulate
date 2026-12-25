import type { CropRect } from '../crop';
import type { CourtSuggestions } from './courtDetection';
import { distortLens } from './lens';
import { COURT_KEYS, type CourtLine, type CourtLines, type Line, type Point } from './types';

export const insideCrop = (p: Point, crop: CropRect) =>
  p.x >= crop.x && p.x <= crop.x + crop.width && p.y >= crop.y && p.y <= crop.y + crop.height;

/** The scan uses the entire corrected image, before the display mirror.
 * Only keep pairs that can actually be reviewed within the current crop. */
export function reviewableCourtLines(
  suggestions: CourtSuggestions,
  frame: number,
  crop: CropRect,
  lens: number,
  width: number,
  height: number,
  pixelFloor: number
): CourtLines {
  const lines: CourtLines = {};
  for (const kind of COURT_KEYS) {
    const suggestion = suggestions[kind];
    if (!suggestion || !suggestion.points.every((p) => insideCrop(p, crop))) continue;
    const points = suggestion.points.map((p) => distortLens(p, lens, width, height)) as Line;
    if (points.some((p) => !(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1))) continue;
    lines[kind] = { points, frame, pixelFloor, ...(suggestion.span ? { span: suggestion.span } : {}) };
  }
  return lines;
}

/** Net support labels are interchangeable. Keep the physical post
 * opposite an already marked support, even if A and B were reversed. */
export function missingCourtLines(found: CourtLines, saved: CourtLines, doubles: boolean) {
  const lines: CourtLines = {};
  for (const key of COURT_KEYS) {
    if (saved[key]) continue;
    let mark = found[key];
    if (key === 'netA' || key === 'netB') {
      if (!doubles) continue;
      const other = saved[key === 'netA' ? 'netB' : 'netA'];
      if (other) {
        const x = other.points[1].x;
        const distance = (k: 'netA' | 'netB') => Math.abs((found[k]?.points[1].x ?? x) - x);
        const opposite = distance('netA') > distance('netB') ? 'netA' : 'netB';
        mark = distance(opposite) > 0.12 ? found[opposite] : undefined;
      }
    }
    if (mark) lines[key] = mark;
  }
  return lines;
}

/** Lock to the chosen line at press time, even at a shared intersection. */
export function closestEnd(
  lines: Partial<Record<CourtLine, Line>>,
  active: CourtLine,
  p: Point,
  width: number,
  height: number
) {
  const ends = lines[active];
  if (!ends) return;
  const distance = (q: Point) => Math.hypot((p.x - q.x) * width, (p.y - q.y) * height);
  const index = distance(ends[0]) <= distance(ends[1]) ? 0 : 1;
  return { kind: active, index, distance: distance(ends[index]) };
}
