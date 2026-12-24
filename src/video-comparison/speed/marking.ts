import { mappingFrame, mappingLines } from './cameraMotion';
import { clipFrameRange } from '../timeline';
import type { CropRect } from '../crop';
import { correctLens, distortLens } from './lens';
import type { ComparisonClip } from '../types';
import {
  COURT_LINES,
  type CourtLine,
  type CourtAnchor,
  type CourtLines,
  type Line,
  type Point,
  type ServeSetup,
  type SpeedSelection
} from './types';

export type ServeMark = {
  points: Point[];
  radius: number;
  frame: number;
  pixelFloor: number;
  span?: 'full' | 'half';
  lens?: number;
};

/** Display crop/mirror are reversible; calibration always uses original pixels.
 * Lens correction uses the full image's optical centre, before cropping. */
export function markingToSource(
  p: Point,
  crop: CropRect,
  mirrored: boolean,
  lens: number,
  width: number,
  height: number
): Point {
  return distortLens(
    {
      x: crop.x + (mirrored ? 1 - p.x : p.x) * crop.width,
      y: crop.y + p.y * crop.height
    },
    lens,
    width,
    height
  );
}

export function markingToSurface(
  p: Point,
  crop: CropRect,
  mirrored: boolean,
  lens: number,
  width: number,
  height: number
): Point {
  const corrected = correctLens(p, lens, width, height);
  const x = (corrected.x - crop.x) / crop.width;
  return { x: mirrored ? 1 - x : x, y: (corrected.y - crop.y) / crop.height };
}

/** All marking respects the card excerpt; ball marks also respect flight order. */
export function markingBounds(
  clip: ComparisonClip,
  setup: ServeSetup,
  kind: SpeedSelection['kind'],
  anchor: CourtAnchor = 'first'
) {
  if (!clip.index) return null;
  const range = clipFrameRange({ ...clip, index: clip.index });
  if (kind === 'contact' || (kind in COURT_LINES && !setup.motion?.enabled)) return range;
  if (kind === 'streak' || kind === 'courtFrame' || kind in COURT_LINES) {
    const hit = setup.contact?.frame,
      bounce = setup.bounce?.frame;
    if (hit === undefined || hit !== clip.contact || hit < range.start || hit > range.end) return null;
    if (kind === 'streak') return { start: hit, end: hit };
    if (!setup.motion?.enabled || bounce === undefined || bounce <= hit || bounce > range.end) return null;
    // A separate action changes the reference. Never slide an existing line
    // onto a different image, or place two lines from different frames in a set.
    const lo = anchor === 'first' ? hit : hit + 1,
      hi = anchor === 'first' ? bounce - 1 : bounce;
    if (kind === 'courtFrame') return { start: lo, end: hi };
    const f = mappingFrame(setup, anchor);
    return f !== undefined && f >= lo && f <= hi ? { start: f, end: f } : null;
  }
  if (clip.contact === null || (kind === 'flight' && !setup.bounce)) return null;
  const start = Math.max(range.start, clip.contact + 1);
  const end = kind === 'flight' ? Math.min(range.end, setup.bounce!.frame - 1) : range.end;
  return end >= start ? { start, end } : null;
}

/** Keep the inactive map while switching back to a fixed camera. */
export function withLines(s: ServeSetup, anchor: CourtAnchor, lines: CourtLines): ServeSetup {
  return anchor === 'first' ? { ...s, lines } : { ...s, motion: { enabled: true, ...s.motion, lines } };
}

/** Only Save applies a draft. A revised contact cannot leave a backwards flight. */
export function applyServeMark(
  setup: ServeSetup,
  kind: SpeedSelection['kind'],
  mark: ServeMark,
  anchor: CourtAnchor = 'first'
): ServeSetup {
  const { points, radius, frame, pixelFloor } = mark;
  setup = { ...setup, lens: mark.lens ?? setup.lens ?? 0 };
  if (kind === 'courtFrame') {
    const lines = Object.fromEntries(
      Object.entries(mappingLines(setup, anchor)).filter(([, line]) => line?.frame === frame)
    );
    const next = withLines(setup, anchor, lines);
    return {
      ...next,
      motion: { ...next.motion!, [anchor === 'first' ? 'firstFrame' : 'secondFrame']: frame }
    };
  }
  if (kind in COURT_LINES) {
    if (setup.motion?.enabled && frame !== mappingFrame(setup, anchor)) return setup;
    return withLines(setup, anchor, {
      ...mappingLines(setup, anchor),
      [kind as CourtLine]: {
        points: points as Line,
        frame,
        pixelFloor,
        ...(mark.span === 'half' ? { span: 'half' as const } : {})
      }
    });
  }
  const ball = { ...points[0], frame, radius: Math.max(radius, pixelFloor) };
  if (kind === 'streak') return setup.contact?.frame === frame ? { ...setup, streak: ball } : setup;
  if (kind === 'flight')
    return {
      ...setup,
      flight: [...setup.flight.filter((p) => p.frame !== frame), ball].sort((a, b) => a.frame - b.frame)
    };
  if (kind === 'contact') {
    const bounce = setup.bounce && setup.bounce.frame > frame ? setup.bounce : undefined;
    return {
      ...setup,
      contact: ball,
      streak: setup.streak?.frame === frame ? setup.streak : undefined,
      bounce,
      flight: setup.flight.filter((p) => p.frame > frame && (!bounce || p.frame < bounce.frame))
    };
  }
  return {
    ...setup,
    bounce: ball,
    flight: setup.flight.filter((p) => p.frame < frame && (!setup.contact || p.frame > setup.contact.frame))
  };
}
