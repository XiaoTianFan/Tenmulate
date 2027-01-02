import { clipIndex, readClips } from './clips';
import { readZones, zoneAt } from './zones';
import { phaseOf, readRoute, routeAt } from './routes';
import { adjacent, matchContext, type PointContext } from './betweenPoints';
import { clearance, depthOf, elapsed, filmLane, shotLane, stanceBand } from './measure';
import type { Catalog, Chart, Match, Marks } from './catalog';
import { targetWing, aceCredit, speedGroup, evidence, netPlayer, gameNumber, movieFor, closingGame, setsAt, opportunity, player, points, slug, strokes, type Point, type Stroke } from './chart';

/** A highlight reel can have a clock on every listed point and still be a sample. */
export const allPoints = (m: Match) => !m.sparse && !m.excerpt && !m.scoreConflict && m.points > 0 && m.ready + Object.keys(m.awards ?? {}).length === m.points;
export const allTimed = (m: Match) => allPoints(m) && m.frames === m.ready;

export const filterKeys = [
  'players','opponents','event','surface','year','round','champion','source','coverage','match','set','clips','game','gameWinner','gameType','closing','setScore',
  'after','afterPlayer','response','server','winner','pressure','chance','chanceFor','side','score','attempt','serve','fault','aceCredit','speedFrom','minSpeed','maxSpeed','min','max','outcome','miss',
  'positions','film','filmIn','filmInDepth','stanceLane','stanceDepth','filmOut','filmOutDepth','annotated','spin','minSpin','maxSpin','minNet','maxNet','minHeight','maxHeight','fromZone','toZone','landing','line',
  'minTempo','maxTempo','setup','setupTarget','shotRole','prior','incomingTarget','replyTarget','followTarget','arriveMin','arriveMax','sequence','route','zone','follow','change','ending','width','serveDepth','trackedReturn','moved','atNet','netPlayer','minRun','maxRun','return','depth','third','fourth','actor','shot','target','wing','incomingWing','phase','position','reply','cue','evidence',
] as const;
export type Key = typeof filterKeys[number];
export type Filter = Partial<Record<Key, string>>;
export const matchKeys = filterKeys.slice(0, filterKeys.indexOf('set'));
export const gameKeys = ['set', 'game', 'gameType', 'gameWinner', 'closing'] as const;
// Keep the match selection when switching between ready-made tactical queries.
export function pattern(q: Filter, part: Filter) {
  const scope: Filter={};
  for(const k of matchKeys) if(q[k])scope[k]=q[k];
  return {...scope,...(q.clips?{clips:q.clips}:{}),...part};
}
export const patterns: [string,string,Filter][]=[
  ['Forehand winner ≤ 4','四拍内正手制胜',{max:'4',outcome:'fhWinner'}],
  ['T serve + forehand','内角发球抢正手',{serve:'6',third:'f'}],
  ['Attack second serve','抢二发上网',{attempt:'2',phase:'2',position:'approach'}],
  ['Deep return +1','深接发后第四拍',{depth:'9',phase:'4'}],
  ['Slice → forehand','切削后对手正手',{shot:'slice',reply:'f'}],
  ['Change direction','相持变线',{phase:'rally',change:'switch'}],
  ['Approach → volley','上网后截击',{position:'approach',follow:'volley'}],
  ['Server wins at net','发球方上网得分',{atNet:'serverWin'}],
  ['Receiver wins at net','接发方上网得分',{atNet:'receiverWin'}],
  ['Serving for the match','发球胜赛局',{closing:'forMatch'}],
  ['Serving to stay in','非保不可的发球局',{closing:'stayMatch'}],
  ['Match point saved','挽救赛点',{chance:'matchSaved'}],
  ['Break point save','化解破发点',{pressure:'break',phase:'1',ending:'win'}],
  ['After missing match point','错过赛点后',{after:'matchMissed'}],
  ['Consecutive errors','连续击球失误',{after:'miss',response:'miss'}],
  ['Bounce back after 2 losses','连丢两分后得分',{after:'lostRun',response:'won'}],
  ['Deep crosscourt','深区斜线',{landing:'deep',line:'cross',phase:'rally'}],
  ['Wide serve → BH return','外角发球后的反手接发',{phase:'2',incomingTarget:'4',shot:'backhand'}],
  ['Forehand from left (R)','左侧正手（右手反手位）',{phase:'rally',fromZone:'1',shot:'f'}],
  ['Reply from outside singles','单打边线外回球',{stanceLane:'outside',phase:'rally'}],
  ['Deep ball → deep reply','深球回深区',{filmInDepth:'deep',filmOutDepth:'deep',phase:'rally'}],
  ['Reply ≤ 600 ms','600 毫秒内回击',{maxTempo:'600',phase:'rally'}],
];
export const matchOnly = (q: Filter) => filterKeys.every(k => !q[k] || matchKeys.includes(k));
const numeric = (s: string | undefined) => s ? Number(s) : undefined;
const any = (a: string | undefined, b: string | number) => !a || a === String(b);
export function ids(names: string | undefined, c: Catalog) {
  return names ? names.split(',').map(n => c.players.findIndex(p => slug(p) === n)) : [];
}
export function filterMatches(c: Catalog, q: Filter, includeSelection = true) {
  const picked=q.clips?clipIndex(q.clips):undefined;
  const a = ids(q.players, c), b = ids(q.opponents, c), champs = ids(q.champion, c);
  const drill=q.sequence ? sequenceFilter(c,q.sequence) : undefined;
  const route=q.route ? readRoute(c,q.route) : undefined;
  const zones=q.zone ? readZones(c,q.zone) : undefined;
  const other = [q.server, q.winner, q.actor, q.gameWinner, q.chanceFor, q.afterPlayer, q.netPlayer].filter(Boolean).map(group => ids(group, c));
  // Keep serve-only and highlight samples out of broad tactical queries by default.
  // A statistics drill-down must preserve the exact population shown in the panel.
  const chartsOnly=q.coverage==='charts' || (!q.coverage && !q.match && !picked && q.evidence!=='counted' && q.cue!=='fragment' && q.score!=='unknown' && !matchOnly({...q,sequence:undefined,route:undefined,zone:undefined}) &&
    !(a.length===1 && b.length===1));
  const pair = (x: number, y: number) => (!a.length || a.includes(x)) && (!b.length || b.includes(y));
  return c.matches.flatMap((m, i) => {
    if(picked && !picked.matches.has(m.key)) return [];
    if(q.zone && (!zones || m.a!==zones[0].actor && m.b!==zones[0].actor))return [];
    if(q.route && (!route || m.a!==route.actor && m.b!==route.actor))return [];
    if(q.sequence && (!drill || m.a!==drill.actor && m.b!==drill.actor))return [];
    if (includeSelection && !any(q.match, m.key)) return [];
    if (q.cue==='fragment' && !m.partial) return [];
    if (q.evidence==='counted' && !m.counted) return [];
    if (m.excerpt ? chartsOnly : q.coverage==='selected') return [];
    if (q.coverage==='checked' && (!m.eventTotal || !allPoints(m))) return [];
    if (q.coverage==='complete' && !allPoints(m)) return [];
    if (q.coverage==='timed' && !allTimed(m)) return [];
    if (q.coverage==='film' && !m.frames) return [];
    if (q.coverage==='partial' && (!m.frames || allTimed(m))) return [];
    if (q.coverage==='cued' && (!m.cues || m.frames)) return [];
    if (!(pair(m.a,m.b) || pair(m.b,m.a)) || other.some(arr => !arr.includes(m.a) && !arr.includes(m.b))) return [];
    if (champs.length && !champs.includes(player(m, m.winner))) return [];
    if (!any(q.event, m.event) || !any(q.surface, m.surface) || !any(q.year, m.key.slice(0,4)) || !any(q.round, m.round)) return [];
    if (q.source === 'video' ? !m.video : q.source === 'chart' ? m.video
      : q.source && q.source!==m.video?.sourceType && q.source!==m.frameVideo?.sourceType && q.source!==m.alternateVideo?.sourceType && !m.otherVideos?.some(v=>v.sourceType===q.source)) return [];
    if ((q.cue==='frames'||q.evidence==='timed'||q.minTempo||q.maxTempo||q.arriveMin||q.arriveMax) && !m.frames) return [];
    if ((q.spin && !m.serveTypes) || ((q.minSpin||q.maxSpin) && !m.spins)) return [];
    if (needsMarks(q) && !m.positions) return [];
    if (q.annotated && !(q.annotated==='interval'?m.intervals:m.manual)) return [];
    if (needsStance(q) && !m.stances) return [];
    if (needsFilmBounce(q) && !m.filmBounces) return [];
    if (q.aceCredit && !m.aceLog) return [];
    if (q.speedFrom==='paired' && !m.radarDisplay) return [];
    if ((q.cue === 'yes' && !m.cues) || (q.minSpeed || q.maxSpeed || q.speedFrom) && !m.speeds) return [];
    if ((q.width || q.serveDepth) && !m.placement || q.trackedReturn && !m.returnDepth) return [];
    if ((q.atNet || q.netPlayer) && !m.netRecords) return [];
    if ((q.minRun || q.maxRun || q.moved) && !m.distance) return [];
    return [i];
  });
}
const shotClass: Record<string, string> = { forehand: 'frvuolhj', backhand: 'bszypmik', slice: 'rs', volley: 'vzhijk', drop: 'uy', lob: 'lm', smash: 'op' };
const kind = (s: Stroke | undefined, value?: string) => !value || !!s && (s.kind === value || (s.kind !== 'serve' && !!shotClass[value]?.includes(s.kind)));
function outcome(p: Point, choice: string) {
  if (choice === 'fhWinner' || choice === 'bhWinner') {
    if(p.end !== 'winner')return false;
    // Need only the last stroke, including its optional direction tags.
    const last=/([fbsrvzopuylmhijktq])[^fbsrvzopuylmhijktq]*$/.exec(p.row[4]);
    return last?.[1] === (choice === 'fhWinner' ? 'f' : 'b');
  }
  return p.end === choice;
}
const needsStance = (q:Filter) => !!(q.stanceLane || q.stanceDepth || q.film==='stance');
const needsFilmBounce = (q:Filter) => !!(q.filmIn || q.filmInDepth || q.filmOut || q.filmOutDepth || q.film==='bounce');
function filmedMatch(q:Filter,p:Point,i:number) {
  const marks=p.row[13];
  const x=marks?.[i]?.[0], z=marks?.[i]?.[1];
  if (needsStance(q)) {
    if(x==null || (q.stanceLane==='outside' ? Math.abs(x)/2<=4.115 : !any(q.stanceLane,filmLane(x,i))))return false;
    if(q.stanceDepth && (z==null || stanceBand(z)!==q.stanceDepth))return false;
  }
  if(q.filmIn || q.filmInDepth) {
    const incoming=marks?.[i-1];
    if(incoming?.[2]==null || incoming[3]==null || !any(q.filmIn,filmLane(incoming[2],i)) ||
      !any(q.filmInDepth,depthOf(incoming[3]/2)))return false;
  }
  if(q.filmOut || q.filmOutDepth || q.film==='bounce') {
    const outgoing=marks?.[i];
    if(outgoing?.[2]==null || outgoing[3]==null || !any(q.filmOut,filmLane(outgoing[2],i)) ||
      !any(q.filmOutDepth,depthOf(outgoing[3]/2)))return false;
  }
  return true;
}
const needsMarks = (q: Filter) => !!(q.positions || q.minNet || q.maxNet || q.minHeight || q.maxHeight ||
  q.fromZone || q.toZone || q.landing || q.line);
