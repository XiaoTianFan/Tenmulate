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

/** Choose at press time in CSS pixels. A drag across the midpoint must not
 * switch the end being edited. Ties prefer the currently selected line. */
export function closestEnd(
  lines: Partial<Record<CourtLine, Line>>,
  active: CourtLine,
  p: Point,
  width: number,
  height: number
) {
  let best: { kind: CourtLine; index: number; distance: number } | undefined;
  for (const kind of [active, ...COURT_KEYS]) {
    const ends = lines[kind];
    if (!ends) continue;
    for (const [index, q] of ends.entries()) {
      const distance = Math.hypot((p.x - q.x) * width, (p.y - q.y) * height);
      if (!best || distance < best.distance) best = { kind, index, distance };
    }
  }
  return best;
}
