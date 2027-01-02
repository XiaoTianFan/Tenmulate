import { clipId, clipIndex, clipLabel, clipLimit, readClips } from '../src/match-replay/library/clips';
import { addZone, readZones, removeZone, zoneAt, zoneKey } from '../src/match-replay/library/zones';
import { routeKey } from '../src/match-replay/library/routes';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { primeStudy, readStudy, studyOrigin } from '../src/match-replay/library/studyFetch';
import { loadCatalog, makeReader } from '../src/match-replay/library/catalog';
import { clipClock, shotBasis, landingDifference, videoCoverage } from '../src/match-replay/library/measure';
import { validVideo, validateGames, validateIndex, type Game, type Chart, type Catalog, type Match } from '../src/match-replay/library/catalog';
import { shotCount, videoUrl, gameNumber, gameLabel, opportunity, points, setsAt, sideScore, strokes } from '../src/match-replay/library/chart';
import { available, gameMap, gameQuery } from '../src/match-replay/library/gameMap';
import { finishLabel, resultLabel, corners } from '../src/match-replay/library/labels';
import { compare, decisionAt, decisionZones, narrowChoices, practiceScore, refinements, situation, toggleChoice, withChoice } from '../src/match-replay/library/choices';
import { pointList, summarize } from '../src/match-replay/library/tactics';
import { browseTarget, pointId, groups, search, filterMatches, queueStep, patterns, sequenceKey, sequenceFilter } from '../src/match-replay/library/search';
import { model, sequence, suggestedCourt } from '../src/match-replay/library/flight';
import { rivalryIndex, rivalryQuery } from '../src/match-replay/library/rivalries';
import { studyFile } from '../src/match-replay/library/studyFile';

import { defaultEye } from '../src/match-replay/camera';
import { homeOrbit } from '../src/match-replay/orbit';

const sample: Match = {
  key:'20000101-M-Example-F-A_B-C_D', a:0,b:1, event:'Example', surface:'Clay', round:'F', winner:1, by:'Fixture', result:'RET',
  part:0, games:2, ready:5, points:6, shots:16, speeds:1, cues:2,
  video:{ id:'aaaaaaaaaaa', title:'Fixture', channel:'Fixture', sourceType:'condensed', seconds:18 },
};
const games: Game[] = [
  [1,1,0,0,1,[
    [0,0,'0-0',1,'4*',170,[0,222,'anchor']],
    [0,0,'15-0',2,'6b28f1*',0,[222,650,'score'],'4w'],
    [0,1,'30-0',1,'5f29s3b1v2n#'],
    [0,0,'30-15',1,'4+b1v3*'],
    [0,0,'40-15',0,''],
  ]],
  [2,0,0,0,0,[[1,0,'30-40',2,'6b39b3f1*',0,null,'6n']]],
];
const chart: Chart = { i:0, m:sample, games };
const catalog: Catalog = {
  schema:'court-study/1', edition:'a100000000',date:'2000-01-01',totals:{matches:1},
  players:['A B','C D','E F'],matches:[sample],rivalries:[[0,1,0,1,1]],parts:1,sources:{license:'CC BY-NC-SA 4.0'},
};
const rows=Array.from(points(chart));
it('keeps radar on a first fault separate from the second serve and its speed range',()=>{
  const x=structuredClone(chart);
  x.m.speeds++;
  x.m.radarKph={2:142};
  x.m.radarDisplay={2:{firstFault:[206,121],finalAt:370}};
  x.games[0][5][1][5]=142;
  const index={...catalog,matches:[x.m]};
  validateIndex(index);
  validateGames(x.m,x.games);
  const result=studyFile(index,x).points[1];
  expect(result.serveKph).toBe(142);
  expect(result.broadcastRadar).toEqual({
    firstFault:{kph:206,displaySeconds:1.21,url:'https://www.youtube.com/watch?v=aaaaaaaaaaa&t=1s'},
    finalAttempt:{kph:142,displaySeconds:3.7,url:'https://www.youtube.com/watch?v=aaaaaaaaaaa&t=3s'},
  });
  const paired={speedFrom:'paired',coverage:'all'};
  expect(filterMatches(catalog,paired)).toEqual([]);
  expect(filterMatches(index,paired)).toEqual([0]);
  expect(search(index,[x],paired).map(f=>f.p.n)).toEqual([2]);
  expect(search(index,[x],{...paired,minSpeed:'170'})).toEqual([]);
  expect(search(index,[x],{...paired,maxSpeed:'142'})).toHaveLength(1);
  const onlyFault={...x.m,radarDisplay:{2:{firstFault:[206,121] as [number,number]}}};
  expect(search({...index,matches:[onlyFault]},[{...x,m:onlyFault}],paired)).toEqual([]);
  for(const row of [{firstFault:[206,380],finalAt:370},{finalAt:1800},{firstFault:[0,30]},{}])
    expect(()=>validateIndex({...index,matches:[{...x.m,radarDisplay:{2:row} as Match['radarDisplay']}]})).toThrow();
  expect(()=>validateGames({...x.m,radarDisplay:{1:{firstFault:[206,121]}}},x.games)).toThrow();
});
it('accepts only the reviewed live reports for the two 2008 selections',()=>{
  const url='https://news.bbc.co.uk/sport2/hi/tennis/7387664.stm';
  const record=(citation:string)=>validateIndex({...catalog,matches:[{...sample,citation}]});
  expect(record(url).matches[0].citation).toBe(url);
  for (const fake of [url+'?extra',url.replace('7387664','1234567')]) expect(()=>record(fake)).toThrow();
});
it('retains all visible contacts in an edit without reporting real-time speeds',()=>{
  const x=structuredClone(chart);
  x.m.videoFps=[25,1];
  x.m.partial={2:[[1,60],[2,92],[3,135]]};
  x.m.retimed=[2];
  const c={...catalog,matches:[x.m]};
  validateIndex(c);
  validateGames(x.m,x.games);
  expect(studyFile(c,x).points[1].partialFootage).toMatchObject({editedClock:true});
  expect(search(c,[x],{cue:'frames'})).toEqual([]);
  expect(search(c,[x],{cue:'fragment'}).map(r=>r.p.n)).toEqual([2]);
  expect(videoCoverage(x).timedHits).toBe(0);
  x.m.retimed=[1];
  expect(()=>validateIndex(c)).toThrow();
  expect(()=>validateGames(x.m,x.games)).toThrow();
});
it('keeps individual source frames out of the full timing count',()=>{
  const x=structuredClone(chart);
  const key='20080101-M-Test-QF-A_B-C_D';
  x.m.chartSupplement=key;
  x.m.partial={2:[[1,60],[3,150]]};
  x.m.videoFps=[25,1];
  const index={...catalog,matches:[x.m]};
  validateIndex(index);
  validateGames(x.m,x.games);
  const result=studyFile(index,x);
  expect(result.sources.shotChart).toBe('https://www.tennisabstract.com/charting/'+key+'.html');
  expect(result.points[1].partialFootage?.observations).toEqual([{shot:1,frame:60},{shot:3,frame:150}]);
  expect(result.points[1].clip).toBeNull();
  expect(videoCoverage(x).timedHits).toBe(0);
  expect(filterMatches(index,{cue:'fragment'})).toEqual([0]);
  expect(filterMatches(catalog,{cue:'fragment'})).toEqual([]);
  expect(search(index,[x],{cue:'fragment'}).map(r=>r.p.n)).toEqual([2]);
  expect(search(index,[x],{cue:'frames'})).toEqual([]);
  expect(search(index,[x],{cue:'fragment',source:'broadcast'})).toEqual([]);
  for (const bad of [[[2,60],[1,80]],[[1,60],[2,60]],[[1,40]],[[3,170]],[[4,60]],[[1,60],[2,70],[3,80]]]) {
    x.m.partial[2]=bad as [number,number][];
    expect(()=>validateGames(x.m,x.games)).toThrow();
  }
  x.m.chartSupplement='https://example.org';
  expect(()=>validateIndex(index)).toThrow();
});
it('keeps an independently timed miss beyond the last tracked coordinate',()=>{
  const x=structuredClone(chart), r=x.games[0][5][1];
  const m=x.m;
  m.tracking='atp_australian_open_2021SM001';
  m.videoFps=[25,1];m.positions=1;m.frames=1;
  r[1]=1;r[4]='6b28f1#';r[6]=[224,648,'frames'];
  r[9]=[56,162,[60,99,136],[null,null,null],0];
  r[10]=[[1,-5,3,null,null,4,5],[1,4,2,null,null,null,null]];
  expect(()=>validateGames(m,x.games)).toThrow();
  m.trackingTail=[2];
  validateIndex({...catalog,matches:[m]});
  validateGames(m,x.games);
  const hits=studyFile(catalog,x).points[1].hits;
  expect(hits[2]).toMatchObject({basis:'timed',marks:null});
  expect(hits[0].basis).toBe('trackedLanding');
  r[4]='6b28f1*';
  expect(()=>validateGames(m,x.games)).toThrow();
});
it('separates video timing, stance and bounce evidence within one rally',()=>{
  const x=structuredClone(chart), r=x.games[0][5][1];
  x.m.videoFps=[25,1];
  r[9]=[60,148,[70,92,119],[82,null,null],0];
  r[13]=[[1,21,7,-10,9],[2,19,null,null,0],null];
  const p=Array.from(points(x))[1];
  expect([0,1,2].map(i=>shotBasis(p,i))).toEqual(['filmLanding','timed','timed']);
  r[10]=[[1,-2,3,null,null,4,5],[1,-4,2,null,null,null,null],[1,5,3,4,5,null,null]];
  expect(studyFile(catalog,x).points[1].hits.map(h=>h.basis))
    .toEqual(['trackedLanding','trackedContact','trackedContact']);
  expect(shotBasis(rows[0],0)).toBe('modelled');
});

