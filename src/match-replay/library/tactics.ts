import { countZones, plots } from './zones';
import { board, countRoute, phaseOf, routeAt } from './routes';
import type { Catalog } from './catalog';
import { aceCredit, speedSource, evidence, netPlayer, gameNumber, opportunity, setsAt, strokes, videoUrl } from './chart';
import { pointId, type Found } from './search';

type PatternRow = {
  kind:string; target:string; reply:string; count:number; total:number;
  won:number; first:[number,number]; lastPoint:number; matches:Set<number>;
};
function scorecard(id:number) {
  return { id,plots:plots(),routes:{serve:board(),return:board(),rally:board()},total:0, won:0, responses:0,responsesWon:0, served:0,hold:0,returning:0,converted:0,pressure:0,saved:0,attacking:0,
    setChances:0, setsClosed:0, setFaced:0, setSaved:0, matchChances:0, matchesClosed:0, matchFaced:0, matchSaved:0,
    netKnown:0, atNet:0, netWon:0, againstNet:0, vsNetWon:0,
    errors:0, examples:0, examplesWon:0, hits:0, patterns:new Map<string,PatternRow>() };
}
// A player may hit several qualifying shots in a point. Win rates and counts
// of shots therefore have different denominators. Parse each point only once.
export function summarize(rows: Found[], c?: Catalog) {
  const totals=new Map<number,ReturnType<typeof scorecard>>();
  for (const [r,{p,hits,context}] of rows.entries()) {
    const {a,b}=p.chart.m;
    const ss=strokes(p), chance=opportunity(p);
    const seen=new Set<number>();
    for (const id of [a,b]) {
      const line=totals.get(id)??scorecard(id);
      const win=Number(p.winner===id);
      line.total++; line.won+=win;
      if (p.row[15]!=null) {
        line.netKnown++;
        if (netPlayer(p)===id) { line.atNet++; line.netWon+=win; }
        else if (p.row[15]) { line.againstNet++; line.vsNetWon+=win; }
      }
      if (context?.subject===id) { line.responses++; line.responsesWon+=win; }
      if (chance?.player===id) {
        line.setChances++; line.setsClosed+=win;
        if (chance.match) { line.matchChances++; line.matchesClosed+=win; }
      } else if (chance) {
        line.setFaced++; line.setSaved+=win;
        if (chance.match) { line.matchFaced++; line.matchSaved+=win; }
      }
      if (id===p.server) {
        line.served++;line.hold+=win;
        if(p.pressure==='break'||p.pressure==='decider'){line.pressure++; line.saved+=win;}
      } else {line.returning++;line.converted+=win;}
      if (win && (p.end==='winner'||p.end==='ace')) line.attacking++;
      if (!win && (p.end==='unforced'||p.end==='double')) line.errors++;
      totals.set(id,line);
    }
    let j=0;
    for (const s of ss) {
      if(hits && s.i!==hits[j]) continue;
      j++;
      const line=totals.get(s.actor)!;
      const win=Number(p.winner===s.actor);
      line.hits++;
      countZones(line.plots,p,s.i,r,win);
      if (c) countRoute(line.routes[phaseOf(s.i)],r,p.chart.i,win,routeAt(c,p,ss,s.i));
      if(!seen.has(s.actor)){line.examples++;line.examplesWon+=win;seen.add(s.actor);}
      const next=ss[s.i+1];
      const reply=next ? next.kind : '';
      const k=s.kind+':'+s.target+':'+reply;
      const e:PatternRow=line.patterns.get(k)??{kind:s.kind,target:s.target,reply,count:0,
        total:0,won:0,first:[r,s.i],lastPoint:-1,matches:new Set()};
      e.count++;
      if(e.lastPoint!==r){e.won+=win;e.total++;e.lastPoint=r;e.matches.add(p.chart.i);}
      line.patterns.set(k,e);
    }
  }
  return [...totals.values()].map(({patterns,...line})=>({...line,
    top:[...patterns.values()].sort((a,b)=>b.total-a.total || b.count-a.count).slice(0,6),
  })).sort((a,b)=>b.examples-a.examples || b.total-a.total);
}

function cell(v:string|number|undefined) {
  const s=String(v??'');
  return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
}
// Use compact deep links. The current query can contain dozens of predicates,
// which would swamp a point list if repeated in every record.
export function pointList(c:Catalog, rows:Found[], url:string) {
  const header=['edition','match','set','game','point','score_before_server_first','server','winner','finish',
    'shots_including_serve','matching_shots_1_based','sequence','source','source_from_s','source_to_s',
    'method','watch','charted_by','credit','license','sets_before_server_first','games_before_server_first',
    'set_point_for','match_point_for','previous_point','previous_winner','previous_finish','previous_shots',
    'previous_subject','previous_consecutive_wins','watch_previous','shot_record','unknown_strokes','net_credit_recorded','player_at_net','serve_kph','serve_speed_source','event_ace'];
  const lines=[header.join(',')];
  for (const {p,hits,alternate,context} of rows) {
    const m=p.chart.m, cue=alternate?p.row[12]:p.row[6];
    const prev=context?.previous;
    const [s,r]=[p.row[0],1-p.row[0]];
    const chance=opportunity(p), sets=setsAt(p.chart,p.game);
    const link=url+'?study=1&match='+m.key+'&pane=points&point='+pointId(p)+(hits?'&hit='+(hits[0]+1):'');
    lines.push([c.edition,m.key,p.game[0],gameNumber(p.game),p.n,p.pressure==='unknown'?'':p.row[2].replace('-', ' – '),
      c.players[p.server],p.winner===null?'':c.players[p.winner],p.end,p.length,hits?.map(i=>i+1).join(' ')??'all',p.row[4],
      cue?videoUrl(m,cue):'',cue?cue[0]/100:'',cue?cue[1]/100:'',cue?.[2],link,m.by,
      'Tennis Abstract / Match Charting Project & sources at https://tenmulate-study-data.vercel.app/',c.sources.license,
      sets[s]+' – '+sets[r],p.game[1+s]+' – '+p.game[1+r],
      chance?c.players[chance.player]:'',chance?.match?c.players[chance.player]:'',
      prev?.n,prev?.winner!=null?c.players[prev.winner]:undefined,prev?.end,prev?.length,
      context&&c.players[context.subject],context?.run,prev?url+'?study=1&match='+m.key+'&pane=points&point='+pointId(prev):'',
      evidence(p),p.row[4].match(/q/g)?.length??0,
      p.row[15]==null?'':1,p.row[15]?c.players[netPlayer(p)!]:'',p.row[5]||'',speedSource(p)??'',aceCredit(p)==null?'':Number(aceCredit(p))].map(cell).join(','));
  }
  return '\uFEFF'+lines.join('\r\n')+'\r\n';
}
