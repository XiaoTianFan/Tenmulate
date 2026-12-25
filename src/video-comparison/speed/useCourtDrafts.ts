import { useState } from 'react';
import { FULL_CROP, type CropRect } from '../crop';
import { insideCrop } from './courtDrafts';
import { markingToSurface } from './marking';
import {
  isNetLine,
  type CourtLine,
  type CourtLines,
  type CourtMark,
  type Line,
  type SpeedSelection
} from './types';

/** The panel owns the scan. This editor can only see and save its own pair. */
export function useCourtDrafts(
  selection: SpeedSelection,
  saved: CourtLines,
  frame: number,
  lens: number,
  picture: { width: number; height: number },
  crop: CropRect,
  mirrored: boolean
) {
  const active = selection.kind as CourtLine;
  const [edit, setEdit] = useState<CourtMark | null>();
  const [spanChoice, setSpan] = useState<CourtMark['span']>();
  const prior = saved[active] ?? selection.suggestion;
  const mark = edit === undefined ? prior : edit;
  const { width, height } = picture;
  const ends =
    mark?.frame === frame && width && height
      ? (mark.points.map((p) => markingToSurface(p, crop, mirrored, lens, width, height)) as Line)
      : undefined;
  const visible = ends?.every((p) => insideCrop(p, FULL_CROP)) ? mark : undefined;
  const span = spanChoice ?? visible?.span ?? 'full';
  return {
    active,
    span,
    mark: visible,
    surface: visible ? { [active]: ends } : {},
    suggestions: visible && visible === selection.suggestion ? [active] : [],
    edit: (key: CourtLine, points: Line, pixelFloor: number) => {
      if (key !== active) return;
      if (key !== 'nearCenter') points.sort((p, q) => (isNetLine(key) ? p.y - q.y : p.x - q.x));
      setEdit({
        points,
        frame,
        pixelFloor: Math.max(pixelFloor, visible?.pixelFloor ?? 0),
        ...(span === 'half' ? { span } : {})
      });
    },
    reset: () => {
      setEdit(undefined);
      setSpan(undefined);
    },
    clear: (next = span) => {
      setEdit(null);
      setSpan(next);
    }
  };
}
