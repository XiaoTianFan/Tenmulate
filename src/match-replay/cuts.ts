import type { Point, Shot } from '../../collaboration/match/decode.mjs';
import type { ReviewPoint } from './reviewCues';
import { validFeet } from './camera';
import { breaksBefore, breakTime, linked } from './projection';
import { assisted, hasFlight, pathGaps, type PathGap, type RepairRow } from './continuity';

export const cuts = ['full', 'compact', 'highlights', 'editor'] as const;
export const actors = ['both', 'viewer', 'opponent'] as const;
export const strokes = ['all', 'serve', 'return', 'forehand', 'backhand', 'volley', 'overhead'] as const;
export type Edit = {
  cut: typeof cuts[number]; speed: number; leadMs: number; tailMs: number; minShots: number;
  actor: typeof actors[number]; stroke: typeof strokes[number]; projections?: boolean; continuity?: boolean; diagram?: boolean;
};
export const defaultEdit: Edit = {
  cut: 'compact', speed: 1, leadMs: 850, tailMs: 650, minShots: 1, actor: 'both', stroke: 'all',
};
type Range = { startMs: number; endMs: number; editStartMs?: number; timing?: true };
/** One entry per contact that lacks a selected 3D flight. A retained
 * contact is still visible on the clip clock. Point-only rows use null. */
export type CoverageIssue = {
  point: number; shot: number | null; tMs: number | null; retained: boolean;
  reason: 'gap' | 'tooShort' | 'reset' | 'outsideCut' | 'filter' | 'noFlight' | 'unknownEnd' | 'noView' | 'diagram';
};
type Review = { point: number; issues: CoverageIssue[]; repairs?: RepairRow[]; gaps?: PathGap[] };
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
  return { contacts: 0, tracks: 0, projected: 0, recovered: 0, missingTrack: 0, missingView: 0, playable: 0,
    selected: 0, selectedProjections: 0, selectedRecovered: 0, selectedRepairs: 0, estimatedEyes: 0, renderedTimingOnly: 0, unnumberedServes: 0, courtOnly: 0,
    timingClips: 0 };
}

export function lastMark(shot: Shot, i: number, row?: ReviewPoint) {
  return Math.max(shot.tMs, shot.bounce?.tMs ?? 0, shot.track?.samples.at(-1)?.[0] ?? 0,
    row?.shots[i]?.secondBounceMs ?? 0);
}

/** Half-open, nonoverlapping source intervals. A time-only point or a
 * single contact position without a flight cannot anchor a POV export. */