const inRange = (value:number | undefined | null,low?:string,high?:string) =>
  !low && !high || value!=null && value>=(numeric(low)??-Infinity) && value<=(numeric(high)??Infinity);
export function direction(m: Marks,i:number) {
  const from=shotLane(m,i,false),to=shotLane(m,i,true);
  return !to ? '' : to==='2' ? 'centre' : from==='2' ? '' : from===to ? 'line':'cross';
}
function measurementMatch(q:Filter,p:Point,i:number) {
  if (q.arriveMin||q.arriveMax) {
    const t=i>0 ? elapsed(p,i-1)?.toReply : undefined;
    if(t==null || !inRange(Math.round(t*1000),q.arriveMin,q.arriveMax))return false;
  }
  if (q.minTempo||q.maxTempo) {
    const t=elapsed(p,i)?.toReply;
    if (t==null || !inRange(Math.round(t*1000),q.minTempo,q.maxTempo)) return false;
  }
  if(q.annotated) {
    const pos=({contact:0,bounce:2,hitter:4,receiver:6,interval:8} as Record<string,number>)[q.annotated];
    if(p.row[14]?.[i]?.[pos]==null)return false;
  }
  if ((needsStance(q)||needsFilmBounce(q)) && !filmedMatch(q,p,i)) return false;
  if (!needsMarks(q)) return true;
  const m=p.row[10]?.[i];
  if (!m || !inRange(m[2]*5,q.minHeight,q.maxHeight))return false;
  if (q.minNet||q.maxNet) {
    const v=clearance(m);
    if(v==null || v<0 || !inRange(Math.round(v*100),q.minNet,q.maxNet))return false;
  }
  return any(q.fromZone,shotLane(m,i,false)) && any(q.toZone,shotLane(m,i,true)) &&
    any(q.line,direction(m,i)) && any(q.landing,m[6]==null?'':depthOf(m[6]/10));
}
export function shotMatch(ss: Stroke[], q: Filter, actors: number[], s: Stroke,p?:Point,c?:Catalog) {
  const wing=(st?:Stroke)=>st && c && p && targetWing(c,p.chart.m,st.actor,st.target);
  return (!actors.length || actors.includes(s.actor)) && kind(s, q.shot)
    && (q.target==='known' ? !!s.target : any(q.target,s.target||'unknown'))
    && (!q.wing || q.wing===wing(s)) && (!q.incomingWing || q.incomingWing===wing(ss[s.i-1]))
    && (!q.position || (q.position === 'approach' ? s.approach : q.position === 'net' ? s.net : !s.net && s.i !== 0))
    && (!q.phase || (q.phase === 'last' ? s.i === ss.length - 1 : q.phase === 'rally' ? s.i >= 2 : q.phase === 'later' ? s.i >= 4 : s.i + 1 === Number(q.phase)))
    && any(q.shotRole,s.i%2?'receiver':'server')
    && kind(ss[s.i-2],q.setup) && any(q.setupTarget,ss[s.i-2]?.target??'')
    && kind(ss[s.i-1],q.prior) && kind(ss[s.i+1],q.reply) && kind(ss[s.i+2],q.follow)
    && any(q.incomingTarget,ss[s.i-1]?.target??'') && any(q.replyTarget,ss[s.i+1]?.target??'')
    && any(q.followTarget,ss[s.i+2]?.target??'')
    && (!q.change || (s.i>=3 && !!ss[s.i-2].target && !!s.target &&
       (q.change==='repeat'?ss[s.i-2].target===s.target:ss[s.i-2].target!==s.target)))
    && (!p || measurementMatch(q,p,s.i))
    && (!q.ending || !!p && (q.ending==='win' ? p.winner===s.actor : q.ending==='lose' ? p.winner!==s.actor :
        q.ending==='finish' ? p.end!=='challenge' && p.end!=='unresolved' && p.winner===s.actor && s.i===ss.length-1 :
        q.ending==='force' ? s.i===ss.length-2 && p.winner===s.actor && p.end==='forced' :
        q.ending==='miss' && !!s.miss));
}
export const usesStroke = (q: Filter) => !!(q.shotRole || q.setup || q.setupTarget || q.incomingTarget || q.replyTarget || q.followTarget || q.arriveMin || q.arriveMax || needsStance(q) || needsFilmBounce(q) || q.annotated || q.actor || q.shot || q.target || q.wing || q.incomingWing || q.position || q.phase || q.reply || q.follow || q.prior || q.ending || q.change ||
  q.minNet || q.maxNet || q.minHeight || q.maxHeight || q.fromZone || q.toZone || q.landing || q.line || q.minTempo || q.maxTempo);
