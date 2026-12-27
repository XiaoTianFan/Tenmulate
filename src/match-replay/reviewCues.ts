import type { Match, MatchPackage, Point, Shot } from '../../collaboration/match/decode.mjs';
import type { ChartCells } from './matchFile';
import { validateProjection, type Projection } from './projection';

type Hand = 'right' | 'left' | 'unknown';
type Direction = 'left' | 'right' | 'forward' | 'backward' | null;
export type ReviewShot = {
  // Worker-only hints from the matched chart. Standalone cues cannot supply these.
  regions?: ChartCells;
  miss?: 'net' | 'long' | 'wide';
  side?: 'deuce' | 'ad';
  projection?: Projection;
  imageMarks?: { width: number; height: number; marks: [number, number, number][] };
  heightBands?: {
    contactCm: [number, number] | null;
    clearanceCm: [number, number] | null;
    visibleFromMs: number | null;
  };
  shotId: string; phase: 'serve' | 'return' | 'plusOne' | 'rally' | 'net' | 'unknown';
  spin: 'flat' | 'topspin' | 'slice' | 'kick' | 'unknown';
  spinBasis: 'inferred' | 'measured' | 'reported' | 'unknown';
  sourceClock: boolean; linked: boolean; secondBounceMs: number | null;
  response: null | { tMs: number; action: 'starts' | 'brakes' | 'turns' | 'continues'; timingErrorMs?: number;
    state: 'waiting' | 'adjusting' | 'splitAir' | 'travelling'; toward: Direction; direction: Direction };
  support: { playerId: string; tMs: number; kind: 'support' | 'split' | 'push' | 'brake'; xyM: [number, number] }[];
  launch: null | { kph: number; method: 'display' | 'radar' | 'joint' | 'endpoint' | 'partial'; range: [number, number] | null };
};
export type FrameClock = { fps: [number, number]; frames: number };
export type EditorClip = { point: number; fromMs: number; toMs: number; inMs: number; outMs: number;
  inFrame?: number; outFrame?: number };
export type ReviewPoint = { hands?: Record<string, Hand>; pointId: string; cuts: [number, number][]; shots: ReviewShot[]; editor?: EditorClip[];
  opening?: { shot: Shot; cue: ReviewShot; timingOnly?: true } };
export type ReviewCues = {
  schema: 'tenmulate-replay-cues/v1'; sha256: string; analysisId: string; revision: number;
  hands: Record<string, Hand>; points: ReviewPoint[];
  editor?: Match['recording'] & { clips: EditorClip[]; frameClock?: FrameClock };
};
export type LocalCues = { data: ReviewCues; digest: string; matchDigest?: string; coachingRevision?: number };

function check(value: unknown): asserts value {
  if (!value) throw new Error('Invalid or mismatched replay cues');
}
function fields(value: unknown, keys: string, optional = '') {
  check(value && typeof value === 'object' && !Array.isArray(value));
  const required = keys.split(' ');
  check(required.every(key => Object.hasOwn(value, key)));
  const allowed = optional ? optional.split(' ') : [];
  check(Object.keys(value).every(key => required.includes(key) || allowed.includes(key)));
}
const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
// Outward rounding can add up to two centimetres to a source interval.
function band(value: unknown, min: number, max: number, span: number) {
  return pair(value) && value.every(Number.isSafeInteger) && value[0] >= min &&
    value[0] < value[1] && value[1] <= max && value[1] - value[0] <= span + 2;
}
const direction = (d: unknown) => d === null || ['left', 'right', 'forward', 'backward'].includes(d as string);

function includeOpening(row: ReviewPoint, point: Point) {
  const { opening, shots, pointId, cuts } = row;
  if (!opening) return { row, point };
  return {
    row: { pointId, cuts, shots: [opening.cue, { ...shots[0], linked: true }, ...shots.slice(1)] },
    point: { ...point, shots: [opening.shot, ...point.shots] },
  };
}

/** A serve without an attempt number belongs only to the presentation.
 * Never pass the expanded points to the revision reader, score or simulation anchor. */
export function replayView(data: Match, cues?: LocalCues) {
  if (!cues) return { data, cues };
  const rows = cues.data.points.map((row, i) => {
    const item = includeOpening(row, data.points[i]);
    return { ...item, row: { ...item.row, hands: cues.data.hands } };
  });
  if (cues.data.editor) {
    const byPoint = rows.map((): EditorClip[] => []);
    for (const clip of cues.data.editor.clips) byPoint[clip.point - 1].push(clip);
    rows.forEach((item, i) => { item.row = { ...item.row, editor: byPoint[i] }; });
  }
  return { data: { ...data, points: rows.map(r => r.point) },
    cues: { ...cues, data: { ...cues.data, points: rows.map(r => r.row) } } };
}

