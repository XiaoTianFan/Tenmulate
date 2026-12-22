import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { importMatch, type ImportError } from './import';

export type PointFolder = Pick<FileSystemDirectoryHandle, 'getFileHandle'>;
export type FollowError = ImportError | 'folder' | 'continuity';
export type FollowResult = { match: MatchPackage } | { error: FollowError };
type Picker = (opts: { mode: 'read' }) => Promise<PointFolder>;

export function folderPicker(): Picker | undefined {
  return (window as Window & { showDirectoryPicker?: Picker }).showDirectoryPicker?.bind(window);
}

// Operate only on the validator's finite JSON values. Object key order is
// immaterial, while an edited sample, identity, optional field or time is not.
function same(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, i) => same(value, right[i]));
  }
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length &&
    keys.every(key => Object.hasOwn(right, key) && same(Reflect.get(left, key), Reflect.get(right, key)));
}

export async function appendPoints(previous: MatchPackage, next: MatchPackage, signal: AbortSignal): Promise<FollowResult> {
  const a = previous.data, b = next.data;
  const conflict = { error: 'continuity' } as const;
  if (signal.aborted || a.coverage !== 'excerpt' || a.analysisId !== b.analysisId || a.schema !== b.schema ||
      a.revision + 1 !== b.revision || b.previousSha256 !== previous.sha256 ||
      a.matchRef !== b.matchRef || a.surface !== b.surface || !same(a.recording, b.recording) ||
      !same(a.players, b.players) || a.points.length >= b.points.length) return conflict;
  // Yield between large shots without copying the previous package to another worker.
  let start = performance.now();
  for (const [i, point] of a.points.entries()) {
    const { shots, ...info } = point;
    const { shots: incoming, ...fields } = b.points[i];
    if (!same(info, fields) || shots.length !== incoming.length) return conflict;
    for (const [j, shot] of shots.entries()) {
      if (!same(shot, incoming[j])) return conflict;
      if (performance.now() - start >= 4) {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (signal.aborted) return conflict;
        start = performance.now();
      }
    }
  }
  return { match: { ...next, data: { ...b, points: [...a.points, ...b.points.slice(a.points.length)] } } };
}

/** Local, user-selected folder only. Never list the directory, read arbitrary
 * paths, persist a handle or fall back to fetching a URL. */
export async function readRevision(folder: PointFolder, previous: MatchPackage | undefined,
  signal: AbortSignal): Promise<FollowResult | null> {
  const revision = previous ? previous.data.revision + 1 : 1;
  try {
    const entry = await folder.getFileHandle('r' + String(revision).padStart(10, '0') + '.json');
    if (signal.aborted) return null;
    const file = await entry.getFile();
    if (signal.aborted) return null;
    const result = await importMatch({ file, source: { kind: 'editor' } }, signal);
    if (signal.aborted) return null;
    if ('error' in result) return result;
    if (previous) return appendPoints(previous, result.match, signal);
    return result.match.data.revision === 1 ? result : { error: 'continuity' };
  } catch (e) {
    if (previous && e instanceof DOMException && e.name === 'NotFoundError') return null;
    return { error: 'folder' };
  }
}