// A named player and a role must refer to the same net credit.
function netMatch(p:Point,role:string|undefined,players:number[]) {
  if (p.row[15]==null) return false;
  const id=netPlayer(p);
  if (id==null) return !players.length && role==='none';
  if (players.length && !players.includes(id)) return false;
  const served=id===p.server, won=id===p.winner;
  switch (role) {
    case undefined: case 'yes': return true;
    case 'server': return served;
    case 'receiver': return !served;
    case 'winner': return won;
    case 'loser': return !won;
    case 'serverWin': return served && won;
    case 'receiverWin': return !served && won;
    default: return false;
  }
}
export function distance(p: Point, role: string = 'total') {
  const event = p.row[8];
  if (!event || event[3] == null || event[4] == null) return;
  const [a,b] = [event[3], event[4]];
  if (role === 'total') return a + b;
  const first = role === 'server' ? !p.row[0] : role === 'receiver' ? !!p.row[0] : role === 'winner' ? !p.row[1] : !!p.row[1];
  return first ? a : b;
}
export type Found = { p: Point; context?: PointContext; hits?: number[]; alternate?: boolean; leadIn?: boolean; includeSetup?: boolean; followUp?: boolean };
export type Pairing = { kind:string; target:string; reply:string };
// A blank direction is itself a category, never a wildcard. Preserve terminal
// strokes separately from unknown replies (q) and from other shot families.
export const sequenceKey=(name:string,v:Pairing)=>[slug(name),v.kind,v.target||'0',v.reply||'end'].join('.');
export function sequenceFilter(c:Catalog,key:string) {
  const [name,kind,target,reply,...tail]=key.split('.');
  const actor=c.players.findIndex(p=>slug(p)===name);
  if (actor<0 || tail.length || !/^(serve|[fbsrvzopuylmhijktq])$/.test(kind) ||
      !/^[0-6]$/.test(target) || !/^(end|[fbsrvzopuylmhijktq])$/.test(reply))return;
  return {actor,kind,target:target==='0'?'':target,reply:reply==='end'?'':reply};
}
// Traverse the very same items as the virtualized list. Keep siblings inside
// a point and avoid allocating one entry per stroke for broad searches.
export function queueStep(rows: Found[], row:number, anchor:number, shots:boolean, direction:1|-1) {
  const current=rows[row];
  if(!current)return;
  if(shots) {
    const targets=current.hits;
    const next=targets ? (direction===1 ? targets.find(i=>i>anchor) : targets.slice().reverse().find(i=>i<anchor))
      : anchor+direction;
    if(next!==undefined && next>=0 && next<current.p.length) return {row,hit:next};
  }
  const dest=row+direction, entry=rows[dest];
  if(!entry)return;
  const hit=!shots?0:direction===1?entry.hits?.[0]??0:entry.hits?.at(-1)??entry.p.length-1;
  return {row:dest,hit};
}