function validateOpening(row: ReviewPoint, point: Point, players: readonly string[], ids: Set<string>) {
  const opening = row.opening!;
  fields(opening, 'shot cue', 'timingOnly');
  const { shot, cue } = opening;
  const first = point.shots[0], reply = row.shots[0];
  fields(shot, 'shotId tMs playerId stroke form attempt result confidence feetM opponentM bounce track', 'timingErrorMs');
  check(point.coverage === 'partial' && point.nearId && point.serverId && point.shots.length < 512 &&
    first && first.playerId !== point.serverId && first.tMs < row.cuts[0][1] && reply.phase === 'return' &&
    reply.sourceClock && !reply.linked && cue.sourceClock && !cue.linked && cue.secondBounceMs === null &&
    !Object.hasOwn(cue, 'projection') && shot.shotId === point.pointId + '-serve' && !ids.has(shot.shotId));
  check(shot.stroke === 'serve' && shot.playerId === point.serverId && shot.attempt === null &&
    shot.result === 'in' && shot.form === 'unknown' && ['medium', 'high'].includes(shot.confidence));
  if (shot.timingErrorMs !== undefined) check(Number.isSafeInteger(shot.timingErrorMs) &&
    shot.timingErrorMs >= 0 && shot.timingErrorMs <= 86400000);
  for (const mark of [shot.feetM, shot.opponentM]) {
    check(mark === null || (pair(mark) && Math.abs(mark[0]) <= 30 && Math.abs(mark[1]) <= 50));
  }
  const { track, bounce, tMs } = shot;
  fields(bounce, 'tMs xyM');
  const sign = point.serverId === point.nearId ? -1 : 1;
  check(Number.isSafeInteger(tMs) && tMs >= row.cuts[0][0] && bounce && Number.isSafeInteger(bounce.tMs) && pair(bounce.xyM) &&
    tMs < bounce.tMs && bounce.tMs < first.tMs && bounce.xyM[1] * sign < 0 &&
    Math.abs(bounce.xyM[0]) <= 4.4 && Math.abs(bounce.xyM[1]) <= 6.7);
  // A verified in-bounce and a linked return can survive the rejection
  // of an unstable flight. A damaged tracked opening must still fail.
  if (Object.hasOwn(opening, 'timingOnly')) {
    check(opening.timingOnly === true && track === null && first.confidence !== 'low');
  } else {
    validateOpeningTrack(track, tMs, first.tMs, bounce.tMs, bounce.xyM, sign);
  }
  ids.add(shot.shotId);
  const expanded = includeOpening(row, point);
  validatePoint(expanded.row, expanded.point, players, ids);
}

function validateOpeningTrack(track: Shot['track'], tMs: number, stop: number,
  bounceMs: number, landing: readonly [number, number], sign: number) {
  fields(track, 'basis samples');
  check(track && track.basis === 'estimated' && Array.isArray(track.samples) &&
    track.samples.length >= 2 && track.samples.length <= 2048);
  let last: number | undefined, landed = false;
  for (const k of track.samples) {
    check(Array.isArray(k) && k.length === 4 && k.every(Number.isFinite) && Number.isSafeInteger(k[0]) &&
      k[0] < stop && Math.abs(k[1]) <= 30 && Math.abs(k[2]) <= 50 && k[3] >= 0 && k[3] <= 60);
    check(last === undefined ? k[0] === tMs && sign * k[2] > 0 : k[0] > last && k[0] - last <= 400);
    if (k[0] === bounceMs) landed = k[3] <= .1 && Math.hypot(k[1] - landing[0], k[2] - landing[1]) <= .1;
    last = k[0];
  }
  check(landed);
}

