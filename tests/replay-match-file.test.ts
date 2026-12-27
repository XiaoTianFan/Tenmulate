import { describe, expect, it, vi } from 'vitest';
import { sampleMatch } from './fixtures/replay';
import { setLocale } from '../src/i18n/locale';
import { stackLabel } from '../src/match-replay/labels';
import { matchDrop } from '../src/match-replay/ImportDialog';
import { readMatch } from '../src/match-replay/readMatch';
import { checksum, matchSchema } from '../src/match-replay/matchFile';
import { createReplayAgent } from '../src/match-replay/replayAgent';
import type { ReviewCues } from '../src/match-replay/reviewCues';

vi.mock('../src/match-replay/import', async () => ({
  importMatch: (await import('../src/match-replay/readMatch')).readMatch,
}));

const bytes = (text: string) => new TextEncoder().encode(text).buffer;
const hash = (text: string) => checksum(bytes(text));
const read = (object: unknown) => readMatch({ source:{kind:'local'}, bytes:bytes(JSON.stringify(object)) });

async function packet() {
  const { data } = sampleMatch;
  const analysis = JSON.stringify(data);
  const sha256 = await hash(analysis);
  const context: ReviewCues = {
    schema:'tenmulate-replay-cues/v1', analysisId:data.analysisId, revision:data.revision, sha256,
    hands:{A:'left',B:'right'}, points:data.points.map(p=>({
      pointId:p.pointId, cuts:p.startMs===null ? [] : [[p.startMs,p.endMs!]],
      shots:p.shots.map((s,i)=>({
        shotId:s.shotId, phase:s.stroke==='serve' ? 'serve' : 'rally', spin:'unknown',spinBasis:'unknown',
        sourceClock:true,linked:i>0,secondBounceMs:null,response:null,support:[],launch:null,
      })),
    })),
  };
  const cues = JSON.stringify(context), cuesSha256 = await hash(cues);
  const coaching = JSON.stringify({schema:'courtside-match/v1',sha256,cuesSha256,revision:8,date:'2026-12-20',scope:'sample',
    points:data.points.map(p=>({pointId:p.pointId,shots:p.shots.map(s=>({shotId:s.shotId,
      ...s.result==='out' ? {result:'error',miss:'long'} : {result:s.result},
      regions:{contact:[[-.3,.2],[-12.6,-12.2]]},
    }))}))});
  return {schema:matchSchema,analysis,cues,cuesSha256,coaching,coachingSha256:await hash(coaching)};
}

