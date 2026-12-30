import { slug, type Point } from './chart';
import type { Catalog } from './catalog';
import { depthOf, laneOf, stanceBand } from './measure';
import { phases, phaseOf, type RoutePhase } from './routes';

export const sources = ['track','film','hand'] as const;
export const events = ['incoming','bounce','contact','stance'] as const;
export type Layer = typeof sources[number];
export type ZoneEvent = typeof events[number];
export type Zone = { phase:RoutePhase; source:Layer; event:ZoneEvent; lane:string; depth:string };
export type ZoneCell = Zone & { count:number; points:number; wins:number; last:number; matches:Set<number> };
export type Plot = {
  phase:RoutePhase; source:Layer; event:ZoneEvent;
  cells:Map<string,ZoneCell>; marks:number[];
};
export const plots = () => new Map<string,Plot>();
export const lanes = ['1','2','3'];
export function depthOrder(event:ZoneEvent) {
  if(event==='bounce')return ['long','deep','mid','short'];
  if(event==='incoming')return ['short','mid','deep','long'];
  return ['front','inside','behind','back'];
}
const allowed=(phase:RoutePhase,source:Layer,event:ZoneEvent)=>
  !(event==='incoming' && phase==='serve' || event==='stance' && source==='track' || event==='contact' && source==='film');
export const zoneKey = (name:string,z:Zone) => [slug(name),z.phase,z.source,z.event,z.lane,z.depth].join('.');
export function readZone(c:Catalog,key:string) {
  const [name,p,s,e,lane,depth,...tail]=key.split('.');
  const actor=c.players.findIndex(x=>slug(x)===name);
  const phase=phases.find(x=>x===p),source=sources.find(x=>x===s),event=events.find(x=>x===e);
  if(actor<0 || !phase || !source || !event || tail.length || !allowed(phase,source,event) ||
    !lanes.includes(lane) || !depthOrder(event).includes(depth))return;
  return { actor,phase,source,event,lane,depth };
}
export function readZones(c:Catalog,keys:string) {
  const conditions=keys.split('~').map(key=>readZone(c,key));
  const valid=conditions.filter(z=>z!=null);
  if(valid.length!==conditions.length || valid.length>events.length ||
    new Set(valid.map(z=>z.event)).size!==valid.length ||
    valid.some(z=>z.actor!==valid[0].actor || z.phase!==valid[0].phase))return;
  return valid;
}
export function addZone(old:string|undefined,key:string) {
  return old ? [...new Set([...old.split('~'),key])].join('~') : key;
}
export const removeZone=(keys:string,key:string)=>keys.split('~').filter(v=>v!==key).join('~')||undefined;

/** Resolve against the original observation arrays only. Flip both axes for
 * returns, including the previous bounce, so every map faces upcourt. */
export function zoneAt(p:Point,i:number,source:Layer,event:ZoneEvent) {
  const j=event==='incoming'?i-1:i;
  if(j<0)return;
  const landing=event==='incoming'||event==='bounce';
  const scale=source==='track'?10:source==='film'?2:4;
  if(event==='contact'&&source==='film'||event==='stance'&&source==='track')return;
  const m=source==='track'?p.row[10]?.[j]:source==='film'?p.row[13]?.[j]:p.row[14]?.[j];
  if(!m)return;
  const k=landing?(source==='track'?5:2):event==='stance'&&source==='hand'?4:0;
  const a=m[k], b=m[k+1];
  if(a==null || b==null)return;
  const sign=i%2?-1:1;
  const x=sign*a/scale,z=sign*b/scale;
  return {x,z,lane:laneOf(x),depth:landing?depthOf(z):stanceBand(2*z)};
}

export function countZones(out:Map<string,Plot>,p:Point,i:number,r:number,win:number) {
  if(!p.row[10]&&!p.row[13]&&!p.row[14])return;
  const phase=phaseOf(i);
  for(const source of sources) {
    if(!p.row[source==='track'?10:source==='film'?13:14])continue;
    for(const event of events) {
      if(!allowed(phase,source,event))continue;
      const xy=zoneAt(p,i,source,event);
      if(!xy)continue;
      const {lane,depth,x,z}=xy;
      const id=phase+'.'+source+'.'+event;
      let plot=out.get(id);
      if(!plot) {
        plot={phase,source,event,cells:new Map(),marks:[]};
        out.set(id,plot);
      }
      plot.marks.push(x,z);
      const key=lane+'.'+depth;
      let cell=plot.cells.get(key);
      if(!cell) {
        cell={phase,source,event,lane,depth,count:0,points:0,wins:0,last:-1,matches:new Set()};
        plot.cells.set(key,cell);
      }
      cell.count++;
      if(cell.last!==r) {
        cell.last=r;
        cell.points++;
        cell.wins+=win;
        cell.matches.add(p.chart.i);
      }
    }
  }
}
