import type { Catalog, Chart } from './catalog';
import { slug, strokes, type Point } from './chart';
import { search, type Filter } from './search';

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

type Option = {kind:string;target:string;count:number;won:number;points:number;last:number};
export function compare(c:Catalog, data:Chart[], query:Filter) {
  const rows=search(c,data,query), options=new Map<string,Option>();
  let total=0, matches=0, last:Chart|undefined;
  rows.forEach(({p,hits},n)=>{
    if(last!==p.chart) {matches++;last=p.chart;}
    const ss=strokes(p);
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
  return { matches, points:rows.length, total,
    options:[...options.values()].sort((a,b)=>b.count-a.count||b.points-a.points) };
}
export const withChoice=(q:Filter,line:{kind:string;target:string}):Filter=>
  ({...q,shot:line.kind,target:line.target||'unknown'});
