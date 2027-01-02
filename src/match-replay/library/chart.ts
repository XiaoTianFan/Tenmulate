import { cctvUrl, recording, shotCount, skyClip, swissReport, usOpenUrl, validVideo, type Catalog, type Chart, type Game, type Match, type Row } from './catalog';

export const player = (m: Match, side: number) => side === 0 ? m.a : m.b;
export const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
export const shortName = (name: string) => name.replace(/^.*\b(Del Potro|\S+)$/i, '$1').replace(/^Potro$/, 'Del Potro');
export const gameNumber = (game: Game) => game[1] + game[2] + 1;
export const gameInferred = (m: Match, g?: Game) =>
  !!g && !!m.inferredGames?.some(([set,n])=>g[0]===set && gameNumber(g)===n);
export const gameLabel = (m: Match, g: Game) => (gameInferred(m,g)?'≈':'')+gameNumber(g);
export { shotCount };
export function finish(s: string, length = shotCount(s)) {
  if (!length) return 'gap';
  if (s.endsWith('?')) return 'error';
  if (length === 1) return s.endsWith('*') ? 'ace' : s.endsWith('#') ? 'unreturned' : 'double';
  return s.endsWith('*') ? 'winner' : s.endsWith('#') ? 'forced' : 'unforced';
}
export type Finish = ReturnType<typeof finish> | 'challenge' | 'unresolved';
export type Point = {
  chart: Chart; game: Game; row: Row; n: number; within: number; length: number; end: Finish;
  server: number; winner: number|null; side: 'ad' | 'deuce' | 'unknown';
  pressure: 'break' | 'hold' | 'even' | 'normal' | 'breaker' | 'decider' | 'unknown';
};
/** A frame-timed replay may use an independently reported serve speed. */
export function speedSource({ chart:{m}, row, n }:Point) {
  if (!row[5]) return null;
  if (m.radarMph?.[n]) return 'broadcastMPH';
  if (m.radarKph?.[n] || m.annotation==='lim') return 'broadcastKMH';
  if (row[11]?.[2]) return 'tracking';
  if ((m.constructed==='broadcast' || m.chartSupplement && m.speedSource==='mph') && !m.slam)
    return m.speedSource==='mph' ? 'broadcastMPH' : 'broadcastKMH';
  return m.speedSource==='mph' ? 'tournamentMPH' : 'tournamentKMH';
}
export function speedGroup(p:Point) {
  const source=speedSource(p);
  return !source ? null : source==='tracking' ? 'tracking' :
    source.startsWith('broadcast') ? 'broadcast' : 'tournament';
}
/** Point-level evidence takes precedence over the match's primary source.
 * A recording link alone does not imply frame-level timing. */