function validatePoint(row: ReviewPoint, point: Point, players: readonly string[], ids: Set<string>) {
  fields(row, 'pointId cuts shots', 'opening');
  check(row.pointId === point.pointId && Array.isArray(row.cuts) && Array.isArray(row.shots) &&
    row.shots.length === point.shots.length);
  let last = point.startMs;
  for (const range of row.cuts) {
    check(pair(range) && range.every(Number.isSafeInteger) && last !== null && range[0] >= last && range[1] > range[0]);
    last = range[1];
  }
  check(last === point.endMs && (row.cuts[0]?.[0] ?? null) === point.startMs);
  let cut = 0;
  row.shots.forEach((cue, i) => {
    const shot = point.shots[i];
    fields(cue, 'shotId phase spin spinBasis sourceClock linked response support launch secondBounceMs', 'projection imageMarks heightBands');
    check(cue.shotId === shot.shotId && typeof cue.sourceClock === 'boolean' && typeof cue.linked === 'boolean');
    check(['serve', 'return', 'plusOne', 'rally', 'net', 'unknown'].includes(cue.phase) &&
      (cue.phase === 'serve') === (shot.stroke === 'serve'));
    check(['flat', 'topspin', 'slice', 'kick', 'unknown'].includes(cue.spin) &&
      ['reported', 'measured', 'inferred', 'unknown'].includes(cue.spinBasis) &&
      (cue.spin === 'unknown') === (cue.spinBasis === 'unknown'));
    while (cut < row.cuts.length && row.cuts[cut][1] <= shot.tMs) cut++;
    const range = row.cuts[cut];
    check(range && shot.tMs >= range[0]);
    const prev = point.shots[i - 1];
    check(!cue.linked || (prev && prev.tMs >= range[0] && !row.shots[i - 1].secondBounceMs &&
      shot.stroke !== 'serve' && prev.playerId !== shot.playerId && ['in', 'unknown'].includes(prev.result)));
    const stop = Math.min(range[1], point.shots[i + 1]?.tMs ?? Infinity);
    if (Object.hasOwn(cue, 'heightBands')) {
      const ranges = cue.heightBands!;
      fields(ranges, 'contactCm clearanceCm visibleFromMs');
      const { contactCm, clearanceCm, visibleFromMs } = ranges;
      check(!shot.track && cue.sourceClock && shot.confidence !== 'low' && shot.result !== 'net' &&
        (contactCm !== null || clearanceCm !== null));
      if (contactCm !== null) check(band(contactCm, 3, 420, 85));
      if (clearanceCm === null) check(visibleFromMs === null);
      else check(band(clearanceCm, 0, 600, 100) && visibleFromMs !== null && Number.isSafeInteger(visibleFromMs) &&
        shot.bounce && shot.tMs < visibleFromMs && visibleFromMs < shot.bounce.tMs && shot.bounce.tMs < stop);
    }
    if (Object.hasOwn(cue, 'imageMarks')) {
      const image = cue.imageMarks!;
      fields(image, 'width height marks');
      const { width, height, marks } = image;
      check(shot.confidence !== 'low' && cue.sourceClock &&
        [width, height].every(n => Number.isSafeInteger(n) && n >= 1 && n <= 32768) &&
        Array.isArray(marks) && marks.length >= 2 && marks.length <= 64);
      let previous = shot.tMs - 1;
      const limit = Math.min(stop, shot.bounce?.tMs ?? Infinity);
      for (const mark of marks) {
        check(Array.isArray(mark) && mark.length === 3 && mark.every(Number.isFinite));
        const [ms, x, y] = mark;
        check(Number.isSafeInteger(ms) && ms > previous && ms < limit && x >= 0 && x <= width && y >= 0 && y <= height);
        previous = ms;
      }
    }
    if (cue.projection !== undefined) {
      check(cue.sourceClock);
      validateProjection(cue.projection, shot, point.nearId, stop);
    }
    const inside = (ms: number) => cue.sourceClock && Number.isSafeInteger(ms) && ms > shot.tMs && ms < stop;
    if (cue.secondBounceMs !== null) check(shot.bounce && inside(cue.secondBounceMs) && cue.secondBounceMs > shot.bounce.tMs);
    const response = cue.response;
    if (response !== null) {
      fields(response, 'tMs action state toward direction', 'timingErrorMs');
      check(inside(response.tMs) && ['starts', 'brakes', 'turns', 'continues'].includes(response.action) &&
        ['waiting', 'adjusting', 'splitAir', 'travelling'].includes(response.state) &&
        direction(response.direction) && direction(response.toward));
      if (response.timingErrorMs !== undefined) check(Number.isSafeInteger(response.timingErrorMs) && response.timingErrorMs >= 0);
    }
    check(Array.isArray(cue.support));
    for (const step of cue.support) {
      fields(step, 'playerId tMs kind xyM');
      check(players.includes(step.playerId) && inside(step.tMs) && ['support', 'split', 'push', 'brake'].includes(step.kind) &&
        pair(step.xyM) && Math.abs(step.xyM[0]) <= 30 && Math.abs(step.xyM[1]) <= 50);
    }
    const speed = cue.launch;
    if (speed !== null) {
      fields(speed, 'kph method range');
      check(shot.stroke === 'serve' && Number.isFinite(speed.kph) && speed.kph > 0 && speed.kph < 350 &&
        ['display', 'radar', 'joint', 'endpoint', 'partial'].includes(speed.method));
      if (speed.range === null) check(speed.method === 'display' || speed.method === 'radar');
      else check(pair(speed.range) && speed.range[0] > 0 && speed.range[0] <= speed.kph &&
        speed.range[0] < speed.range[1] && speed.range[1] >= speed.kph);
    }
  });
  if (Object.hasOwn(row, 'opening')) validateOpening(row, point, players, ids);
}

