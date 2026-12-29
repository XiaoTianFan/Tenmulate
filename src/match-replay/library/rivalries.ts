import type { Catalog } from './catalog';
import { slug } from './chart';
import type { Filter } from './search';

export type Rivalry = {
  player:number; opponent:number; wins:number; losses:number;
  matches:number; points:number; footage:number; selections:number; withFootage:number;
};
export type Measure = 'matches' | 'points' | 'footage';

// Orient both the results and the subsequent POV around the chosen row.
// A meeting can have multiple video windows. Count its playable points once.
export function rivalryIndex(c:Catalog) {
  const grid = c.players.map(()=>new Map<number,Rivalry>());
  for(const [a,b,w,l] of c.rivalries) {
    const totals={matches:0,points:0,footage:0,selections:0,withFootage:0};
    grid[a].set(b,{player:a,opponent:b,wins:w,losses:l,...totals});
    grid[b].set(a,{player:b,opponent:a,wins:l,losses:w,...totals});
  }
  for(const m of c.matches) {
    if(!m.ready)continue;
    for(const pair of [grid[m.a].get(m.b),grid[m.b].get(m.a)]) {
      if(!pair) continue;
      pair.matches++;
      pair.points+=m.ready;
      pair.footage+=m.cues;
      if(m.cues)pair.withFootage++;
      if(m.excerpt)pair.selections++;
    }
  }
  return grid;
}

export function rivalryQuery(c:Catalog, r:Rivalry, mode:Measure): Filter {
  return {players:slug(c.players[r.player]),opponents:slug(c.players[r.opponent]),
    ...(mode==='footage'?{cue:'yes',coverage:'all'}:{})};
}
