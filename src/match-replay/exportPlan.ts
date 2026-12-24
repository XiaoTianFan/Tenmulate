import type { Match } from '../../collaboration/match/decode.mjs';
import type { EyeSettings } from './camera';
import { coverageTotals, defaultEdit, pointRanges, type CoverageIssue, type Edit } from './cuts';
import type { ReviewCues } from './reviewCues';
import type { Orbit } from './orbit';

export const REPLAY_WIDTHS = [640, 960, 1280, 1920] as const;
export type ExportSelection = {
  first: number; last: number; viewer: string;
  width: typeof REPLAY_WIDTHS[number]; fps: 30 | 60;
  stacked: boolean; guide: boolean; audio: boolean; effects?: boolean;
  edit?: Edit; camera?: EyeSettings; orbit?: Orbit; demo?: boolean; retainTiming?: boolean;
};
export type Segment = {
  point: number; startMs: number; endMs: number; editStartMs?: number; timing?: true;
  firstFrame: number; count: number; contacts: Map<number, number>;
};

/** Cut on source time. Round the total clock once at each boundary instead
 * of adding one rounding error for every rally. No per-frame sample arrays. */
export function exportPlan(data: Match, selection: ExportSelection, cues?: ReviewCues) {
  const { fps, first, last, viewer, width, stacked } = selection;
  const edit = selection.edit ?? { ...defaultEdit, cut: 'full' };
  const speed = edit.speed;
  const editor = edit.cut === 'editor' ? cues?.editor : undefined;
  if (!(speed >= .25 && speed <= 2) || (selection.audio && speed !== 1)) throw new RangeError('Invalid recording speed');
  const segments: Segment[] = [];
  const pointNumbers: number[] = [];
  const coverage = coverageTotals();
  const review: CoverageIssue[] = [];
  let count = 0, durationMs = 0;
  for (let i = first; i <= last; i++) {
    const point = data.points[i];
    if (!point) continue;
    const ranges = pointRanges(point, viewer, edit, cues?.points[i], coverage, !!selection.orbit,
      stacked && selection.retainTiming, { point: i + 1, issues: review });
    if (ranges.length) pointNumbers.push(i + 1);
    for (const { startMs, endMs, editStartMs, timing } of ranges) {
      durationMs += (endMs - startMs) / speed;
      const frames = Math.max(1, Math.round(durationMs * fps / 1000) - count);
      const contacts = new Map<number, number>();
      for (const shot of point.shots) {
        if (shot.tMs < startMs || shot.tMs >= endMs) continue;
        // Snap only if the exposure is within half a tick of the impact.
        // Never move a terminal contact a full frame earlier to fill a short tail.
        const tick = (shot.tMs - startMs) * fps / (1000 * speed);
        const frame = Math.min(frames - 1, Math.round(tick));
        if (Math.abs(frame - tick) <= .500001) contacts.set(frame, shot.tMs);
      }
      segments.push({ point: i, startMs, endMs, editStartMs, timing, firstFrame: count, count: frames, contacts });
      count += frames;
    }
  }
  const panel = width * 9 / 16, height = stacked ? panel * 2 : panel;
  const bitrate = Math.round(width * height * (fps === 60 ? 5 : 3.6));
  const seconds = count / fps;
  const bytes = Math.ceil(seconds * (bitrate + (stacked && selection.audio ? 192000 : selection.effects ? 128000 : 0)) / 8);
  const at = (index: number) => {
    if (!Number.isInteger(index) || index < 0 || index >= count) throw new RangeError('Frame outside selected points');
    let low = 0, high = segments.length;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      if (segments[mid].firstFrame <= index) low = mid;
      else high = mid;
    }
    const segment = segments[low], tick = index - segment.firstFrame;
    // Keep the source recording on its native presentation clock. Only
    // the animated pose can snap (by at most half an output frame).
    const sourceMs = Math.min(segment.endMs - .001, segment.startMs + tick * 1000 * speed / fps);
    const mediaMs = (segment.editStartMs ?? segment.startMs) + (sourceMs - segment.startMs);
    return { point: segment.point, sourceMs, mediaMs, timeMs: segment.contacts.get(tick) ?? sourceMs, tick, segment };
  };
  return { segments, count, seconds, width, height, panel, fps, bitrate, bytes, at, pointNumbers, speed, coverage, review, editor, orbit: selection.orbit,
    skipped: Math.max(0, last - first + 1 - pointNumbers.length) };
}
export type ExportPlan = ReturnType<typeof exportPlan>;

/** Leave room for variable-rate encoding and the container index. */
export function fitRange(plan: ExportPlan, byteLimit: number) {
  const count = Math.floor(plan.count * Math.min(1, .9 * byteLimit / plan.bytes));
  const first = plan.segments[0];
  if (!first || first.count > count) return;
  let last: number | undefined;
  for (const [i, segment] of plan.segments.entries()) {
    if (segment.firstFrame + segment.count > count) break;
    if (segment.point !== plan.segments[i + 1]?.point) last = segment.point;
  }
  if (last !== undefined) return { first: first.point, last };
}
