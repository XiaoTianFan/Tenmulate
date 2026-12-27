import type { Match } from '../../collaboration/match/decode.mjs';
import type { EyeSettings } from './camera';
import type { PathGap, RepairRow } from './continuity';
import { coverageTotals, defaultEdit, pointRanges, type CoverageIssue, type Edit } from './cuts';
import type { ReviewCues } from './reviewCues';
import type { Orbit } from './orbit';
import { frameAt, type FrameIndex } from '../video-comparison/timeline';

export const REPLAY_WIDTHS = [640, 960, 1280, 1920] as const;
export type ExportSelection = {
  first: number; last: number; viewer: string;
  width: typeof REPLAY_WIDTHS[number]; fps: 30 | 60;
  stacked: boolean; videoBelow?: boolean; guide: boolean; audio: boolean; effects?: boolean;
  edit?: Edit; camera?: EyeSettings; orbit?: Orbit; demo?: boolean; retainTiming?: boolean;
};
export type Segment = {
  point: number; startMs: number; endMs: number; editStartMs?: number; editFrames?: [number, number]; timing?: true;
  firstFrame: number; count: number; contacts: Map<number, number>;
};

/** Cut on source time. Round the total clock once at each boundary instead
 * of adding one rounding error for every rally. No per-frame sample arrays. */
export function exportPlan(data: Match, selection: ExportSelection, cues?: ReviewCues) {
  const { fps, first, last, viewer, width, stacked } = selection;
  const edit = selection.edit ?? { ...defaultEdit, cut: 'full' };
  const speed = edit.speed;
  const editor = edit.cut === 'editor' ? cues?.editor : undefined;
  if (edit.diagram && (!stacked || !selection.retainTiming || edit.projections))
    throw new RangeError('A continuous diagram needs a comparison without projections');
  if (!(speed >= .25 && speed <= 2) || (selection.audio && speed !== 1)) throw new RangeError('Invalid recording speed');
  const segments: Segment[] = [];
  const pointNumbers: number[] = [];
  const coverage = coverageTotals();
  const review: CoverageIssue[] = [];
  const repairs: RepairRow[] = [];
  const gaps: PathGap[] = [];
  const grid = editor?.frameClock;
  let count = 0, durationMs = 0, editedFrames = 0;
  for (let i = first; i <= last; i++) {
    const point = data.points[i];
    if (!point) continue;
    const ranges = pointRanges(point, viewer, edit, cues?.points[i], coverage, !!selection.orbit,
      stacked && selection.retainTiming, { point: i + 1, issues: review, repairs, gaps });
    if (ranges.length) pointNumbers.push(i + 1);
    const approved = grid ? new Map(cues?.points[i].editor?.map(c => [c.inMs, c] as const)) : undefined;
    for (const { startMs, endMs, editStartMs, timing } of ranges) {
      let editFrames: [number, number] | undefined;
      if (grid) {
        const row = approved?.get(editStartMs!);
        if (row?.inFrame === undefined || row.outFrame === undefined) throw new RangeError('Missing editor frames');
        editFrames = [row.inFrame, row.outFrame];
        editedFrames += row.outFrame - row.inFrame;
        durationMs = editedFrames * grid.fps[1] * 1000 / (grid.fps[0] * speed);
      } else durationMs += (endMs - startMs) / speed;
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
      segments.push({ point: i, startMs, endMs, editStartMs, editFrames, timing, firstFrame: count, count: frames, contacts });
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
  return { segments, count, seconds, width, height, panel, fps, bitrate, bytes, at, pointNumbers, speed, coverage, review, repairs, gaps, editor, orbit: selection.orbit,
    skipped: Math.max(0, last - first + 1 - pointNumbers.length) };
}
export type ExportPlan = ReturnType<typeof exportPlan>;

/** An approved CFR edit may have been resampled from a fractional master
 * clock. Stay inside each half-open output range, even at slow motion. */
export function pictureAt(index: FrameIndex, plan: ExportPlan, i: number) {
  const { mediaMs, segment, tick } = plan.at(i);
  const grid = plan.editor?.frameClock;
  if (segment.editFrames && grid) {
    const [first, stop] = segment.editFrames;
    const elapsed = tick * plan.speed * grid.fps[0] / (plan.fps * grid.fps[1]);
    return Math.min(stop - 1, first + Math.floor(elapsed + 1e-7));
  }
  // Original VFR recordings and older cues only declare integer milliseconds.
  const end = (segment.editStartMs ?? segment.startMs) + segment.endMs - segment.startMs;
  return frameAt(index, Math.min(end - .001, mediaMs + .5) / 1000);
}

/** The MP4 already contains the approved audio edits. Only read it as one
 * stream when all its pictures and all the approved intervals survived. */
export function completeEditorMovie(plan: ExportPlan) {
  const movie = plan.editor, grid = movie?.frameClock, clips = plan.segments;
  if (!grid || !movie || plan.speed !== 1 || !clips.length || movie.clips.length !== clips.length ||
      movie.clips[0].inMs > 1 || Math.abs(movie.clips.at(-1)!.outMs - movie.durationMs) > 1 ||
      Math.abs(plan.seconds - grid.frames * grid.fps[1] / grid.fps[0]) > .001 ||
      clips[0].editFrames?.[0] !== 0 || clips.at(-1)?.editFrames?.[1] !== grid.frames) return false;
  return clips.every((clip, i) => i === 0 || (clip.editFrames?.[0] === clips[i - 1].editFrames?.[1] &&
    Math.abs(movie.clips[i].inMs - movie.clips[i - 1].outMs) <= 1));
}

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
