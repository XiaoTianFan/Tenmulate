import { useState, type RefObject } from 'react';
import { FULL_CROP, type CropRect } from '../crop';
import { insideCrop } from './courtDrafts';
import { markingToSurface } from './marking';
import { useCourtScan } from './useCourtScan';
import {
  COURT_KEYS,
  isNetLine,
  type CourtLine,
  type CourtLines,
  type CourtMark,
  type Line,
  type SpeedSelection
} from './types';

type Edits = Partial<Record<CourtLine, CourtMark | null>>;

/** Detection is a suggestion layer. A saved measurement, an explicit edit,
 * or a clear always takes precedence over a late reply. Nothing here writes
 * to the clip before the dialog's Save action. */
export function useCourtDrafts(
  selection: SpeedSelection,
  saved: CourtLines,
  frame: number,
  lens: number,
  picture: { ready: boolean; width: number; height: number },
  canvas: RefObject<HTMLCanvasElement | null>,
  crop: CropRect,
  mirrored: boolean,
  doubles: boolean
) {
  const [selected, setSelected] = useState<CourtLine>();
  const [edits, setEdits] = useState<Edits>({});
  const [spans, setSpans] = useState<Partial<Record<CourtLine, 'full' | 'half'>>>({});
  const [attempt, setAttempt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [cleared, setCleared] = useState(false);
  const all = !!selection.allLines;
  const single = selection.kind as CourtLine;
  const choices = COURT_KEYS.filter((key) => (all ? !saved[key] : key === single));
  const existing = !all && saved[single]?.frame === frame ? saved[single] : undefined;
  const { width, height } = picture;
  const canScan = all || (choices.length > 0 && (doubles || (single !== 'netA' && single !== 'netB')));
  const enabled = canScan && !paused && !cleared && (!existing || attempt > 0);
  const scan = useCourtScan(canvas, enabled && picture.ready, frame, lens, crop, width, height, attempt);
  const scanning = enabled && !scan;
  const marks: CourtLines = {};
  const surface: Partial<Record<CourtLine, Line>> = {};
  const suggestions: CourtLine[] = [];
  for (const key of choices) {
    const prior = attempt === 0 && !cleared ? existing : undefined;
    let detected = scan?.lines[key];
    if (key === 'netA' || key === 'netB') {
      const other = saved[key === 'netA' ? 'netB' : 'netA'];
      // Either label can already be the left-hand post. Never add a second
      // copy of a marked support, even when the user labelled them B then A.
      if (other && scan) {
        const distance = (k: 'netA' | 'netB') =>
          Math.abs((scan.lines[k]?.points[1].x ?? other.points[1].x) - other.points[1].x);
        const opposite = distance('netA') > distance('netB') ? 'netA' : 'netB';
        detected = distance(opposite) > 0.12 ? scan.lines[opposite] : undefined;
      }
      if (!doubles) detected = undefined;
    }
    const mark = key in edits ? edits[key] : (prior ?? detected);
    if (!mark || mark.frame !== frame || !width || !height) continue;
    const ends = mark.points.map((p) => markingToSurface(p, crop, mirrored, lens, width, height)) as Line;
    if (!ends.every((p) => insideCrop(p, FULL_CROP))) continue;
    if (!prior && !edits[key]) suggestions.push(key);
    marks[key] = mark;
    surface[key] = ends;
  }
  const active = selected ?? suggestions[0] ?? single;
  const span = spans[active] ?? marks[active]?.span ?? (existing?.span && !attempt ? existing.span : 'full');
  const begin = () => {
    if (scanning) setPaused(true);
    setSelected(active);
  };
  const reset = () => {
    setSelected(undefined);
    setEdits({});
    setSpans({});
    setAttempt(0);
    setPaused(false);
    setCleared(false);
  };
  const clear = (everything: boolean, nextSpan = span) => {
    begin();
    if (everything) {
      setCleared(true);
      setEdits({});
    } else setEdits((prev) => ({ ...prev, [active]: null }));
    setSpans((prev) => ({ ...prev, [active]: nextSpan }));
  };
  const retry = () => {
    setPaused(false);
    setCleared(false);
    setSpans({});
    setAttempt((a) => a + 1);
    setSelected(undefined);
    // Fill gaps without disturbing other hand-adjusted measurements.
    setEdits(all ? Object.fromEntries(Object.entries(edits).filter(([, mark]) => mark)) : {});
  };
  const edit = (key: CourtLine, points: Line, pixelFloor: number) => {
    const previous = marks[key];
    // Preserve T-to-net order, even behind a display mirror. Other lines
    // use their original, unmirrored image ordering.
    if (key !== 'nearCenter') points.sort((p, q) => (isNetLine(key) ? p.y - q.y : p.x - q.x));
    const half = (key === active ? span : previous?.span) === 'half';
    setEdits((prev) => ({
      ...prev,
      [key]: {
        points,
        frame,
        pixelFloor: Math.max(pixelFloor, previous?.pixelFloor ?? 0),
        ...(half ? { span: 'half' } : {})
      }
    }));
    setSelected(key);
  };
  return {
    all,
    choices,
    active,
    marks,
    surface,
    suggestions,
    span,
    edit,
    begin,
    reset,
    clear,
    retry,
    canScan,
    scanning,
    failed: scan?.failed,
    count: Object.keys(marks).length,
    noMatch: !!scan && !scan.failed && !suggestions.length && !Object.keys(edits).length,
    select: (key: CourtLine) => {
      setSelected(key);
    }
  };
}
