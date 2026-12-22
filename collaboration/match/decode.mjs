import Ajv from 'ajv/dist/2020.js';
import schema from './schema.json' with { type: 'json' };

export const maxBytes = 16 * 1024 * 1024;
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

// Shape checks are intentionally separate from cross-reference, clock and tennis checks.
export function decodeMatch(bytes) {
  ensure(bytes instanceof Uint8Array && bytes.length <= maxBytes, 'Expected at most 16 MiB of UTF-8 JSON.');
  let data, source, fields = 0;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    data = JSON.parse(source, (_, value) => {
      if (value && typeof value === 'object' && !Array.isArray(value)) fields += Object.keys(value).length;
      return value;
    });
  } catch { throw new Error('Invalid UTF-8 or JSON.'); }
  // Parsers disagree on duplicate keys. Count the original member separators
  // outside strings, including where a key used Unicode escape sequences.
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    if (quoted && source[i] === '\\') i++;
    else if (source[i] === '"') quoted = !quoted;
    else if (!quoted && source[i] === ':') fields--;
  }
  ensure(fields === 0, 'Duplicate JSON member.');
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
