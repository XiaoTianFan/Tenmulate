import type { Chart, Game } from './catalog';
import { gameNumber, points, type Point } from './chart';
import type { Filter, Found } from './search';

export type Pool = 'all' | 'filtered' | 'film';
export type GameSlot = {
  set:number; index:number; game?:Game; points:Point[]; ready:number; filmed:number; included:number;
};
export type SetSlots = {
  set:number; slots:GameSlot[]; ready:number; filmed:number; included:number;
};

// Use the final score only to lay out unavailable games. Never make points from a score.
// A match tiebreak occupies one slot. An interrupted game can extend the last set.
export function gameMap(chart:Chart, rows:Found[]) {
  const chosen=new Set(rows.filter(r=>r.p.chart.m.key===chart.m.key).map(r=>r.p.n));
  const sizes=Array.from(chart.m.result.matchAll(/(\[?)(\d+)-(\d+)/g), ([,superTie,a,b]) =>
    superTie ? 1 : Math.min(401,Number(a)+Number(b)));
  for (const g of chart.games) sizes[g[0]-1]=Math.max(sizes[g[0]-1]??0,gameNumber(g));
  const sets=Array.from(sizes,(count,i):SetSlots=>({
    set:i+1,ready:0,filmed:0,included:0,
    slots:Array.from({length:count??0},(_,j)=>({
      set:i+1,index:j+1,points:[],ready:0,filmed:0,included:0,
    })),
  }));
  for(const p of points(chart)) {
    const set=sets[p.game[0]-1], slot=set.slots[gameNumber(p.game)-1];
    slot.game=p.game;
    slot.points.push(p);
    if(!p.length)continue;
    slot.ready++;set.ready++;
    if(p.row[6]){slot.filmed++;set.filmed++;}
    if(chosen.has(p.n)){slot.included++;set.included++;}
  }
  return {sets,chosen};
}
type Counts=Pick<GameSlot,'ready'|'filmed'|'included'>;
export const available=(entry:Counts,mode:Pool)=>mode==='all'?entry.ready:mode==='film'?entry.filmed:entry.included;
export function gameQuery(chart:Chart,q:Filter,mode:Pool,set?:number,game?:number):Filter{
  const scoped=mode==='filtered'?q:{players:q.players,opponents:q.opponents,cue:mode==='film'?'yes':undefined};
  return {...scoped,match:chart.m.key,set:set?String(set):mode==='filtered'?q.set:undefined,
    game:game?String(game):mode==='filtered'?q.game:undefined};
}