export function search(c: Catalog, data: Chart[], q: Filter) {
  const out: Found[] = [];
  const picked=q.clips?clipIndex(q.clips):undefined;
  if (!q.after && (q.afterPlayer || q.response)) return out;
  const subjects=ids(q.afterPlayer,c), netPlayers=ids(q.netPlayer,c);
  const leaders = ids(q.chanceFor,c);
  const sv = ids(q.server,c), wp = ids(q.winner,c), wg = ids(q.gameWinner,c), actors = ids(q.actor,c);
  const from = numeric(q.min) ?? 1, to = numeric(q.max) ?? Infinity;
  const low = numeric(q.minSpeed) ?? 0, high = numeric(q.maxSpeed) ?? Infinity;
  const scope = usesStroke(q);
  const drill = q.sequence ? sequenceFilter(c,q.sequence) : undefined;
  if(q.sequence && !drill)return out;
  const route=q.route ? readRoute(c,q.route) : undefined;
  if(q.route && !route)return out;
  const zones=q.zone ? readZones(c,q.zone) : undefined;
  if(q.zone && !zones)return out;
  const leadIn=!!(zones && zones[0].phase!=='serve'||route && route.phase!=='serve'||q.filmIn||q.filmInDepth||q.prior||q.incomingTarget||q.incomingWing||q.arriveMin||q.arriveMax);
  const followUp=!!(q.follow||q.followTarget);
  const fromRun = numeric(q.minRun) ?? 0, toRun = numeric(q.maxRun) ?? Infinity;
  for (const chart of data) {
    let previous:Point|undefined, run=0;
    for (const p of (q.after ? points(chart) : points(chart,from,to))) {
      let context:PointContext|undefined;
      if (q.after) {
        const before:Point|undefined=previous;
        previous=p;
        if (!before || !adjacent(before,p)) {run=1;continue;}
        context=matchContext(before,p,run,q.after,subjects,q.response);
        run=before.winner===p.winner ? run+1 : 1;
        if (!context) continue;
      }
      const { game, length, row, server, winner } = p;
      if (winner===null || !length || length < from || length > to || !any(q.set,game[0]) || !any(q.game,gameNumber(game))) continue;
      if ((sv.length && !sv.includes(server)) || (wp.length && !wp.includes(winner))) continue;
      if (q.outcome && !outcome(p,q.outcome)) continue;
      const gameWinner = game[4] ? player(chart.m, game[4] - 1) : -1;
      if (wg.length && !wg.includes(gameWinner)) continue;
      if (q.gameType) {
        const kind = game[3] ? 'breaker' : gameWinner < 0 ? 'open' : server === gameWinner ? 'hold' : 'break';
        if (q.gameType === 'service' ? game[3] : q.gameType !== kind) continue;
      }
      if (q.closing) {
        const role=closingGame(p);
        if (!role || !['forSet','forMatch','staySet','stayMatch'].includes(q.closing) ||
            q.closing.startsWith('for')!==role.servingFor || q.closing.endsWith('Match')&&!role.match) continue;
      }
      if (q.setScore) {
        const sets=setsAt(chart,game), delta=sets[row[0]]-sets[1-row[0]];
        if (q.setScore==='deciding' ? game[0]!==chart.m.bestOf :
          q.setScore!==(delta>0?'ahead':delta<0?'behind':'tied')) continue;
      }
      if (!any(q.side,p.side) || !any(q.attempt,row[3]) || !any(q.score,row[2])) continue;
      if (q.pressure && p.pressure !== q.pressure &&
          !(p.pressure === 'decider' && (q.pressure === 'hold' || q.pressure === 'break'))) continue;
      if (q.chance || leaders.length) {
        const chance = opportunity(p);
        if (!chance || leaders.length && !leaders.includes(chance.player)) continue;
        const saved = chance.player !== p.winner;
        if (q.chance && !['set','match','setWon','setSaved','matchWon','matchSaved'].includes(q.chance)) continue;
        if (q.chance?.startsWith('match') && !chance.match ||
          q.chance?.endsWith('Won') && saved || q.chance?.endsWith('Saved') && !saved) continue;
      }
      if (!any(q.serve,row[4][0]) || (q.fault && !row[7]?.includes(q.fault))) continue;
      if ((q.minSpeed || q.maxSpeed) && (!row[5] || row[5] < low || row[5] > high)) continue;
      if (q.aceCredit) {
        const credited=aceCredit(p), charted=p.end==='ace';
        if (credited==null || !(q.aceCredit==='reported' ? credited : q.aceCredit==='both' ?
          credited && charted : q.aceCredit==='dispute' ? credited!==charted : q.aceCredit==='checked')) continue;
      }
      if (q.speedFrom==='paired') {
        const radar=chart.m.radarDisplay?.[p.n];
        if (!radar?.firstFault || radar.finalAt==null) continue;
      } else if (q.speedFrom && speedGroup(p)!==q.speedFrom) continue;
      const feed = row[8];
      if (!any(q.width,feed?.[0] ?? '') || !any(q.serveDepth,feed?.[1] ?? '') || !any(q.trackedReturn,feed?.[2] ?? '')) continue;
      if ((q.atNet || netPlayers.length) && !netMatch(p,q.atNet,netPlayers)) continue;
      if (q.minRun || q.maxRun || q.moved) {
        const metres = distance(p,q.moved);
        if (metres == null || metres < fromRun || metres > toRun) continue;
      }
      // A timestamp filter and a recording type must match the SAME source.
      // Preserve a match-level source query when no timestamp is requested.
      const recording = q.source && !['chart','video'].includes(q.source) ? q.source : '';
      const satisfies = (cue: typeof row[6]) => !!cue && (!q.cue || q.cue==='yes' || cue[2]===q.cue ||
        q.cue==='fragment' && cue===row[6] && !!chart.m.partial?.[p.n]) &&
        (!recording || movieFor(chart.m, cue)?.sourceType===recording);
      const alternate = !!row[12] && !satisfies(row[6]) && satisfies(row[12]);
      if (q.cue && !alternate && !satisfies(row[6])) continue;
      if (q.positions && !row[10] || !any(q.spin,row[11]?.[1]??'') || !inRange(row[11]?.[0],q.minSpin,q.maxSpin))continue;
      if (q.evidence) {
        const basis=evidence(p);
        if (q.evidence==='timed' ? !row[9] : q.evidence==='identified' ? row[4].includes('q') :
          q.evidence==='unknown' ? !row[4].includes('q') :
          q.evidence==='excludeCounts' ? basis==='counted' : basis!==q.evidence) continue;
      }
      let hits: number[] | undefined, ss: Stroke[] | undefined;
      if (q.return || q.third || q.fourth || q.miss || q.depth || scope) {
        ss = strokes(p);
        if (!kind(ss[1],q.return) || !kind(ss[2],q.third) || !kind(ss[3],q.fourth) || !any(q.miss,ss.at(-1)?.miss ?? '') || !any(q.depth,ss[1]?.depth ?? '')) continue;
        if (scope) {
          hits = ss.filter((s,_,all) => shotMatch(all,q,actors,s,p,c)).map(s => s.i);
          if (!hits.length) continue;
        }
      }
      // Point-level filters anchor the shot view to their decisive stroke.
      // Explicit stroke clauses take precedence and can describe earlier setup shots.
      if (!hits) {
        if (q.outcome || q.miss) hits=[length-1];
        else if (q.fourth) hits=[3];
        else if (q.third) hits=[2];
        else if (q.return || q.depth || q.trackedReturn) hits=length>1?[1]:undefined;
        else if (q.aceCredit || q.serve || q.attempt || q.fault || q.speedFrom || q.minSpeed || q.maxSpeed || q.spin ||
          q.minSpin || q.maxSpin || q.width || q.serveDepth) hits=[0];
      }
      if (drill) {
        const all=ss??strokes(p);
        hits=all.filter((s,i)=>(!hits||hits.includes(i)) && drill.actor===s.actor && drill.kind===s.kind &&
          drill.target===s.target && drill.reply===(all[i+1]?.kind??'')).map(s=>s.i);
        if(!hits.length)continue;
      }
      // Keep the parent list's contact anchors, including implicit terminal
      // shots, before drilling into a direction cell.
      if (route) {
        const all=ss??strokes(p);
        hits=all.filter((s,i)=>{
          if(s.actor!==route.actor || hits && !hits.includes(i))return false;
          const v=routeAt(c,p,all,i);
          return v?.phase===route.phase && v.from===route.from && v.to===route.to;
        }).map(s=>s.i);
        if(!hits.length)continue;
      }
      if (zones) {
        const all=ss??strokes(p);
        hits=all.filter((s,i)=>{
          if(s.actor!==zones[0].actor || hits && !hits.includes(i) || phaseOf(i)!==zones[0].phase)return false;
          return zones.every(z=>{
            const xy=zoneAt(p,i,z.source,z.event);
            return xy?.lane===z.lane && xy.depth===z.depth;
          });
        }).map(s=>s.i);
        if(!hits.length)continue;
      }
      if(picked) {
        // Apply to the matching point, after evaluating its unfiltered predecessor.
        const saved=picked.hits.get(pointId(p));
        if(!saved)continue;
        const allow=hits;
        hits=saved.filter(i=>i<length && (!allow||allow.includes(i)));
        if(!hits.length)continue;
      }
      const item:Found={p,hits};
      if(context)item.context=context;
      if(alternate)item.alternate=true;
      if(q.setup||q.setupTarget||q.change)item.includeSetup=true;
      else if(leadIn||picked)item.leadIn=true;
      if(followUp)item.followUp=true;
      out.push(item);
    }
  }
  return out;
}

