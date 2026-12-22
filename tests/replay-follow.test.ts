import { expect, it, vi } from 'vitest';
import type { MatchPackage } from '../collaboration/match/decode.mjs';
import { appendPoints, readRevision, type PointFolder } from '../src/match-replay/follow';
import { readMatch } from '../src/match-replay/readMatch';
import { sampleMatch } from '../src/match-replay/sample';

vi.mock('../src/match-replay/import', () => ({
  importMatch: (request: Parameters<typeof readMatch>[0]) => readMatch(request),
}));

const data = sampleMatch.data;
const one = { ...data, points: data.points.slice(0, 1) };
const file = (item: unknown) => new File([JSON.stringify(item)], 'points.json');
const local = (value: unknown): PointFolder => ({
  getFileHandle: async () => ({ getFile: async () => file(value) }) as FileSystemFileHandle,
});
const signal = new AbortController().signal;
const first = async () => {
  const result = await readRevision(local(one), undefined, signal);
  if (!result || 'error' in result) throw Error('Expected a valid excerpt');
  return result.match;
};
const next = (previous: MatchPackage) => ({ ...data, revision: 2, previousSha256: previous.sha256 });

it('appends a verified cumulative revision without replacing earlier point objects', async () => {
  const previous = await first();
  const bundle = next(previous);
  const folder = local(bundle);
  const open = vi.spyOn(folder, 'getFileHandle');
  const result = await readRevision(folder, previous, signal);
  expect(open).toHaveBeenCalledExactlyOnceWith('r0000000002.json');
  if (!result || 'error' in result) throw Error('Expected new points');
  expect(result.match.data.points[0]).toBe(previous.data.points[0]);
  expect(result.match.data.points[1].coverage).toBe('gap');
  expect(result.match.data).toEqual(bundle);
  expect(result.match.sha256).not.toBe(previous.sha256);
  expect(await readRevision(folder, undefined, signal)).toEqual({ error: 'continuity' });
});

it('blocks edits, substitutions, skipped revisions, duplicate batches and aborts', async () => {
  const previous = await first();
  const bundle = next(previous);
  const changed = structuredClone(bundle);
  const row = changed.points[0].shots[1];
  const updated = { ...row, confidence: row.confidence === 'low' ? 'high' : 'low' } as const;
  const point = { ...changed.points[0], shots: changed.points[0].shots.map(s => s === row ? updated : s) };
  for (const patch of [
    { recording: { ...data.recording, size: 100 } }, { analysisId: 'elsewhere' }, { matchRef: 'changed' },
    { revision: 3 }, { previousSha256: 'f'.repeat(64) }, { surface: 'grass' },
    { players: ['B', 'A'] }, { points: one.points }, { points: [point, ...data.points.slice(1)] },
    { points: [{ ...point, pointId: 'other' }, ...data.points.slice(1)] },
  ] as const) {
    const result = await appendPoints(previous, { data: { ...bundle, ...patch }, sha256: '1'.repeat(64) }, signal);
    expect(result).toEqual({ error: 'continuity' });
  }
  expect(await appendPoints(previous, { data: bundle, sha256: '2'.repeat(64) }, AbortSignal.abort()))
    .toEqual({ error: 'continuity' });
  expect(await readRevision(local(bundle), previous, AbortSignal.abort())).toBeNull();
});

it('waits for a missing successor and stops for invalid data or lost access', async () => {
  const previous = await first();
  const unavailable = (name: string) => ({
    getFileHandle: async () => { throw new DOMException('local test', name); },
  });
  expect(await readRevision(unavailable('NotFoundError'), undefined, signal)).toEqual({ error: 'folder' });
  expect(await readRevision(unavailable('NotFoundError'), previous, signal)).toBeNull();
  expect(await readRevision(unavailable('NotAllowedError'), previous, signal)).toEqual({ error: 'folder' });
  expect(await readRevision(local({}), previous, signal)).toHaveProperty('error');
});
