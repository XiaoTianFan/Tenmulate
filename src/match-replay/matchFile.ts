import type { MatchPackage, Shot } from '../../collaboration/match/decode.mjs';
import { readCues, type LocalCues, type ReviewShot } from './reviewCues';
import type { ImportResult } from './import';

export const matchSchema = 'tenmulate-match/v1';
const mib = 1024 * 1024;
export const localLimit = 64 * mib;
const encoder = new TextEncoder();

export async function checksum(data: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
}

function check(value: unknown): asserts value {
  if (!value) throw new Error('Invalid local match');
}
const object = (o: unknown): o is Record<string, unknown> => !!o && typeof o === 'object' && !Array.isArray(o);
function fields(o: unknown, keys: string, optional: string[] = []): asserts o is Record<string, unknown> {
  const required = keys.split(' ');
  check(object(o) && required.every(k => Object.hasOwn(o, k)) &&
    Object.keys(o).every(k => required.includes(k) || optional.includes(k)));
}
const tags: Record<string, string> = {
  result: 'in winner ace forced unforced error fault let unknown', form: 'drive volley halfVolley drop lob smash unknown',
  pressure: 'attacking neutral defending unknown', balance: 'stable stretched moving unknown', arrival: 'set braking running unknown',
  spacing: 'jammed free reaching unknown', side: 'ad deuce unknown', miss: 'net long wide unknown', netTouch: 'cord possibleCord clear unknown',
  placement: 'mapped edge unknown unstable noError conflict unmapped', cardTiming: 'flight launch unknown', cardUnit: 'mph km/h',
  secondPosition: 'mapped unknown unstable noError unmapped',
  reboundMethod: 'estimated documented', reboundStage: 'apex rise rising descent', depthSource: 'feet serveDepth depth serve',
};
const numbers = ('height clearance flightMeanKph rebound cardValue cardKph cardOffset trialKph paceGapKph ' +
  'contactErrorSeconds toBounceSeconds secondSeconds secondErrorSeconds secondPreSeconds ' +
  'secondPostSeconds secondPreErrorSeconds secondPostErrorSeconds').split(' ');
const pairs = ('contact heightRange marginRange contactXRange impactInterval netInterval netWindow ' +
  'reboundRange trialRange feetShift receiverShift bounceShift secondBounce secondBounceShift').split(' ');
const movement = ['responseTime', 'preparation', 'steps'];
const optional = [...Object.keys(tags), ...numbers, ...pairs, 'regions', 'flightStatus', ...movement];
const finite = (v: unknown) => typeof v === 'number' && Math.abs(v) <= 1e8;
const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(finite);
const interval = (v: unknown) => pair(v) && v[0] <= v[1];

// Hitter-relative uncertainty boxes, never observed contact dots. A single
// axis needs an independent anchor. Never use a zone to refine statistics.
type Axis = [number, number];
type Region = [Axis, Axis];
export type ChartCells = Partial<Record<'feet' | 'bounce' | 'contact' | 'receiver', Region>>;
// Timing and sensitivity from the coaching review are useful even when
// a foot is not localized. Unmapped steps must never become camera anchors.
function checkMovement(row: Record<string, unknown>, shot: Shot, cue: ReviewShot, stop: number) {
  const timing = (v: unknown, t: number) => pair(v) && v[0] > v[1] && v[1] > 0 &&
    Math.abs(v[0]*1000 - (t-shot.tMs)) <= 1.001 && typeof row.contactErrorSeconds === 'number' &&
    row.contactErrorSeconds > 0 && row.contactErrorSeconds <= v[1];
  if (row.responseTime !== undefined)
    check(cue.response?.timingErrorMs && timing(row.responseTime, cue.response.tMs));
  const prep = row.preparation;
  if (prep !== undefined) {
    fields(prep, 'state', ['direction']);
    check(!cue.response && ['waiting', 'adjusting', 'splitAir', 'travelling'].includes(prep.state as string) &&
      (prep.direction === undefined || (prep.state === 'travelling' &&
        ['left', 'right', 'forward', 'backward'].includes(prep.direction as string))));
  }
  if (row.steps === undefined) return;
  check(Array.isArray(row.steps) && cue.sourceClock);
  let prior = shot.tMs;
  const seen = new Set<string>();
  const mapped = new Set(cue.support.map(m => [m.playerId, m.tMs, m.kind].join('/')));
  for (const m of row.steps as unknown[]) {
    fields(m, 'playerId tMs kind status', ['shift', 'timing']);
    check((m.playerId === 'A' || m.playerId === 'B') && typeof m.tMs === 'number' && Number.isSafeInteger(m.tMs) &&
      m.tMs > shot.tMs && m.tMs >= prior && m.tMs < stop && ['support','push','split','brake'].includes(m.kind as string) &&
      ['mapped','unstable','noError','unmapped','conflict'].includes(m.status as string) &&
      (m.timing === undefined || timing(m.timing, m.tMs)));
    prior = m.tMs;
    const key = [m.playerId, prior].join('/');
    check(!seen.has(key));
    seen.add(key);
    if (m.status === 'mapped') check(pair(m.shift) && m.shift.every(v => v >= 0 && v <= .85) &&
      mapped.delete([key, m.kind].join('/')));
    else check(m.shift === undefined);
  }
  check(mapped.size === 0);
}