export function pointRanges(source: Point, viewer: string, edit: Edit, cues?: ReviewPoint,
  totals = coverageTotals(), orbit = false, retainTiming = false, review?: Review): Range[] {
  // A continuous diagram is a presentation choice. Keep the evidence
  // counts intact even when a usable flight is deliberately left out.
  if (edit.diagram) retainTiming = true;
  const { point, repairs } = assisted(source, cues, !edit.diagram && edit.projections,
    !edit.diagram && edit.continuity !== false);
  const { startMs, endMs, shots } = point;
  const gap = point.coverage === 'gap' || startMs === null || endMs === null || endMs <= startMs;
  if (gap || !shots.length) {
    review?.issues.push({ point: review.point, shot: null, tMs: startMs, retained: false, reason: 'gap' });
    return [];
  }
  const sign = point.nearId === viewer ? 1 : -1;
  const eyes = shots.map(shot => !!point.nearId && hasEye(shot, sign, viewer));
  const direct = source.shots.map(shot => !!point.nearId && hasEye(shot, sign, viewer));
  const missing = shots.map((shot, i): CoverageIssue['reason'] | null => {
    totals.contacts++;
    if (shot.stroke === 'serve' && shot.attempt === null) totals.unnumberedServes++;
    const repair = repairs[i];
    if (repair && review?.repairs)
      review.repairs.push({ point: review.point, shot: i + 1, tMs: shot.tMs, ...repair });
    if (!hasFlight(shot)) {
      totals.missingTrack++;
      return 'noFlight';
    }
    if (repair?.recovered) totals.recovered++;
    else if (hasFlight(source.shots[i])) totals.tracks++;
    else totals.projected++;
    // The same adjacent, linked footprint rule as timeline.posePositions.
    if (!point.nearId || (!orbit && !eyes[i] && !(eyes[i - 1] && linked(point, i, cues)) &&
        !(eyes[i + 1] && linked(point, i + 1, cues)))) {
      totals.missingView++;
      return point.nearId ? 'noView' : 'unknownEnd';
    }
    totals.playable++;
    return edit.diagram ? 'diagram' : null;
  });
  const usable = missing.map(reason => !reason);
  const replaced = (shot: Shot, i: number) => shot.stroke === 'serve' &&
    (shot.result === 'let' || shot.result === 'fault') && shots[i + 1]?.stroke === 'serve';
  const live = shots.flatMap((shot, i) => replaced(shot, i) ? [] : [i]);
  const tooShort = live.length < edit.minShots;
  if (tooShort && !review) return [];
  const intervals: Range[] = [];
  const editor = edit.cut === 'editor';
  const windows: [number, number, number?][] = editor
    ? (cues?.editor ?? []).map(c => [c.fromMs, c.toMs, c.inMs])
    : cues?.cuts ?? [[startMs, endMs]];
  const full = edit.cut === 'full' || editor, reel = edit.cut === 'highlights';
  const candidates = tooShort ? [] : full ? shots.map((_, i) => i) : live;
  // Review is opt-in for plans only. The hot playback path needs no list.
  const omitted = review && shots.map((shot, i): CoverageIssue['reason'] | null =>
    tooShort ? 'tooShort' : !full && replaced(shot, i) ? 'reset' : 'outsideCut');
  let cursor = 0;
  for (const [from, to, editStartMs] of windows) {
    let prior: Range | undefined;
    let last = -2;
    let timed = false;
    while (cursor < candidates.length && shots[candidates[cursor]].tMs < to) {
      const i = candidates[cursor++], shot = shots[i];
      if (shot.tMs < from) continue;
      timed = true;
      const reason = reel && !matches(point, i, viewer, edit, cues) ? 'filter' : missing[i];
      if (omitted) omitted[i] = reason;
      if (reason === 'filter' || (reason && (full || !retainTiming))) continue;
      const diagram = !!reason;
      if (!diagram) {
        totals.selected++;
        if (repairs[i]) totals.selectedRepairs++;
        if (repairs[i]?.recovered) totals.selectedRecovered++;
        else if (!hasFlight(source.shots[i])) totals.selectedProjections++;
        if (!direct[i]) {
          if (orbit) totals.courtOnly++;
          else totals.estimatedEyes++;
        }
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
      const continuous = previous && (usable[i - 1] || diagram) && linked(point, i, cues);
      const lower = !previous ? from : Math.max(from, previous.tMs + 1, breaksBefore(point, i, cues)
        ? breakTime(point, i, cues) : continuous ? 0 : Math.min(shot.tMs, lastMark(previous, i - 1, cues) + 1));
      const start = Math.max(lower, shot.tMs - edit.leadMs);
      const outcome = lastMark(shot, i, cues);
      const end = Math.min(to, breaksBefore(point, i + 1, cues) ? breakTime(point, i + 1, cues) : next,
        outcome + Math.max(1, edit.tailMs));
      if (end <= start) continue;
      // Preserve a normal rebound inside a rally. Never join a missing
      // middle shot, an edited source gap or a long reset between serves.
      if (prior && (!!prior.timing === diagram) && (!diagram || edit.diagram) && last + 1 === i && continuous &&
          (start <= prior.endMs || (!reel && shot.tMs - lastMark(previous, i - 1, cues) <= 950))) {
        prior.endMs = Math.max(prior.endMs, end);
      } else {
        // Hand off at most once. Keep the real incoming ball in a return
        // reel but never repeat footage or draw a reply across a shortfall.
        prior = { startMs: Math.max(start, prior?.endMs ?? from), endMs: end };
        if (diagram) {
          prior.timing = true;
          totals.timingClips++;
        }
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
  if (full || retainTiming || review) for (const [i, shot] of shots.entries()) {
    const retained = !usable[i] && intervals.some(r => shot.tMs >= r.startMs && shot.tMs < r.endMs);
    if (retained) totals.renderedTimingOnly++;
    const reason = omitted?.[i];
    if (reason && review) review.issues.push({ point: review.point, shot: i + 1, tMs: shot.tMs, reason, retained });
  }
  if (review?.gaps && !edit.diagram)
    pathGaps(point, cues, edit.projections, intervals, review.point, review.gaps);
  return intervals;
}
