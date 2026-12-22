import Ajv from 'ajv/dist/2020.js';
import schema from './schema.json' with { type: 'json' };

export const maxBytes = 32 * 1024 * 1024;
const validate = new Ajv({ strict: true, ownProperties: true }).compile(schema);
const ensure = (condition, message) => { if (!condition) throw new Error(message); };

function checkShot(shot, time, nextTime, label) {
  ensure(shot.tMs >= time && shot.tMs < nextTime, label + ' contact time');
  const serving = shot.stroke === 'serve';
  ensure(serving === (shot.attempt !== null), label + ' serve attempt');
  ensure(serving ? !['net', 'out', 'winner'].includes(shot.result) : !['ace', 'let', 'fault'].includes(shot.result),
    label + ' stroke and result disagree');
  const { bounce, track } = shot;
  if (bounce) ensure(bounce.tMs > shot.tMs && bounce.tMs < nextTime, label + ' bounce time');
  if (!track) return;
  const { samples } = track;
  ensure(samples[0][0] === shot.tMs, label + ' track must begin at contact');
  let last = shot.tMs - 1;
  for (const [ms] of samples) {
    ensure(last < ms && ms < nextTime, label + ' track order or interval');
    last = ms;
  }
  if (bounce && last >= bounce.tMs) {
    const at = samples.find(([ms]) => ms === bounce.tMs);
    ensure(at && at[3] <= 0.1 && (!bounce.xyM || Math.hypot(at[1] - bounce.xyM[0], at[2] - bounce.xyM[1]) <= 0.1),
      label + ' track disagrees with bounce');
  }
}

function checkSequence(point, players, label) {
  const other = id => players.find(p => p !== id);
  let attempt = 1, player = point.serverId;
  ensure(player, label + ' missing server');
  for (const [i, shot] of point.shots.entries()) {
    ensure(shot.playerId === player && shot.attempt === attempt, label + ' turn or attempt');
    if (shot.result === 'let') continue;
    if (shot.result === 'fault' && attempt === 1) {
      attempt = 2;
      continue;
    }
    const terminal = ['ace', 'winner', 'out', 'net', 'fault'].includes(shot.result);
    if (terminal) {
      ensure(i === point.shots.length - 1, label + ' shots after point ended');
      const won = ['ace', 'winner'].includes(shot.result) ? player : other(player);
      ensure(point.winnerId === null || point.winnerId === won, label + ' inconsistent winner');
    }
    attempt = null;
    player = other(player);
  }
  ensure(attempt === null, label + ' incomplete service sequence');
}

// A JSON.parse reviver retains source metadata for every coordinate. Count
// object members after parsing instead, with depth bounded by the scan below.
function members(value) {
  if (!value || typeof value !== 'object') return 0;
  let count = 0;
  if (Array.isArray(value)) {
    for (const item of value) count += members(item);
  } else {
    for (const key of Object.keys(value)) count += 1 + members(value[key]);
  }
  return count;
}

function parse(bytes) {
  let source, data;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch { throw new Error('Invalid UTF-8 or JSON.'); }
  // Count actual member separators, including escaped duplicate names.
  // No v1 container has more than 2048 entries or nests 12 levels deep.
  const widths = new Uint16Array(13);
  let quoted = false, fields = 0, depth = 0;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted && ch === '\\') i++;
    else if (ch === '"') quoted = !quoted;
    else if (!quoted) {
      if (ch === ':') fields++;
      else if (ch === '{' || ch === '[') {
        ensure(++depth <= 12, 'Excessive nesting.');
        widths[depth] = 0;
      } else if (ch === '}' || ch === ']') ensure(--depth >= 0, 'Invalid JSON.');
      else if (ch === ',') ensure(++widths[depth] < 2048, 'Excessive container size.');
    }
  }
  try { data = JSON.parse(source); } catch { throw new Error('Invalid UTF-8 or JSON.'); }
  ensure(fields === members(data), 'Duplicate JSON member.');
  return data;
}

// Shape checks are intentionally separate from cross-reference, clock and tennis checks.
export function decodeMatch(bytes) {
  ensure(bytes instanceof Uint8Array && bytes.length <= maxBytes,
    `Expected at most ${maxBytes / 1048576} MiB of UTF-8 JSON.`);
  const data = parse(bytes);
  if (!validate(data)) {
    const first = validate.errors[0];
    throw new Error('Schema violation at ' + (first.instancePath || '/') + ' (' + first.keyword + ')');
  }
  ensure((data.revision === 1) === (data.previousSha256 === null), 'Invalid predecessor.');
  const pointIds = new Set(), shotIds = new Set();
  let cursor = 0;
  for (const [i, point] of data.points.entries()) {
    const label = 'Point ' + (i + 1);
    ensure(!pointIds.has(point.pointId), label + ' duplicate point ID');
    pointIds.add(point.pointId);
    for (const id of [point.nearId, point.serverId, point.winnerId]) {
      ensure(id === null || data.players.includes(id), label + ' unknown player');
    }
    const gap = point.coverage === 'gap';
    ensure(gap === (point.shots.length === 0), label + ' inconsistent coverage');
    if (gap && point.startMs === null && point.endMs === null) continue;
    ensure(point.startMs !== null && point.endMs !== null && point.startMs >= cursor &&
      point.startMs < point.endMs && point.endMs <= data.recording.durationMs, label + ' interval');
    cursor = point.endMs;
    for (const [j, shot] of point.shots.entries()) {
      const where = label + ', shot ' + (j + 1);
      ensure(!shotIds.has(shot.shotId), where + ' duplicate shot ID');
      shotIds.add(shot.shotId);
      ensure(data.players.includes(shot.playerId), where + ' unknown player');
      if (shot.stroke === 'serve' && point.serverId !== null) {
        ensure(shot.playerId === point.serverId, where + ' wrong server');
      }
      checkShot(shot, point.startMs, point.shots[j + 1]?.tMs ?? point.endMs, where);
    }
    if (point.coverage === 'complete') checkSequence(point, data.players, label);
  }
  return data;
}