function facts(row: unknown, shot: Shot, cue: ReviewShot, stop: number) {
  fields(row, 'shotId result', optional);
  check(row.shotId === shot.shotId);
  checkMovement(row, shot, cue, stop);
  for (const [k, v] of Object.entries(row)) {
    if (k === 'regions') {
      check(object(v) && Object.entries(v).every(([name, box]) => ['feet', 'contact', 'bounce', 'receiver'].includes(name)
        && Array.isArray(box) && box.length === 2 && box.every(interval)));
    } else if (k === 'flightStatus') check(typeof v === 'string' && /^[a-zA-Z0-9-]{1,40}$/.test(v));
    else if (numbers.includes(k)) check(finite(v));
    else if (pairs.includes(k)) check(pair(v));
    else if (k !== 'shotId' && !movement.includes(k)) check(typeof v === 'string' && tags[k].split(' ').includes(v));
  }
  const result = ['error', 'forced', 'unforced'].includes(row.result as string)
    ? row.miss === 'net' ? 'net' : ['long', 'wide'].includes(row.miss as string) ? 'out' : 'unknown'
    : shot.stroke === 'serve' && row.result === 'winner' ? 'in' : row.result;
  check(result === shot.result);
  const zones = row.regions as ChartCells | undefined;
  if (row.side === 'deuce' || row.side === 'ad') cue.side = row.side;
  if (row.miss === 'net' || row.miss === 'wide' || row.miss === 'long') cue.miss = row.miss;
  if (!zones) return;
  // A questionable landing isn't a reason to discard the hitter's feet.
  if (row.placement === 'conflict' || cue.miss === 'net') delete zones.bounce;
  if (row.flightStatus === 'conflict') delete zones.contact;
  if (Object.keys(zones).length) cue.regions = zones;
}

/** Check every selected ID, count, clock binding and digest before accepting
 * a match. Drop the coaching rows in the worker. This tab keeps only the
 * replay information and the small drawing hints that it can actually use. */
async function readChart(text: string, expected: string, bundle: MatchPackage, cues: LocalCues) {
  const bytes = encoder.encode(text);
  check(bytes.byteLength <= 12 * mib && await checksum(bytes.buffer) === expected);
  const chart: unknown = JSON.parse(text);
  fields(chart, 'schema sha256 cuesSha256 revision date scope points');
  check(chart.schema === 'courtside-match/v1' && chart.sha256 === bundle.sha256 && chart.cuesSha256 === cues.digest &&
    Number.isSafeInteger(chart.revision) && (chart.revision as number) > 0 &&
    bundle.data.players[0] === 'A' && bundle.data.players[1] === 'B' &&
    ['practice', 'sample', 'fragment', 'full'].includes(chart.scope as string) &&
    (chart.scope !== 'full' || bundle.data.coverage === 'whole-match'));
  if (chart.date !== null) check(typeof chart.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(chart.date) &&
    chart.date >= '0001-01-01' && new Date(chart.date).toISOString().slice(0, 10) === chart.date);
  const points = chart.points;
  check(Array.isArray(points) && points.length === bundle.data.points.length);
  bundle.data.points.forEach((point, i) => {
    const extra: unknown = points[i];
    fields(extra, 'pointId shots', ['broadcast', 'chart', 'method', 'disputed', 'opening']);
    check(point.pointId === extra.pointId && Array.isArray(extra.shots) && extra.shots.length === point.shots.length &&
      [extra.broadcast, extra.chart].every(v => v === undefined || v === 'A' || v === 'B') &&
      (extra.disputed === undefined || typeof extra.disputed === 'boolean') &&
      (extra.broadcast ? extra.method === 'scoreboard' || extra.method === 'announcement' : extra.method === undefined));
    const local = cues.data.points[i];
    check(!!local.opening === Object.hasOwn(extra, 'opening'));
    if (local.opening) facts(extra.opening, local.opening.shot, local.opening.cue, point.shots[0].tMs);
    let cut = 0;
    extra.shots.forEach((row: unknown, j: number) => {
      const shot = point.shots[j];
      while (local.cuts[cut][1] <= shot.tMs) cut++;
      facts(row, shot, local.shots[j], Math.min(local.cuts[cut][1], point.shots[j+1]?.tMs ?? Infinity));
    });
  });
  cues.coachingRevision = chart.revision as number;
}

export async function localMatch(file: Record<string, unknown>, size: number, digest: string,
  decode: (bytes: ArrayBuffer) => Promise<ImportResult>): Promise<ImportResult> {
  const unified = file.schema === matchSchema;
  if (!unified && size > 48 * mib) return { error: 'size' };
  try {
    fields(file, 'schema analysis cues cuesSha256' + (unified ? ' coaching coachingSha256' : ''));
    check(typeof file.analysis === 'string' && typeof file.cues === 'string' && typeof file.cuesSha256 === 'string');
    const value = await decode(encoder.encode(file.analysis).buffer);
    if ('error' in value) return value;
    const cues = await readCues(new File([file.cues], 'cues.json'), value.match,
      new AbortController().signal, file.cuesSha256);
    if (unified) {
      check(typeof file.coaching === 'string' && typeof file.coachingSha256 === 'string');
      await readChart(file.coaching, file.coachingSha256, value.match, cues);
    }
    return { ...value, cues: { ...cues, matchDigest: digest }, fileDigest: digest };
  } catch { return { error: unified ? 'package' : 'format' }; }
}
