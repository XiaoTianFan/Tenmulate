import { opportunity, sideScore, type Point } from './chart';

// In a highlights cut even a plausible score progression can hide a full
// deuce cycle. Require explicit review of adjacency for those point pairs.
export function adjacent(a:Point, b:Point) {
  if (a.winner===null || b.winner===null || a.pressure==='unknown' || b.pressure==='unknown') return false;
  if (a.chart!==b.chart || a.game!==b.game || a.n+1!==b.n || !a.length || !b.length) return false;
  if (a.chart.m.sparse && !a.chart.m.follows?.includes(b.n)) return false;
  const id=a.winner, other=id===a.chart.m.a?a.chart.m.b:a.chart.m.a;
  const won=sideScore(a,id), lost=sideScore(a,other);
  const w=sideScore(b,id), l=sideScore(b,other);
  if (a.game[3]) {
    const turn=(Number(won)+Number(lost))%2===0;
    return (a.server!==b.server)===turn && Number(w)===Number(won)+1 && l===lost;
  }
  if (a.server!==b.server || a.pressure==='decider') return false;
  if (lost==='AD') return won==='40' && w==='40' && l==='40';
  if (won==='40') return lost==='40' && w==='AD' && l==='40';
  const next:Record<string,string>={'0':'15','15':'30','30':'40'};
  return next[won]===w && lost===l;
}

const isMiss=(p:Point)=>p.end==='error'||p.end==='unforced'||p.end==='forced';
const loser=(p:Point)=>p.chart.m.a===p.winner?p.chart.m.b:p.chart.m.a;
export type PointContext = { previous:Point; subject:number; run:number };

// Evaluate the previous point BEFORE applying any current-point conditions.
// The subject is the player who performed the chosen action.
export function matchContext(prev:Point,p:Point,run:number,after:string,subject:number[],response?:string):PointContext|undefined {
  if(prev.winner===null || p.winner===null)return;
  let id=prev.winner;
  switch(after) {
    case 'won': break;
    case 'lost': id=loser(prev); break;
    case 'ace': case 'winner': if (prev.end!==after) return; break;
    case 'double': case 'unforced': case 'forced':
      if (prev.end!==after) return;
      id=loser(prev);
      break;
    case 'miss':
      if (!isMiss(prev)) return;
      id=loser(prev);
      break;
    case 'breakSaved': case 'breakMissed':
      if ((prev.pressure!=='break' && prev.pressure!=='decider') || prev.winner!==prev.server) return;
      if (after==='breakMissed') id=loser(prev);
      break;
    case 'matchMissed': case 'matchSaved': case 'setMissed': case 'setSaved': {
      const chance=opportunity(prev);
      if (!chance || chance.player===prev.winner || (after.startsWith('match')&&!chance.match)) return;
      if (after.endsWith('Missed')) id=chance.player;
      break;
    }
    case 'longWin': case 'longLoss':
      if(prev.length<9)return;
      if(after==='longLoss')id=loser(prev);
      break;
    case 'wonRun': case 'lostRun':
      if (run<2) return;
      if (after==='lostRun') id=loser(prev);
      break;
    default:return;
  }
  if (subject.length && !subject.includes(id)) return;
  if (response && !(response==='won' && p.winner===id ||
    response==='lost' && p.winner!==id || response==='miss' && isMiss(p) && p.winner!==id ||
    response==='winner' && p.end==='winner' && p.winner===id ||
    response==='double' && p.end==='double' && p.winner!==id)) return;
  return {previous:prev,subject:id,run};
}