export function evidence({ chart:{m}, row, n, length }: Point) {
  if (!length) return 'score';
  if (row[10]) return 'tracked';
  if (row[14]) return 'manual';
  if (row[9]) return 'timed';
  if (m.counted?.includes(n)) return 'counted';
  if (m.constructed==='event' || m.eventPoints?.includes(n)) return 'event';
  return 'chart';
}
export function* points(chart: Chart, min=0, max=Infinity): Generator<Point> {
  let n = 0;
  const noAd = shortSets(chart.m);
  for (const game of chart.games) {
    let within = 0;
    for (const row of game[5]) {
      n++;
      const length = shotCount(row[4]);
      // Context queries use the entire sequence. Independent length filters
      // can skip constructing a Point, but must retain its ordinal and side.
      if (length<min || length>max) { within++; continue; }
      const score=row[2];
      const pressure = score==='unknown' ? 'unknown' : game[3] ? 'breaker'
        : score==='40-40' ? (noAd ? 'decider' : 'even')
        : score.endsWith('-AD') || (score.endsWith('-40') && score!=='AD-40') ? 'break'
        : score.startsWith('AD-') || score.startsWith('40-') ? 'hold' : 'normal';
      // Only excerpts can skip points in a game. Full charts already carry
      // the correct parity, even for long deuce games.
      let ad=within%2===1;
      if (chart.m.sparse && pressure!=='unknown') {
        const [s,r]=score.split('-');
        ad=game[3] ? Number(s)%2!==Number(r)%2 : (s==='15'||s==='40')!==(r==='15'||r==='40');
      }
      yield { chart, game, row, n, length, end: chart.m.unresolved?.includes(n) ? 'unresolved' :
        chart.m.challenges?.includes(n) ? 'challenge' : finish(row[4], length), within, pressure,
        side: pressure==='unknown' ? row[16] ?? 'unknown'
          : pressure === 'decider' ? chart.m.decidingSides?.[n] ?? 'unknown' : ad ? 'ad' : 'deuce',
        server: player(chart.m, row[0]), winner: row[1]===null?null:player(chart.m, row[1]) };
      within++;
    }
  }
}
/** Missing feed or unmatched point is unknown, never a negative observation. */
export function aceCredit({chart:{m},n}:Point):boolean|null {
  return !m.aceLog || m.aceLog.excluded.includes(n) ? null : m.aceLog.credited.includes(n);
}
/** The event credits a player for a net point. It doesn't time the approach. */
export function netPlayer(p: Point) {
  const credit=p.row[15];
  return credit ? player(p.chart.m,credit-1) : undefined;
}
export const shortSets = (m: Match) => /^Next ?Gen Finals$/.test(m.event) && m.key.startsWith('2021');
export type Opportunity = { player: number; match: boolean };

// A whole closing game can be selected even if it never reached game point.
function closingSide(p: Point) {
  const { game:g, chart:{m} }=p;
  if (g[3]) return;
  const first = shortSets(m) ? 3 : 5;
  if (g[1] >= first && g[1] > g[2]) return 0;
  if (g[2] >= first && g[2] > g[1]) return 1;
}

export function closingGame(p: Point) {
  const side=closingSide(p);
  if (side === undefined) return;
  const { chart, game, row }=p, { bestOf }=chart.m;
  return { servingFor:side===row[0],
    match:!!bestOf && setsAt(chart,game)[side]===Math.floor(bestOf/2) };
}

// Evaluate the score BEFORE this point, including chances the leader missed.
// The score within a game is server-first, whereas games and sets use A/B order.
export function opportunity(p: Point): Opportunity | undefined {
  if (p.pressure === 'unknown' || p.pressure === 'even' || p.pressure === 'normal') return;
  const { chart, game: g, row } = p, { m } = chart;
  let side: number;
  if (g[3]) {
    const [s,r] = row[2].split('-').map(Number);
    const major = /^(Australian Open|Wimbledon|Roland Garros|US Open)$/i.test(m.event);
    const year = Number(m.key.slice(0,4));
    const ten = g[1] === 0 && g[2] === 0 || g[0] === 5 && major &&
      (year >= 2022 || year >= 2019 && m.event === 'Australian Open');
    if (s === r || Math.max(s,r) < (ten ? 9 : 6)) return;
    side = s > r ? row[0] : 1 - row[0];
  } else {
    const leader = closingSide(p);
    if (leader === undefined) return;
    side = leader;
    if (p.pressure !== 'decider' && (side === row[0]) !== (p.pressure === 'hold')) return;
  }
  const match = !!m.bestOf && setsAt(chart,g)[side] === Math.floor(m.bestOf/2);
  return { player: player(m,side), match };
}
export type Stroke = {
  actor: number; i: number; raw: string; kind: string; target: string; depth: string; approach: boolean; net: boolean; miss: string;
};
// The chart uses fixed lanes for a right-handed receiver. The wing is
// relative to the player defending that end, even if they run around it.
export function targetWing(c:Catalog, m:Match, actor:number, target:string) {
  if (target!=='1' && target!=='3') return null;
  const opponent=c.hands?.[actor===m.a?m.b:m.a];
  if (!opponent) return null;
  return (target==='1')===(opponent==='R')?'forehand':'backhand';
}
export const endsInError = (p:Point) =>
  p.end==='double' || p.end==='error' || p.end==='unforced' || p.end==='forced';