export function byPair(c:Catalog,q:Filter) {
  const a=ids(q.players,c),b=ids(q.opponents,c);
  if (a.length!==1 || b.length!==1 || a[0]===b[0] || a[0]<0 || b[0]<0) return;
  const record=c.rivalries.find(([x,y])=>(x===a[0]&&y===b[0])||(x===b[0]&&y===a[0]));
  if (!record) return;
  return { a:a[0], b:b[0], playable:record[4],
    wins:record[record[0]===a[0]?2:3], losses:record[record[0]===a[0]?3:2],
    meetings:c.history?.filter(([x,y])=>(x===a[0]&&y===b[0])||(x===b[0]&&y===a[0]))??[] };
}

export type Slice = { start: number; size: number };
export function groups(rows: Found[], mode: 'match' | 'game') {
  const ranges: Slice[] = [];
  rows.forEach(({ p }, i) => {
    const prev = rows[i - 1]?.p;
    if (prev?.chart.m !== p.chart.m || mode === 'game' && prev.game !== p.game) ranges.push({ start: i, size: 1 });
    else ranges[ranges.length - 1].size++;
  });
  return ranges;
}
export type Pane = 'matches' | 'games' | 'points' | 'shots';
// The visible ordinal can change when a broadcast restores a missing rally.
// New rows get a distinct suffix. The others keep their original numbers.
export function pointId(p: Point) {
  const {key, inserted, insertKeys, retired} = p.chart.m;
  let ordinal = p.n;
  for (let i=0; inserted && i<inserted.length; i++) {
    const n=inserted[i];
    if (n > p.n) break;
    if (n === p.n) return key + '.i' + (insertKeys?.[i] ?? n);
    ordinal--;
  }
  for (const missing of retired ?? []) {
    if (missing>ordinal) break;
    ordinal++;
  }
  return key + '.' + ordinal;
}
// Match-level queries can browse the checked catalogue without reading the
// entire point corpus. A point link resolves by exact key, even if it has dots.
export function browseTarget(c:Catalog, indices:number[], q:Filter, pane:Pane, anchor:string) {
  if (pane!=='matches' || !matchOnly(q) || indices.length<2) return;
  if (!anchor) return indices[0];
  const end=anchor.lastIndexOf('.');
  if (end<=0 || !/^i?[1-9]\d*$/.test(anchor.slice(end+1))) return;
  const key=anchor.slice(0,end);
  return indices.find(i=>c.matches[i].key===key);
}
export const defaultPane = (q: Filter): Pane => q.match || !matchOnly(q) ? 'points' : 'matches';
export function readLink() {
  const params = new URLSearchParams(location.search);
  const q: Filter = {};
  for (const k of filterKeys) {
    const s = params.get(k)?.trim();
    if(k==='clips' && s!=null) q.clips=s.length<=3600 && readClips(s).length ? s : 'invalid';
    else if (s && s.length <= 512) q[k] = s;
  }
  const pane = params.get('pane') as Pane;
  return { q, predict:params.get('predict')==='1', pane: ['matches','games','points','shots'].includes(pane) ? pane : defaultPane(q),
    context: params.get('context')==='1', backTo:/^\d{1,3}$/.test(params.get('resume')??'')?Number(params.get('resume'))-1:-1, point: params.get('point') ?? '', hit: /^\d{1,3}$/.test(params.get('hit') ?? '') ? Number(params.get('hit')) - 1 : -1, view: params.get('view') ?? '' };
}
export function studyUrl(q: Filter, pane: Pane, p?: Point, hit?: number, view?: string, context=false, resume?:number, predict=false) {
  const params = new URLSearchParams({ study: '1' });
  for (const k of filterKeys) if (q[k]) params.set(k, q[k]!);
  params.set('pane',pane);
  if (predict) params.set('predict','1');
  if (context && q.after) {
    params.set('context','1');
    if(pane==='shots' && resume!=null && resume>=0) params.set('resume',String(resume+1));
  }
  if (p) params.set('point',pointId(p));
  if (hit !== undefined && hit >= 0) params.set('hit', String(hit + 1));
  if (view) params.set('view',view);
  return location.pathname + '?' + params;
}
export function filterForMatch(q: Filter, m: Match): Filter {
  return { ...q, match: m.key, game: undefined, set: undefined };
}
