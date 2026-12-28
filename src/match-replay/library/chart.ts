import { recording, validVideo, type Catalog, type Chart, type Game, type Match, type Row } from './catalog';

export const player = (m: Match, side: number) => side === 0 ? m.a : m.b;
export const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
export const shortName = (name: string) => name.replace(/^.*\b(Del Potro|\S+)$/i, '$1').replace(/^Potro$/, 'Del Potro');
export const gameNumber = (game: Game) => game[1] + game[2] + 1;
export const shotCount = (s: string) => s ? 1 + (s.match(/[fbsrvzopuylmhijktq]/g)?.length ?? 0) : 0;
export function finish(s: string, length = shotCount(s)) {
  if (!length) return 'gap';
  if (s.endsWith('?')) return 'error';
  if (length === 1) return s.endsWith('*') ? 'ace' : s.endsWith('#') ? 'unreturned' : 'double';
  return s.endsWith('*') ? 'winner' : s.endsWith('#') ? 'forced' : 'unforced';
}
export type Finish = ReturnType<typeof finish>;
export type Point = {
  chart: Chart; game: Game; row: Row; n: number; within: number; length: number; end: Finish;
  server: number; winner: number; side: 'ad' | 'deuce'; pressure: 'break' | 'hold' | 'even' | 'normal' | 'breaker';
};
export function* points(chart: Chart): Generator<Point> {
  let n = 0;
  for (const game of chart.games) {
    let within = 0;
    for (const row of game[5]) {
      n++;
      const length = shotCount(row[4]);
      const [s, r] = row[2].split('-');
      const pressure = game[3] ? 'breaker' : s === '40' && r === '40' ? 'even'
        : r === 'AD' || (r === '40' && s !== 'AD') ? 'break' : s === 'AD' || s === '40' ? 'hold' : 'normal';
      // Selected points can skip part of a game. Recover the side from the score.
      const odd = (score:string) => game[3] ? Number(score) % 2 : +(score==='15'||score==='40');
      const ad = chart.m.sparse ? odd(s)!==odd(r) : within%2;
      yield { chart, game, row, n, length, end: finish(row[4], length), within, pressure,
        side: ad ? 'ad' : 'deuce', server: player(chart.m, row[0]), winner: player(chart.m, row[1]) };
      within++;
    }
  }
}
export type Stroke = {
  actor: number; i: number; raw: string; kind: string; target: string; depth: string; approach: boolean; net: boolean; miss: string;
};
export function strokes(p: Point): Stroke[] {
  // Position and target refer to court zones. Only return depth is routinely charted.
  return (p.row[4].match(/(?:^[0456]|[fbsrvzopuylmhijktq])[^fbsrvzopuylmhijktq]*/g) ?? []).map((raw, i) => {
    const kind = i === 0 ? 'serve' : raw[0];
    return {
      i, raw, kind, actor: player(p.chart.m, (i + p.row[0]) % 2),
      target: raw.match(i ? /[123]/ : /[456]/)?.[0] ?? '',
      depth: i ? raw.match(/[789]/)?.[0] ?? '' : '',
      approach: raw.includes('+'), net: raw.includes('-') || (!raw.includes('=') && /^[vzophijk]$/.test(kind)),
      miss: raw.match(/[nwxdge]/)?.[0] ?? '',
    };
  });
}
export function sideScore(p: Point, id: number) {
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
export const recordUrl = (m: Match) => m.citation ? m.citation : m.constructed==='broadcast' ? videoUrl(m)! : m.constructed==='hand'
  ? 'https://www.kaggle.com/datasets/robseidl/tennis-atp-tour-australian-open-final-2019'
  : m.constructed==='tracking'
  ? 'https://github.com/adisujithkumar/hawkeye-tennis'
  : m.constructed==='frames' ? 'https://github.com/jhong93/spot'
    : 'https://www.tennisabstract.com/charting/' + (m.originalKey || m.key) + '.html';
export const versus = (m: Match, c: Catalog) => shortName(c.players[m.a]) + ' × ' + shortName(c.players[m.b]);
