import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { defaultEye } from '../src/match-replay/camera';
import { validEye } from '../src/match-replay/agentPlan';
import { previewSeconds } from '../src/match-replay/videoLink';
import { readMatch } from '../src/match-replay/readMatch';
import { parisDemo } from '../src/match-replay/sample';
import { reconstruct } from '../src/match-replay/timeline';
import { afterImpact } from '../src/match-replay/afterImpact';
import { homeOrbit } from '../src/match-replay/orbit';
import { sampleMatch } from './fixtures/replay';
import { headMotion } from '../src/match-replay/movement';
import type { ReviewPoint } from '../src/match-replay/reviewCues';

it('opens original analysis or local replay with exact cues, never a bundle on the transfer path', async () => {
  const { data, sha256 } = sampleMatch;
  const analysis = readFileSync('collaboration/match/example.json', 'utf8');
  const cues = JSON.stringify({ schema: 'tenmulate-replay-cues/v1', sha256, analysisId: data.analysisId,
    revision: data.revision, hands: { A: 'left', B: 'right' }, points: data.points.map(p => ({
      pointId: p.pointId, cuts: p.startMs === null ? [] : [[p.startMs, p.endMs]],
      shots: p.shots.map((s, i) => ({ shotId: s.shotId, phase: s.stroke === 'serve' ? 'serve' : 'unknown', spin: 'unknown', spinBasis: 'unknown',
        sourceClock: true, linked: i > 0, secondBounceMs: null, response: null, support: [], launch: null })),
    })) });
  const cuesSha256 = createHash('sha256').update(cues).digest('hex');
  const local = (content: string) => readMatch({ file: new File([content], 'match.json'), source: { kind: 'local' } });
  const packet = { schema: 'tenmulate-local-replay/v1', analysis, cues, cuesSha256 };
  expect(await local(analysis)).toEqual({ match: sampleMatch });
  expect(await local(JSON.stringify(packet))).toMatchObject({ match: sampleMatch, cues: { digest: cuesSha256 } });
  for (const change of [{ analysis: analysis + ' ' }, { cues: cues + ' ' }, { private: {} }]) {
    expect(await local(JSON.stringify({ ...packet, ...change }))).toHaveProperty('error');
  }
  const raw = JSON.stringify(packet);
  expect(await readMatch({ file: new File([raw], 'replay.json'),
    source: { kind: 'ratings', digest: createHash('sha256').update(raw).digest('hex') } })).toHaveProperty('error');
});

it('maps half-open approved clips and leaves source gaps empty, including a fractional frame clock', () => {
  const clips = [{ point: 3, fromMs: 9800, toMs: 10000, inMs: 1001, outMs: 1201, inFrame: 30, outFrame: 36 }];
  const grid = { fps: [30000, 1001] as [number,number], frames: 60 };
  expect(previewSeconds(9800, false)).toBe(9.8);
  expect(previewSeconds(9800, true, clips)).toBe(1.001);
  expect(previewSeconds(9799, true, clips, grid)).toBeNull();
  expect(previewSeconds(9800, true, clips, grid)).toBeCloseTo(30.5 * 1001 / 30000);
  expect(previewSeconds(9999, true, clips, grid)).toBeCloseTo(35.5 * 1001 / 30000);
  expect(previewSeconds(10000, true, clips, grid)).toBeNull();
});

it('preserves the final impact and continues net, in/out and rebound samples without adding evidence', () => {
  for (const [bundle, index] of [[parisDemo, 2], [parisDemo, 3], [parisDemo, 1], [parisDemo, 8],
    [sampleMatch, 0], [sampleMatch, 2]] as const) {
    const { data } = bundle, point = data.points[index];
    const end = point.endMs!, at = point.shots.at(-1)!.track!.samples.at(-1)![0];
    for (const viewer of data.players) {
      const timeline = reconstruct(data, point, viewer);
      const frame = (ms: number) => timeline.frameAt(ms, 16/9, false)!;
      expect(frame(at).postImpact).toBe(false);
      expect(timeline.viewAt(at+1).ball).toBeNull();
      for (const t of [at+1, (at+end)/2, end-1]) {
        expect(frame(t).postImpact).toBe(true);
        expect(frame(t).ball).toEqual(timeline.frameAt(t, 16/9, true, homeOrbit)!.ball);
        expect(frame(t).ball!.y).toBeGreaterThanOrEqual(.0335);
      }
      expect(frame(end-1).ball).not.toEqual(frame(at).ball);
      expect(frame(end+1).ball).toBeNull();
    }
  }
  const high = parisDemo.data.points[5];
  expect(reconstruct(parisDemo.data, high, 'A').frameAt(high.endMs! - 1, 16/9, false)!.ball).toBeNull();
  const net = afterImpact({ basis: 'measured', samples: [[100,0,1,-3],[200,.2,.81,0]], bounce: null }, 'net','hard',1800)!;
  expect(net(420)!.z).toBeLessThan(0);
  expect(net(420)!.y).toBeLessThan(.81);
  expect(net(1800)!.y).toBeCloseTo(.0335, 2);
});

it('keeps neutral presets exact, supports faster turns and separates split from travel', () => {
  const { data } = parisDemo, point = data.points[1], t = point.shots.at(-1)!.tMs;
  const pose = (params: Partial<typeof defaultEye>) => reconstruct(data, point, 'A', null,
    { camera: { ...defaultEye, ...params } }).frameAt(t-80, 16/9, false)!.camera;
  const base = pose({});
  expect(defaultEye).toMatchObject({ splitStep: .25, footwork: .25 });
  expect(pose({ ballFocus: 1, opponentFocus: 1, targetFocus: 1, splitStep: .25, footwork: .25 })).toEqual(base);
  expect(reconstruct(data, point, 'A').frameAt(t-80, 16/9, false)!.camera).toEqual(base);
  expect(pose({ splitStep: 0, footwork: 0 })).not.toEqual(base);
  for (const k of [0, .2, 2]) expect(pose({ ballFocus: k, opponentFocus: k, targetFocus: k })).toEqual(base);
  for (const p of [{ tracking: 1.25 }, { ballFocus: 2 }, { opponentFocus: 2 }, { targetFocus: 0 }]) {
    expect(validEye({ ...defaultEye, ...p })).toBe(true);
    expect(pose(p).yaw).not.toBeCloseTo(base.yaw, 5);
  }
  for (const p of [{ tracking: 1.3 }, { ballFocus: 2.1 }, { splitStep: -1 }, { footwork: NaN }])
    expect(validEye({ ...defaultEye, ...p })).toBe(false);
  const hits = reconstruct(data, point, 'A').hits;
  const row = { shots: hits.map((_, i) => ({ support: i ? [] : [{ playerId:'A', kind:'split', tMs: hits[0].tMs+190 }] })) } as ReviewPoint;
  const a = hits[0].tMs;
  const split = headMotion(hits,'A',row,() => true,1,0);
  expect(split(a+96,0).y).toBeGreaterThan(.03);
  expect(split(a+219,0).y).toBeLessThan(-.03);
  const walk = headMotion(hits,'A',undefined,() => true,0,1);
  expect(walk(a,0)).toEqual({ x:0,y:0,z:0,pitch:0,yaw:0 });
  expect(walk(a+410,0)).not.toEqual(walk(a,0));
  expect(headMotion(hits,'A',undefined,() => false,0,1)(a+410,0)).toEqual(walk(a,0));
  const still = hits.map(hit => ({ ...hit, viewer: hits[0].viewer }));
  expect(headMotion(still,'A',undefined,() => true,0,1)(a+410,0)).toEqual(walk(a,0));
});
