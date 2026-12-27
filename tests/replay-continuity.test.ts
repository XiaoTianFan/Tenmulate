import { describe, expect, it } from 'vitest';
import type { Point, Shot } from '../collaboration/match/decode.mjs';
import { assisted, chartAnchor } from '../src/match-replay/continuity';
import { defaultEdit } from '../src/match-replay/cuts';
import { exportPlan } from '../src/match-replay/exportPlan';
import { reconstruct } from '../src/match-replay/timeline';
import type { ReviewCues, ReviewPoint } from '../src/match-replay/reviewCues';
import { sampleMatch } from './fixtures/replay';

const { data } = sampleMatch;
const p = data.points[0];
const [serve, reply, finish] = p.shots;
const row = (point: Point): ReviewPoint => ({
  pointId: point.pointId, cuts: [[point.startMs!, point.endMs!]],
  shots: point.shots.map((s, i) => ({
    shotId: s.shotId, phase: i === 0 ? 'serve' : i === 1 ? 'return' : 'rally',
    spin: 'unknown', spinBasis: 'unknown', sourceClock: true, linked: i > 0,
    secondBounceMs: null, response: null, support: [], launch: null,
  })),
});
const cues = (r: ReviewPoint): ReviewCues => ({
  schema: 'tenmulate-replay-cues/v1', sha256: sampleMatch.sha256, analysisId: data.analysisId,
  revision: data.revision, hands: { A: 'right', B: 'left' }, points: [r],
});
const selection = { first: 0, last: 0, viewer: 'A', width: 640, fps: 60, stacked: false,
  guide: true, audio: false } as const;
const missing: Shot = { ...reply, track: null };
const middle: Point = { ...p, coverage: 'partial', shots: [serve, missing, finish] };

