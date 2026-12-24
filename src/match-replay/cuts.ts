import type { Point, Shot } from '../../collaboration/match/decode.mjs';
import type { ReviewPoint } from './reviewCues';
import { validFeet } from './camera';
import { breaksBefore, breakTime, drawing, linked } from './projection';

export const cuts = ['full', 'compact', 'highlights', 'editor'] as const;
export const actors = ['both', 'viewer', 'opponent'] as const;
export const strokes = ['all', 'serve', 'return', 'forehand', 'backhand', 'volley', 'overhead'] as const;
export type Edit = {
  cut: typeof cuts[number]; speed: number; leadMs: number; tailMs: number; minShots: number;
  actor: typeof actors[number]; stroke: typeof strokes[number]; projections?: boolean;
};
export const defaultEdit: Edit = {
  cut: 'compact', speed: 1, leadMs: 850, tailMs: 650, minShots: 1, actor: 'both', stroke: 'all',
};
type Range = { startMs: number; endMs: number; editStartMs?: number; timing?: true };
function hasEye(shot: Shot, sign: number, viewer: string) {
  const feet = shot.playerId === viewer ? shot.feetM : shot.opponentM;
  return !!feet && validFeet([-sign * feet[0], 0, sign * feet[1]], true);
}

function matches(point: Point, i: number, viewer: string, edit: Edit, cues?: ReviewPoint) {
  const shot = point.shots[i], prev = point.shots[i - 1];
  if (edit.actor !== 'both' && (edit.actor === 'viewer') !== (shot.playerId === viewer)) return false;
  if (edit.stroke === 'volley') return shot.form === 'volley' || shot.form === 'half-volley';
  if (edit.stroke === 'return') {
    const cue = cues?.shots[i];
    if (cue && cue.phase !== 'unknown') return cue.phase === 'return';
    return prev?.stroke === 'serve' && prev.result === 'in' && prev.playerId !== shot.playerId &&
      (cue?.linked ?? point.coverage === 'complete');
  }
  return edit.stroke === 'all' || edit.stroke === shot.stroke;
}

export function coverageTotals() {
  return { contacts: 0, tracks: 0, projected: 0, missingTrack: 0, missingView: 0, playable: 0,
    selected: 0, selectedProjections: 0, estimatedEyes: 0, renderedTimingOnly: 0, unnumberedServes: 0, courtOnly: 0,
    timingClips: 0 };
}

export function lastMark(shot: Shot, i: number, row?: ReviewPoint) {
  return Math.max(shot.tMs, shot.bounce?.tMs ?? 0, shot.track?.samples.at(-1)?.[0] ?? 0,
    row?.shots[i]?.secondBounceMs ?? 0);
}

/** Half-open, nonoverlapping source intervals. A time-only point or a
 * single contact position without a flight cannot anchor a POV export. */
export function pointRanges(source: Point, viewer: string, edit: Edit, cues?: ReviewPoint,
  totals = coverageTotals(), orbit = false, retainTiming = false): Range[] {
  const point = drawing(source, cues, edit.projections);
  const { startMs, endMs, shots } = point;
  if (point.coverage === 'gap' || startMs === null || endMs === null || endMs <= startMs) return [];
  const sign = point.nearId === viewer ? 1 : -1;
  const eyes = shots.map(shot => !!point.nearId && hasEye(shot, sign, viewer));
  const direct = source.shots.map(shot => !!point.nearId && hasEye(shot, sign, viewer));
  const usable = shots.map((shot, i) => {
    totals.contacts++;
    if (shot.stroke === 'serve' && shot.attempt === null) totals.unnumberedServes++;
    const track = shot.track?.samples;
    if (!track || track.length < 2 || track[1][0] - track[0][0] > 400) {
      totals.missingTrack++;
      return false;
    }
    if (source.shots[i].track) totals.tracks++;
    else totals.projected++;
    // The same adjacent, linked footprint rule as timeline.posePositions.
    if (!point.nearId || (!orbit && !eyes[i] && !(eyes[i - 1] && linked(point, i, cues)) &&
        !(eyes[i + 1] && linked(point, i + 1, cues)))) {
      totals.missingView++;
      return false;
    }
    totals.playable++;
    return true;
  });
  const live = shots.flatMap((shot, i) => shot.stroke === 'serve' &&
    (shot.result === 'let' || shot.result === 'fault') && shots[i + 1]?.stroke === 'serve' ? [] : [i]);
  if (live.length < edit.minShots) return [];
  const intervals: Range[] = [];
  const editor = edit.cut === 'editor';
  const windows: [number, number, number?][] = editor
    ? (cues?.editor ?? []).map(c => [c.fromMs, c.toMs, c.inMs])
    : cues?.cuts ?? [[startMs, endMs]];
  const full = edit.cut === 'full' || editor, reel = edit.cut === 'highlights';
  const candidates = full ? shots.map((_, i) => i) : live;
  let cursor = 0;
  for (const [from, to, editStartMs] of windows) {
    let prior: Range | undefined;
    let last = -2;
    let timed = false;
    while (cursor < candidates.length && shots[candidates[cursor]].tMs < to) {
      const i = candidates[cursor++], shot = shots[i];
      if (shot.tMs < from) continue;
      timed = true;
      if (!usable[i] || (reel && !matches(point, i, viewer, edit, cues))) continue;
      totals.selected++;
      if (!source.shots[i].track) totals.selectedProjections++;
      if (!direct[i]) {
        if (orbit) totals.courtOnly++;
        else totals.estimatedEyes++;
      }
      if (full) {
        if (!prior) {
          prior = { startMs: from, endMs: to };
          if (editor) prior.editStartMs = editStartMs;
          intervals.push(prior);
        }
        continue;
      }
      const next = shots[i + 1]?.tMs ?? Infinity;
      const previous = shots[i - 1];
      const continuous = previous && usable[i - 1] && linked(point, i, cues);
      const lower = !previous ? from : Math.max(from, previous.tMs + 1, breaksBefore(point, i, cues)
        ? breakTime(point, i, cues) : continuous ? 0 : Math.min(shot.tMs, lastMark(previous, i - 1, cues) + 1));
      const start = Math.max(lower, shot.tMs - edit.leadMs);
      const outcome = lastMark(shot, i, cues);
      const end = Math.min(to, breaksBefore(point, i + 1, cues) ? breakTime(point, i + 1, cues) : next,
        outcome + Math.max(1, edit.tailMs));
      if (end <= start) continue;
      // Preserve a normal rebound inside a rally. Never join a missing
      // middle shot, an edited source gap or a long reset between serves.
      if (prior && last + 1 === i && continuous &&
          (start <= prior.endMs || (!reel && shot.tMs - lastMark(previous, i - 1, cues) <= 950))) {
        prior.endMs = Math.max(prior.endMs, end);
      } else {
        prior = { startMs: start, endMs: end };
        intervals.push(prior);
      }
      last = i;
    }
    // Only a verified comparison can show the source during a timed
    // interval with no supported view. Never invent a point for a gap.
    if (retainTiming && full && timed && !prior) {
      intervals.push({ startMs: from, endMs: to, editStartMs, timing: true });
      totals.timingClips++;
    }
  }
  if (full) for (const [i, shot] of shots.entries()) {
    if (!usable[i] && intervals.some(r => shot.tMs >= r.startMs && shot.tMs < r.endMs)) totals.renderedTimingOnly++;
  }
  return intervals;
}