it('counts server-first game totals once without inventing an opening point order',()=>{
  const m:Match={...sample,games:1,points:5,ready:2,shots:4,speeds:0,cues:0,unordered:3};
  const g:Game=[1,0,0,0,1,[
    [1,null,'unknown',0,''],[1,null,'unknown',0,''],[1,null,'unknown',0,''],
    [1,0,'15-30',1,'6b*'],[1,0,'15-40',2,'5f*'],
  ]];
  const x={m,i:0,games:validateGames(m,[g])};
  const f=studyFile(catalog,x);
  expect(f.unorderedOpenings).toEqual([{game:1,set:1,firstInGame:1,count:3,server:'C D',won:[2,1]}]);
  expect(f.coverage.scoreComplete).toBe(false);
  expect(f.points[0]).toMatchObject({winner:null,scoreBefore:[null,null],serveSide:null,sequence:null});
  expect(f.points[3].previousPoint).toBeNull();
  expect(f.points[4].previousPoint).toBe(4);
  expect(f.statistics[0].returning).toEqual({won:4,total:5});
  expect(f.statistics[1].onServe).toEqual({won:1,total:5});
  expect(search(catalog,[x],{}).map(({p})=>p.n)).toEqual([4,5]);
  expect(()=>validateGames({...m,unordered:2},[g])).toThrow();
  const recovered=structuredClone(g);
  recovered[5][0]=[1,0,'0-0',1,'6b*'];
  const updated={...m,unordered:2,ready:3,shots:6};
  const restored=studyFile(catalog,{m:updated,i:0,games:validateGames(updated,[recovered])});
  expect(restored.unorderedOpenings).toEqual([{game:1,set:1,firstInGame:2,count:2,server:'C D',won:[1,1]}]);
  expect(restored.statistics[0].returning).toEqual({won:4,total:5});
  expect(restored.points[0].winner).toEqual(restored.points[3].winner);
  recovered[5][0]=[1,1,'0-0',1,'6*'];
  expect(()=>validateGames({...updated,shots:5},[recovered])).toThrow();
  for (const index of [0,3,4]) {
    const copy=structuredClone(g);
    if(index===0)copy[5][0][4]='6*';
    if(index===3)copy[5][3][2]='30-30';
    if(index===4)copy[5][4][1]=null;
    expect(()=>validateGames(m,[copy])).toThrow();
  }
});
describe('indexed tour delivery',()=>{
  const signal=()=>new AbortController().signal;
  const respond=(matches:Record<number,Game[]>,edition=catalog.edition)=>
    Response.json({schema:catalog.schema,edition,matches});
  afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
  it('coalesces the initial catalog read and does not send cookies or the page URL',async()=>{
    const ask=vi.fn(async()=>Response.json(catalog));
    vi.stubGlobal('fetch',ask);
    primeStudy();
    const [a,b]=await Promise.all([loadCatalog(signal()),loadCatalog(signal())]);
    expect(a).toBe(b);
    expect(ask).toHaveBeenCalledExactlyOnceWith('/tour-data/study-v7.json',expect.objectContaining({
      referrerPolicy:'no-referrer', credentials:'omit',
    }));
  });
  it('bounds stalled bodies and cancels an outstanding transport on route changes',async()=>{
    vi.useFakeTimers();
    const ask=vi.fn(async()=>({ok:true,json:()=>new Promise(()=>{})}));
    vi.stubGlobal('fetch',ask);
    const task=expect(loadCatalog(signal())).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(10001);
    await task;
    expect(ask).toHaveBeenCalledTimes(2);
    const job=new AbortController();
    const other=expect(loadCatalog(job.signal)).rejects.toMatchObject({name:'AbortError'});
    job.abort();await other;
    expect(ask).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('cancels validation without caching an incomplete rivalry',async()=>{
    const matches=Array.from({length:6},(_,i)=>({...sample,part:i}));
    const ask=vi.fn(async()=>respond(Object.fromEntries(matches.map((_,i)=>[i,games]))));
    vi.stubGlobal('fetch',ask);
    const job=new AbortController();
    let time=100;
    vi.stubGlobal('performance',{now:()=>time+=14});
    const pause=vi.fn(async()=>job.abort());
    vi.stubGlobal('scheduler',{yield:pause});
    const read=makeReader({...catalog,parts:6,matches});
    await expect(read([0,1,2,3],job.signal)).rejects.toMatchObject({name:'AbortError'});
    expect(pause).toHaveBeenCalledTimes(1);
    expect(await read([0,1,2,3],signal())).toHaveLength(4);
    expect(ask).toHaveBeenCalledTimes(2);
  });
  it('falls back if a completed response fails asynchronous validation',async()=>{
    const ask=vi.fn(async(path:string)=>Response.json({ok:path.startsWith('/')}));
    const warm=vi.fn(async(path:string)=>path.startsWith('/')?Response.error():Response.json(true));
    vi.stubGlobal('fetch',warm);
    expect(await readStudy<boolean>('/warm.json',signal(),x=>x)).toBe(true);
    vi.stubGlobal('fetch',ask);
    const value=await readStudy<{ok:boolean}>('/test.json',signal(),async data=>{
      await Promise.resolve();
      if(!data.ok)throw Error('Incorrect edition');
      return data;
    });
    expect(value.ok).toBe(true);
    expect(ask).toHaveBeenCalledTimes(2);
  });
  it('opens one match without unrelated matches, then reuses validated rows',async()=>{
    const ask=vi.fn(async()=>respond({0:games}));
    vi.stubGlobal('fetch',ask);
    const read=makeReader(catalog);
    const [first,second]=[await read([0],signal()),await read([0],signal())];
    expect(first[0].games).toBe(second[0].games);
    expect(ask).toHaveBeenCalledExactlyOnceWith('/tour-data/v1-a100000000/one/0.json',expect.anything());
  });
  it('fetches a single rivalry across parts and restores requested order',async()=>{
    const matches=Array.from({length:6},(_,i)=>({...sample,part:i}));
    const ask=vi.fn(async()=>respond(Object.fromEntries(matches.map((_,i)=>[i,games]))));
    vi.stubGlobal('fetch',ask);
    const read=makeReader({...catalog,parts:6,matches});
    const rows=await read([5,3,1,0],signal());
    expect(rows.map(r=>r.i)).toEqual([5,3,1,0]);
    expect(await read([2],signal())).toHaveLength(1);
    expect(ask).toHaveBeenCalledExactlyOnceWith('/tour-data/v1-a100000000/pair/0-1.json',expect.anything());
  });
  it('uses only the needed player groups across rivals, sides and packed parts',async()=>{
    const matches=Array.from({length:11},(_,i)=>({...sample,part:i,a:i===2?1:i%2?0:2+i/2,b:i===2?2:i%2?1+(i%5):0}));
    const ask=vi.fn(async (path:string)=>{
      const group=path.includes('0-0.')?[0,1,3,4]:[9,10];
      return respond(Object.fromEntries(group.map(i=>[i,games])));
    });
    vi.stubGlobal('fetch',ask);
    const read=makeReader({...catalog,parts:11,playerChunk:4,matches});
    const picked=[10,0,3,9,1];
    expect((await read(picked,signal())).map(row=>row.i)).toEqual(picked);
    expect((await read([4],signal()))[0].i).toBe(4);
    expect(ask.mock.calls.map(a=>a[0]).sort()).toEqual([
      '/tour-data/v1-a100000000/player/0-0.json','/tour-data/v1-a100000000/player/0-2.json',
    ]);
  });
  it('rejects a cross-edition projection, then tries the original packed part',async()=>{
    const ask=vi.fn(async(path:string)=>respond({0:games},path.includes('/one/')?'acbcabcd55':catalog.edition));
    vi.stubGlobal('fetch',ask);
    expect((await makeReader(catalog)([0],signal()))[0].games).toEqual(games);
    expect(ask.mock.calls.map(a=>a[0])).toEqual([
      '/tour-data/v1-a100000000/one/0.json',studyOrigin+'/v1-a100000000/one/0.json','/tour-data/v1-a100000000/0.json',
    ]);
  });
  it('never calls a partial group a finished result or poisons a retry',async()=>{
    let off=true;
    const ask=vi.fn(async()=>off?respond({}):respond({0:games}));
    vi.stubGlobal('fetch',ask);
    const read=makeReader(catalog);
    await expect(read([0],signal())).rejects.toThrow();
    off=false;
    expect((await read([0],signal()))[0].games).toEqual(games);
  });
  it('can finish on the backup origin without waiting on a hanging first response',async()=>{
    vi.useFakeTimers();
    const ask=vi.fn((path:string)=>path.startsWith('/')?new Promise(()=>{}):Promise.resolve(Response.json(catalog)));
    vi.stubGlobal('fetch',ask);
    const pending=loadCatalog(signal());
    await vi.advanceTimersByTimeAsync(1801);
    await expect(pending).resolves.toEqual(catalog);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});

it('counts all stroke codes and distinguishes a terminal wing from the setup',()=>{
  for(const code of ['', '6*','5#','4w','6b29r+3v2*','0q+q2e?','4fbsrvzopuylmhijktq*']) {
    const p=structuredClone(rows[0]);
    p.row[4]=code;
    expect(shotCount(code)).toBe(strokes(p).length);
  }
  const changed=structuredClone(chart);
  changed.games[0][5][1][4]='6b29s2f+1*';
  changed.games[0][5][2][4]='5f28b!!3*';
  changed.games[0][5][3][4]='4+b1v3*';
  expect(search(catalog,[changed],{outcome:'fhWinner'}).map(r=>r.p.n)).toEqual([2,6]);
  expect(search(catalog,[changed],{outcome:'bhWinner'}).map(r=>r.p.n)).toEqual([3]);
});

it('keeps a saved stroke list across matches, without counting points twice',()=>{
  const other={...sample,key:'20020101-M-Example.F-A_B-C_D',part:1,excerpt:true};
  const c={...catalog,parts:2,matches:[sample,other]};
  const b={...chart,i:1,m:other};
  const last=clipId(pointId(rows[1]),2);
  const items=[clipId(other.key+'.2',1),last,clipId(pointId(rows[1]),1),last];
  const q={clips:items.join('~')};
  expect(filterMatches(c,q)).toEqual([0,1]);
  expect(filterMatches(c,{...q,coverage:'charts'})).toEqual([0]);
  expect(filterMatches(c,{clips:last})).toEqual([0]);
  expect(browseTarget(c,[0,1],q,'matches','')).toBeUndefined();
  const results=search(c,[chart,b],q);
  expect(results.map(r=>[r.p.chart.i,r.p.n,r.hits,r.leadIn])).toEqual([[0,2,[1,2],true],[1,2,[1],true]]);
  expect(queueStep(results,0,1,true,1)).toEqual({row:0,hit:2});
  expect(queueStep(results,0,1,false,1)).toEqual({row:1,hit:0});
  expect(search(c,[chart,b],{...q,phase:'3'}).map(r=>r.hits)).toEqual([[2]]);
  expect(search(c,[chart,b],{...q,server:'c-d'})).toEqual([]);
  expect(search(c,[chart,b],{...q,after:'won',afterPlayer:'a-b'}).map(r=>r.context?.previous.n)).toEqual([1,1]);
});
it('retires an incorrect score without reusing its ID or moving bookmarks',()=>{
  const m={...sample,retired:[2,3]};
  const c={...catalog,matches:[m]}, g={...chart,m};
  validateIndex(c);
  const active=sample.key+'.4', removed=sample.key+'.3';
  expect(pointId([...points(g)][1])).toBe(active);
  expect(studyFile(c,g).points[1].shareId).toBe(active);
  expect(clipLabel(clipId(active,1),[],m.retired).number).toBe(2);
  expect(clipLabel(clipId(removed,0),[],m.retired).number).toBe(0);
  expect(search(c,[g],{clips:clipId(removed,0)})).toEqual([]);
  expect(search(c,[g],{clips:clipId(active,1)}).map(r=>r.p.n)).toEqual([2]);
  for(const retired of [[0],[3,2],[2,2],[9]])expect(()=>validateIndex({...c,matches:[{...m,retired}]})).toThrow();
});
it('keeps the same identifiers after insertions and refuses invalid lists',()=>{
  const inserted=[1,3,4];
  const m={...sample,inserted};
  const c={...catalog,matches:[m]};
  const id=clipId(sample.key+'.1',1), restored=clipId(sample.key+'.i4',0);
  const q={clips:id+'~'+restored};
  expect(clipLabel(id,inserted)).toEqual({match:m.key,number:2,shot:2});
  expect(clipLabel(restored,inserted).number).toBe(4);
  expect(clipLabel(sample.key+'.2.1',inserted).number).toBe(5);
  expect(search(c,[{...chart,m}],q).map(r=>[r.p.n,r.hits])).toEqual([[2,[1]],[4,[0]]]);
  expect(readClips(id+'~'+id)).toEqual([id]);
  for(const bad of ['bad',id+'~',sample.key+'.1.0',Array(clipLimit+1).fill(id).join('~')]){
    expect(clipIndex(bad).hits.size).toBe(0);
    expect(filterMatches(c,{clips:bad})).toEqual([]);
    expect(search(c,[chart],{clips:bad})).toEqual([]);
  }
  expect(search(c,[chart],{clips:sample.key+'.1.42'})).toEqual([]);
});
it('loads the named match first only when the index can answer the whole query',()=>{
  const other={...sample,key:'20020101-M-Example.F-A_B-C_D',part:1};
  const c={...catalog,parts:2,matches:[sample,other]};
  const pair={players:'a-b',opponents:'c-d'};
  const indices=filterMatches(c,pair);
  expect(browseTarget(c,indices,pair,'matches','')).toBe(0);
  expect(browseTarget(c,indices,pair,'matches',other.key+'.i22')).toBe(1);
  expect(browseTarget(c,indices,pair,'matches',other.key+'.2')).toBe(1);
  expect(browseTarget(c,indices,pair,'matches',other.key+'.0')).toBeUndefined();
  expect(browseTarget(c,[0],pair,'matches',other.key+'.2')).toBeUndefined();
  expect(browseTarget(c,indices,pair,'games','')).toBeUndefined();
  for(const key of ['max','winner','shot','gameWinner','cue','after','position','atNet']) {
    expect(browseTarget(c,indices,{...pair,[key]:'1'},'matches','')).toBeUndefined();
  }
});
it('keeps links to earlier footage when points are restored inside a game',()=>{
  const m={...sample,inserted:[1,3,4]};
  const match={...chart,m};
  const c={...catalog,matches:[m]};
  expect(validateIndex(c)).toBe(c);
  const keys=['i1','1','i3','i4','2','3'].map(suffix=>sample.key+'.'+suffix);
  expect(Array.from(points(match),pointId)).toEqual(keys);
  expect(studyFile(c,match).points.map(row=>row.shareId)).toEqual(keys);
  expect(rows.map(pointId)).toEqual(rows.map(p=>sample.key+'.'+p.n));
  for (const inserted of [[0],[3,2],[2,2],[7]]) expect(()=>validateIndex({...c,matches:[{...m,inserted}]})).toThrow();
});
it('sums one primary window per point, keeping position and timing evidence separate',()=>{
  const x=structuredClone(chart), r=x.games[0][5][0];
  r[6]=[10,222,'frames'];
  r[9]=[2,55,[15],[40],0];
  r[12]=[0,298,'score'];
  r[13]=[[null,null,-1,8,9]];
  r[10]=[[-1,-120,32,null,null,-5,60]];
  x.m.videoFps=[25,1];
  x.m.video={...x.m.video!,reviewSize:[256,144],opticalSize:[640,360]};
  expect(landingDifference(r,0)).toBe(2);
  expect(landingDifference(r,1)).toBeUndefined();
  expect(videoCoverage(x)).toEqual({clipSeconds:6.4,timedSeconds:2.12,timedHits:1,timedPoints:1,
    filmLandings:1,trackedLandings:1,comparable:1,divergent:0,firstToLastHitSeconds:0,oneHitPoints:1});
  r[10][0][6]=61;
  const file=studyFile(catalog,x);
  expect(file.coverage.video.divergent).toBe(1);
  expect(file.points[0].hits[0].landingDifferenceM).toBe(2.1);
  expect(file.sources.video?.opticalSize).toEqual([640,360]);
  expect(clipClock(3599.92)).toBe('01:00:00');
  expect(clipClock(300507.23)).toBe('83:28:27');
});
it('adds contact spans on the right source clock and carries review limits into the download',()=>{
  const x=structuredClone(chart), {m}=x, r=x.games[0][5][1];
  m.videoFps=[25,1];
  m.alternateVideo={...m.video!,id:'bbbbbbbbbbb',fps:[60000,1001]};
  m.frames=1;
  r[6]=[100,500,'frames',1];
  r[9]=[60,300,[86,175,235],[null,null,null],1];
  m.contactTolerance={2:[2,4,1]};
  m.audioOnlyShots={2:[2]};
  const data={...catalog,matches:[m]};
  validateIndex(data);
  validateGames(m,x.games);
  expect(videoCoverage(x)).toMatchObject({timedSeconds:4,oneHitPoints:0,firstToLastHitSeconds:2.485817});
  const {hits}=studyFile(data,x).points[1];
  expect(hits[1]).toMatchObject({audioOnly:true,toleranceFrames:4});
  expect(hits[0]).not.toHaveProperty('audioOnly');
  expect(()=>validateGames({...m,contactTolerance:{2:[2]}},x.games)).toThrow();
  expect(()=>validateGames({...m,audioOnlyShots:{2:[4]}},x.games)).toThrow();
  expect(()=>validateGames({...m,audioOnlyShots:{1:[1]}},x.games)).toThrow();
  for (const audioOnlyShots of [{2:[0]},{2:[1,1]},{2:[2,1]},{7:[1]}] as Record<number,number[]>[])
    expect(()=>validateIndex({...data,matches:[{...m,audioOnlyShots}]})).toThrow();
  expect(()=>validateIndex({...data,matches:[{...m,contactTolerance:{2:[1.2]}}]})).toThrow();
});
it('marks derived game numbers without changing filters or inventing an ordinal',()=>{
  const x=structuredClone(chart), {m,games}=x;
  m.sparse=m.excerpt=true;
  m.inferredGames=[[1,2]];
  const data={...catalog,matches:[m]};
  validateIndex(data);validateGames(m,games);
  expect(gameLabel(m,games[0])).toBe('≈2');
  expect(gameLabel(m,games[1])).toBe('1');
  expect(gameNumber(games[0])).toBe(2);
  const exported=studyFile(data,x);
  expect(exported.points[0]).toMatchObject({game:2,gameInferred:true});
  expect(exported.points[5]).not.toHaveProperty('gameInferred');
  expect(()=>validateIndex({...data,matches:[{...m,inferredGames:[[1,2],[1,2]]}]})).toThrow();
  expect(()=>validateGames({...m,inferredGames:[[1,3]]},games)).toThrow();
});
it('accepts legacy data and checks input dimensions and nested coverage totals',()=>{
  const v=sample.video!;
  expect(validVideo(v)).toBe(true);
  expect(validVideo({...v,reviewSize:[640,360],opticalSize:[854,480]})).toBe(true);
  expect(validVideo({...v,opticalSize:[854,480]})).toBe(false);
  for(const size of [[640,-1],[1.5,10],[12,20000],[0,0]] as [number,number][])
    expect(validVideo({...v,reviewSize:size})).toBe(false);
  expect(validVideo({...v,reviewSize:[640,360],opticalSize:[256,144]})).toBe(false);
  const t={...catalog.totals,clipCs:650,timedCs:0,completeTimedCs:0,completeTimed:0,
    timedMatches:0,videos:1,detailVideos:0};
  expect(()=>validateIndex({...catalog,totals:t})).not.toThrow();
  expect(()=>validateIndex({...catalog,totals:{...t,timedCs:651}})).toThrow();
});
it('keeps the clock of a high lob and filters the full interval to the overhead',()=>{
  const m:Match={...sample,videoFps:[25,1],frames:1,cues:1,speeds:0,points:1,games:1,shots:3,ready:1};
  const g:Game=[1,0,0,0,0,[[0,0,'0-0',1,'6lo*',0,[0,1000,'frames'],null,null,
    [0,250,[5,29,182],[19,141,null],0]]]];
  const data={i:0,m,games:validateGames(m,[g])};
  const incoming=search(catalog,[data],{arriveMin:'6120',arriveMax:'6120'});
  expect(incoming).toMatchObject([{hits:[2]}]);
  expect(refinements(incoming[0].p,2).incoming).toEqual({arriveMin:'5970',arriveMax:'6270'});
  expect(search(catalog,[data],{minTempo:'6120'})).toMatchObject([{hits:[1]}]);
  expect(search(catalog,[data],{minTempo:'6121'})).toEqual([]);
  const p=incoming[0].p;
  const precise=sequence(p,m.a).segments[1];
  expect(precise.bounce).toBeCloseTo(4.48);
  const trace=g[5][0][9]!;
  trace[3][1]=null;
  const arc=sequence(p,m.a).segments[1];
  expect(arc.duration).toBeCloseTo(6.12);
  expect(arc.bounce).toBeCloseTo(4.284);
  expect(arc.evaluate(arc.bounce!).y).toBeLessThan(.05);
  expect(arc.evaluate(arc.bounce!+.8).y).toBeGreaterThan(arc.contact.y);
  expect(arc.evaluate(arc.duration).y).toBeCloseTo(arc.contact.y);
  expect(arc.evaluate(arc.duration/2).y).toBeLessThan(25);
  expect(trace[3][1]).toBeNull();
  g[5][0][4]='6fo*';
  expect(sequence(p,m.a).segments[1].bounce).toBeCloseTo(4.284);
  g[5][0][4]='6lo*';
  trace[2][2]=104;
  expect(sequence(p,m.a).segments[1].bounce).toBeNull();
  trace[3][1]=80;
  expect(sequence(p,m.a).segments[1].bounce).toBeCloseTo(2.04);
  trace[2][2]=230;
  expect(()=>validateGames(m,[g])).toThrow();
});
it('keeps dense video evidence for a filmed bounce, separate from tracked shots',()=>{
  const m:Match={...sample,videoFps:[25,1],frames:1,filmBounces:1,cues:1,speeds:0,points:1,games:1,shots:2,ready:1};
  const g:Game=[1,0,0,0,0,[[0,1,'0-0',1,'6b*',0,[0,200,'frames'],null,null,
    [0,50,[5,26],[18,null],0],null,null,null,[[null,null,1,12,13],null]]]];
  const match={i:0,m,games:[g]};
  expect(validateGames(m,[g])).toEqual([g]);
  expect(search(catalog,[match],{film:'bounce'})).toHaveLength(1);
  expect(search(catalog,[match],{evidence:'tracked'})).toHaveLength(0);
  for(const bad of [4,14,7.5]){
    const copy:Game=structuredClone(g);
    copy[5][0][13]![0]![4]=bad;
    expect(()=>validateGames(m,[copy])).toThrow();
  }
});
it('ties the incoming bounce, stance and outgoing bounce to one POV decision',()=>{
  const m:Match={...sample,videoFps:[25,1],frames:1,filmBounces:2,stances:2,cues:1,speeds:0,points:1,games:1,shots:3,ready:1};
  const g:Game=[1,0,0,0,0,[[0,0,'0-0',1,'6bf*',0,[0,400,'frames'],null,null,
    [0,100,[5,26,67],[18,50,null],0],null,null,null,[[0,null,-4,11,7],[-9,28,5,-20,6],null]]]];
  const c={...catalog,matches:[m]}, match={i:0,m,games:[g]};
  expect(validateGames(m,[g])).toEqual([g]);
  const q={actor:'c-d',filmIn:'1',filmInDepth:'short',stanceLane:'outside',stanceDepth:'back',filmOut:'3',filmOutDepth:'deep'};
  expect(filterMatches(c,q)).toEqual([0]);
  expect(search(c,[match],q)).toMatchObject([{hits:[1],leadIn:true}]);
  expect(search(c,[match],{filmIn:'1'})).toMatchObject([{hits:[1,2]}]);
  expect(search(c,[match],{filmOut:'3'})).toMatchObject([{hits:[0,1]}]);
  for(const bad of [{actor:'a-b'},{filmIn:'3'},{filmOut:'1'},{stanceLane:'3'},{stanceDepth:'inside'},{fromZone:'1'},{toZone:'3'}])
    expect(search(c,[match],{...q,...bad})).toEqual([]);
  expect(search(c,[match],{phase:'1',stanceDepth:'back'})).toEqual([]);
  expect(search(c,[match],{phase:'1',stanceLane:'2'})).toMatchObject([{hits:[0]}]);
  expect(filterMatches(catalog,q)).toEqual([]);
  expect(search(c,[match],{stanceLane:'1',filmInDepth:'deep'})).toEqual([]);
  expect(search(c,[match],{filmOutDepth:'deep',filmInDepth:'deep'})).toEqual([]);
});
it('distinguishes an unknown ending from a miss and a direct winner',()=>{
  const m:Match={...sample,unresolved:[1],points:1,games:1,ready:1,shots:2,cues:1,speeds:0,videoFps:[25,1],frames:1};
  const g:Game=[2,0,0,0,0,[[0,1,'0-15',1,'6b',0,[0,200,'frames'],null,null,[0,50,[4,23],[null,null],1]]]];
  const c={...catalog,matches:[m]}, match={i:0,m,games:[g]};
  expect(validateIndex(c)).toBe(c);
  expect(validateGames(m,[g])).toEqual([g]);
  expect(search(c,[match],{outcome:'unresolved',winner:'c-d'})).toHaveLength(1);
  for (const q of [{outcome:'bhWinner'},{outcome:'unforced'},{ending:'finish'},{ending:'miss'}]) expect(search(c,[match],q)).toEqual([]);
  expect(studyFile(c,match).statistics[1].finishes.unresolved).toBe(1);
  expect(()=>validateIndex({...c,matches:[{...m,challenges:[1]}]})).toThrow();
  expect(()=>validateGames(m,[[2,0,0,0,0,[[0,1,'0-15',1,'6b']]]])).toThrow();
});
it('keeps disputed ace calls independent of the shot record and omits unknowns',()=>{
  const m:Match={...sample,slam:'2024-wimbledon-1701',aceLog:{credited:[2,4],excluded:[5,6]}};
  const c={...catalog,matches:[m]}, match={i:0,m,games};
  expect(validateIndex(c)).toBe(c);
  expect(validateGames(m,games)).toBe(games);
  for(const [aceCredit,ns] of Object.entries({reported:[2,4],both:[],dispute:[1,2,4],checked:[1,2,3,4]}))
    expect(search(c,[match],{aceCredit}).map(r=>r.p.n)).toEqual(ns);
  expect(search(c,[match],{outcome:'ace'}).map(r=>r.p.n)).toEqual([1]);
  expect(search(c,[chart],{aceCredit:'dispute'})).toEqual([]);
  expect(studyFile(c,match).points.map(p=>p.service.eventAce)).toEqual([false,true,false,true,null,null]);
  expect(studyFile(c,match).points[1].hits).toHaveLength(3);
  expect(()=>validateGames({...m,aceLog:{credited:[3],excluded:[5]}},games)).toThrow();
  for(const credited of [[0],[5],[1,1],[7]])
    expect(()=>validateIndex({...c,matches:[{...m,aceLog:{credited,excluded:[5]}}]})).toThrow();
});
it('binds the net role and named player, excluding gaps and unreported points',()=>{
  const m:Match={...sample,netRecords:4,slam:'2024-wimbledon-1701'};
  const c={...catalog,matches:[m]}, match={i:0,m,games:structuredClone(games)};
  const pts=match.games.flatMap(g=>g[5]);
  pts[0][15]=0;pts[1][15]=1;pts[2][15]=1;pts[5][15]=1;
  expect(validateIndex(c)).toBe(c);
  expect(validateGames(m,match.games)).toBe(match.games);
  const pick=(q:Parameters<typeof search>[2])=>search(c,[match],q).map(r=>r.p.n);
  expect(pick({atNet:'yes'})).toEqual([2,3,6]);
  expect(pick({atNet:'none'})).toEqual([1]);
  expect(pick({atNet:'winner',netPlayer:'a-b'})).toEqual([2,6]);
  expect(pick({atNet:'loser',netPlayer:'a-b'})).toEqual([3]);
  expect(pick({atNet:'serverWin'})).toEqual([2]);
  expect(pick({atNet:'receiverWin'})).toEqual([6]);
  expect(pick({netPlayer:'c-d',winner:'c-d'})).toEqual([]);
  expect(pick({netPlayer:'c-d,a-b',atNet:'receiver'})).toEqual([6]);
  expect(pick({atNet:'yes',shot:'volley'})).toEqual([3]);
  expect(pick({atNet:'invented'})).toEqual([]);
  expect(filterMatches(c,{netPlayer:'a-b'})).toEqual([0]);
  expect(filterMatches(catalog,{atNet:'none'})).toEqual([]);
  const rows=search(c,[match],{});
  expect(summarize(rows).find(s=>s.id===0)).toMatchObject({atNet:3,netWon:2,netKnown:4});
  expect(summarize(rows).find(s=>s.id===1)).toMatchObject({againstNet:3,vsNetWon:1,netKnown:4});
  const file=studyFile(c,match);
  expect(file.statistics[0].atNet).toEqual({won:2,total:3});
  expect(file.points[0].netCredit).toEqual({player:null});
  expect(file.points[3].netCredit).toBeNull();
  expect(file.points[5].netCredit).toEqual({player:'A B'});
  expect(pointList(c,rows,'https://example.org/')).toContain('net_credit_recorded,player_at_net');
  expect(()=>validateGames({...m,netRecords:5},match.games)).toThrow();
});
it('retains the same inserted shots across repeated corrections and retires old keys',()=>{
  const m={...sample,inserted:[1,2,4,6],insertKeys:[8,1,4,9]};
  const c={...catalog,matches:[m]}, match={...chart,m};
  expect(validateIndex(c)).toBe(c);
  const keys=['i8','i1','1','i4','2','i9'].map(v=>sample.key+'.'+v);
  expect(Array.from(points(match),pointId)).toEqual(keys);
  expect(studyFile(c,match).points.map(r=>r.shareId)).toEqual(keys);
  const label=(id:string)=>clipLabel(id+'.1',m.inserted,[],m.insertKeys).number;
  expect(keys.map(label)).toEqual([1,2,3,4,5,6]);
  expect(label(sample.key+'.i2')).toBe(0);
  expect(search(c,[match],{clips:keys[1]+'.1'}).map(r=>r.p.n)).toEqual([2]);
  for(const insertKeys of [[1,1,2,3],[1],[0,2,3,4],[1,2,3,10000]]) {
    expect(()=>validateIndex({...c,matches:[{...m,insertKeys}]})).toThrow();
  }
});

it('distinguishes a full chart from its independent service totals check',()=>{
  const m={...sample,ready:6,frames:6,eventTotal:6};
  const c={...catalog,matches:[m]};
  expect(validateIndex(c)).toBe(c);
  expect(filterMatches(c,{coverage:'checked'})).toEqual([0]);
  expect(filterMatches({...catalog,matches:[{...m,eventTotal:undefined}]},{coverage:'checked'})).toEqual([]);
  for(const eventTotal of [6,7]){
    const v={...m,eventTotal,scoreConflict:true as const}, t={...catalog,matches:[v]};
    expect(validateIndex(t)).toBe(t);
    for(const coverage of ['checked','timed','complete'])expect(filterMatches(t,{coverage})).toEqual([]);
    expect(filterMatches(t,{coverage:'partial'})).toEqual([0]);
    expect(studyFile(t,{...chart,m:v}).coverage).toMatchObject({
      scoreComplete:false,serviceTotalsAgree:false,eventServicePoints:eventTotal,
    });
  }
  for(const invalid of [{eventTotal:0},{eventTotal:7},{eventTotal:undefined,scoreConflict:true as const}]){
    expect(()=>validateIndex({...catalog,matches:[{...m,...invalid}]})).toThrow();
  }
  const sparse={...sample,sparse:true,excerpt:true,eventTotal:9};
  expect(studyFile(c,{...chart,m:sparse}).coverage.serviceTotalsAgree).toBeNull();
});

it('keeps penalties on the scoreboard without adding a serve or creating a replay gap',()=>{
  const m:Match={...sample,awards:{5:'point'}};
  const c={...catalog,matches:[m]}, match={...chart,m};
  expect(validateIndex(c)).toBe(c);
  expect(validateGames(m,games)).toEqual(games);
  expect(filterMatches(c,{coverage:'complete'})).toEqual([0]);
  expect(filterMatches(catalog,{coverage:'complete'})).toEqual([]);
  expect(search(c,[match],{}).map(r=>r.p.n)).toEqual([1,2,3,4,6]);
  const file=studyFile(c,match);
  expect(file.points[4]).toMatchObject({finish:'award',award:'point',scheduledServer:'A B',server:null,serveSide:null,hits:[],sequence:null});
  expect(file.statistics[0]).toMatchObject({points:{total:6},onServe:{total:4},returning:{total:1},awarded:{won:1,total:1}});
  expect(file.statistics[1].returning.total).toBe(4);
  expect(()=>validateIndex({...c,matches:[{...m,awards:{0:'point'}}]})).toThrow();
  expect(()=>validateGames({...m,awards:{2:'point'}},games)).toThrow();
  const matchGame:Game=[2,1,0,0,1,[[1,0,'0-0',0,''],[1,0,'0-15',0,''],[1,0,'0-30',0,''],[1,0,'0-40',0,'']]];
  const forfeited:Match={...sample,games:3,points:10,awards:{7:'game',8:'game',9:'game',10:'game'}};
  expect(validateGames(forfeited,[...games,matchGame])).toHaveLength(3);
  expect(()=>validateGames(forfeited,[...games,[2,1,0,0,2,matchGame[5]]])).toThrow();
  expect(filterMatches({...catalog,matches:[forfeited]},{coverage:'complete'})).toEqual([]);
});

it('keeps a point decided by a failed challenge separate from winners and misses',()=>{
  const m:Match={...sample,challenges:[1],radarMph:{1:123},points:1,games:1,ready:1,shots:2,cues:0};
  const g:Game=[4,0,1,0,0,[[0,1,'0-15',1,'4b39',198]]];
  const c={...catalog,matches:[m]}, match={i:0,m,games:[g]};
  expect(validateIndex(c)).toBe(c);
  expect(validateGames(m,[g])).toEqual([g]);
  expect(search(c,[match],{outcome:'challenge',winner:'c-d'})).toHaveLength(1);
  for (const q of [{outcome:'bhWinner'},{outcome:'unforced'},{ending:'finish'}]) expect(search(c,[match],q)).toEqual([]);
  const file=studyFile(c,match);
  expect(file.statistics[1].finishes.challenge).toBe(1);
  expect(file.points[0].service.speedSource).toBe('broadcastMPH');
  expect(file.points[0].finish).toBe('challenge');
  expect(()=>validateGames({...m,radarMph:{1:97}},[g])).toThrow();
  expect(()=>validateGames(m,[[4,0,1,0,0,[[0,0,'0-15',1,'4b39',198]]]])).toThrow();
});
it('separates radar, tournament and tracking readings in mixed-source matches',()=>{
  const m:Match={...sample,radarKph:{1:170},speeds:3,tracking:'atp_australian_open_2023MS001'};
  const c={...catalog,matches:[m]}, match={i:0,m,games:structuredClone(games)};
  const pts=match.games[0][5];
  pts[1][5]=190;
  pts[2][5]=212; pts[2][11]=[null,null,true];
  expect(validateGames(m,match.games)).toBe(match.games);
  expect(validateIndex(c)).toBe(c);
  const pick=(speedFrom:string,minSpeed?:string)=>search(c,[match],{speedFrom,minSpeed});
  expect(pick('broadcast').map(r=>[r.p.n,r.hits])).toEqual([[1,[0]]]);
  expect(pick('broadcast','171')).toEqual([]);
  expect(pick('tournament').map(r=>r.p.n)).toEqual([2]);
  expect(pick('tracking').map(r=>r.p.n)).toEqual([3]);
  expect(pick('missing')).toEqual([]);
  expect(studyFile(c,match).points.map(r=>r.service.speedSource))
    .toEqual(['broadcastKMH','tournamentKMH','tracking',null,null,null]);
  expect(pointList(c,pick('broadcast'),'https://example.org/')).toContain('"170","broadcastKMH"');
  expect(()=>validateIndex({...c,matches:[{...m,radarMph:{1:106}}]})).toThrow();
  expect(()=>validateIndex({...c,matches:[{...m,radarKph:{7:170}}]})).toThrow();
  expect(validateGames({...sample,radarKph:{1:170}},games)).toBe(games);
  expect(()=>validateGames({...sample,radarKph:{1:171}},games)).toThrow();
  expect(()=>validateGames({...sample,radarKph:{2:190}},games)).toThrow();
});
it('retains reviewed clips without turning an absent score into a tactical situation',()=>{
  const m:Match={...sample,excerpt:true,sparse:true,bestOf:3,result:'6-4 6-4',games:1,points:2,ready:2,shots:3,speeds:0,cues:2};
  const g:Game=[2,4,5,0,2,[
    [1,1,'unknown',0,'4b2n#',0,[0,250,'anchor']],
    [1,1,'unknown',1,'4*',0,[250,520,'anchor']],
  ]];
  const x={m,i:0,games:[g]}, c={...catalog,matches:[m]};
  g[5][1][16]='ad';
  expect(validateGames(m,[g])).toStrictEqual([g]);
  expect(filterMatches(c,{score:'unknown'})).toEqual([0]);
  expect(filterMatches(c,{score:'unknown',coverage:'charts'})).toEqual([]);
  const selected=search(c,[x],{score:'unknown',server:'c-d',winner:'c-d'});
  expect(selected.map(r=>r.p.side)).toEqual(['unknown','ad']);
  expect(search(c,[x],{side:'ad'}).map(r=>r.p.n)).toEqual([2]);
  expect(search(c,[x],{side:'deuce'})).toHaveLength(0);
  expect(search(c,[x],{closing:'forMatch'})).toHaveLength(2);
  for(const q of [{pressure:'hold'},{pressure:'break'},{chance:'match'},{score:'0-0'},{after:'won'}])
    expect(search(c,[x],q)).toHaveLength(0);
  const doc=studyFile(c,x);
  expect(doc.points[0]).toMatchObject({scoreBefore:[null,null],situation:'unknown',serveSide:null,matchPointFor:null});
  expect(doc.statistics[1].matchPointsConverted.total).toBe(0);
  expect(pointList(c,selected,'https://example.org/')).toContain('"1","","C D","C D"');
  expect(()=>validateGames({...m,sparse:false},[g])).toThrow();
  expect(()=>validateGames({...m,follows:[2]},[g])).toThrow();
  g[5][1][2]='40-0';
  expect(()=>validateGames(m,[g])).toThrow();
  g[5][1][16]=null;
  g[5][0][6]=[0,250,'score'];
  expect(()=>validateGames(m,[g])).toThrow();
});
describe('Tournament counts',()=>{
  const m:Match={...sample,constructed:'event',slam:'2000-example-1101',citation:'https://github.com/example/study',
    counted:[1,2,3,4],points:4,games:1,ready:4,shots:8,speeds:0,cues:0};
  const g:Game=[1,0,0,0,0,[
    [0,0,'0-0',1,'6qf*',0,null,null,['C',null,null,null,null,3,1]],
    [0,1,'15-0',1,'0qqe?',0,null,null,[null,null,null,null,null,2,3]],
    [0,1,'15-15',2,'0@',0,null,null,[null,null,null,null,null,0,4]],
    [0,0,'15-30',1,'4#',0,null,null,['W',null,null,null,null,1,7]],
  ]];
  const c={...catalog,matches:[m]}, match={i:0,m,games:[g]};
  it('preserves unknown strokes and limits winner queries to an explicit terminal stroke',()=>{
    expect(validateIndex(c)).toBe(c);
    expect(validateGames(m,[g])).toEqual([g]);
    const found=search(c,[match],{evidence:'counted'});
    expect(found).toHaveLength(4);
    expect(search(c,[match],{outcome:'fhWinner',evidence:'counted'}).map(r=>r.p.n)).toEqual([1]);
    expect(search(c,[match],{return:'b'})).toEqual([]);
    expect(search(c,[match],{evidence:'unknown'}).map(r=>r.p.n)).toEqual([1,2]);
    expect(search(c,[match],{evidence:'identified'}).map(r=>r.p.n)).toEqual([3,4]);
    expect(search(c,[match],{evidence:'excludeCounts'})).toEqual([]);
    expect(search(c,[match],{evidence:'timed'})).toEqual([]);
    expect(studyFile(c,match).coverage.derivedFromCount).toBe(4);
    expect(studyFile(c,match).points[0].evidence).toBe('counted');
    expect(pointList(c,found,'https://example.org/')).toContain('"counted","2"');
  });
  it('rejects impossible or unverified sequences',()=>{
    for (const counted of [[0],[3,2],[1,1],[5]]) expect(()=>validateIndex({...c,matches:[{...m,counted}]})).toThrow();
    for (const mutate of [
      (v:Game)=>v[5][0][8]![5]=1,
      (v:Game)=>v[5][0][1]=1,
      (v:Game)=>v[5][1][4]='0ffe?',
      (v:Game)=>v[5][3][8]=null,
    ]) {
      const v=structuredClone(g);
      mutate(v);
      expect(()=>validateGames(m,[v])).toThrow();
    }
  });
});

describe('Consecutive points',()=>{
  // A serves for the match and misses the volley. B wins the following
  // two points to break. The next game begins with an ace from B.
  const m:Chart={...chart,m:{...sample,bestOf:3,result:'6-4 7-5'},games:[
    [1,5,4,0,1,[[0,0,'40-0',1,'6*']]],
    [2,5,3,0,2,[[0,1,'40-30',1,'6fffvn?'],[0,1,'40-40',1,'6bfn?'],[0,1,'40-AD',1,'4ffn@']]],
    [2,5,4,0,2,[[1,1,'0-0',1,'4*'],[1,0,'15-0',2,'5bd@']]],
  ]};
  it('filters the response only, from a known previous subject',()=>{
    const all=search(catalog,[m],{after:'matchMissed',afterPlayer:'a-b',response:'miss',max:'3'});
    expect(all.map(r=>[r.context?.previous.n,r.context?.subject,r.p.n])).toEqual([[2,0,3]]);
    expect(search(catalog,[m],{after:'matchSaved',afterPlayer:'a-b'})).toHaveLength(0);
    expect(search(catalog,[m],{after:'matchSaved',response:'won',afterPlayer:'c-d'})).toHaveLength(1);
    expect(search(catalog,[m],{after:'matchMissed',response:'won'})).toHaveLength(0);
    expect(search(catalog,[m],{after:'miss',response:'miss'}).map(r=>r.p.n)).toEqual([3,4]);
    expect(search(catalog,[m],{after:'lostRun'}).map(r=>r.p.n)).toEqual([4]);
    expect(search(catalog,[m],{after:'wonRun',afterPlayer:'c-d',response:'won'}).map(r=>r.p.n)).toEqual([4]);
    expect(search(catalog,[m],{after:'ace',afterPlayer:'c-d'}).map(r=>r.p.n)).toEqual([6]);
    expect(search(catalog,[m],{response:'lost'})).toEqual([]);
    expect(search(catalog,[m],{after:'unknown'})).toEqual([]);
    expect(summarize(all).find(s=>s.id===0)).toMatchObject({total:1,responses:1,responsesWon:0});
    expect(pointList(catalog,all,'https://example.invalid/')).toContain('point='+m.m.key+'.2');
    expect(studyFile(catalog,m).points.map(r=>r.previousPoint)).toEqual([null,null,2,3,null,5]);
  });
  it('requires confirmed adjacency, score agreement and two playable rallies for highlights',()=>{
    const cut={...m,m:{...m.m,sparse:true,excerpt:true}};
    const included=(test:Chart)=>search(catalog,[test],{after:'lost'}).map(r=>r.p.n);
    expect(included(cut)).toEqual([]);
    const reviewed={...cut,m:{...cut.m,follows:[3,4,5]}};
    expect(included(reviewed)).toEqual([3,4]);
    const bad=structuredClone(reviewed);
    bad.games[1][5][1][2]='30-40';
    expect(included(bad)).toEqual([]);
    const gap=structuredClone(m);
    gap.games[1][5][1][4]='';
    expect(included(gap)).toEqual([6]);
    expect(search(catalog,[gap],{after:'wonRun'})).toHaveLength(0);
  });
  it('normalizes tiebreak server switches and rejects a wrong turn',()=>{
    const tb:Chart={...m,games:[[2,6,6,1,0,[
      [0,1,'0-0',1,'4f*'],[1,0,'1-0',1,'6b*'],[1,0,'1-1',2,'4b*'],
      [0,1,'2-1',1,'4b*'],[0,0,'2-2',1,'4*'],[0,0,'3-2',1,'4*'],
    ]]]};
    expect(search(catalog,[tb],{after:'winner'}).map(r=>r.p.n)).toEqual([2,3,4,5]);
    expect(search(catalog,[tb],{after:'ace'})).toHaveLength(0);
  });
  it('handles advantage back to deuce and stops on no-ad',()=>{
    const deuce:Chart={...m,games:[[1,2,2,0,0,[
      [1,1,'40-AD',1,'4*'],[1,0,'40-40',2,'5d@'],[1,1,'40-AD',1,'4*'],
    ]]]};
    expect(search(catalog,[deuce],{after:'breakSaved'}).map(r=>r.p.n)).toEqual([2]);
    expect(search(catalog,[deuce],{after:'breakMissed',afterPlayer:'a-b',response:'won'})).toHaveLength(1);
    expect(search(catalog,[deuce],{after:'double'})).toHaveLength(1);
    expect(search(catalog,[deuce],{after:'miss'})).toHaveLength(0);
    deuce.m={...m.m,event:'NextGen Finals',key:'20211109-M-Example-RR-A_B-C_D'};
    expect(search(catalog,[deuce],{after:'double'})).toHaveLength(0);
  });
});

describe('Tour head-to-head index',()=>{
  it('orients the result, combines reversed match rows and counts timestamped points once',()=>{
    const c:Catalog={...catalog,rivalries:[[0,1,1,2,2],[1,2,0,1,0]],
      matches:[sample,{...sample,a:1,b:0,ready:3,cues:1,excerpt:true,alternateVideo:sample.video}]};
    const grid=rivalryIndex(c), reverse=grid[1].get(0)!;
    expect(reverse).toEqual({player:1,opponent:0,wins:2,losses:1,points:8,footage:3,matches:2,selections:1,withFootage:2});
    expect(grid[0].get(1)).toMatchObject({wins:1,losses:2,footage:3,points:8});
    expect(grid[1].get(2)).toMatchObject({matches:0,losses:1});
    expect(grid[0].has(2)).toBe(false);
    expect(rivalryQuery(c,reverse,'matches')).toEqual({players:'c-d',opponents:'a-b'});
    const footage=rivalryQuery(c,reverse,'footage');
    expect(filterMatches(c,footage)).toEqual([0,1]);
    expect(search(c,[chart],footage).map(i=>i.p.n)).toEqual([1,2]);
  });
});
describe('Match map',()=>{
  it('groups the whole chart by set and game, ignoring gaps and repeat hits in playable counts',()=>{
    const filtered=search(catalog,[chart],{shot:'f'});
    const {sets}=gameMap(chart,filtered);
    expect(sets).toHaveLength(2);
    expect(sets[0].slots[0]).toMatchObject({ready:0,filmed:0,points:[]});
    expect(sets[0].slots[1]).toMatchObject({index:2,ready:4,filmed:2,included:2});
    expect(sets[0].slots[1].points).toHaveLength(5);
    expect(available(sets[0],'filtered')).toBe(2);
    expect(available(sets[1],'film')).toBe(0);
    expect(available(sets[1],'all')).toBe(1);
  });
  it('keeps missing games, match tiebreaks and retirements in their original positions',()=>{
    const sparse: Chart={...chart,m:{...sample,sparse:true,excerpt:true,result:'6-3 5-7 [10-6]'},
      games:[[3,0,0,1,1,[[0,0,'9-6',1,'6*']]]]};
    const {sets}=gameMap(sparse,[]);
    expect(sets.map(s=>s.slots.length)).toEqual([9,12,1]);
    expect(sets.map(s=>s.ready)).toEqual([0,0,1]);
    const partial={...chart,m:{...sample,result:'6-3 RET'}};
    expect(gameMap(partial,[]).sets.map(s=>s.slots.length)).toEqual([9,1]);
    const extended={...chart,m:{...sample,result:'6-3 5-7 13-12(3)'}};
    expect(gameMap(extended,[]).sets[2].slots).toHaveLength(25);
  });
  it('queues a game with or without the current filter and exposes only actual video links',()=>{
    const query={players:'a-b',set:'1',game:'2',winner:'a-b',min:'3'};
    for(const mode of ['all','filtered','film'] as const){
      const q=gameQuery(chart,query,mode,1,2);
      expect(q.match).toBe(sample.key);
      expect(q.players).toBe(query.players);
      expect(search(catalog,[chart],q).map(r=>r.p.n)).toEqual(mode==='all'?[1,2,3,4]:mode==='film'?[1,2]:[2,4]);
    }
    expect(gameQuery(chart,query,'filtered')).toMatchObject(query);
    expect(gameQuery(chart,query,'all').game).toBeUndefined();
  });
});
describe('Opportunities before the point',()=>{
  const study = (patch:Partial<Match>,gs:Game[]):Chart=>({...chart, games:gs, m:{...sample,bestOf:3,sparse:true,excerpt:true,result:'6-4 6-4',...patch}});
  it('keeps saved chances, uses the receiver score, and distinguishes sets from matches',()=>{
    const m=study({},[
      [1,4,5,0,2,[[0,1,'30-40',1,'6f*']]],
      [2,4,5,0,2,[[1,0,'40-30',1,'6f*'],[1,1,'AD-40',2,'4*']]],
      [2,5,5,0,1,[[0,0,'40-0',1,'6*']]],
    ]);
    expect(Array.from(points(m),opportunity)).toEqual([{player:1,match:false},{player:1,match:true},{player:1,match:true},undefined]);
    const pick = (chance:string, chanceFor?:string)=>search(catalog,[m],{chance,chanceFor}).map(r=>r.p.n);
    expect(pick('set')).toEqual([1,2,3]);
    expect(pick('matchSaved','c-d')).toEqual([2]);
    expect(pick('matchWon','a-b')).toEqual([]);
    expect(pick('matchWon','c-d')).toEqual([3]);
    const file=studyFile(catalog,m);
    expect(file.statistics[1].matchPointsConverted).toEqual({won:1,total:2});
    expect(file.statistics[0].matchPointsSaved).toEqual({won:1,total:2});
    const all=search(catalog,[m],{chance:'match'});
    expect(summarize(all).find(x=>x.id===0)).toMatchObject({matchSaved:1,matchFaced:2});
    expect(summarize(all).find(x=>x.id===1)).toMatchObject({matchesClosed:1,matchChances:2});
    const csv=pointList(catalog,all,'https://example.org/');
    expect(csv).toContain('set_point_for,match_point_for');
    expect(csv).toContain('"1 – 0","5 – 4","C D","C D"');
  });
  it('keeps whole closing games independent of the result and the deciding set',()=>{
    const m=study({result:'3-6 6-3 7-6(5)'},[
      [2,3,5,0,2,[[0,0,'0-0',1,'6*']]],
      [3,5,4,0,2,[[0,1,'0-0',1,'6f*'],[0,1,'0-40',1,'6f*']]],
      [3,5,6,0,1,[[0,0,'0-0',2,'4*']]],
      [3,6,6,1,2,[[1,1,'0-0',2,'4*']]],
    ]);
    const get=(closing?:string,setScore?:string)=>search(catalog,[m],{closing,setScore}).map(r=>r.p.n);
    expect(get('forMatch')).toEqual([2,3]);
    expect(get('stayMatch')).toEqual([4]);
    expect(get('staySet')).toEqual([1,4]);
    expect(get(undefined,'deciding')).toEqual([2,3,4,5]);
    expect(get('staySet','ahead')).toEqual([1]);
    expect(get('staySet','behind')).toEqual([]);
    expect(search(catalog,[m],{chance:'match'})).toHaveLength(0);
  });
  it('requires nine points before a ten-point tiebreak can end',()=>{
    const gs:Game[]=[[5,6,6,1,2,[[0,1,'5-6',1,'6f*'],[1,1,'9-8',1,'4*']]]];
    const slam=study({bestOf:5,event:'US Open',key:'20240901-M-Example-F-A_B-C_D',result:'2-6 6-2 6-4 4-6 7-6(8)'},gs);
    expect(search(catalog,[slam],{chance:'match'}).map(r=>r.p.n)).toEqual([2]);
    const traditional={...slam,m:{...slam.m,key:'20190901-M-Example-F-A_B-C_D'}};
    expect(search(catalog,[traditional],{chance:'match'})).toHaveLength(2);
    gs[0]=[3,0,0,1,2,gs[0][5]];
    const team=study({result:'6-4 4-6 [10-8]'},gs);
    expect(search(catalog,[team],{chance:'matchWon'}).map(r=>r.p.n)).toEqual([2]);
  });
  it('keeps the receiving choice at no-ad and the 3–3 breaker in a short set',()=>{
    const m=study({event:'NextGen Finals',bestOf:5,key:'20211109-M-Example-RR-A_B-C_D',result:'4-3(6) 4-2 4-0',decidingSides:{1:'ad'}},[
      [1,3,2,0,2,[[1,1,'40-40',1,'4*']]],
      [1,3,3,1,2,[[0,1,'6-7',2,'6b*']]],
      [2,2,3,0,2,[[0,1,'40-40',1,'4b*']]],
      [3,0,3,0,2,[[0,1,'0-40',1,'4b*']]],
    ]);
    const ps=Array.from(points(m));
    expect(ps.map(p=>p.side)).toEqual(['ad','ad','unknown','ad']);
    expect(search(catalog,[m],{pressure:'break',chance:'setSaved'}).map(r=>r.p.n)).toEqual([1]);
    expect(search(catalog,[m],{pressure:'decider'})).toHaveLength(2);
    expect(search(catalog,[m],{pressure:'hold',chance:'setWon'}).map(r=>r.p.n)).toEqual([3]);
    expect(search(catalog,[m],{chance:'match'}).map(r=>r.p.n)).toEqual([4]);
    expect(studyFile(catalog,m).points[2].serveSide).toBeNull();
    expect(situation(catalog,ps[2],0,'match').side).toBeUndefined();
    expect(summarize(search(catalog,[m],{})).find(x=>x.id===1)?.saved).toBe(1);
  });
});
describe('Shot decisions from both ends',()=>{
  const c:Catalog={...catalog,hands:['R','L','R']};
  it('distinguishes fixed lanes from the actual forehand and backhand corners',()=>{
    expect(validateIndex(c)).toBe(c);
    expect(()=>validateIndex({...c,hands:['L']})).toThrow();
    const left=search(c,[chart],{actor:'a-b',wing:'backhand'});
    expect(left.map(({p,hits})=>[p.n,hits])).toEqual([[2,[2]],[6,[3]]]);
    expect(search(c,[chart],{actor:'a-b',wing:'forehand'}).map(r=>r.p.n)).toEqual([3,4,6]);
    expect(search(c,[chart],{actor:'a-b',wing:'forehand',target:'1'})).toHaveLength(0);
    expect(search(c,[chart],{actor:'c-d',incomingWing:'forehand'}).map(r=>[r.p.n,r.hits,r.leadIn])).toEqual([[3,[3],true],[6,[2],true]]);
    expect(search(c,[chart],{actor:'c-d',wing:'forehand',incomingWing:'forehand'}).map(r=>r.p.n)).toEqual([3]);
    expect(search(catalog,[chart],{wing:'forehand'})).toEqual([]);
    expect(search(c,[chart],{phase:'1',wing:'backhand'})).toEqual([]);
    expect(corners(c,1)['1'][0]).toBe('BH corner');
    expect(corners(c,0)['1'][0]).toBe('FH corner');
    expect(studyFile(c,chart).points[1].hits.map(h=>[h.target,h.targetWing])).toEqual([['6',null],['2',null],['1','backhand']]);
  });
  it('keeps the winner and the player making the error distinct',()=>{
    expect(resultLabel(c,rows[2])).toBe("D wins · B’s forced error");
    expect(finishLabel(c,rows[1])).toBe('Forehand winner');
    expect(resultLabel(c,rows[0])).toBe('B wins · Ace');
    expect(finishLabel(c,{...rows[2],end:'unresolved'})).toBe('Finish unclear');
  });
  it('shares the paused decision for point and shot playlists',()=>{
    const found={p:rows[1]};
    expect(decisionAt(found,0,false)).toBe(2);
    expect(decisionAt(found,0,true)).toBe(0);
    expect(decisionAt({...found,hits:[1,2]},0,false)).toBe(1);
    expect(decisionAt({...found,hits:[1,2]},2,true)).toBe(2);
    expect(decisionAt({p:rows[0]},0,false)).toBe(0);
  });
  it('keeps each recorded direction and scores only first attempts',()=>{
    const mark=practiceScore();
    expect(mark(rows[1],1,'2')).toEqual({right:1,attempted:1,counted:true});
    expect(mark(rows[1],1,'2').counted).toBe(false);
    expect(mark(rows[1],2,'')).toEqual({right:1,attempted:1,counted:false});
    expect(mark(rows[1],2,'1').counted).toBe(false);
    expect(mark(rows[1],0,'4')).toEqual({right:1,attempted:2,counted:true});
    const g:Game=[1,0,0,0,0,[[0,0,'0-0',1,'4b2fb2f3*']]];
    const result=search(c,[{...chart,games:[g]}],{target:'known',actor:'a-b'});
    expect(result[0].hits).toEqual([0,4]);
    expect(queueStep(result,0,0,true,1)).toEqual({row:0,hit:4});
    expect(mark(result[0].p,2,'1').counted).toBe(false);
    expect(mark.totals()).toEqual({right:1,attempted:2});
  });
});

describe('Compare choices before the ball is struck',()=>{
  it('matches first or second serves on the same side and leaves the outcome open',()=>{
    expect(situation(catalog,rows[1],0,'pair')).toEqual({
      players:'a-b',actor:'a-b',opponents:'c-d',phase:'1',coverage:'charts',attempt:'2',side:'ad',
    });
    const q=situation(catalog,rows[1],1,'match');
    expect(q).toMatchObject({players:'c-d',opponents:'a-b',phase:'2',prior:'serve',incomingTarget:'6',side:'ad',attempt:'2',match:sample.key});
    expect(search(catalog,[chart],q).map(v=>v.hits)).toEqual([[1]]);
    const broad=situation(catalog,rows[1],2,'tour');
    expect(broad).toEqual({players:'a-b',actor:'a-b',prior:'b',incomingTarget:'2',phase:'3',coverage:'charts'});
    expect(filterMatches({...catalog,matches:[sample,{...sample,excerpt:true}]},broad)).toEqual([0]);
  });
  it('offers only pre-shot conditions and preserves the same choices when replayed',()=>{
    const p=rows[1], third=refinements(p,2);
    expect(third).toEqual({surface:{surface:'Clay'},pressure:{pressure:'normal'},
      setup:{setup:'serve',setupTarget:'6'},depth:{depth:'8'}});
    expect(refinements(rows[0],0)).not.toHaveProperty('speed');
    expect(refinements({...p,row:[0,0,'0-0',1,'6bn#',172]},1).speed).toEqual({minSpeed:'162',maxSpeed:'182'});
    const q={...situation(catalog,p,2,'tour'),...third.setup,...third.depth};
    expect(search(catalog,[chart],q)).toMatchObject([{hits:[2],includeSetup:true}]);
    expect(search(catalog,[chart],{...q,setupTarget:'5'})).toEqual([]);
    expect(search(catalog,[chart],{...q,shotRole:'receiver'})).toEqual([]);
    expect(search(catalog,[chart],{...q,shotRole:'server'})).toHaveLength(1);
    expect(search(catalog,[chart],{phase:'1',setup:'serve'})).toEqual([]);
    expect(refinements(rows[2],3).setup).toEqual({setup:'f',setupTarget:'2'});
    expect(refinements(rows[2],4).role).toEqual({shotRole:'server'});
    expect(refinements(rows[2],5).role).toEqual({shotRole:'receiver'});
    const g:Game=[1,0,0,0,0,[[0,0,'0-0',1,'6bf*',0,[0,400,'frames'],null,null,
      [0,100,[5,26,67],[18,50,null],0],null,null,null,[[0,null,-4,11,7],[-9,28,5,-20,6],null]]]];
    const timed={...chart,m:{...sample,videoFps:[25,1] as [number,number],frames:1,filmBounces:2,stances:2},games:[g]};
    const x=Array.from(points(timed))[0];
    const {incoming,stance,bounce}=refinements(x,1);
    expect(incoming).toEqual({arriveMin:'690',arriveMax:'990'});
    expect(stance).toEqual({stanceLane:'1',stanceDepth:'back'});
    expect(bounce).toEqual({filmIn:'1',filmInDepth:'short'});
    expect(search(catalog,[timed],{...situation(catalog,x,1,'tour'),...stance,...incoming,...bounce})).toMatchObject([{hits:[1]}]);
  });
  it('counts repeat choices as separate shots, counts point wins once, and reopens exact groups',()=>{
    const replay:Chart={...chart,games:[[1,0,0,0,1,[
      [0,0,'0-0',1,'6b2f1b2f1b2f1b2f*'],[0,1,'15-0',1,'5b2f1b2f1n@'],
      [0,1,'15-15',2,'5b3f1b3b1n@'],
    ]]]};
    const q=situation(catalog,[...points(replay)][0],4,'tour');
    const total=compare(catalog,[replay],q);
    expect(total).toMatchObject({points:2,won:1,total:4,matches:1});
    const [forehand,other]=total.options;
    expect(forehand).toMatchObject({kind:'f',target:'1',count:3,points:2,won:1});
    expect(search(catalog,[replay],withChoice(q,forehand)).map(v=>v.hits)).toEqual([[4,6],[4]]);
    expect(search(catalog,[replay],withChoice(q,other)).map(v=>v.hits)).toEqual([[8]]);
  });
});

describe('Sequence playlists',()=>{
  it('keeps each published pattern in its original search and counts each point once',()=>{
    const repeat:Chart={...chart,games:[[1,0,0,0,1,[[0,0,'0-0',1,'6b2f1b2f1b2f*']]]]};
    for (const base of [{},{outcome:'fhWinner'},{return:'backhand'},{phase:'rally'},{max:'4'}]) {
      const source=[chart,repeat];
      const lines=summarize(search(catalog,source,base));
      if(!Object.keys(base).length)expect(lines.some(s=>s.top.some(v=>v.count>v.total))).toBe(true);
      for (const s of lines) for (const v of s.top) {
        const sequence=sequenceKey(catalog.players[s.id],v);
        const playlist=search(catalog,source,{...base,sequence});
        expect(playlist).toHaveLength(v.total);
        expect(playlist.filter(r=>r.p.winner===s.id)).toHaveLength(v.won);
        expect(playlist.flatMap(r=>r.hits??[])).toHaveLength(v.count);
        expect(playlist[0].hits?.[0]).toBe(v.first[1]);
      }
    }
    expect(sequenceFilter(catalog,'a-b.f.0.end')).toMatchObject({actor:0,target:'',reply:''});
    expect(search(catalog,[chart],{sequence:'a-b.f.1.x.extra'})).toEqual([]);
  });
  it('binds directions across four strokes in one point, with context on both sides',()=>{
    const found=search(catalog,[chart],{incomingTarget:'5',shot:'f',replyTarget:'3',followTarget:'1'});
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({hits:[1],leadIn:true,followUp:true});
    expect(found[0].p.row[2]).toBe('30-0');
    expect(search(catalog,[chart],{incomingTarget:'4',shot:'f',replyTarget:'3'})).toEqual([]);
  });
  it('uses the left lane for a right-hander running around the backhand',()=>{
    const preset=patterns.find(([,,q])=>q.fromZone!==undefined)![2];
    const tracked:Chart=structuredClone(chart);
    tracked.games[0][5][1][10]=[[0,0,0,null,null,null,null],[0,0,0,null,null,null,null],[28,-120,20,null,null,null,null]];
    expect(search(catalog,[tracked],preset)).toMatchObject([{hits:[2]}]);
    tracked.games[0][5][1][10]![2][0]=-28;
    expect(search(catalog,[tracked],preset)).toHaveLength(0);
  });
  it('compares adjacent frame times and skips points without timing evidence',()=>{
    const timed:Chart=structuredClone(chart);
    timed.m.videoFps=[50,1]; timed.m.frames=1;
    timed.games[0][5][1][9]=[111,325,[125,154,202],[143,184,null],0];
    expect(search(catalog,[timed],{arriveMax:'580',minTempo:'960'})).toMatchObject([{hits:[1],leadIn:true}]);
    expect(search(catalog,[timed],{arriveMax:'579'})).toEqual([]);
    expect(search(catalog,[timed],{arriveMin:'960'})).toMatchObject([{hits:[2]}]);
    expect(filterMatches(catalog,{arriveMin:'500'})).toHaveLength(0);
  });
});

describe('Chart selection',()=>{
  it('uses the selected recording rate for evidence, tactical filters and export',()=>{
    const copy:Chart=structuredClone(chart);
    const {m,games:gs}=copy;
    m.videoFps=[30000,1001];
    m.alternateVideo={...m.video!,id:'bbbbbbbbbbb',fps:[30,1]};
    m.frames=2;
    const [first,second]=gs[0][5];
    first[6]=[300,501,'frames'];
    first[9]=[90,150,[100],[null],0];
    second[6]=[0,400,'frames',1];
    second[9]=[0,120,[8,32,62],[23,51,null],1];
    const data={...catalog,matches:[m]};
    validateIndex(data);
    validateGames(m,gs);
    const out=studyFile(data,copy).points;
    expect(out[0].clip?.fps).toEqual([30000,1001]);
    expect(out[1].clip?.fps).toEqual([30,1]);
    expect(out[1].hits[1].timing?.toReply).toBeCloseTo(1);
    expect(search(data,[copy],{arriveMax:'800'})).toMatchObject([{hits:[1]}]);
    m.alternateVideo.fps=[25,1];
    expect(()=>validateGames(m,gs)).toThrow();
    m.alternateVideo.fps=[30,0];
    expect(()=>validateIndex(data)).toThrow();
  });
  it('keeps lower-rate source time without manufacturing intermediate frames',()=>{
    const copy:Chart=structuredClone(chart);
    copy.m.videoFps = [10,1];
    copy.m.frames = 1;
    const r=copy.games[0][5][1];
    r[6]=[230,650,'frames'];
    r[9]=[23,65,[24,32,45],[29,41,null],0];
    const data={...catalog,matches:[copy.m]};
    expect(validateIndex(data)).toBe(data);
    expect(()=>validateGames(copy.m,copy.games)).not.toThrow();
    expect(search(data,[copy],{arriveMax:'800'})).toMatchObject([{hits:[1]}]);
    expect(search(data,[copy],{arriveMax:'799'})).toEqual([]);
    // The 2010 Toronto excerpt runs at 8 fps. Preserve a 1.0 s interval.
    copy.m.videoFps=[8,1];
    r[6]=[288,813,'frames'];
    expect(validateIndex(data)).toBe(data);
    expect(()=>validateGames(copy.m,copy.games)).not.toThrow();
    expect(search(data,[copy],{arriveMax:'1000'})).toMatchObject([{hits:[1]}]);
    expect(search(data,[copy],{arriveMax:'999'})).toEqual([]);
    copy.m.videoFps=[7,1];
    expect(()=>validateIndex(data)).toThrow();
    copy.m.videoFps=[10,0];
    expect(()=>validateIndex(data)).toThrow();
  });
  it('keeps original point IDs and service sides when skipping rallies outside a length band',()=>{
    const picked=Array.from(points(chart,3,3));
    expect(picked.map(p=>[p.n,p.within,p.side])).toEqual([[2,1,'ad'],[4,3,'ad']]);
    expect(picked).toEqual(Array.from(points(chart)).filter(p=>p.length===3));
    expect(search(catalog,[chart],{min:'3',max:'3',after:'ace'}).map(r=>r.p.n)).toEqual([2]);
    const subset:Chart={...chart,m:{...sample,sparse:true},games:[
      [1,2,2,0,0,[[1,1,'40-AD',1,'4*'],[1,1,'40-40',2,'6b2*'],[1,0,'AD-40',1,'4b3*']]],
      [2,6,6,1,0,[[0,0,'5-6',1,'4*'],[1,0,'6-6',1,'6b3*']]],
    ]};
    expect(Array.from(points(subset)).map(p=>[p.pressure,p.side])).toEqual([
      ['break','ad'],['even','deuce'],['hold','ad'],['breaker','ad'],['breaker','deuce'],
    ]);
  });
  it('allows the referenced retirement report but not arbitrary publisher pages',()=>{
    const withReport=(citation:string)=>({...catalog,matches:[{...sample,citation}]});
    expect(()=>validateIndex(withReport('https://www.sportsnet.ca/tennis/rome-masters-0-3/'))).not.toThrow();
    expect(()=>validateIndex(withReport('https://www.sportsnet.ca/tennis/other/'))).toThrow();
  });
  it('resolves only enumerated publisher clips, without assuming YouTube timestamps',()=>{
    const official=(id:string):Match=>({...sample,video:{...sample.video!,id,provider:'usopen'}});
    expect(videoUrl(official('3e2cf1c-00ab61c0013'),[1222,1270,'score'])).toBe('https://www.usopen.org/en_US/video/watch/2016/dominic-thiem-vs-juan-martin-del-potro/3e2cf1c-00ab61c0013');
    expect(videoUrl(official('0139984027e8000006e0'))).toBe('https://ustadownload.edgesuite.net/http/2012/HIG_20120905_E0_EN_512x288_332kbps_novakdjokovicvsstanislaswawrinka.mp4');
    const cctv=(id:string):Match=>({...sample,video:{...sample.video!,id,provider:'cctv'}});
    expect(videoUrl(cctv('VIDE1407366725425384'),[8208,8440,'frames'])).toBe('https://sports.cctv.com/2014/08/07/VIDE1407366725425384.shtml');
    expect(videoUrl(cctv('VIDE42AXBxXzCcY50Az3jFEs100909'))).toBe('https://sports.cctv.com/2010/09/09/VIDE42AXBxXzCcY50Az3jFEs100909.shtml');
    expect(videoUrl(cctv('VIDEpbg0At0RjcsdoMY34AFG100812'))).toBe('https://sports.cctv.com/2010/08/12/VIDEpbg0At0RjcsdoMY34AFG100812.shtml');
    expect(videoUrl(cctv('VIDErqiiUBeGy5ykLIlLbltz100729'))).toBe('https://sports.cctv.com/2010/07/29/VIDErqiiUBeGy5ykLIlLbltz100729.shtml');
    expect(videoUrl(cctv('VIDE1407366725425384/..'))).toBeUndefined();
    expect(videoUrl(cctv('VIDE1407366725425381'))).toBeUndefined();
    const swiss:Match={...sample,video:{...sample.video!,id:'6c557c02-c6a8-4d22-9cc1-6db21b4da521',provider:'srf'}};
    expect(videoUrl(swiss)).toBe('https://www.srf.ch/play/tv/tagesschau/video/tennis?urn=urn:srf:video:6c557c02-c6a8-4d22-9cc1-6db21b4da521');
    expect(videoUrl({...swiss,video:{...swiss.video!,id:'not-listed'}})).toBeUndefined();
    for (const id of ['3e2cf1c-00ab61c0013?t=3','aaaaaaaaaaa','__proto__','https://example.com/']) {
      expect(videoUrl(official(id))).toBeUndefined();
      expect(()=>validateIndex({...catalog,matches:[official(id)]})).toThrow();
    }
  });
  it('keeps broadcaster links on the verified publisher and refuses paths in video IDs',()=>{
    const fixture=(provider:'sky'|'dailymotion', id:string):Match=>({...sample,video:{...sample.video!,provider,id}});
    expect(videoUrl(fixture('sky','344037'))).toBe('https://video.sky.it/sport/tennis/video/tennis-djokovic-del-potro-la-partita-in-un-minuto-344037');
    expect(videoUrl(fixture('dailymotion','x8pmlov'))).toBe('https://www.dailymotion.com/video/x8pmlov');
    for(const m of [fixture('sky','344038'),fixture('dailymotion','x8pmlov/..'),
        fixture('dailymotion','x8pmlov?'),fixture('dailymotion','x8pmlov%0a')]) {
      expect(videoUrl(m)).toBeUndefined();
      expect(()=>validateIndex({...catalog,matches:[m]})).toThrow();
    }
  });
  it('uses the source clock and keeps archive identifiers in one path segment',()=>{
    const fixture:Match={...sample,video:{...sample.video!,id:'example.record-1',provider:'archive'},constructed:'broadcast'};
    expect(videoUrl(fixture,[1222,1270,'score'])).toBe('https://archive.org/details/example.record-1?start=12');
    expect(videoUrl(sample,[1222,1270,'score'])).toBe('https://www.youtube.com/watch?v=aaaaaaaaaaa&t=12s');
    for (const id of ['a/../b','a..b','bad?x=1','bad#link','bad%2fid','https://example.com/']) {
      const broken={...fixture,video:{...fixture.video!,id}};
      expect(videoUrl(broken)).toBeUndefined();
      expect(()=>validateIndex({...catalog,matches:[broken]})).toThrow();
    }
  });
  it('keeps independent clocks for multi-part recordings, including the public match file',()=>{
    const part=(page:number):NonNullable<Match['video']>=>({...sample.video!,id:'BV1abcDEF234',provider:'bilibili',page});
    const m:Match={...sample,video:part(1),alternateVideo:part(2),otherVideos:[part(3)],cues:3};
    const gs=structuredClone(games);
    gs[0][5][1][6]=[0,504,'score',1];
    gs[0][5][2][6]=[101,700,'score',2];
    validateIndex({...catalog,matches:[m]});
    validateGames(m,gs);
    expect(videoUrl(m,gs[0][5][2][6])).toBe('https://www.bilibili.com/video/BV1abcDEF234/?p=3&t=1');
    expect(studyFile(catalog,{...chart,m,games:gs}).points[1].source?.url).toContain('/?p=2&t=0');
    const two=structuredClone(gs);
    two[0][5][1][12]=[0,95,'score',2];
    validateGames(m,two);
    expect(studyFile(catalog,{...chart,m,games:two}).points[1].additionalSource?.url).toContain('/?p=3&t=0');
    two[0][5][1][12]=[0,95,'score',1];
    expect(()=>validateGames(m,two)).toThrow();
    for (const v of [part(0),part(2.4),{...part(1),id:'BV1a/../bad!'}]) {
      expect(videoUrl({...m,video:v})).toBeUndefined();
      expect(()=>validateIndex({...catalog,matches:[{...m,otherVideos:[v]}]})).toThrow();
    }
    gs[0][5][2][6]=[101,700,'score',1];
    expect(()=>validateGames(m,gs)).toThrow();
    gs[0][5][2][6]=[101,700,'score',99];
    expect(()=>validateGames(m,gs)).toThrow();
  });
  it('restarts contact frames only when the film changes and exports the local timecode',()=>{
    const copy:Chart=structuredClone(chart);
    const {m,games:gs}=copy;
    m.videoFps=[25,1];
    m.frames=2;
    m.alternateVideo={...m.video!,id:'bbbbbbbbbbb'};
    const [first,second]=gs[0][5];
    first[6]=[300,500,'frames'];
    first[9]=[75,125,[88],[null],0];
    second[6]=[0,400,'frames',1];
    second[9]=[0,100,[8,32,63],[23,51,null],1];
    validateGames(m,gs);
    const point=studyFile(catalog,copy).points[1];
    expect(point.source?.url).toBe('https://www.youtube.com/watch?v=bbbbbbbbbbb&t=0s');
    expect(point.clip).toMatchObject({startFrame:0,endExclusive:100,fps:[25,1]});
    m.frameVideo=m.alternateVideo;
    expect(()=>validateGames(m,gs)).toThrow();
    delete m.frameVideo;
    second[6]=[0,400,'frames'];
    expect(()=>validateGames(m,gs)).toThrow();
  });
  it('uses a second broadcast only where its own clock satisfies the query',()=>{
    const alt:Match={...sample,alternateVideo:{...sample.video!,provider:'archive',id:'fixture-pair',sourceType:'broadcast'}};
    const gs=structuredClone(games);
    gs[0][5][1][12]=[800,1200,'clock',1];
    const data=[{...chart,m:alt,games:gs}];
    validateGames(alt,gs);
    expect(()=>validateGames(sample,gs)).toThrow();
    expect(search(catalog,data,{source:'broadcast',cue:'score'})).toHaveLength(0);
    const hits=search(catalog,data,{source:'broadcast',cue:'clock'});
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({alternate:true,p:{n:2}});
    expect(search(catalog,data,{cue:'yes'})).toHaveLength(2);
    expect(videoUrl(alt,hits[0].p.row[12])).toBe('https://archive.org/details/fixture-pair?start=8');
  });
  it('distinguishes complete matches from clips, scores, and partial timing',()=>{
    const full={...sample,ready:6,cues:6};
    const timed={...full,frames:6};
    const c={...catalog,matches:[sample,full,timed,{...timed,excerpt:true},{...timed,sparse:true},{...full,frames:5}]};
    expect(filterMatches(c,{coverage:'complete'})).toEqual([1,2,5]);
    expect(filterMatches(c,{coverage:'timed',max:'4'})).toEqual([2]);
    expect(filterMatches(c,{coverage:'film'})).toEqual([2,3,4,5]);
    expect(filterMatches(c,{coverage:'partial'})).toEqual([3,4,5]);
    expect(filterMatches(c,{coverage:'cued'})).toEqual([0,1]);
    expect(filterMatches(c,{coverage:'all',evidence:'timed'})).toEqual([2,3,4,5]);
    expect(filterMatches(c,{coverage:'cued',evidence:'timed'})).toEqual([]);
    expect(filterMatches(c,{coverage:'timed',players:'c-d',opponents:'a-b'})).toEqual([2]);
  });
  it('keeps selected footage available to a pair without biasing broad tactic searches',()=>{
    const excerpt:Match={...sample,key:'20000102-M-Example-F-A_B-C_D',excerpt:true,sparse:true,result:'7-6(4) 4-6 6-4'};
    const withExcerpt={...catalog,matches:[sample,excerpt]};
    expect(filterMatches(withExcerpt,{max:'4'})).toEqual([0]);
    expect(filterMatches(withExcerpt,{max:'4',coverage:'all'})).toEqual([0,1]);
    expect(filterMatches(withExcerpt,{max:'4',coverage:'selected'})).toEqual([1]);
    expect(filterMatches(withExcerpt,{max:'4',players:'a-b',opponents:'c-d'})).toEqual([0,1]);
    expect(filterMatches(withExcerpt,{max:'4',match:excerpt.key})).toEqual([1]);
    expect(filterMatches(withExcerpt,{coverage:'charts'})).toEqual([0]);
    const sparse:Chart={...chart,m:excerpt,games:[
      [1,6,6,1,2,[[1,1,'3-2',1,'4*']]],
      [2,1,2,0,1,[[0,0,'15-0',1,'4*'],[0,0,'40-15',1,'6*']]],
    ]};
    expect(Array.from(points(sparse),p=>p.side)).toEqual(['ad','ad','deuce']);
    expect(setsAt(sparse,sparse.games[1])).toEqual([0,1]);
  });
  it('plays all selected strokes in list order and steps back across points',()=>{
    const q=[{p:rows[1],hits:[0,2]},{p:rows[2]}];
    expect(queueStep(q,0,0,true,-1)).toBeUndefined();
    expect(queueStep(q,0,0,true,1)).toEqual({row:0,hit:2});
    expect(queueStep(q,0,2,true,1)).toEqual({row:1,hit:0});
    expect(queueStep(q,1,0,true,-1)).toEqual({row:0,hit:2});
    expect(queueStep(q,1,0,true,1)).toEqual({row:1,hit:1});
    expect(queueStep(q,1,4,true,1)).toBeUndefined();
    expect(queueStep(q,0,0,false,1)).toEqual({row:1,hit:0});
    const p=rows[0], a=sequence(p,0);
    expect(model(p,0,a,true).frameAt(0,1.6,false).radarKph).toBeUndefined();
    expect(model(p,0,a).frameAt(0,1.6,false).radarKph).toBe(170);
  });
  it('validates the collection and rejects mismatched ranges, keys and totals',()=>{
    expect(validateIndex(catalog)).toBe(catalog);
    const withSource=(citation: string)=>validateIndex({...catalog,matches:[{...sample,citation}]});
    for(const host of ['as.com','mexico.as.com','chile.as.com','colombia.as.com']) {
      expect(withSource('https://'+host+'/resultados/tenis/sample/').matches).toHaveLength(1);
    }
    expect(withSource('https://www.tennis.com/news/articles/the-beef-bowl').matches).toHaveLength(1);
    expect(withSource('https://www.tennislive.net/atp/match/alpha-VS-beta/tour-2023/').matches).toHaveLength(1);
    for(const bad of ['www.tennis.com/other','www.tennislive.net/atp/match/alpha-VS-beta/','www.tennis.com/news/articles/a?redirect=b','other.as.com/resultados/tenis/','as.com/news/','as.com/resultados/tenis/../redirect','as.com/resultados/tenis/?other']) {
      expect(()=>withSource('https://'+bad)).toThrow();
    }
    expect(validateGames(sample,games)).toBe(games);
    expect(()=>validateGames({...sample,ready:6},games)).toThrow();
    expect(()=>validateGames({...sample,video:{...sample.video!,seconds:3}},games)).toThrow();
    expect(()=>validateIndex({...catalog,matches:[{...sample,key:'../other'}]})).toThrow();
  });
  it('treats the two groups as an unordered cross, including player zero',()=>{
    expect(filterMatches(catalog,{players:'c-d,e-f',opponents:'a-b'})).toEqual([0]);
    expect(filterMatches(catalog,{players:'c-d,a-b',opponents:'e-f'})).toEqual([]);
    expect(filterMatches(catalog,{players:'a-b',opponents:'a-b'})).toEqual([]);
    expect(filterMatches(catalog,{champion:'a-b'})).toEqual([]);
  });
  it('keeps the server, winning player and the hitter of an error distinct',()=>{
    const data=[chart];
    expect(search(catalog,data,{winner:'a-b',outcome:'fhWinner',max:'4'}).map(v=>v.p.n)).toEqual([2,6]);
    expect(search(catalog,data,{server:'a-b',outcome:'fhWinner',max:'4'}).map(v=>v.p.n)).toEqual([2]);
    expect(search(catalog,data,{outcome:'forced',actor:'a-b',phase:'last',miss:'n',winner:'c-d'})).toHaveLength(1);
    expect(search(catalog,data,{pressure:'break',attempt:'2',fault:'n',depth:'9'})).toHaveLength(1);
    expect(search(catalog,data,{maxSpeed:'180'})).toHaveLength(1);
    expect(search(catalog,data,{gameType:'hold'})).toHaveLength(4);
  });
  it('matches a reply only at the requested position immediately after the indexed shot',()=>{
    const data=[chart];
    const q={shot:'f',actor:'c-d',target:'2',reply:'s'};
    const result=search(catalog,data,q);
    expect(result.map(({p,hits})=>[p.n,hits])).toEqual([[3,[1]]]);
    expect(search(catalog,data,{...q,reply:'b'})).toEqual([]);
    expect(search(catalog,data,{shot:'volley',phase:'last',position:'net'})).toHaveLength(2);
    expect(search(catalog,data,{serve:'6',return:'b',third:'f',cue:'yes'})).toHaveLength(1);
  });
  it('preserves gap numbering and normalizes the server-first score',()=>{
    expect(sideScore(rows[5],0)).toBe('40');
    expect(setsAt(chart,rows[5].game)).toEqual([1,0]);
    expect(gameNumber(games[0])).toBe(2);
    expect(groups(search(catalog,[chart],{}),'game')).toEqual([{ start:0,size:4 },{ start:4,size:1 }]);
    const file=studyFile(catalog,chart);
    expect(file.points[4]).toMatchObject({point:5,finish:'gap',hits:[],sequence:null});
    expect(file.points[5]).toMatchObject({point:6,strokeCount:4});
    expect(file.schema).toBe('tenmulate-tour/1');
    expect(file.statistics[0].points.total).toBe(6);
  });
});
describe('Chart-based court',()=>{
  it('models unspecified errors without counting an inferred landing in search',()=>{
    const data:Chart={...chart,games:[[1,0,0,0,1,[
      [0,1,'0-0',2,'4e'],[0,0,'0-15',1,'5f#'],[0,0,'15-15',1,'6b1!@'],
      [0,0,'30-15',1,'4b2f1n*'],[0,1,'40-15',2,'6g'],[0,0,'40-30',1,'4b3d!@'],
    ]]]};
    const samples=Array.from(points(data));
    const last=(i:number,near=0)=>sequence(samples[i],near).segments.at(-1)!;
    for (const near of [0,1]) {
      for (const i of [0,1,2]) {
        const s=last(i,near);
        expect(s.modelledMiss).toBe(true);
        expect(Math.abs(s.dest.z)).toBeGreaterThan(i?11.885:6.4);
      }
      expect(last(3,near).bounce).not.toBeNull();
      expect(Math.abs(last(4,near).dest.z)).toBeLessThan(6.4);
    }
    expect(samples.map(p=>strokes(p).at(-1)!.miss)).toEqual(['e','e','!','','g','d']);
    for (const [miss,n] of Object.entries({e:2,'!':1,d:1,n:0,g:1}))
      expect(search(catalog,[data],{miss})).toHaveLength(n);
    expect(search(catalog,[data],{ending:'miss'})).toHaveLength(5);
    expect(studyFile(catalog,data).points[1].hits.at(-1)?.error).toBe('e');
  });
  it('does not create a bounce before a volley, and holds the ball after hitting the net',()=>{
    expect(sequence(rows[3],0).segments[1].bounce).toBeNull();
    const arc=sequence(rows[2],0);
    const net=arc.segments.at(-1)!;
    expect(net.bounce).toBeNull();
    const stop=model(rows[2],0,arc).frameAt(arc.duration*1000,1.7,true);
    expect(stop.ball?.z).toBeLessThan(0);
    expect(stop.motion).toBeNull();
  });
  it('shapes a chart-only rally around depth and stroke type without adding observations',()=>{
    const run=(code:string)=>{
      const p={...rows[1],row:[...rows[1].row] as typeof rows[1]['row']};
      p.row[4]=code;
      const before=JSON.stringify(p);
      const result=sequence(p,p.server).segments;
      expect(JSON.stringify(p)).toBe(before);
      return result;
    };
    const short=run('6b27f1*'), deep=run('6b29f1*');
    expect(Math.abs(short[2].hit.z)).toBeLessThan(Math.abs(deep[2].hit.z)-1);
    const drop=run('6u2f-1*'), volley=run('6b2v1*');
    expect(drop[1].bounce).not.toBeNull();
    expect(drop[1].duration).toBeGreaterThan(volley[1].duration);
    expect(Math.abs(drop[2].hit.z)).toBeLessThan(6.4);
    expect(volley[1].bounce).toBeNull();
    expect(Math.abs(volley[2].hit.z)).toBeLessThan(6.4);
    const soft=run('6s29f1*');
    expect(soft[1].duration).toBeGreaterThan(deep[1].duration);
  });
  it('uses the shared POV controls without changing the path, the map or 3D',()=>{
    const p=rows[2], near=p.server, seq=sequence(p,near);
    const shared=model(p,near,seq), fixed=model(p,near,seq,false,{
      ...defaultEye,fov:71,tracking:0,height:1.8,footwork:0,splitStep:0,
    });
    const t=seq.segments[1].start*1000+134;
    expect(fixed.frameAt(t,1.6,false).camera).toMatchObject({fov:71,eyeHeight:1.8});
    const still=fixed.frameAt(t,1.6,true), moving=shared.frameAt(t,1.6,true);
    expect(still.ball).toEqual(moving.ball);
    expect(still.mark).toEqual(moving.mark);
    expect(still.camera).not.toEqual(moving.camera);
    expect(shared.frameAt(t,1.6,true,homeOrbit)).toEqual(fixed.frameAt(t,1.6,true,homeOrbit));
    const flat=model(p,near,seq,false,{...defaultEye,splitStep:0,footwork:0});
    const split=model(p,near,seq,false,{...defaultEye,splitStep:1,footwork:0});
    expect(Math.abs(split.frameAt(t,1.6,false).camera.eyeHeight-flat.frameAt(t,1.6,false).camera.eyeHeight)).toBeGreaterThan(.01);
  });
  it('never pre-turns or zooms for a hidden destination, even when predicting a serve',()=>{
    const p=rows[1];
    for(const i of [0,1]){
      const original=sequence(p,i), altered=sequence(p,i);
      const cut=original.segments[i].start;
      const s=altered.segments[i];
      s.dest={x:-5,y:0,z:8};
      s.evaluate=()=>({x:-6,y:5,z:5});
      if(altered.segments[i+1])altered.segments[i+1].hit={x:6,y:2,z:4};
      const eye={...defaultEye,targetFocus:2,opponentFocus:0};
      for(const t of [Math.max(0,cut-.1),Math.max(0,cut-.22)]){
        const at=(seq:typeof original,hold?:number)=>model(p,i,seq,true,eye,hold).frameAt(t*1000,1.32,false).camera;
        expect(at(original,i)).toEqual(at(altered,i));
        expect(at(original)).not.toEqual(at(altered));
      }
    }
  });
  it('mirrors every segment, connects contacts and keeps the camera deterministic on seeks',()=>{
    for(const p of rows.filter(r=>r.length)){
      const a=sequence(p,0), b=sequence(p,1);
      expect(a.segments.length).toBe(strokes(p).length);
      const reader=model(p,0,a);
      for(const [i,s] of a.segments.entries()){
        const other=b.segments[i];
        const land=s.evaluate(s.duration);
        expect(land.x).toBeCloseTo(-other.evaluate(other.duration).x);
        expect(land.z).toBeCloseTo(-other.evaluate(other.duration).z);
        if (i+1<p.length)expect(s.contact).toEqual(a.segments[i+1].hit);
        const probe=s.start*1000+50;
        const first=reader.frameAt(probe,1.6,true);
        expect(first.ball).not.toBeNull();
        reader.frameAt(0,1.6,false);
        expect(reader.frameAt(probe,1.6,true)).toEqual(first);
      }
    }
  });
  it('disambiguates unnamed team ties by year, round and pairing, in either order',()=>{
    const host = (year:number, stage:string, a:number, b:number) => suggestedCourt({
      ...sample, key:year+sample.key.slice(4), surface:'Hard', event:'Davis Cup World Group '+stage, a, b,
    });
    expect(host(2009,'R1',1,2)).toBe('benidorm-clay');
    expect(host(2009,'R1',13,9)).toBe('birmingham-indoor');
    expect(host(2009,'R1',9,13)).toBe('birmingham-indoor');
    expect(host(2016,'SF',3,14)).toBe('glasgow-indoor');
    expect(host(2018,'R1',6,8)).toBe('riverbank-arena');
    expect(host(2018,'R1: GER vs AUS',8,6)).toBe('riverbank-arena');
    expect(host(2018,'R1: AUS vs USA',8,6)).not.toBe('riverbank-arena');
    expect(host(2018,'R1',1,2)).not.toBe('riverbank-arena');
    expect(host(2018,'QF',2,6)).toBe('valencia-ring');
    expect(host(2018,'QF',1,2)).not.toBe('valencia-ring');
    expect(host(2017,'QF',2,6)).not.toBe('valencia-ring');
    expect(host(2018,'SF',2,6)).not.toBe('valencia-ring');
    expect(host(2009,'R1: USA vs SUI',1,2)).toBe('birmingham-indoor');
  });
  it('locates the relocated 2020 summer match without moving other draws',()=>{
    const venue = (year:number, a:number, b:number) => suggestedCourt({
      ...sample,key:year+sample.key.slice(4),event:'Cincinnati Masters',surface:'Hard',a,b,
    });
    expect(venue(2020,6,3)).toBe('queens-grandstand');
    expect(venue(2020,3,6)).toBe('queens-grandstand');
    expect(venue(2020,1,2)).not.toBe('queens-grandstand');
    expect(venue(2021,6,3)).toBe('river-arena');
  });
  it('selects venue eras and lets the caller override them',()=>{
    const finals={...sample,event:'Tour Finals',surface:'Hard'};
    const at=(year:number)=>suggestedCourt({...finals,key:year+sample.key.slice(4)});
    expect([at(2008),at(2015),at(2024)]).toEqual(['petal-stadium','london-indoor','indoor-finals']);
    const venue = (year: number, event: string) => suggestedCourt({...sample, event, key:year+sample.key.slice(4)});
    expect([at(2003),at(2004),at(2005)]).toEqual(['houston-hard','houston-hard','petal-stadium']);
    expect(venue(2004,'Davis Cup World Group F')).toBe('seville-04');
    expect(venue(2011,'Davis Cup WG F ESP vs ARG')).toBe('seville-11');
    expect(venue(2011,'Davis Cup Finals')).not.toBe('seville-11');
    expect(venue(2008,'Davis Cup WG SF: ESP vs USA')).toBe('madrid-ring');
    expect(venue(2018,'Davis Cup WG QF: ESP vs GER')).toBe('valencia-ring');
    expect(venue(2009,'Davis Cup WG R1: ESP vs SRB')).toBe('benidorm-clay');
    expect(venue(2011,'Davis Cup WG SF: SRB vs ARG')).toBe('belgrade-indoor');
    expect(venue(2017,'Davis Cup WG R1: RUS vs SRB')).toBe('nis-indoor');
    expect(venue(2016,'Davis Cup WG SF: GBR vs ARG')).toBe('glasgow-indoor');
    expect(venue(2009,'Davis Cup WG R1: USA vs SUI')).toBe('birmingham-indoor');
    expect(venue(2023,'Davis Cup QLS R1 GER vs SUI')).toBe('trier-indoor');
    expect(venue(2023,'Davis Cup QLS R1: SUI vs GER')).toBe('trier-indoor');
    expect(venue(2023,'Davis Cup QLS R1 GER vs AUT')).not.toBe('trier-indoor');
    expect(venue(2024,'Davis Cup QLS R1 GER vs SUI')).not.toBe('trier-indoor');
    expect(venue(2016,'Buenos Aires')).toBe('buenos-aires-clay');
    expect(venue(2012,'Estoril')).toBe('estoril-clay');
    expect(venue(2008,'Los Angeles')).toBe('los-angeles-hard');
    expect(venue(2002,'Sydney')).toBe('sydney-open');
    expect(venue(2017,'Eastbourne')).toBe('eastbourne-grass');
    expect(venue(2023,'Adelaide 1')).toBe('adelaide-hard');
    expect(venue(2017,'Davis Cup World Group R1 SRB vs RUS')).toBe('nis-indoor');
    expect(venue(2017,'Davis Cup WG R1: ESP vs SRB')).not.toBe('nis-indoor');
    expect(venue(2012,'Estoril Open')).not.toBe('estoril-clay');
    expect(venue(2021,'ATP Cup')).toBe('hard-open-arena');
    expect(venue(2018,'Eastbourne')).toBe('eastbourne-grass');
    expect(venue(2019,'Antwerp')).toBe('antwerp-indoor');
    expect(venue(2008,'Marseille')).not.toBe('marseille-indoor');
    expect(venue(2020,'Marseille')).toBe('marseille-indoor');
    expect(venue(2021,'Marseille')).toBe('marseille-indoor');
    expect(venue(2022,'Metz')).toBe('metz-indoor');
    expect(venue(2022,'Sofia')).toBe('sofia-indoor');
    expect(venue(2020,'Cologne 2')).toBe('cologne-indoor');
    const cup=(round:string,event='Davis Cup Finals')=>suggestedCourt({...sample,event,round,key:'20231125'+sample.key.slice(8)});
    expect(cup('SF')).toBe('malaga-indoor');
    expect(cup('RR','Davis Cup Finals SF: ITA vs SRB')).toBe('malaga-indoor');
    expect(cup('RR')).not.toBe('malaga-indoor');
    expect(venue(2007,'Australian Open')).toBe('melbourne-green');
    expect(venue(2008,'Australian Open')).toBe('hard-open-arena');
    expect(venue(2018,'Roland Garros')).toBe('classic-clay');
    expect(venue(2019,'Roland Garros')).toBe('clay-sunset-arena');
    expect(venue(2015,'US Open')).toBe('metropolitan-open');
    expect(venue(2016,'US Open')).toBe('metropolitan-hard');
    expect(venue(2008,'Madrid Masters')).toBe('iberian-indoor');
    const madrid = (year:number) => suggestedCourt({...sample, event:'Madrid Masters', surface:'Clay', key:year+sample.key.slice(4)});
    expect([madrid(2009),madrid(2012),madrid(2013)]).toEqual(['metal-clay','blue-clay','metal-clay']);
    expect(venue(2017,'Halle')).toBe('westphalia-grass');
    expect(venue(2017,'Queens Club')).toBe('club-grass');
    expect(venue(2011,"Queen's Club")).toBe('club-grass');
    expect(venue(2023,'Us Open')).toBe('metropolitan-hard');
    expect([venue(2021,'Acapulco'),venue(2022,'Acapulco')]).toEqual(['pacific-arena','pacific-bowl']);
    expect([venue(2021,'Stockholm'),venue(2022,'Stockholm')]).toEqual(['nordic-charcoal','nordic-indoor']);
    expect(venue(2018,'Laver Cup')).toBe('exhibition-black');
    expect(venue(2022,'Laver Cup')).not.toBe('exhibition-black');
    expect(venue(2018,'St. Petersburg')).toBe('neva-indoor');
    expect(venue(2016,'St Petersburg')).toBe('neva-indoor');
    expect(venue(2021,'NextGen Finals')).toBe('milan-indoor');
    expect(venue(2023,'NextGen Finals')).not.toBe('milan-indoor');
    expect(venue(2005,'Davis Cup WG PO SUI vs GBR')).toBe('lake-clay');
    expect(venue(2006,'Davis Cup WG PO: SUI vs SCG')).toBe('lake-indoor');
    expect(venue(2006,'Davis Cup WG PO: ITA vs ESP')).not.toBe('lake-indoor');
    expect(suggestedCourt({...sample,key:'20060922-M-Example-RR-A_B-C_D',event:'Davis Cup World Group PO'})).toBe('lake-indoor');
    expect(venue(2004,'Bangkok')).toBe('pavilion-indoor');
    expect(venue(2007,'San Jose')).toBe('valley-indoor');
    expect(venue(2011,'Memphis')).toBe('bluff-indoor');
    const clayVenue = (event:string,year:number) => suggestedCourt({...sample,event,surface:'Clay',key:year+sample.key.slice(4)});
    expect(clayVenue('Stuttgart',2007)).toBe('hill-clay');
    expect(clayVenue('Nice',2016)).toBe('riviera-clay');
    expect(clayVenue('Umag',2022)).toBe('adriatic-clay');
    expect(clayVenue('Munich',2022)).toBe('bavarian-clay');
    expect(clayVenue('Munich',2025)).not.toBe('bavarian-clay');
    expect(venue(2017,'Washington')).toBe('capital-hard');
    expect(venue(2018,'Miami Masters')).toBe('island-arena');
    expect(venue(2019,'Miami Masters')).toBe('canopy-arena');
    expect(venue(2024,'Paris Masters')).toBe('paris-indoor');
    expect(venue(2025,'Paris Masters')).toBe('arch-indoor');
    expect(venue(2011,'Tokyo')).toBe('bay-stadium');
    expect(venue(2022,'Astana')).toBe('steppe-indoor');
    expect(venue(2024,'Brisbane')).toBe('riverbank-arena');
    const games = (year: number) => venue(year,'Olympics');
    expect([2008,2012,2016,2021,2024].map(games)).toEqual([
      'lotus-stadium','grass-center-court','lagoon-arena','bay-blue','clay-sunset-arena',
    ]);
    expect(venue(2015,'Stuttgart')).not.toBe('hill-grass');
    expect(suggestedCourt({...sample,key:'2016'+sample.key.slice(4),event:'Stuttgart',surface:'Grass'})).toBe('hill-grass');
    expect(venue(2018,'Canada Masters')).toBe('maple-arena');
    expect(venue(2019,'Canada Masters')).toBe('park-arena');
    expect(venue(2021,'Canada Masters')).toBe('maple-arena');
    expect(venue(2024,'Canada Masters')).toBe('park-arena');
    expect(venue(2010,'Beijing')).not.toBe('diamond-stadium');
    expect(venue(2011,'Beijing')).toBe('diamond-stadium');
    expect(venue(2026,'Nitto ATP Finals')).toBe('indoor-finals');
    expect(venue(2026,'China Open')).toBe('diamond-stadium');
    expect(venue(2026,'Rolex Shanghai Masters')).toBe('petal-stadium');
    expect(venue(2024,'Paris Olympics')).toBe('clay-sunset-arena');
    expect(venue(2021,'Rotterdam')).toBe('rotterdam-indoor');
    expect(venue(2020,'Vienna')).toBe('vienna-indoor');
    expect(venue(2023,'Erste Bank Open')).toBe('vienna-indoor');
    expect(venue(2013,'Acapulco')).not.toBe('pacific-arena');
    expect(venue(2021,'Acapulco')).toBe('pacific-arena');
    expect(venue(2022,'Acapulco')).not.toBe('pacific-arena');
    expect(suggestedCourt({...sample,event:'Barcelona',surface:'Clay'})).toBe('garden-clay');
    expect(suggestedCourt({...sample,event:'Hamburg Masters',surface:'Clay'})).toBe('canopy-clay');
    const team=(year:number, event:string, round:string, a=6, b=12)=>
      suggestedCourt({...finals,key:year+sample.key.slice(4),event,round,a,b});
    expect(team(2020,'ATP Cup','RR')).toBe('riverbank-arena');
    expect(team(2020,'Atp Cup','RR',12,8)).toBe('riverbank-arena');
    expect(team(2020,'ATP Cup','RR',1,2)).not.toBe('riverbank-arena');
    expect(team(2020,'Atp Cup','SF')).toBe('harbour-arena');
    expect(team(2021,'ATP Cup','SF')).not.toBe('harbour-arena');
    expect(team(2024,'United Cup','QF')).toBe('harbour-arena');
    expect(team(2024,'United Cup','QF',1,2)).not.toBe('harbour-arena');
    expect(venue(2009,'Doha')).toBe('dune-arena');
    expect(venue(2013,'Basel')).toBe('basel-indoor');
    expect(venue(2010,'Dubai')).toBe('oasis-arena');
    expect(suggestedCourt({...sample,event:'Rome Masters'})).toBe('roman-clay');
    expect(suggestedCourt({...sample,event:'Wimbledon',surface:'Grass'})).toBe('grass-center-court');
  });
});

describe('court zones',()=>{
  const spatial:Chart={i:0,m:sample,games:[[1,0,0,0,1,[
    [0,0,'0-0',1,'4b1f1b1f1*',0,null,null,null,null,[
      [0,-120,50,10,30,21,51],[-18,124,23,0,26,29,-105],[31,-141,18,null,null,-30,88],
      [-20,110,22,null,null,29,-103],[32,-127,18,null,null,10,109],
    ]],
    [0,1,'15-0',1,'5f1s1f2*',0,null,null,null,null,null,null,null,[
      [0,null,-4,11,7],[-9,28,5,-20,6],[6,-25,null,null,0],null,
    ]],
    [0,0,'15-15',1,'6b3f*',0,null,null,null,null,null,null,null,null,[
      null,[2,53,-9,-43,1,55,1,-32,null],null,
    ]],
  ]]]};
  const c=catalog;
  const from='a-b.rally.track.incoming.1.deep',to='a-b.rally.track.bounce.3.mid';
  it('uses one hitter-facing frame and separates stance, contact and bounce sources',()=>{
    const ps=search(c,[spatial],{}).map(v=>v.p);
    expect(zoneAt(ps[0],1,'track','incoming')).toMatchObject({x:-2.1,z:-5.1,lane:'3',depth:'short'});
    expect(zoneAt(ps[0],1,'track','contact')).toMatchObject({x:1.8,z:-12.4,lane:'1',depth:'behind'});
    expect(zoneAt(ps[0],1,'track','stance')).toBeUndefined();
    expect(zoneAt(ps[1],0,'film','stance')).toBeUndefined();
    expect(zoneAt(ps[1],1,'film','contact')).toBeUndefined();
    expect(zoneAt(ps[1],1,'film','stance')).toMatchObject({x:4.5,z:-14,lane:'1',depth:'back'});
    expect(zoneAt(ps[2],1,'hand','contact')).toMatchObject({x:-.5,z:-13.25});
    expect(zoneAt(ps[2],1,'hand','stance')).toMatchObject({x:-.25,z:-13.75});
    expect(zoneAt(ps[2],1,'hand','bounce')).toMatchObject({x:2.25,z:10.75});
    expect(search(c,[chart],{zone:from})).toEqual([]);
  });
  it('reopens the same decision with an incoming bounce, contact cell and height',()=>{
    const ps=search(c,[spatial],{}).map(v=>v.p);
    const p=ps[0], zones=decisionZones(c,p,2);
    expect(zones).toEqual({
      'track-incoming':{zone:from},
      'track-contact':{zone:'a-b.rally.track.contact.1.back'},
    });
    const options={...zones,...refinements(p,2)};
    expect(options.height).toEqual({minHeight:'70',maxHeight:'110'});
    const q=narrowChoices(situation(c,p,2,'match'),options,
      ['track-incoming','track-contact','height','surface']);
    expect(q.zone).toBe(from+'~a-b.rally.track.contact.1.back');
    expect(q.surface).toBeUndefined();
    expect(search(c,[spatial],q).map(r=>r.hits)).toEqual([[2]]);
    expect(compare(c,[spatial],q)).toMatchObject({total:1,points:1,won:1,matches:1});
    expect(search(c,[spatial],{...q,maxHeight:'89'})).toEqual([]);
    expect(decisionZones(c,p,0)).toEqual({'track-contact':{zone:'a-b.serve.track.contact.2.behind'}});
    expect(decisionZones(c,ps[1],1)).toEqual({});
    const hand=decisionZones(c,ps[2],1);
    expect(hand).toEqual({
      'hand-contact':{zone:'c-d.return.hand.contact.2.behind'},
      'hand-stance':{zone:'c-d.return.hand.stance.2.behind'},
    });
    const both=narrowChoices(situation(c,ps[2],1,'match'),hand,Object.keys(hand));
    expect(search(c,[spatial],both).map(r=>r.hits)).toEqual([[1]]);
    expect(search(c,[chart],both)).toEqual([]);
    expect(decisionZones(c,rows[1],2)).toEqual({});
  });
  it('keeps simultaneous conditions separate from redundant lane constraints',()=>{
    const keys=['contact','incoming','height','track-incoming'];
    const cell=toggleChoice(keys,'track-contact');
    expect(cell).toEqual(['incoming','height','track-incoming','track-contact']);
    expect(toggleChoice(cell,'contact')).toEqual(['incoming','height','track-incoming','contact']);
    expect(toggleChoice(cell,'track-contact')).toEqual(['incoming','height','track-incoming']);
    expect(toggleChoice(cell,'hand-incoming')).toEqual(['incoming','height','track-contact','hand-incoming']);
    expect(toggleChoice(cell,'bounce')).toEqual(['incoming','height','track-contact','bounce']);
    const p=[...points(spatial)][0];
    p.row=[...p.row];
    p.row[11]=[2130,'Kick',false];
    expect(refinements(p,0).spin).toBeUndefined();
    expect(refinements(p,1).spin).toEqual({spin:'Kick'});
    expect(refinements(p,2).spin).toBeUndefined();
  });
  it('intersects conditions at the same contact and keeps the point denominator',()=>{
    const found=search(c,[spatial],{zone:from});
    expect(found.map(r=>[r.hits,r.leadIn])).toEqual([[[2,4],true]]);
    const plot=summarize(found,c).find(a=>a.id===0)!.plots.get('rally.track.incoming')!;
    expect(plot.cells.get('1.deep')).toMatchObject({count:2,points:1,wins:1});
    const zone=addZone(from,to);
    expect(search(c,[spatial],{zone}).map(r=>r.hits)).toEqual([[2]]);
    expect(search(c,[spatial],{zone,outcome:'winner'})).toEqual([]);
    expect(removeZone(zone,to)).toBe(from);
    expect(filterMatches({...c,matches:[{...sample,excerpt:true}]},{zone})).toEqual([0]);
    for(const bad of [from+'.more',from+'~'+from,'e-f.serve.track.incoming.1.deep','a-b.return.film.contact.1.inside',
      to+'~c-d.rally.track.contact.1.front','a-b.rally.track.bounce.4.mid','a-b.rally.hand.contact.1.deep']) {
      expect(readZones(c,bad)).toBeUndefined();
      expect(filterMatches(c,{zone:bad})).toEqual([]);
      expect(search(c,[spatial],{zone:bad})).toEqual([]);
    }
    for(const base of [{},{zone:from},{actor:'a-b'},{attempt:'1'},{outcome:'winner'},{return:'backhand'}]) {
      const lines=summarize(search(c,[spatial],base),c);
      for(const s of lines)for(const board of s.plots.values())for(const cell of board.cells.values()) {
        const zone=addZone(base.zone,zoneKey(c.players[s.id],cell));
        const rows=search(c,[spatial],{...base,zone});
        expect(rows.length).toBe(cell.points);
        expect(rows.filter(r=>r.p.winner===s.id)).toHaveLength(cell.wins);
        expect(rows.flatMap(r=>r.hits!)).toHaveLength(cell.count);
      }
    }
  });
});

describe('direction matrices',()=>{
  const c:Catalog={...catalog,hands:['R','L','R']};
  const long:Chart={i:1,m:{...sample,key:'20000305-M-Example-F-A_B-C_D'},games:[[1,0,0,0,1,[
    [0,0,'0-0',1,'4b1f1b1f1*'],
    [0,1,'15-0',1,'5f1s1f2*'],
    [0,0,'15-15',1,'6b3f*'],
  ]]]};
  it('shows repeated visits, unique points and missing directions separately',()=>{
    const found=search(c,[long],{});
    const a=summarize(found,c).find(v=>v.id===0)!.routes;
    expect(a.serve.cells.get('deuce.4')).toMatchObject({ count:1,points:1,wins:1 });
    expect(a.serve.cells.get('ad.5')).toMatchObject({ count:1,points:1,wins:0 });
    expect(a.rally).toMatchObject({eligible:4,mapped:3});
    expect(a.rally.cells.get('forehand.backhand')).toMatchObject({count:3,points:2,wins:1});
    expect(a.rally.cells.size).toBe(1);
    const route='a-b.rally.forehand.backhand';
    expect(search(c,[long],{route}).map(r=>[r.p.n,r.hits,r.leadIn])).toEqual([[1,[2,4],true],[2,[2],true]]);
    expect(search(c,[long],{route,ending:'win'}).map(r=>r.hits)).toEqual([[2,4]]);
    expect(search(c,[long],{route,outcome:'winner'}).map(r=>r.hits)).toEqual([[4]]);
    expect(search(c,[long],{route:'c-d.return.4.forehand'}).map(r=>r.hits)).toEqual([[1]]);
    expect(search(c,[long],{route:'a-b.serve.ad.5'}).map(r=>r.hits)).toEqual([[0]]);
    expect(search(c,[long],{route:'a-b.rally.unknown.backhand'})).toEqual([]);
    expect(search(c,[long],{route:'a-b.serve.ad.5.extra'})).toEqual([]);
    expect(filterMatches(c,{route:'e-f.serve.ad.5'})).toEqual([]);
    expect(filterMatches({...c,matches:[{...sample,excerpt:true}]},{route:'a-b.serve.ad.5'})).toEqual([0]);
  });
  it('re-opens only the charted contacts counted in the selected cell',()=>{
    const source=[chart,long];
    for(const base of [{},{actor:'a-b'},{min:'3',phase:'last'},{attempt:'1'},{third:'f'},{outcome:'winner'},{return:'backhand'},{phase:'rally',target:'known'},{sequence:'a-b.f.1.end'}]) {
      const lines=summarize(search(c,source,base),c);
      for(const s of lines)for(const board of Object.values(s.routes))for(const cell of board.cells.values()) {
        const route=routeKey(c.players[s.id],cell);
        const children=search(c,source,{...base,route});
        expect(children.length).toBe(cell.points);
        expect(children.filter(r=>r.p.winner===s.id)).toHaveLength(cell.wins);
        expect(children.flatMap(r=>r.hits!)).toHaveLength(cell.count);
        expect(new Set(children.map(r=>r.p.chart.i))).toEqual(cell.matches);
      }
    }
  });
});

it('orders highlights on the source clock without rearranging points or allowing overlaps',()=>{
  const m:Match={...sample,video:{...sample.video!,sourceType:'highlights'},videoFps:[25,1],frames:2,
    games:1,points:2,ready:2,shots:2,cues:2,speeds:0};
  const seq:Game[]=[[1,0,0,0,0,[
    [0,0,'0-0',1,'4*',0,[600,1000,'frames'],null,null,[150,250,[168],[178],0]],
    [0,0,'15-0',1,'6*',0,[100,500,'frames'],null,null,[25,125,[32],[41],0]],
  ]]];
  expect(validateGames(m,seq)).toBe(seq);
  expect(seq[0][5][0][6]?.[0]).toBe(600);
  expect(()=>validateGames({...m,video:sample.video},seq)).toThrow();
  seq[0][5][1][6]=[100,604,'frames'];
  seq[0][5][1][9]=[25,151,[32],[41],0];
  expect(()=>validateGames(m,seq)).toThrow();
});