/** The optional local file is bound to one exact revision. Do not merge
 * untrusted fields into the shared analysis or retain them across appends. */
export function validateCues(input: unknown, bundle: MatchPackage): ReviewCues {
  const data = input as ReviewCues;
  fields(data, 'schema sha256 analysisId revision hands points', 'editor');
  check(data.schema === 'tenmulate-replay-cues/v1' && data.sha256 === bundle.sha256 &&
    data.analysisId === bundle.data.analysisId && data.revision === bundle.data.revision);
  check(data.hands && typeof data.hands === 'object' && !Array.isArray(data.hands) &&
    Object.keys(data.hands).length === 2 && bundle.data.players.every(id =>
      Object.hasOwn(data.hands, id) && ['left', 'right', 'unknown'].includes(data.hands[id])));
  check(Array.isArray(data.points) && data.points.length === bundle.data.points.length);
  const ids = new Set(bundle.data.points.flatMap(p => p.shots.map(s => s.shotId)));
  data.points.forEach((row, i) => validatePoint(row, bundle.data.points[i], bundle.data.players, ids));
  if (Object.hasOwn(data, 'editor')) {
    const movie = data.editor!;
    fields(movie, 'sha256 size durationMs clips', 'frameClock');
    check(typeof movie.sha256 === 'string' && /^[a-f0-9]{64}$/.test(movie.sha256) &&
      Number.isSafeInteger(movie.size) && movie.size > 0 && Number.isSafeInteger(movie.durationMs) &&
      movie.durationMs > 0 && movie.durationMs <= 86400000 &&
      Array.isArray(movie.clips) && movie.clips.length > 0 && movie.clips.length <= 20000);
    const grid = movie.frameClock;
    let tickMs = 0, lastFrame = 0;
    if (Object.hasOwn(movie, 'frameClock')) {
      fields(grid, 'fps frames');
      check(grid && pair(grid.fps) && grid.fps.every(n => Number.isSafeInteger(n) && n >= 1) &&
        Number.isSafeInteger(grid.frames) && grid.frames >= 1);
      const fps = grid.fps[0] / grid.fps[1];
      tickMs = 1000 / fps;
      check(fps >= 1 && fps <= 240 && Math.abs(grid.frames * tickMs - movie.durationMs) <= .500001);
    }
    let source = 0, edited = 0, previous = 0, cut = 0;
    for (const clip of movie.clips) {
      fields(clip, 'point fromMs toMs inMs outMs' + (grid ? ' inFrame outFrame' : ''));
      const { point, fromMs, toMs, inMs, outMs } = clip;
      check([point, fromMs, toMs, inMs, outMs].every(Number.isSafeInteger) &&
        point >= 1 && previous <= point && point <= data.points.length &&
        source <= fromMs && fromMs < toMs && edited <= inMs && outMs <= movie.durationMs &&
        toMs - fromMs === outMs - inMs);
      if (grid) {
        const a = clip.inFrame!, b = clip.outFrame!;
        check(Number.isSafeInteger(a) && Number.isSafeInteger(b) && lastFrame <= a && a < b && b <= grid.frames &&
          Math.abs(a * tickMs - inMs) <= tickMs / 2 + 1 && Math.abs(b * tickMs - outMs) <= tickMs / 2 + 2);
        lastFrame = b;
      }
      if (point !== previous) cut = 0;
      const cuts = data.points[point - 1].cuts;
      while (cut < cuts.length && cuts[cut][1] <= fromMs) cut++;
      check(cuts[cut] && cuts[cut][0] <= fromMs && toMs <= cuts[cut][1]);
      previous = point;
      source = toMs;
      edited = outMs;
    }
  }
  return data;
}

export async function readCues(file: File, bundle: MatchPackage, signal: AbortSignal, expected?: string): Promise<LocalCues> {
  signal.throwIfAborted();
  check(file instanceof File && file.size > 0 && file.size <= 8 * 1024 * 1024);
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const digest = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
  signal.throwIfAborted();
  check(expected === undefined || digest === expected);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return { data: validateCues(JSON.parse(text), bundle), digest };
}
