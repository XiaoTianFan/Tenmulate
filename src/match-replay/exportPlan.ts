import type { Match, Point } from '../../collaboration/match/decode.mjs';
import { validFeet } from './camera';

export const REPLAY_WIDTHS = [640, 960, 1280, 1920] as const;
export type ExportSelection = {
  first: number; last: number; viewer: string;
  width: typeof REPLAY_WIDTHS[number]; fps: 30 | 60;
  stacked: boolean; guide: boolean; audio: boolean; effects?: boolean;
};
export type Segment = {
  point: number; startMs: number; endMs: number;
  firstFrame: number; count: number; contacts: Map<number, number>;
};

function canShow(point: Point, viewer: string) {
  if (point.coverage === 'gap' || !point.nearId) return false;
  const sign = point.nearId === viewer ? 1 : -1;
  return point.shots.some(shot => {
    const feet = shot.playerId === viewer ? shot.feetM : shot.opponentM;
    return shot.track && feet && validFeet([-sign * feet[0], 0, sign * feet[1]], true);
  });
}

/** Cut on source time. Round the total clock once at each boundary instead
 * of adding one rounding error for every rally. No per-frame sample arrays. */
export function exportPlan(data: Match, selection: ExportSelection) {
  const { fps, first, last, viewer, width, stacked } = selection;
  const segments: Segment[] = [];
  let count = 0, durationMs = 0;
  for (let i = first; i <= last; i++) {
    const point = data.points[i];
    if (!point || !canShow(point, viewer)) continue;
    const { startMs, endMs } = point;
    if (startMs === null || endMs === null || endMs <= startMs) continue;
    durationMs += endMs - startMs;
    const frames = Math.max(1, Math.round(durationMs * fps / 1000) - count);
    const contacts = new Map<number, number>();
    for (const shot of point.shots) {
      // Sample the exact pose on the nearest output tick. Never move a
      // contact to another point, nor warp the original between contacts.
      const frame = Math.round((shot.tMs - startMs) * fps / 1000);
      if (frame >= 0 && frame < frames && shot.tMs < endMs) contacts.set(frame, shot.tMs);
    }
    segments.push({ point: i, startMs, endMs, firstFrame: count, count: frames, contacts });
    count += frames;
  }
  const panel = width * 9 / 16, height = stacked ? panel * 2 : panel;
  const bitrate = Math.round(width * height * (fps === 60 ? 5 : 3.6));
  const seconds = count / fps;
  const bytes = Math.ceil(seconds * (bitrate + (stacked && selection.audio ? 192000 : selection.effects ? 128000 : 0)) / 8);
  const at = (index: number) => {
    if (index < 0 || index >= count) throw new RangeError('Frame outside selected points');
    let low = 0, high = segments.length;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      if (segments[mid].firstFrame <= index) low = mid;
      else high = mid;
    }
    const segment = segments[low], tick = index - segment.firstFrame;
    // Keep the source recording on its native presentation clock. Only
    // the animated pose can snap (by at most half an output frame).
    const sourceMs = Math.min(segment.endMs - .001, segment.startMs + tick * 1000 / fps);
    return { point: segment.point, sourceMs, timeMs: segment.contacts.get(tick) ?? sourceMs, tick, segment };
  };
  return { segments, count, seconds, width, height, panel, fps, bitrate, bytes, at,
    skipped: Math.max(0, last - first + 1 - segments.length) };
}
export type ExportPlan = ReturnType<typeof exportPlan>;

/** Leave room for variable-rate encoding and the container index. */
export function fitRange(plan: ExportPlan, byteLimit: number) {
  const count = Math.floor(plan.count * Math.min(1, .9 * byteLimit / plan.bytes));
  const first = plan.segments[0];
  if (!first || first.count > count) return;
  let last = first.point;
  for (const segment of plan.segments) {
    if (segment.firstFrame + segment.count > count) break;
    last = segment.point;
  }
  return { first: first.point, last };
}