describe('the single match handoff', () => {
  it('uses whole-file identity locally and keeps the service contract independent', async () => {
    const body = await packet();
    const parsed = await read(body);
    if ('error' in parsed) throw new Error(parsed.error);
    expect(parsed.fileDigest).toBe(await hash(JSON.stringify(body)));
    expect(parsed.match.sha256).toBe(await hash(body.analysis));
    expect(parsed.match.data).toEqual(sampleMatch.data);
    expect(parsed.cues?.coachingRevision).toBe(8);
    expect(parsed.cues?.matchDigest).toBe(parsed.fileDigest);
    expect(parsed.cues?.data.points[0].shots[2].miss).toBe('long');
    expect(parsed.cues?.data.points[0].shots[0].regions?.contact).toBeTruthy();
    expect(parsed).not.toHaveProperty('coaching');
    expect(await readMatch({source:{kind:'editor'},bytes:bytes(JSON.stringify(body))})).toHaveProperty('error');
    const { analysis,cues,cuesSha256 }=body;
    expect(await read({schema:'tenmulate-local-replay/v1',analysis,cues,cuesSha256})).toHaveProperty('match');
    expect(await read(JSON.parse(analysis))).toHaveProperty('match');
  });

  it('keeps an unlocated split step in coaching without adding a player position', async () => {
    const body = await packet();
    const chart = JSON.parse(body.coaching);
    const shot = chart.points[0].shots[0];
    shot.contactErrorSeconds = .02;
    shot.steps = [{playerId:'B',tMs:550,kind:'split',status:'unmapped',timing:[.15,.05]}];
    shot.preparation = {state:'travelling', direction:'left'};
    const check = async () => {
      const coaching = JSON.stringify(chart);
      return read({...body,coaching,coachingSha256:await hash(coaching)});
    };
    const result = await check();
    if ('error' in result) throw new Error(result.error);
    expect(result.cues?.data.points[0].shots[0].support).toEqual([]);
    shot.steps[0].timing[0] = .33;
    expect(await check()).toEqual({error:'package'});
    shot.steps[0].timing = [.15,.16];
    expect(await check()).toEqual({error:'package'});
  });

  it('rejects changed digests, validly hashed mismatches, out-of-order IDs and hidden fields', async () => {
    const body = await packet();
    for (const changed of [{cues:body.cues+' '},{analysis:body.analysis+' '},{coaching:body.coaching+' '},{secret:1}])
      expect(await read({...body,...changed})).toEqual({error:'package'});
    for (const change of [
      {steps:[{tMs:570, playerId:'B', kind:'split', status:'mapped', shift:[.1,.2]}]},
      {responseTime:[.2,.1]}, {preparation:{state:'waiting', note:'secret'}},
      {shotId:'wrong'}, {result:'fault'}, {note:'private'}, {regions:{feet:[[3,-1],[-12,-10]]}},
    ]) {
      const detail = JSON.parse(body.coaching);
      Object.assign(detail.points[0].shots[0],change);
      const coaching = JSON.stringify(detail);
      expect(await read({...body,coaching,coachingSha256:await hash(coaching)})).toEqual({error:'package'});
    }
  });

  it('explains wrong-file classes, supports both drop orders and rejects ambiguous pairs', async () => {
    expect(await read({schema:'courtside-project/v1'})).toEqual({error:'project'});
    expect(await read({schema:'tenmulate-replay-cues/v1'})).toEqual({error:'sidecar'});
    expect(await read({metrics:[]})).toEqual({error:'report'});
    expect(await read({schema:'tenmulate-match/v8'})).toEqual({error:'version'});
    const file = new File(['{}'],'match.JSON'), movie = new File(['video'],'approved.MP4');
    expect(matchDrop([movie,file])).toEqual({file,movie});
    expect(matchDrop([file,movie])).toEqual({file,movie});
    expect(matchDrop([movie])).toEqual({movie});
    expect(matchDrop([file])).toEqual({file});
    expect(matchDrop([file,file])).toEqual({invalid:true});
    expect(matchDrop([movie,movie,file])).toEqual({invalid:true});
  });

  it('lets an authorized client load a File without a picker, inspect and transfer the exact session', async () => {
    const open = vi.fn(), {api}=createReplayAgent(null,vi.fn(),open);
    const body = await packet();
    const text = JSON.stringify(body);
    const match = new File([text],'match.json');
    expect(api.describe()).toMatchObject({schema:matchSchema,guide:'/llms.txt'});
    await expect(api.load({match,sha256:await hash(body.analysis)})).rejects.toThrow(/mismatch/);
    const receipt=await api.load({match});
    expect(receipt).toMatchObject({matchSha256:await hash(text),sha256:await hash(body.analysis),
      pointCount:4,contactCount:7,coachingRevision:8,editorSha256:null,source:'agent'});
    const options=api.defaults(receipt,'B');
    expect(api.inspect(receipt,options).contactIndex).toHaveLength(7);
    expect(api.configure(receipt,options).options.viewer).toBe('B');
    expect(await api.open(receipt)).toMatchObject({opened:true,rendered:false});
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0].data).toEqual(sampleMatch.data);
    expect(()=>api.defaults(receipt,'A')).toThrow();
  });

  it('keeps the same Chinese word order and actual camera names in either orientation', () => {
    setLocale('zh-CN');
    try {
      expect(stackLabel(false,false,false)).toBe('原片在上，第一视角在下');
      expect(stackLabel(false,false,false,true)).toBe('第一视角在上，原片在下');
      expect(stackLabel(true,true,false,true)).toBe('三维球场在上，精剪视频在下');
    } finally { setLocale('en'); }
  });
});
