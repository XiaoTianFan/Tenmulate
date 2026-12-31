import { maxReplyMs, type Catalog, type Chart } from './catalog';
import { slug, strokes, type Point } from './chart';
import { pointId, search, type Filter, type Found } from './search';
import { depthOf, elapsed, filmLane, shotLane, stanceBand } from './measure';
import { phaseOf } from './routes';
import { addZone, zoneAt, zoneKey, type Layer, type ZoneEvent } from './zones';

export type Scope = 'match' | 'pair' | 'tour';

// Construct the situation with only information available before this contact.
// In particular, a winner, length or observed reply in the starting list must
// not leak into the denominator. Selections are useful within a single film.
export function situation(c:Catalog, p:Point, i:number, scope:Scope) {
  const ss=strokes(p), hit=ss[i], prev=ss[i-1], m=p.chart.m;
  const name=slug(c.players[hit.actor]);
  const q:Filter={players:name, actor:name, phase:i<4?String(i+1):'later'};
  if (scope==='match') q.match=m.key;
  else q.coverage='charts';
  if (scope!=='tour') q.opponents=slug(c.players[hit.actor===m.a?m.b:m.a]);
  if (i<2) {
    if (p.side!=='unknown') q.side=p.side;
    if (p.row[3]) q.attempt=String(p.row[3]);
  }
  if (prev && prev.kind!=='q') q.prior=prev.kind;
  if (prev?.target) q.incomingTarget=prev.target;
  return q;
}

/** Optional constraints use only facts available by the current contact.
 * In particular a serve's own radar speed is only known to the returner. */
export function refinements(p:Point,i:number) {
  const {m}=p.chart, ss=strokes(p), previous=ss[i-2], film=p.row[13], mark=p.row[10]?.[i];
  const incoming=film?.[i-1], stance=film?.[i];
  const replySeconds=i>0 ? elapsed(p,i-1)?.toReply : undefined;
  const speed=p.row[5], across=(v:number,tolerance:number,max:number,min=1)=>
    [String(Math.max(min,v-tolerance)),String(Math.min(max,v+tolerance))];
  const options:Record<string,Filter>={};
  options.surface={surface:m.surface};
  // Later shots mix service and return points; compare the same role explicitly.
  if(i>=4) options.role={shotRole:i%2?'receiver':'server'};
  if(p.pressure!=='unknown')options.pressure={pressure:p.pressure};
  if(i===1 && speed) {
    const [minSpeed,maxSpeed]=across(speed,10,300);
    options.speed={minSpeed,maxSpeed};
  }
  if(i===1 && p.row[11]?.[1]) options.spin={spin:p.row[11][1]};
  if(previous && previous.kind!=='q' && previous.target && previous.target!=='0')
    options.setup={setup:previous.kind,setupTarget:previous.target};
  if(i===2 && ss[1].depth)options.depth={depth:ss[1].depth};
  if(replySeconds!=null && replySeconds>0 && replySeconds<=maxReplyMs/1000) {
    const [arriveMin,arriveMax]=across(Math.round(replySeconds*1000),150,maxReplyMs);
    options.incoming={arriveMin,arriveMax};
  }
  if(mark) {
    options.contact={fromZone:shotLane(mark,i,false)};
    const [minHeight,maxHeight]=across(mark[2]*5,20,520,0);
    options.height={minHeight,maxHeight};
  }
  if(incoming?.[2]!=null && incoming[3]!=null)
    options.bounce={filmIn:filmLane(incoming[2],i),filmInDepth:depthOf(incoming[3]/2)};
  if(stance?.[0]!=null)
    options.stance={stanceLane:filmLane(stance[0],i),...(stance[1]!=null?{stanceDepth:stanceBand(stance[1])}:{})};
  return options;
}

// A decision can use the preceding bounce or geometry at contact. Never
// condition these comparisons on the target, return or eventual outcome.
export function decisionZones(c:Catalog,p:Point,i:number) {
  const name=c.players[strokes(p)[i].actor];
  const options:Record<string,Filter>={};
  const phase=phaseOf(i);
  function add(source:Layer,event:Exclude<ZoneEvent,'bounce'>) {
    const xy=zoneAt(p,i,source,event);
    if(!xy)return;
    const {lane,depth}=xy;
    options[source+'-'+event]={zone:zoneKey(name,{source,phase,event,lane,depth})};
  }
  // Film stance and bounce already have buttons, including partial stances.
  // Keep the broad tracked lane available separately from a precise cell.
  add('track','incoming');
  add('track','contact');
  add('hand','incoming');
  add('hand','contact');
  add('hand','stance');
  return options;
}

/** One constraint per observation. A user can change evidence layer
 * or replace a broad lane with a cell without creating an empty intersection. */
function condition(key:string) {
  return key==='bounce'?'incoming':key==='incoming'?'tempo':key.split('-').at(-1);
}
export function toggleChoice(keys:string[],key:string) {
  const others=keys.filter(k=>condition(k)!==condition(key));
  return keys.includes(key)?others:[...others,key];
}

export function narrowChoices(q:Filter,options:Record<string,Filter>,keys:string[]):Filter {
  const result={...q};
  for(const key of keys){
    if(!options[key] || key==='surface'&&q.match) continue;
    const part=options[key];
    if(part.zone)result.zone=addZone(result.zone,part.zone);
    else Object.assign(result,part);
  }
  return result;
}

type Option = {kind:string;target:string;count:number;won:number;points:number;last:number};
export function compare(c:Catalog, data:Chart[], query:Filter) {
  const rows=search(c,data,query), options=new Map<string,Option>();
  let total=0, won=0, matches=0, last:Chart|undefined;
  rows.forEach(({p,hits},n)=>{
    if(last!==p.chart) {matches++;last=p.chart;}
    const ss=strokes(p);
    if(hits?.length && ss[hits[0]].actor===p.winner)won++;
    for(const i of hits??[]) {
      const {actor,kind,target}=ss[i], k=kind+':'+target;
      const line=options.get(k)??{kind,target,count:0,points:0,won:0,last:-1};
      total++;
      line.count++;
      if(line.last!==n) {
        line.points++; line.won+=Number(p.winner===actor); line.last=n;
      }
      options.set(k,line);
    }
  });
  return { matches, points:rows.length, total, won,
    options:[...options.values()].sort((a,b)=>b.count-a.count||b.points-a.points) };
}
// Unfiltered points start with serve +1 when possible. The shots list
// keeps the requested stroke, including the zero-indexed serve.
export function decisionAt({p,hits}:Found, hit:number, shots:boolean) {
  if(hits?.length) return hits.includes(hit)?hit:hits[0];
  return shots||hit ? hit : Math.min(2,p.length-1);
}

// A reveal consumes this decision but has no effect on accuracy. Repeating
// the same shot after seeing it cannot increase the number of attempts.
export function practiceScore() {
  const seen=new Set<string>();
  let right=0, attempted=0;
  const mark=(p:Point, hit:number, pick:string) => {
    const id=pointId(p)+'/'+hit, answer=strokes(p)[hit]?.target;
    const counted=!!answer && !!pick && !seen.has(id);
    seen.add(id);
    if(counted) {
      attempted++;
      if(pick===answer)right++;
    }
    return {right,attempted,counted};
  };
  return Object.assign(mark,{totals:()=>({right,attempted})});
}
export const withChoice=(q:Filter,line:{kind:string;target:string}):Filter=>
  ({...q,shot:line.kind,target:line.target||'unknown'});
