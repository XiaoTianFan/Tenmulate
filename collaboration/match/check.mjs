// Local conformance tools only. No network access, persistence, scoring or application imports.
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { decodeMatch, maxBytes } from './decode.mjs';
export { pointView, simulationAnchor } from './view.mjs';

const ensure = (condition, message) => { if (!condition) throw new Error(message); };

export function readPackage(bytes) {
  return { data: decodeMatch(bytes), sha256: createHash('sha256').update(bytes).digest('hex') };
}

// Reference preconditions AFTER private authorization, match selection and source verification.
// The storage service still needs an atomic conditional write and its own ACLs.
export function attachmentDecision({ data, sha256 }, target, current = null) {
  ensure(target.matchRef && (data.matchRef === null || data.matchRef === target.matchRef), 'Match mismatch.');
  ensure(data.recording.sha256 === target.recording.sha256 && data.recording.size === target.recording.size,
    'Recording mismatch.');
  if (current) {
    ensure(current.matchRef === target.matchRef && current.analysisId === data.analysisId, 'Different attachment.');
    if (current.sha256 === sha256) return 'unchanged';
    ensure(data.revision === current.revision + 1 && data.previousSha256 === current.sha256, 'Revision conflict.');
    return 'append';
  }
  ensure(data.revision === 1, 'Missing earlier revisions.');
  return 'create';
}

function localFile(path) {
  const info = statSync(path);
  ensure(info.isFile() && info.size <= maxBytes, `Expected a local file of at most ${maxBytes / 1048576} MiB.`);
  return readFileSync(path);
}

if (import.meta.main) {
  try {
    const [input, retrieved, ...extra] = process.argv.slice(2);
    ensure(!extra.length, 'Usage: node collaboration/match/check.mjs [package.json [retrieved.json]]');
    const bytes = localFile(input ?? new URL('./example.json', import.meta.url));
    const { data } = readPackage(bytes);
    if (retrieved) ensure(bytes.equals(localFile(retrieved)), 'Retrieved bytes differ.');
    const shots = data.points.flatMap(p => p.shots);
    console.log(`${data.schema} · ${data.points.length} points · ${shots.length} contacts · ${shots.filter(s => s.track).length} tracks`);
    console.log(`${data.coverage} · ${data.points.filter(p => p.coverage !== 'complete').length} partial or missing points`);
    if (retrieved) console.log('Retrieved bytes match exactly.');
  } catch (error) {
    console.error(error.code ? 'Cannot read local package.' : error.message);
    process.exitCode = 1;
  }
}
