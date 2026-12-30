import type { Catalog } from './catalog';
import { slug, targetWing, type Point, type Stroke } from './chart';

export type RoutePhase = 'serve' | 'return' | 'rally';
export type Route = { phase:RoutePhase; from:string; to:string };
export type Cell = Route & { count:number; points:number; wins:number; lastPoint:number; matches:Set<number> };
export type Board = { eligible:number; mapped:number; cells:Map<string,Cell> };
export const board = ():Board => ({eligible:0, mapped:0, cells:new Map()});
export const phases = ['serve','return','rally'] as const;
export const phaseOf = (i:number) => i===0 ? 'serve' : i===1 ? 'return' : 'rally';
const zones=['forehand','middle','backhand'];
const lanes=['4','5','6'];
export const fromLabels = (phase:RoutePhase) => phase==='serve' ? ['deuce','ad'] : phase==='return' ? lanes : zones;
export const toLabels = (phase:RoutePhase) => phase==='serve' ? lanes : zones;
export const cellId = (a:string,b:string) => a+'.'+b;
export const routeKey = (name:string,s:Route) => [slug(name),s.phase,s.from,s.to].join('.');
export function readRoute(c:Catalog,key:string) {
  const [name,part,from,to,...tail]=key.split('.');
  const actor=c.players.findIndex(p=>slug(p)===name);
  const phase=phases.find(v=>v===part);
  if (actor<0 || !phase || tail.length || !fromLabels(phase).includes(from) || !toLabels(phase).includes(to)) return;
  return {actor,phase,from,to};
}

// Directions are coded by destination, not by the stroke played. Resolve
// both ends independently, including when the receiver is left handed.
export function routeAt(c:Catalog,p:Point,ss:Stroke[],i:number):Route|undefined {
  const phase=phaseOf(i);
  const corner=(s:Stroke)=> s.target==='2'?'middle':targetWing(c,p.chart.m,s.actor,s.target);
  const from=i===0 ? p.side : i===1 ? ss[0].target : corner(ss[i-1]);
  const to=i===0 ? ss[0].target : corner(ss[i]);
  if (!from || !to || from==='unknown') return;
  return {phase,from,to};
}
export function countRoute(b:Board,r:number,match:number,win:number,route?:Route) {
  b.eligible++;
  if(!route)return;
  b.mapped++;
  const key=cellId(route.from,route.to);
  const cell=b.cells.get(key)??{...route,count:0,points:0,wins:0,lastPoint:-1,matches:new Set<number>()};
  cell.count++;
  if(cell.lastPoint!==r) {
    cell.points++;
    cell.wins+=win;
    cell.lastPoint=r;
    cell.matches.add(match);
  }
  b.cells.set(key,cell);
}
