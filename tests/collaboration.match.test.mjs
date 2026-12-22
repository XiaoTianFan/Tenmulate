import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { maxBytes } from '../collaboration/match/decode.mjs';
import { cameraRotationRadians } from '../src/domain/camera';
import { attachmentDecision, pointView, readPackage, simulationAnchor } from '../collaboration/match/check.mjs';

const bytes = readFileSync(new URL('../collaboration/match/example.json', import.meta.url));
const original = readPackage(bytes);
const { data, sha256 } = original;
const [first, gap, changed, partial] = data.points;
const target = { matchRef: data.matchRef, recording: data.recording };
const current = { matchRef: data.matchRef, analysisId: data.analysisId, revision: data.revision, sha256 };
const encode = data => Buffer.from(JSON.stringify(data));
function edit(change) {
  const copy = structuredClone(data);
  change(copy, copy.points[0], copy.points[0].shots[0]);
  return readPackage(encode(copy));
}

describe('portable singles match draft', () => {
  it('compares the original bytes after an opaque storage round trip', () => {
    const source = Buffer.from('synthetic recording identity\n');
    expect(data.recording.sha256).toBe(createHash('sha256').update(source).digest('hex'));
    expect(data.recording.size).toBe(source.length);
    expect(attachmentDecision(original, target)).toBe('create');
    const downloaded = readPackage(Buffer.from(bytes));
    expect(attachmentDecision(downloaded, target, current)).toBe('unchanged');
    expect(downloaded.sha256).toBe(sha256);
    for (const player of data.players) {
      const timeline = bundle => bundle.points.map(p => [p.pointId, pointView(bundle, p, player)]);
      expect(timeline(downloaded.data)).toEqual(timeline(data));
    }
    expect(() => attachmentDecision(readPackage(encode(data)), target, current)).toThrow(/conflict/);
  });

  it('binds a selected match and a verified source, with immutable revisions', () => {
    const other = { ...target, matchRef: 'other' };
    const unbound = edit(d => { d.matchRef = null; });
    expect(attachmentDecision(unbound, other)).toBe('create');
    expect(() => attachmentDecision(original, other)).toThrow(/Match/);
    expect(() => attachmentDecision(original, { ...target, recording: { ...target.recording, size: 1 } })).toThrow(/Recording/);
    expect(() => attachmentDecision(original, { ...target, recording: { ...target.recording, sha256: 'a'.repeat(64) } })).toThrow(/Recording/);
    const revised = edit(d => { d.revision = 2; d.previousSha256 = sha256; });
    expect(attachmentDecision(revised, target, current)).toBe('append');
    expect(() => attachmentDecision(revised, target)).toThrow(/Missing/);
    expect(() => attachmentDecision(revised, target, { ...current, sha256: '1'.repeat(64) })).toThrow(/conflict/);
    expect(() => attachmentDecision(original, target, { ...current, revision: 2, sha256: revised.sha256 })).toThrow(/conflict/);
  });

  it('keeps the selected player on the camera end after changing ends and preserves gaps', () => {
    const near = pointView(data, first, 'A')[0], far = pointView(data, changed, 'A')[0];
    expect(near.viewer).toEqual([-0.6, 0, -12]);
    expect(far.viewer).toEqual(near.viewer);
    expect(near.samples[0]).toEqual([400, -0.799, 2.778, -11.993]);
    expect(far.samples[0]).toEqual([10000, -0.803, 2.752, -11.999]);
    expect(pointView(data, changed, 'B')[0].samples[0]).toEqual([10000, 0.803, 2.752, 11.999]);
    expect(near.basis).toBe('estimated');
    expect(pointView(data, gap, 'A')).toBeNull();
    expect(pointView(data, partial, 'A')[0].samples).toBeNull();
    expect(pointView(data, { ...first, nearId: null }, 'A')).toBeNull();
    expect(() => pointView(data, first, 'unlisted')).toThrow(/viewpoint/);
    const camera = new PerspectiveCamera(55, 1.5, 0.01, 100);
    camera.position.set(0, 1.6, -14);
    const { pitch, yaw } = cameraRotationRadians({ pitch: 0, yaw: 0 });
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
    for (const hit of [near, far]) {
      expect(new Vector3(...hit.samples[0].slice(1)).project(camera).x).toBeGreaterThan(0);
    }
  });

  it('only branches a simulation from the selected player and leaves evidence and outcomes intact', () => {
    const anchor = simulationAnchor(original, 'A', 'P003', 'P003-1');
    expect(anchor).toMatchObject({ kind: 'simulation', sha256, tMs: 10000, viewerId: 'A' });
    anchor.contact[0] = 99;
    expect(original).toEqual(readPackage(bytes));
    for (const [who, point, shot] of [['A', 'P002', 'P002-1'], ['A', 'P004', 'P004-1'], ['B', 'P003', 'P003-1']]) {
      expect(() => simulationAnchor(original, who, point, shot)).toThrow(/evidence/);
    }
  });

  it('accepts a let, retried first serve and double fault without changing player', () => {
    const makeSequence = (d, p, hit) => {
      const serve = (tMs, result, attempt) => ({
        ...hit, shotId: 'serve-' + tMs, tMs, result, attempt, bounce: null, track: null,
      });
      p.shots = [serve(500, 'let', 1), serve(1700, 'fault', 1), serve(3200, 'fault', 2)];
    };
    expect(edit(makeSequence).data.points[0].winnerId).toBe('B');
    expect(() => edit((d, p, hit) => { makeSequence(d, p, hit); p.shots[1].attempt = 2; })).toThrow(/attempt/);
  });

  it('rejects ambiguous bytes before consumers can interpret them differently', () => {
    const duplicate = bytes.toString().replace('"revision": 1', '"revision": 2, "revisi\\u006fn": 1');
    expect(() => readPackage(Buffer.from(duplicate))).toThrow(/Duplicate/);
    expect(() => readPackage(Buffer.from([0xff, 0x7b]))).toThrow(/UTF-8/);
    const nested = bytes.toString().replace('"size":', '"si\\u007ae": 1, "size":');
    expect(() => readPackage(Buffer.from(nested))).toThrow(/Duplicate/);
    expect(() => readPackage(Buffer.from('['.repeat(14) + ']'.repeat(14)))).toThrow(/nesting/);
    expect(() => readPackage(Buffer.from(JSON.stringify(Array(2049).fill(0))))).toThrow(/container/);
  });

  it('keeps the original bytes at 32 MiB and refuses one additional byte', () => {
    expect(maxBytes).toBe(32 * 1024 * 1024);
    const padded = Buffer.alloc(maxBytes, 32);
    bytes.copy(padded);
    const result = readPackage(padded);
    expect(result.data).toEqual(data);
    expect(result.sha256).toEqual(createHash('sha256').update(padded).digest('hex'));
    expect(() => readPackage(new Uint8Array(maxBytes + 1))).toThrow(/32 MiB/);
  });

  it.each([
    ['unknown schema', d => { d.schema = 'unsupported'; }],
    ['hidden field', d => { d.recording.url = 'untrusted'; }],
    ['missing predecessor', d => { d.revision++; }],
    ['duplicate points', (d, p) => { p.pointId = changed.pointId; }],
    ['foreign actor', (d, p, s) => { s.playerId = 'X'; }],
    ['duplicate shots', (d, p, s) => { s.shotId = changed.shots[0].shotId; }],
    ['inverted time', (d, p, s) => { s.tMs = 2600; }],
    ['exclusive end', (d, p) => { p.endMs = p.shots.at(-1).tMs; }],
    ['late bounce', (d, p, s) => { s.bounce.tMs = p.shots[1].tMs; }],
    ['track overlap', (d, p, s) => { s.track.samples[1][0] = s.tMs; }],
    ['conflicting floor', (d, p, s) => { s.bounce.xyM[0] += 1; }],
    ['missing interval', (d, p) => { p.startMs = null; }],
    ['unknown server on complete point', (d, p) => { p.serverId = null; }],
    ['rally turn', (d, p) => { p.shots[1].playerId = p.serverId; }],
    ['winner mismatch', (d, p) => { p.winnerId = 'A'; }],
    ['incomplete gap', d => { d.points[1].startMs = 5000; }],
  ])('rejects %s', (_, change) => expect(() => edit(change)).toThrow());
});