describe('ball continuity on the recording clock', () => {
  it.each(['full','compact','highlights','editor'] as const)('uses the same supported reply in %s', cut => {
    const r = row(middle);
    const local = cues(r);
    if (cut === 'editor') {
      r.editor = [{ point: 1, fromMs: 0, toMs: 4800, inMs: 0, outMs: 4800 }];
      local.editor = { ...data.recording, clips: r.editor };
    }
    const copy = structuredClone({ middle, local });
    for (const viewer of ['A','B']) {
      const plan = exportPlan({ ...data, points: [middle] }, { ...selection, viewer, edit: { ...defaultEdit, cut } }, local);
      expect(plan.coverage).toMatchObject({ selected: 3, selectedRecovered: 1, tracks: 2, recovered: 1, projected: 0 });
      expect(plan.repairs).toContainEqual(expect.objectContaining({ shot: 2, kind: 'stance', recovered: true }));
      expect(plan.gaps).toEqual([]);
      const t = reconstruct(data,middle,viewer,null,{ row: r });
      expect(t.hits[1].samples).toBeNull();
      expect(t.paths[1]).toBe('stance');
      expect(reconstruct(data,middle,viewer,null,{ row: r, continuity:false }).paths[1]).toBe('timing');
      expect(t.viewAt(reply.tMs).i).toBe(1);
      expect(t.frameAt(1670,16/9,false)?.repair?.recovered).toBe(true);
      for (let j = 0; j < plan.count; j++) {
        const ms = plan.at(j).timeMs;
        if (ms >= serve.tMs && ms < finish.bounce!.tMs) {
          expect(t.viewAt(ms).ball).toBeTruthy();
          expect(t.frameAt(ms,16/9,false)?.ball).toBeTruthy();
        }
      }
      expect(reconstruct(data,middle,viewer,null,{ row: r, continuity: false }).viewAt(1640).ball).toBeNull();
    }
    expect({ middle, local }).toEqual(copy);
  });

  it('keeps measured knots and the next actual contact over an interior hole', () => {
    const original = reply.track!.samples;
    const sparse: Shot = { ...reply, track: { basis: 'measured', samples: [original[0], original[1], original[4]] } };
    const point = { ...p, shots: [serve,sparse,finish] };
    const view = reconstruct(data,point,'A');
    expect(view.viewAt(1712).evidence).toBe('sample');
    expect(view.viewAt(1950).repair?.kind).toBe('span');
    expect(view.viewAt(2440).evidence).toBe('sample');
    expect(view.viewAt(2440).repair).toBeUndefined();
    expect(view.viewAt(2910).ball).toEqual(reconstruct(data,p,'A').viewAt(2910).ball);
    expect(view.hits[1].samples).toHaveLength(3);
    const off = exportPlan({ ...data,points: [point] },{ ...selection,edit:{ ...defaultEdit,cut:'full',continuity:false } });
    expect(off.gaps).toContainEqual({point:1,shot:2,tMs:1470,fromMs:1712,toMs:2440});
    expect(off.repairs).toEqual([]);
  });

  it('reaches a known opposite contact without assuming an intervening volley bounce', () => {
    const short = { ...serve, track: { ...serve.track!, samples: serve.track!.samples.slice(0,3) }, bounce: null };
    const volley: Shot = { ...reply, form: 'volley' };
    const point = { ...p, shots:[short,volley,finish] };
    const a = assisted(point);
    expect(a.repairs[0]?.kind).toBe('reply');
    expect(a.point.shots[0].track?.samples.at(-1)).toEqual(reply.track!.samples[0]);
    expect(a.point.shots[0].track?.samples.every(x=>x[3]>.12)).toBe(true);
    expect(a.point.shots[0].bounce).toBeNull();
  });

  it('uses player support before a contradictory zone and mirrors a last-resort cell', () => {
    const r = row(middle);
    r.shots[1].regions = { contact: [[2.2,2.5],[-13,-12]] };
    const direct = assisted(middle,r);
    expect(direct.repairs[1]?.kind).toBe('stance');
    const absent: Point = { ...middle, shots: [{ ...serve, track:null, bounce:null, opponentM:null },
      { ...missing, feetM:null }, { ...finish, opponentM:null }] };
    const byZone = assisted(absent,r);
    expect(byZone.repairs[1]?.kind).toBe('zone');
    const at = byZone.point.shots[1].track!.samples[0];
    expect(at.slice(1,3)).toEqual([-2.35,12.5]);
    expect(chartAnchor([[2.2,2.5],[-13,-12]],-1)).toEqual([2.35,-12.5]);
    expect(chartAnchor([[1,3],[-13,-12]],-1)).toBeUndefined();
    r.shots[0].support = [{tMs:1400,kind:'support',playerId:'B',xyM:[1.5,11.7]}];
    expect(assisted(absent,r).repairs[1]?.kind).toBe('stance');
  });

  it('keeps a timed service fault in the reviewed half without turning a guess into a call', () => {
    const point: Point = { ...p, shots: [{ ...serve, result: 'fault', track: null, bounce: { tMs: 930, xyM: null } }] };
    const r = row(point);
    r.shots[0].side = 'deuce';
    r.shots[0].regions = { bounce: [[-1.5,.7],[5.8,7.1]] };
    expect(assisted(point,r).repairs).toHaveLength(0);
    r.shots[0].miss = 'long';
    const plan = assisted(point,r);
    const end = plan.point.shots[0].track!.samples.at(-1)!;
    expect(end.slice(0,2)).toEqual([930,-.75]);
    expect(end[2]).toBeGreaterThan(6.4);
    expect(plan.repairs[0]?.kind).toBe('zone');
    expect(plan.point.shots[0].bounce?.xyM).toBeNull();
    r.shots[0].miss = 'wide';
    r.shots[0].regions.bounce = [[3.8,4.6],[4.5,5.5]];
    expect(assisted(point,r).repairs).toHaveLength(0);
    r.shots[0].side = 'ad';
    expect(assisted(point,r).point.shots[0].track!.samples.at(-1)![1]).toBeGreaterThan(4.115);
  });

  it('fills several linked contacts with no outgoing fits, including net and post-impact playback', () => {
    const point: Point = { ...p, shots: p.shots.map((s,i) => i===2
      ? {...s,track:null,bounce:null,result:'net'} : {...s,track:null}) };
    const r = row(point);
    const plan = assisted(point,r);
    expect(plan.repairs.map(x=>x?.recovered)).toEqual([true,true,true]);
    expect(plan.repairs[2]?.kind).toBe('net');
    const t = reconstruct(data,point,'A',null,{ row:r });
    for(let ms=400; ms<4800; ms+=17) expect(t.frameAt(ms,16/9,true)?.ball).toBeTruthy();
    expect(t.frameAt(4600,16/9,false)?.postImpact).toBeTruthy();
    expect(t.hits.every(h=>h.samples===null)).toBe(true);
  });

  it('leaves unsupported intervals visible in the plan and never joins across breaks', () => {
    const empty: Point = { ...middle,shots: middle.shots.map(s=>({...s,feetM:null,opponentM:null,track:null,bounce:null})) };
    expect(assisted(empty,row(empty)).repairs).toHaveLength(0);
    const r = row(middle);
    r.cuts = [[0,1300],[1450,4800]];
    r.shots[1].linked = false;
    expect(assisted(middle,r).repairs[0]).toBeUndefined();
    expect(reconstruct(data,middle,'A',null,{row:r}).viewAt(1195).ball).toBeNull();
    const stopped = row(middle);
    stopped.shots[0].secondBounceMs=1230;
    expect(assisted(middle,stopped).repairs[0]).toBeUndefined();
    for (const blocker of [ { ...missing,stroke:'serve' as const, attempt:2 as const },
      { ...missing,playerId:serve.playerId }, { ...missing,tMs:4550 } ]) {
      const point = { ...middle,shots:[serve,blocker] };
      expect(assisted(point,row(point)).repairs[0]).toBeUndefined();
    }
    expect(assisted({ ...middle,nearId:null },row(middle)).repairs).toHaveLength(0);
    const noLink = { ...middle,shots:[serve,{ ...reply,tMs:4050,track:null,bounce:null }] };
    const plan = exportPlan({ ...data,points:[noLink] },{ ...selection,edit:{...defaultEdit,cut:'full'} },cues(row(noLink)));
    expect(plan.gaps).toEqual([{point:1,shot:1,tMs:400,fromMs:930,toMs:4050}]);
  });
});