export function strokes(p: Point): Stroke[] {
  // Position and target refer to court zones. Only return depth is routinely charted.
  return (p.row[4].match(/(?:^[0456]|[fbsrvzopuylmhijktq])[^fbsrvzopuylmhijktq]*/g) ?? []).map((raw, i) => {
    const kind = i === 0 ? 'serve' : raw[0];
    const actor=player(p.chart.m, (i + p.row[0]) % 2);
    // A few source sequences mark a deflection even on a winning ball.
    // Keep the original code, but assign miss tags only to actual errors.
    const missed=i===p.length-1 && actor!==p.winner && endsInError(p);
    return {
      i, raw, kind, actor,
      target: raw.match(i ? /[123]/ : /[456]/)?.[0] ?? '',
      depth: i ? raw.match(/[789]/)?.[0] ?? '' : '',
      approach: raw.includes('+'), net: raw.includes('-') || (!raw.includes('=') && /^[vzophijk]$/.test(kind)),
      miss: missed ? raw.match(/[nwxdge]/)?.[0] ?? (raw.includes('!') ? '!' : 'e') : '',
    };
  });
}
export function sideScore(p: Point, id: number) {
  if (p.pressure==='unknown') return '—';
  return p.row[2].split('-')[p.server === id ? 0 : 1];
}
export function setsAt(chart: Chart, game: Game) {
  const sets = [0, 0];
  if (chart.m.sparse) {
    const completed = chart.m.result.matchAll(/(\d+)-(\d+)/g);
    for (const [,won,lost] of [...completed].slice(0,game[0]-1))
      sets[Number(won)>Number(lost) ? chart.m.winner : 1-chart.m.winner]++;
    return sets;
  }
  for (let i = 0; i < chart.games.length && chart.games[i][0] < game[0]; i++) {
    const g = chart.games[i];
    if (g[4] && chart.games[i + 1]?.[0] !== g[0]) sets[g[4] - 1]++;
  }
  return sets;
}
export const movieFor = (m: Match, cue?: Row[6]) => cue?.[3]!==undefined ? recording(m,cue[3]) :
  cue?.[2] === 'frames' && m.frameVideo ? m.frameVideo : m.video;
export function videoUrl(m: Match, cue?: Row[6]) {
  const movie=movieFor(m,cue);
  if (!movie||!validVideo(movie)) return;
  if(movie.provider==='srf') return swissReport.url;
  if(movie.provider==='cctv') return cctvUrl(movie.id);
  if(movie.provider==='sky') return skyClip.url;
  if(movie.provider==='dailymotion') return 'https://www.dailymotion.com/video/'+movie.id;
  if(movie.provider==='usopen') return usOpenUrl(movie.id);
  if(movie.provider==='bilibili') {
    const query = new URLSearchParams();
    if (movie.page) query.set('p',String(movie.page));
    if (cue) query.set('t',String(Math.floor(cue[0]/100)));
    return 'https://www.bilibili.com/video/'+movie.id+'/'+(query.size?'?'+query:'');
  }
  if(movie.provider==='archive') return 'https://archive.org/details/'+movie.id+
    (cue?'?start='+Math.floor(cue[0]/100):'');
  const base = 'https://www.youtube.com/watch?v=' + movie.id;
  return !cue ? base : base + '&t=' + Math.floor(cue[0] / 100) + 's';
}
export const chartUrl = (key:string) => 'https://www.tennisabstract.com/charting/' + key + '.html';
export const recordUrl = (m: Match) => m.citation ? m.citation : m.constructed==='broadcast' ? videoUrl(m)! : m.constructed==='hand'
  ? 'https://www.kaggle.com/datasets/robseidl/tennis-atp-tour-australian-open-final-2019'
  : m.constructed==='tracking'
  ? 'https://github.com/adisujithkumar/hawkeye-tennis'
  : m.constructed==='frames' ? 'https://github.com/jhong93/spot'
    : chartUrl(m.originalKey || m.key);
export const versus = (m: Match, c: Catalog) => shortName(c.players[m.a]) + ' × ' + shortName(c.players[m.b]);
