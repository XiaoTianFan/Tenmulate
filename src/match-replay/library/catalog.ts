/** Version the index and point shards together so an update cannot pair
 * scores from one release with players from another. No footage is hosted. */
import { checkActive, nextTurn, readStudy, studyIndex, StudyTimeout } from './studyFetch';
export { studyOrigin } from './studyFetch';
// Contact to contact, including the bounce and recovery before an overhead.
// A defensive lob can take more than six seconds. Keep a finite cut guard.
export const maxReplyMs = 8000;
export type Cue = [number, number, 'anchor' | 'score' | 'clock' | 'frames', number?];
/** Source frame numbers. Segment end is exclusive. 0 = serving from the near end. */
export type FrameTrace = [number, number, number[], (number | null)[], 0 | 1];
/** From the serving end facing +Z, +X left. Horizontal units 0.1m, vertical 0.05m.
 * Contact X Z height, crossing X height, first bounce X Z. Null = unreported. */
export type Marks = [number, number, number, number|null, number|null, number|null, number|null];
/** Image-based half-metre estimates. Hitter X, player depth where feet
 * are visible, bounce X/Z and the number of frames supporting a bounce.
 * Player position is distinct from the ball contact. */
export type FilmEstimate = [number|null,number|null,number|null,number|null,number];
/** Separately hand-charted locations (0.25 m), recorded in the same
 * server-facing axes. Contact, bounce, hitter, receiver, ms to next shot. */
export type Annotation = [
  number|null, number|null, number|null, number|null, number|null, number|null, number|null, number|null, number|null,
];
export type Service = [number|null, 'Slice'|'Flat'|'Kick'|'Pronated'|null, boolean];
/** Tournament fields in A/B order. Feed rally counts often omit the terminal error. */
export type EventPoint = [
  'W'|'BW'|'B'|'BC'|'C'|null, 'CTL'|'NCTL'|null, 'D'|'ND'|null,
  number|null, number|null, number|null, number|null,
];
export type Row = [0 | 1, 0 | 1 | null, string, 0 | 1 | 2, string, number?, (Cue | null)?, (string | null)?,
  (EventPoint|null)?, (FrameTrace|null)?, (Marks[]|null)?, (Service|null)?, (Cue|null)?, ((FilmEstimate|null)[]|null)?, ((Annotation|null)[]|null)?,
  // Tournament net credit. 0 = neither credited, 1 = A, 2 = B. Missing = no report.
  (0|1|2|null)?,
  // A serve side seen independently of a missing point score in a filmed selection.
  ('ad'|'deuce'|null)?];
export type Game = [number, number, number, 0 | 1, 0 | 1 | 2, Row[]];
type Rate = [number,number];
type FrameSize = [number,number];
/** Native dimensions of the review copy and, when used, a time-checked optical pass. */
export type Movie = { reviewSize?: FrameSize; opticalSize?: FrameSize; provider?: 'archive' | 'bilibili' | 'usopen' | 'srf' | 'cctv' | 'sky' | 'dailymotion'; page?: number; id: string; title: string; channel: string; seconds: number; sourceType: 'broadcast' | 'condensed' | 'highlights' | 'clips'; fps?: Rate };
export type Match = {
  key: string; a: number; b: number; winner: 0 | 1; event: string; round: string; surface: string; result: string;
  by: string; part: number; points: number; ready: number; games: number; shots: number; speeds: number; cues: number;
  tracking?: string; venue?: string; positions?: number; spins?: number; serveTypes?: number;
  frames?: number; filmBounces?: number; stances?: number; frameVideo?: Movie; alternateVideo?: Movie; otherVideos?: Movie[]; videoFps?: [number,number]; speedSource?: 'mph'; constructed?: 'tracking' | 'frames' | 'hand' | 'broadcast' | 'event';
  /** Points restored between previously published entries. Keep the old share targets. */
  inserted?: number[];
  /** Stable suffix for each inserted entry after a second chart correction. */
  insertKeys?: number[];
  /** Independent sum of the players' service-point totals. */
  eventTotal?: number;
  /** Per-server service points or service points won disagree with the chart. */
  scoreConflict?: true;
  /** One-based set / game pairs where the clip establishes the point but not the game. */
  inferredGames?: [number,number][];
  /** Review estimates in source frames by point, in contact order. */
  contactTolerance?: Record<number,number[]>;
  /** One-based shot numbers timed from an audible strike outside the picture. */
  audioOnlyShots?: Record<number,number[]>;
  /** Removed entries, in the original point numbering. Never reuse these share IDs. */
  retired?: number[];
  /** Also used for a score-only clip. Entries are [1-based shot, source frame].
   * They are never evidence for a complete contact clock. */
  partial?: Record<number,[number,number][]>;
  /** Cuts or slow motion. Frames locate pictures only, even if every contact is visible. */
  retimed?: number[];
  /** Tracking ends one shot early when the final attempt has no recorded centre. */
  trackingTail?: number[];
  /** A verified chart supplements the original tournament or tracking feed. */
  chartSupplement?: string;
  eventPoints?: number[];
  /** Game-opening scores with known totals but unknown order. No replay for these points. */
  unordered?: number;
  /** 1-based points whose sequence was derived from the tournament rally count. */
  counted?: number[];
  /** A failed challenge ended play on the final, in-bounds shot. */
  challenges?: number[];
  /** Score entries awarded without a serve. An awarded game can span four entries. */
  awards?: Record<number, 'point' | 'game'>;
  /** Winner known, play ends at the last supported contact. */
  unresolved?: number[];
  /** Independently aligned tournament feed. Both lists use 1-based ordinals. */
  aceLog?: { credited:number[]; excluded:number[] };
  netRecords?: number;
  /** Override tournament speed provenance for individual stadium radar readings. */
  radarMph?: Record<number, number>;
  radarKph?: Record<number, number>;
  /** Source display times (centiseconds), not contact times. A first
   * fault can have a reading even if the second serve has none. */
  radarDisplay?: Record<number, {firstFault?:[number,number]; finalAt?:number}>;
  bestOf?: 3 | 5; decidingSides?: Record<number, 'deuce'|'ad'>;
  /** Selection numbers immediately preceded by a reviewed, consecutive point. */
  follows?: number[];
  excerpt?: boolean; sparse?: boolean; citation?: string; crossCheck?: string;
  annotation?: 'seidl' | 'lim'; manual?: number; intervals?: number;
  archived?: boolean; originalKey?: string; slam?: string; video?: Movie; placement?: number; returnDepth?: number; distance?: number;
};
/** Winner, other player, year, event, round, surface, winner-first score and optional chart. */
export type Meeting = [number, number, string, string, string, string, string, number|null, string?];
export type Catalog = {
  schema: 'court-study/1'; edition: string; date: string; totals: Record<string, number>;
  sources: Record<string, string>; parts: number; playerChunk?: number; players: string[]; searchNames?: string[]; hands?: Array<'L'|'R'|null>; matches: Match[];
  history?: Meeting[]; rivalries: [number, number, number, number, number][];
};
type Shard = { edition: string; schema: string; matches: Record<number, Game[]> };
const check: (valid: unknown) => asserts valid = valid => { if (!valid) throw new Error('Incomplete study data'); };
const count = (value: number, max: number) => Number.isSafeInteger(value) && value >= 0 && value <= max;
export const chartKey = /^\d{8}-M-[\w.-]{3,154}$/;
const videoKey = /^[-_A-Za-z0-9]{11}$/;
// These editions have distinct official link formats. Keep origins and paths
// under application control, never in the external index.
const reportLinks = new Set([
  'https://news.bbc.co.uk/sport2/hi/tennis/7387664.stm',
  'https://news.bbc.co.uk/sport2/hi/tennis/7524078.stm',
  'https://novakdjokovic.com/en/news/tennis/novak-sets-up-nalbandian-clash/',
  'https://novakdjokovic.com/en/news/tennis/nole-battles-through-to-the-quarterfinals/',
  'https://sports.sohu.com/20091013/n267329878.shtml',
  'https://www.sportsnet.ca/tennis/rome-masters-0-3/',
  'https://www.chron.com/sports/article/murray-advances-when-roddick-retires-at-ericsson-1635378.php',
  'https://im.rediff.com/sports/2008/feb/14murray.htm',
  'https://www.independent.co.uk/sport/tennis/murray-picked-off-as-nadal-suffers-rare-clay-reverse-822659.html',
  'https://www.oneindia.com/2006/10/12/nalbandian-freaches-vienna-quarter-finals-1160719158.html',
  'https://www.asapsports.com/show_interview.php?id=55305',
  'https://web.archive.org/web/20090604141322id_/http://www.internazionalibnlditalia.it/1/PopNews.asp?LNG=EN&IDNews=473',
  'https://web.archive.org/web/20100417224151id_/http://www.atpworldtour.com/News/Tennis/2010/04/15/Monte-Carlo-Thursday-Djokovic-Stops-Wawrinka.aspx',
  'https://sportnet.hr/vijesti/tenis/kralj-carlos-u-polufinalu/313493/',
  'https://www.tennis.com/news/articles/ccc-friday',
  'https://web.archive.org/web/20081113093403/http://www.masters-cup.com/1/news/2008/shanghai_monday2.asp',
  'https://www.oneindia.com/2006/03/23/tennis-wawrinka-ends-murrays-miami-dream-1143098188.html',
  'https://m.rediff.com/sports/report/ten2/20050218.htm',
  'https://sportnet.hr/vijesti/tenis/nesretan-kraj-u-umagu-wawrinki-prvijenac/313520/',
]);
export const swissReport = {
  id:'6c557c02-c6a8-4d22-9cc1-6db21b4da521',
  url:'https://www.srf.ch/play/tv/tagesschau/video/tennis?urn=urn:srf:video:6c557c02-c6a8-4d22-9cc1-6db21b4da521',
} as const;
export const skyClip = {
  id:'344037',
  url:'https://video.sky.it/sport/tennis/video/tennis-djokovic-del-potro-la-partita-in-un-minuto-344037',
} as const;
const cctvClips = new Map<string, string>([
  ['VIDE42AXBxXzCcY50Az3jFEs100909', 'https://sports.cctv.com/2010/09/09/VIDE42AXBxXzCcY50Az3jFEs100909.shtml'],
  ['VIDEpbg0At0RjcsdoMY34AFG100812', 'https://sports.cctv.com/2010/08/12/VIDEpbg0At0RjcsdoMY34AFG100812.shtml'],
  ['VIDErqiiUBeGy5ykLIlLbltz100729', 'https://sports.cctv.com/2010/07/29/VIDErqiiUBeGy5ykLIlLbltz100729.shtml'],
  ['VIDEfCF1w6DHMHURzsl1QNSm091014', 'https://sports.cctv.com/2009/10/14/VIDEfCF1w6DHMHURzsl1QNSm091014.shtml'],
  ['VIDEfs7McO5BAngJOfsgcjq9091014', 'https://sports.cctv.com/2009/10/14/VIDEfs7McO5BAngJOfsgcjq9091014.shtml'],
  ['VIDEUQ4YxYbGUBb0VM2l2bCf091014', 'https://sports.cctv.com/2009/10/14/VIDEUQ4YxYbGUBb0VM2l2bCf091014.shtml'],
  ['VIDE1407366725425384', 'https://sports.cctv.com/2014/08/07/VIDE1407366725425384.shtml'],
]);
export const cctvUrl = (id: string) => cctvClips.get(id);
const usOpenClips = new Map<string, string>([
  ['3e2cf1c-00ab61c0013', 'https://www.usopen.org/en_US/video/watch/2016/dominic-thiem-vs-juan-martin-del-potro/3e2cf1c-00ab61c0013'],
  ['0139984027e8000006e0', 'https://ustadownload.edgesuite.net/http/2012/HIG_20120905_E0_EN_512x288_332kbps_novakdjokovicvsstanislaswawrinka.mp4'],
]);
export const usOpenUrl = (id: string) => usOpenClips.get(id);
const archiveKey = /^[A-Za-z0-9][A-Za-z0-9._-]{2,192}$/;
const validRate = (fps:Rate) => Array.isArray(fps) && fps.length===2 &&
  count(fps[0],120000) && count(fps[1],10000) && fps[1]>0 && fps[0]/fps[1]>=8 && fps[0]/fps[1]<=120;
const validSize = (s:FrameSize) => Array.isArray(s) && s.length===2 && s.every(n=>count(n,16384) && n>0);
export function validVideo(v:Movie) {
  if (v.reviewSize!==undefined && !validSize(v.reviewSize)) return false;
  if (v.opticalSize!==undefined && (!v.reviewSize || !validSize(v.opticalSize) || v.opticalSize[1]<=v.reviewSize[1])) return false;
  if (v.fps!==undefined && !validRate(v.fps)) return false;
  if (v.page!==undefined && (v.provider!=='bilibili' || !count(v.page,9999) || !v.page)) return false;
  return typeof v.id==='string' && (v.provider==='srf'
    ? v.id===swissReport.id
    : v.provider==='cctv'
    ? cctvClips.has(v.id)
    : v.provider==='sky'
    ? v.id===skyClip.id
    : v.provider==='dailymotion'
    ? /^x[a-z0-9]{5,10}$/.test(v.id)
    : v.provider==='usopen'
    ? usOpenClips.has(v.id)
    : v.provider==='bilibili'
    ? /^BV[A-Za-z0-9]{10}$/.test(v.id)
    : v.provider==='archive'
    ? archiveKey.test(v.id) && !v.id.includes('..')
    : v.provider===undefined && videoKey.test(v.id)) && v.seconds>0 && Number.isFinite(v.seconds);
}

export function validateIndex(c: Catalog) {
  const t=c.totals;
  if (t?.firstToLastCs!==undefined || t?.oneHitPoints!==undefined)
    check(count(t.firstToLastCs,t.timedCs) && count(t.oneHitPoints,t.frames));
  if (t?.clipCs!==undefined) {
    check(count(t.clipCs,Number.MAX_SAFE_INTEGER) && count(t.timedCs,t.clipCs) &&
      count(t.completeTimedCs,t.timedCs) && count(t.completeTimed,t.timedMatches) && count(t.detailVideos,t.videos));
  }
  check(c?.schema === 'court-study/1' && /^[a-f0-9]{10}$/.test(c.edition) && count(c.parts, 512));
  check(c.playerChunk===undefined || (count(c.playerChunk,128) && c.playerChunk>0));
  check(Array.isArray(c.players) && c.players.length >= 2 && c.players.every(p => typeof p === 'string' && p.length < 96));
  if (c.hands!==undefined) check(Array.isArray(c.hands) && c.hands.length===c.players.length &&
    c.hands.every(hand=>hand==='L' || hand==='R' || hand===null));
  check(c.matches.length > 0 && c.matches.length <= 10000 && new Set(c.matches.map(m => m.key)).size === c.matches.length);
  for (const m of c.matches) {
    check(chartKey.test(m.key) && m.a!==m.b && count(m.a,c.players.length-1) && count(m.b,c.players.length-1) &&
      c.players[m.a] && c.players[m.b] && count(m.part,c.parts-1));
    check(count(m.winner, 1) && count(m.points, 5000) && count(m.ready, m.points) && m.ready > 0 && count(m.cues, m.ready));
    check([m.event, m.round, m.by, m.surface, m.result].every(x => typeof x === 'string'));
    for (const v of [m.video, m.frameVideo, m.alternateVideo]) if (v) check(validVideo(v));
    if (m.otherVideos) check(Array.isArray(m.otherVideos) && m.otherVideos.length<=7 &&
      !!m.video && !!m.alternateVideo && m.otherVideos.every(validVideo));
    if (m.constructed==='broadcast') check(m.video);
    if (m.chartSupplement!==undefined) check(typeof m.chartSupplement==='string' && chartKey.test(m.chartSupplement));
    if (m.retimed!==undefined) check(Array.isArray(m.retimed) && m.retimed.every(n=>!!m.partial?.[n]));
    for (const group of [m.trackingTail,m.eventPoints,m.retimed]) {
      if (group!==undefined) check(Array.isArray(group) && group.length>0 && group.length<=m.ready &&
        group.every((n,i)=>count(n,m.points) && n>0 && (!i || n>group[i-1])));
    }
    if (m.partial!==undefined) {
      check(!!m.partial && typeof m.partial==='object' && !Array.isArray(m.partial));
      const entries=Object.entries(m.partial);
      check(entries.length>0 && entries.length<=m.cues);
      for (const [id,hits] of entries)
        check(/^[1-9]\d*$/.test(id) && +id<=m.points && Array.isArray(hits) && hits.length<600);
    }
    if (m.challenges !== undefined) check(Array.isArray(m.challenges) &&
      m.challenges.length>0 && m.challenges.length<=m.ready &&
      m.challenges.every((n,i)=>count(n,m.points) && n>0 && (!i || n>m.challenges![i-1])));
    if (m.aceLog !== undefined) {
      check(!!m.slam && !m.sparse && !!m.aceLog);
      const { credited,excluded }=m.aceLog;
      for(const list of [credited,excluded]) check(Array.isArray(list) && list.length<=m.points &&
        list.every((n,i)=>count(n,m.points) && n>0 && (!i || n>list[i-1])));
      check(excluded.length<m.points && new Set([...credited,...excluded]).size===credited.length+excluded.length);
    }
    if (m.awards !== undefined) {
      check(!m.sparse && !!m.awards && typeof m.awards==='object' && !Array.isArray(m.awards));
      const entries=Object.entries(m.awards);
      check(entries.length>0 && entries.length<=m.points-m.ready);
      for(const [n,kind] of entries) check(/^[1-9]\d*$/.test(n) && +n<=m.points && (kind==='point'||kind==='game'));
    }
    if (m.unordered !== undefined) check(!m.sparse && !m.excerpt && !m.slam &&
      count(m.unordered,m.points-m.ready) && m.unordered>0);
    if (m.retired !== undefined) check(Array.isArray(m.retired) &&
      m.retired.length>0 && m.retired.length<=m.points &&
      m.retired.every((n,i)=>count(n,m.points+m.retired!.length) && n>0 && (!i || n>m.retired![i-1])));
    if (m.inferredGames!==undefined) {
      check(m.sparse && Array.isArray(m.inferredGames) && m.inferredGames.length>0 && m.inferredGames.length<=m.games);
      const seen=new Set<string>();
      for (const pair of m.inferredGames) {
        check(Array.isArray(pair) && pair.length===2 && count(pair[0],9) && pair[0]>0 &&
          count(pair[1],401) && pair[1]>0 && !seen.has(pair.join('/')));
        seen.add(pair.join('/'));
      }
    }
    for (const field of ['contactTolerance','audioOnlyShots'] as const) {
      const info=m[field];
      if (info===undefined) continue;
      check(m.frames && info && typeof info==='object' && !Array.isArray(info));
      for (const [key,list] of Object.entries(info)) {
        check(/^[1-9]\d*$/.test(key) && +key<=m.points && Array.isArray(list) && list.length && list.length<600);
        check(list.every((v,i)=>field==='contactTolerance' ? count(v,120) && v>0 :
          count(v,600) && v>0 && (!i || v>list[i-1])));
      }
    }
    if (m.inserted !== undefined) check(Array.isArray(m.inserted) &&
      m.inserted.length>0 && m.inserted.length<m.points &&
      m.inserted.every((n,i)=>count(n,m.points) && n>0 && (!i || n>m.inserted![i-1])));
    if (m.insertKeys!==undefined) {
      const keys=m.insertKeys;
      check(Array.isArray(keys) && keys.length===m.inserted?.length &&
        keys.every(n=>count(n,9999) && n>0) && new Set(keys).size===keys.length);
    }
    if (m.eventTotal!==undefined) {
      check(count(m.eventTotal,5000) && m.eventTotal>0 && !m.awards);
      check(m.sparse || m.scoreConflict || m.eventTotal===m.points);
    }
    if (m.scoreConflict!==undefined) check(m.scoreConflict===true && !!m.eventTotal && !m.sparse);
    if (m.unresolved !== undefined) check(Array.isArray(m.unresolved) &&
      m.unresolved.length>0 && m.unresolved.length<=m.ready &&
      m.unresolved.every((n,i)=>count(n,m.points) && n>0 && (!i || n>m.unresolved![i-1]) && !m.challenges?.includes(n)));
    if (m.netRecords!==undefined) check(!!m.slam && count(m.netRecords,m.points) && m.netRecords>0);
    if (m.radarMph !== undefined) {
      check(m.radarMph && typeof m.radarMph==='object' && !Array.isArray(m.radarMph));
      for (const [index,mph] of Object.entries(m.radarMph))
        check(/^[1-9]\d*$/.test(index) && +index<=m.points && count(mph,186) && mph>0);
    }
    if (m.radarKph !== undefined) {
      check(!!m.video && !!m.radarKph && typeof m.radarKph==='object' && !Array.isArray(m.radarKph));
      for (const [index,kph] of Object.entries(m.radarKph))
        check(/^[1-9]\d*$/.test(index) && +index<=m.points && count(kph,300) && kph>0 &&
          !m.radarMph?.[+index]);
    }
    if (m.radarDisplay !== undefined) {
      check(!!m.video && !!m.radarDisplay && typeof m.radarDisplay==='object' && !Array.isArray(m.radarDisplay));
      const limit=Math.ceil(m.video.seconds*100)-1;
      for (const [index,readings] of Object.entries(m.radarDisplay)) {
        check(/^[1-9]\d*$/.test(index) && +index<=m.points && !!readings &&
          typeof readings==='object' && !Array.isArray(readings));
        const {firstFault,finalAt}=readings;
        check(firstFault!==undefined || finalAt!==undefined);
        if (firstFault!==undefined) check(Array.isArray(firstFault) && firstFault.length===2 &&
          count(firstFault[0],300) && firstFault[0]>0 && count(firstFault[1],limit));
        if (finalAt!==undefined) check(count(finalAt,limit) && !!m.radarKph?.[+index] &&
          (!firstFault || firstFault[1]<finalAt));
      }
    }
    if (m.counted !== undefined) check(!!m.slam && !m.sparse && Array.isArray(m.counted) &&
      m.counted.length>0 && m.counted.length<=m.ready &&
      m.counted.every((n,i)=>count(n,m.points) && n>0 && (!i || n>m.counted![i-1])));
    if (m.constructed==='event') check(m.citation && (m.excerpt || (m.counted && m.ready===m.points)));
    if (m.sparse) check(m.excerpt);
    if (m.follows) check(m.sparse && Array.isArray(m.follows) && m.follows.length<m.points &&
      m.follows.every((n,i)=>count(n,m.points) && n>1 && (!i || n>m.follows![i-1])));
    if (m.bestOf !== undefined) check(m.bestOf === 3 || m.bestOf === 5);
    if (m.decidingSides !== undefined) {
      check(!!m.decidingSides && typeof m.decidingSides === 'object' && !Array.isArray(m.decidingSides));
      for (const [index,side] of Object.entries(m.decidingSides))
        check(/^[1-9]\d*$/.test(index) && +index <= m.points && (side === 'deuce' || side === 'ad'));
    }
    for (const link of [m.citation, m.crossCheck]) if (link != null) {
      if (reportLinks.has(link)) continue;
      const url=new URL(link);
      check(url.protocol==='https:' && !url.port && !url.username && !url.password && !url.search && !url.hash &&
        (['www.tennis-x.com','www.oasport.it','github.com','www.theguardian.com','theworldoftennis.com'].includes(url.hostname) ||
         url.hostname==='www.tennis.com' && /^\/news\/articles\/[a-z0-9-]+\/?$/.test(url.pathname) ||
         url.hostname==='www.tennislive.net' && /^\/atp\/match\/[A-Za-z0-9-]+\/[a-z0-9-]+\/$/.test(url.pathname) ||
         ['as.com','chile.as.com','mexico.as.com','colombia.as.com'].includes(url.hostname) &&
         url.pathname.startsWith('/resultados/tenis/')));
    }
    // Older broadcast excerpts can have an 8 Hz source clock. Keep the original
    // rational rate so timing and clip URLs agree with the recording.
    if (m.videoFps!==undefined) check(m.video && validRate(m.videoFps));
    if (m.tracking) check(/^atp_(australian_open|roland_garros)_\d{4}(?:SM|MS)\d{3}$/.test(m.tracking));
  }
  check(c.totals.matches === c.matches.length && Array.isArray(c.rivalries) && c.sources.license === 'CC BY-NC-SA 4.0');
  if (c.history) {
    check(c.history.length===c.totals.meetings);
    const linked=new Set<number>();
    for (const [a,b,year,event,round,court,score,i,report] of c.history) {
      if (report!==undefined) check(i===null && reportLinks.has(report));
      check(a!==b && c.players[a] && c.players[b] && /^\d{4}$/.test(year) &&
        [event,round,court,score].every(v=>typeof v==='string'));
      if(i===null)continue;
      const m=c.matches[i];
      check(m && !linked.has(i) && (m.winner?m.b:m.a)===a && (m.winner?m.a:m.b)===b);
      linked.add(i);
    }
    check(linked.size===c.matches.length);
  }
  return c;
}

/** Independent source clocks, including multi-part highlights. Slot 0 is the primary feed. */
export function recording(m:Match, slot?:number) {
  if (slot===undefined) return m.video;
  if (!count(slot,8) || !slot) return;
  return slot===1 ? m.alternateVideo : m.otherVideos?.[slot-2];
}

/** An alternate cut can run at a different frame rate from the full broadcast. */
export function frameRate(m:Match, cue?:Cue|null) {
  const film = m.frameVideo ?? recording(m,cue?.[3]);
  return film?.fps ?? m.videoFps;
}

// Before deuce, the first reliable score can establish both players’ totals
// without establishing which player won an individual opening point.
export function unorderedPrefix(game: Game) {
  const rows=game[5];
  const start=rows.findIndex(r=>r[1]===null);
  if (start===-1) return;
  const end=rows.findIndex((r,i)=>i>start && r[1]!==null);
  check(end>start+1 && end<6);
  const [a,b,extra]=rows[end][2].split('-').map(s=>['0','15','30','40'].indexOf(s));
  check(a>0 && b>0 && a+b===end && extra===undefined);
  const server=rows[end][0];
  // Subtract any opening points recovered from a second recording.
  let held=0;
  for (let i=0;i<start;i++) {
    const row=rows[i], score=['0','15','30','40'];
    check(row[0]===server && row[2]===score[held]+'-'+score[i-held]);
    if (row[1]===server) held++;
  }
  const won=a-held, lost=b-(start-held);
  check(won>0 && lost>0);
  return {start,count:end-start,server,won:server?[lost,won]:[won,lost]};
}

// Same alphabet as strokes(). A scan avoids allocating a match array
// per row during both validation and point filtering.
// A letter can be a stroke or a qualifier. Count only stroke tokens.
const replyCodes = new Uint8Array(128);
for (const letter of 'fbsrvzopuylmhijktq') replyCodes[letter.charCodeAt(0)]=1;
export function shotCount(code:string) {
  if(!code)return 0;
  let n=1;
  for(let i=1;i<code.length;i++)if(replyCodes[code.charCodeAt(i)])n++;
  return n;
}

export function validateGames(m: Match, games: Game[]) {
  check(games?.length === m.games);
  if (m.inferredGames) {
    const ids=new Set(games.map(g=>g[0]+'/'+(g[1]+g[2]+1)));
    check(m.inferredGames.every(pair=>ids.has(pair.join('/'))));
  }
  // A highlights producer may lead with match point. Keep score order for
  // study and validate those windows in source order on each film clock.
  const windows = new Map<Movie,[number,number][]>();
  const frames = new Map<Movie,[number,number][]>();
  function add(pool:typeof windows,movie:Movie,a:number,b:number) {
    const list=pool.get(movie)??[];
    list.push([a,b]);
    pool.set(movie,list);
  }
  let netRecords=0, stances=0, filmBounces=0, manual=0, intervals=0, shots=0, speeds=0;
  const counted = new Set(m.counted);
  const tails = new Set(m.trackingTail), events = new Set(m.eventPoints);
  let total = 0, ready = 0, cues = 0, timed = 0, located = 0, unordered = 0;
  for (const g of games) {
    check(g.length === 6 && count(g[0], 9) && count(g[1], 200) && count(g[2], 200) && count(g[3], 1) && count(g[4], 2));
    const prefix=unorderedPrefix(g);
    if (prefix) {
      check(!!m.unordered && g[0]>0 && !g[3] && !m.sparse && !m.excerpt && !m.slam);
      unordered+=prefix.count;
    }
    let within=0;
    for (const r of g[5]) {
      within++;
      check(count(r[0], 1) && count(r[3], 2));
      const partial=m.partial?.[total+1];
      if (partial) {
        const cue=r[6], n=shotCount(r[4]);
        check(!!cue && !r[9] && !!n && cue[2]!=='frames' && (partial.length<n ||
          partial.length===n && !!m.retimed?.includes(total+1)));
        if (partial.length) {
          const rate=recording(m,cue[3])?.fps ?? m.videoFps;
          check(rate && validRate(rate));
          const scale=100*rate[1]/rate[0];
          partial.forEach((h,i)=>{
            check(Array.isArray(h) && h.length===2 && count(h[0],n) && h[0]>0 && count(h[1],18_000_000) &&
              h[1]*scale>=cue[0]-.5 && h[1]*scale<cue[1]+.5 &&
              (!i || h[0]>partial[i-1][0] && h[1]>partial[i-1][1]));
          });
        }
      }
      if (tails.has(total+1)) check(!!r[10] && !!r[9] && r[10].length>0 && /[#@?]$/.test(r[4]));
      if (events.has(total+1)) check(!!r[4] && !r[9] && !r[14] && !r[10] && !counted.has(total+1));
      if (r[1]===null) {
        check(!!prefix && within>prefix.start && within<=prefix.start+prefix.count && r[0]===prefix.server);
        check(r[2]==='unknown' && !r[3] && r[4]==='' && r.length===5 && !m.awards?.[total+1]);
        total++;
        continue;
      }
      check(count(r[1],1));
      if (r[2]==='unknown') {
        // Require a source, an observed rally and an identified regular game.
        check(m.sparse && m.excerpt && g[0]>0 && !g[3] && r[6] && r[4] && r[6][2]!=='score');
        check(r[16]==null || r[16]==='ad' || r[16]==='deuce');
        check(!m.follows?.includes(total+1) && !m.follows?.includes(total+2));
      } else check(/^(\d+|AD)-(\d+|AD)$/.test(r[2]) && r[16]==null);
      check(typeof r[4] === 'string' && (!r[4] || /^[0456][0-9a-z@#*+;!^=-]{1,511}\??$/.test(r[4])));
      check(!r[5] || count(r[5], 300));
      if (m.aceLog && !m.aceLog.excluded.includes(total+1)) {
        check(r[4] && !m.challenges?.includes(total+1) && !m.unresolved?.includes(total+1));
        if (m.aceLog.credited.includes(total+1)) check(r[0]===r[1]);
      }
      const award=m.awards?.[total+1];
      if (award) {
        check(r[3]===0 && r[4]==='' && !r[5] && r.slice(6).every(v=>v==null));
        if(award==='game') check(!g[3] && g[4]===r[1]+1);
      }
      const detail = r[8];
      if (detail) {
        const [width,serve,reply,a,b,rally,time] = detail;
        check(detail.length === 7 && !!m.slam && (!width || ['W','BW','B','BC','C'].includes(width)));
        check((!serve || serve === 'CTL' || serve === 'NCTL') && (!reply || reply === 'D' || reply === 'ND'));
        check([a,b].every(v=>v===null || Number.isFinite(v) && v > 0 && v < 250));
        check((rally===null || count(rally,600)) && (time===null || count(time,172800)));
      }
      if (r[15]!=null) {
        check(!!m.slam && count(r[15],2));
        netRecords++;
      }
      const length=shotCount(r[4]);
      const unresolved=m.unresolved?.includes(total+1);
      if (unresolved || m.challenges?.includes(total+1)) {
        if (unresolved) check(r[9] && !m.challenges?.includes(total+1));
        const replies = length-1;
        check(!counted.has(total+1) && r[4] && !/[@#*?nwxdge]/.test(r[4]) && (r[0]+replies)%2===r[1]);
      }
      const display=m.radarDisplay?.[total+1];
      if (display) check(!!r[6] && !!m.video && !r[6][3] &&
        (r[6][2]!=='frames'||!m.frameVideo) && (!display.firstFault || r[3]===2));
      const mph = m.radarMph?.[total+1];
      if (mph!=null) check(r[5]===Math.round(mph*1.609344));
      const kph = m.radarKph?.[total+1];
      if (kph!=null) check(r[5]===kph && !!r[6] && !r[11]?.[2]);
      if (counted.has(total+1)) {
        // Successful strokes exclude the final miss. Even counts give the
        // returner the point, including zero for a double fault.
        const made = detail?.[5], code = r[4];
        check(!!m.slam && made!=null && !r[9] && !r[10] && !r[13] && !r[14]);
        check(/^[0456](?:q*[fbq]?[*]|q*@|q+e[?]|#)$/.test(code));
        const attempted = length;
        check(made===attempted-Number(!/[*#]$/.test(code)) && r[1]===(made%2?r[0]:1-r[0]));
      }
      const cue = r[6], trace = r[9], marks = r[10], serve = r[11];
      const tolerance=m.contactTolerance?.[total+1], bySound=m.audioOnlyShots?.[total+1];
      if (tolerance) check(trace && tolerance.length===trace[2].length);
      if (bySound) check(trace && bySound.every(v=>v<=trace[2].length));
      if (cue) {
        const secondary = cue[2] === 'frames' && !!m.frameVideo;
        const movie = secondary ? m.frameVideo : recording(m,cue[3]);
        check(cue.length===3 || cue.length===4 && !!cue[3] && !secondary);
        check(movie && count(cue[0],cue[1]-1) && count(cue[1],100 * movie.seconds + 1) &&
          ['anchor','clock','score','frames'].includes(cue[2]));
        add(windows,movie,cue[0],cue[1]);
        cues++;
      }
      if (r[12]) {
        const [a,b,source,other] = r[12];
        const ref=recording(m,other);
        // Separate highlight programmes can both be secondary to the main feed.
        check(cue && (other ? other!==cue[3] : !cue[3]) && ref && count(a,b-1) && count(b,ref.seconds*100+1) && ['anchor','clock','score'].includes(source));
        if(other) {
          add(windows,ref,a,b);
        } else check(other===undefined && trace);
      }
      check(!!trace === (cue?.[2] === 'frames'));
      if (r[13]) {
        const estimates=r[13];
        check(trace && estimates.length===trace[2].length);
        estimates.forEach((e,i)=>{
          if (!e) return;
          const [x,z,u,v,seen]=e;
          check(e.length===5 && (x!=null || u!=null));
          check(x===null || count(Math.abs(x),14));
          check(z===null || x!==null && count(Math.abs(z),35) && (i%2?z>0:z<0));
          if(x!=null)stances++;
          if(u!=null) {
            check(trace[3][i]!=null && count(Math.abs(u),13) && v!=null && count(Math.abs(v),34) && (i%2?v<0:v>0));
            // High-cadence broadcasts can supply thirteen distinct samples
            // across the local 0.51 s bounce fit. Each must fit in this clip.
            check(count(seen,13) && seen>=5 && seen<=trace[1]-trace[0]);
            filmBounces++;
          } else check(v==null && seen===0);
        });
      }
      if (r[14]) {
        const records=r[14];
        const n=length;
        check(m.annotation && r[4] && records.length===n && records.some(Boolean));
        manual++;
        records.forEach((t,i)=>{
          if(!t)return;
          check(t.length===9 && t.some(v=>v!=null));
          const side=i%2?1:-1;
          for(const k of [0,2,4,6]){
            const u=t[k],v=t[k+1];
            check(u===null&&v===null || u!=null&&v!=null && count(Math.abs(u),32) &&
              count(Math.abs(v),76) && v*side*([0,4].includes(k)?1:-1)>0);
          }
          if(t[8]!==null){check(i<n-1 && count(t[8],6000) && t[8]>=150);intervals++;}
        });
      }
      if (trace || marks) {
        const n = length;
        check(r[4]);
        if (trace) {
          const [lo,hi,hits,bounces,far] = trace;
          const rate=frameRate(m,cue);
          check(cue && rate && validRate(rate) && count(lo,hi-1) && count(hi,18_000_000) && count(far,1));
          const seconds = rate[1] / rate[0];
          check(Math.abs(lo*seconds*100-cue[0]) < 1 && Math.abs(hi*seconds*100-cue[1]) < 1);
          check(hits.length===n && bounces.length===n);
          hits.forEach((h,i)=>{
            const b=bounces[i], limit=hits[i+1] ?? hi;
            check(count(h,limit-1) && h>=lo && (!i || (h-hits[i-1])*seconds>=.15 && (h-hits[i-1])*seconds<=maxReplyMs/1000));
            check(b===null || count(b,limit-1) && b>h);
          });
          add(frames,(m.frameVideo??recording(m,cue[3]))!,lo,hi);timed++;
        }
        if (marks) {
          check(m.tracking && marks.length===n-Number(tails.has(total+1)));
          for (const values of marks) {
            const [x,z,h,u,v,a,b]=values;
            check(values.length===7 && count(Math.abs(x),130) && count(Math.abs(z),220) && count(h,104) && h>0);
            check((u===null && v===null) || (u!=null && v!=null && count(Math.abs(u),110) && count(v,380)));
            check((a===null && b===null) || (a!=null && b!=null && count(Math.abs(a),125) && count(Math.abs(b),220)));
          }
          located++;
        }
      }
      if (serve) check(m.tracking && (serve[0]===null || count(serve[0],6000)) &&
        (serve[1]===null || ['Flat','Slice','Kick','Pronated'].includes(serve[1])) && typeof serve[2]==='boolean');
      if(r[5]) speeds++;
      if (r[4]) { ready++; shots+=length; }
      total++;
    }
  }
  check(netRecords===(m.netRecords??0));
  check(manual===(m.manual??0) && intervals===(m.intervals??0));
  check(shots===m.shots && speeds===m.speeds);
  check(stances===(m.stances??0) && filmBounces===(m.filmBounces??0));
  check(timed===(m.frames??0) && located===(m.positions??0));
  for(const pool of [windows,frames])for(const [movie,spans] of pool) {
    if(movie.sourceType==='highlights')spans.sort((a,b)=>a[0]-b[0]);
    for(let i=1;i<spans.length;i++)check(spans[i][0]>=spans[i-1][1]);
  }
  check(total === m.points && ready === m.ready && cues === m.cues && unordered===(m.unordered??0));
  return games;
}

export const loadCatalog = (signal: AbortSignal) => studyIndex(signal,validateIndex);

type Block={path:string;ids:number[]};
const pairId = (m:Match) => Math.min(m.a,m.b)+'-'+Math.max(m.a,m.b);

// Small selections use a single match or head-to-head projection. Wider
// queries can read a player's groups or packed shards. Every path is
// pinned to the edition and provides the same game rows.
export function makeReader(c: Catalog) {
  const cache = new Map<number, Game[]>();
  const parts = new Map<number,number[]>(), pairs = new Map<string,number[]>();
  c.matches.forEach((m,i)=>{
    const pair=pairId(m);
    if(!parts.has(m.part))parts.set(m.part,[]);
    if(!pairs.has(pair))pairs.set(pair,[]);
    parts.get(m.part)!.push(i);
    pairs.get(pair)!.push(i);
  });
  const prefix='/v1-'+c.edition+'/';
  // The optional player projection uses catalog order on both sides of the
  // draw. Keep whole groups for validation, even on a narrow year filter.
  function playerPlan(ids:number[],size:number):Block[]|undefined {
    const first=c.matches[ids[0]];
    const player=[first.a,first.b].find(p=>ids.every(i=>c.matches[i].a===p||c.matches[i].b===p));
    if(player===undefined)return;
    const needed=new Set(ids), group:number[]=[], list:Block[]=[];
    let number=0, span=0;
    const flush=()=>{
      if(group.some(i=>needed.has(i))){
        list.push({path:'player/'+player+'-'+number+'.json',ids:group.slice()});
        span+=group.length;
      }
      group.length=0;
      number++;
    };
    c.matches.forEach((m,i)=>{
      if(m.a!==player && m.b!==player)return;
      group.push(i);
      if(group.length===size)flush();
    });
    if(group.length)flush();
    return span<=ids.length*4?list:undefined;
  }
  function packed(ids:number[]):Block[]{
    return Array.from(new Set(ids.map(i=>c.matches[i].part)),id=>({path:id+'.json',ids:parts.get(id)!}));
  }
  function plan(ids:number[]):Block[] {
    if(ids.length<=3)return ids.map(i=>({path:'one/'+i+'.json',ids:[i]}));
    const names=new Set(ids.map(i=>pairId(c.matches[i])));
    if(names.size<=3) {
      const list=Array.from(names,name=>({path:'pair/'+name+'.json',ids:pairs.get(name)!}));
      if(list.reduce((n,b)=>n+b.ids.length,0)<=ids.length*3)return list;
    }
    const base=packed(ids);
    if(c.playerChunk){
      const sliced=playerPlan(ids,c.playerChunk);
      if(sliced && sliced.length<=base.length)return sliced;
    }
    return base;
  }
  // Four responses can finish on the same turn. Share a budget across
  // their validators and never cache part of an unverified response.
  let until=0;
  let pause:Promise<void>|undefined;
  function budget() {
    if(pause)return pause;
    const now=performance.now();
    if(!until){until=now+12;return;}
    if(now<until)return;
    pause=nextTurn().then(()=>{until=performance.now()+12;pause=undefined;});
    return pause;
  }
  async function fetchBlock(b:Block,signal:AbortSignal) {
    const data=await readStudy<Shard>(prefix+b.path,signal,async(data,active)=>{
      check(data?.edition===c.edition && data.schema===c.schema && !!data.matches);
      check(Object.keys(data.matches).length===b.ids.length);
      for(const i of b.ids) {
        const turn=budget();
        if(turn){await turn;checkActive(active);}
        validateGames(c.matches[i],data.matches[i]);
      }
      return data;
    });
    checkActive(signal);
    for(const i of b.ids)if(!cache.has(i))cache.set(i,data.matches[i]);
  }
  return async (indices: number[], signal: AbortSignal, progress?: (done: number, total: number) => void) => {
    checkActive(signal);
    const needed=[...new Set(indices)].filter(i=>!cache.has(i));
    const blocks=plan(needed);
    const total=blocks.length;
    let done=0;
    const job=new AbortController();
    const stop=()=>job.abort();
    signal.addEventListener('abort',stop,{once:true});
    async function worker(){
      while(blocks.length){
        checkActive(job.signal);
        const block=blocks.shift()!;
        try {
          await fetchBlock(block,job.signal);
        } catch (error) {
          checkActive(job.signal);
          // Saved pages can refer to older editions without projections.
          if(error instanceof StudyTimeout || !block.path.includes('/'))throw error;
          const fallback=packed(block.ids.filter(i=>!cache.has(i)&&needed.includes(i)));
          await Promise.all(Array.from({length:Math.min(3,fallback.length)},async()=>{
            while(fallback.length)await fetchBlock(fallback.shift()!,job.signal);
          }));
        }
        checkActive(job.signal);
        progress?.(++done,total);
      }
    }
    try {
      if(total)progress?.(0,total);
      await Promise.all(Array.from({length:Math.min(4,total)},worker));
      checkActive(signal);
      return indices.map(i=>({i,m:c.matches[i],games:cache.get(i)!}));
    } finally {
      stop();
      signal.removeEventListener('abort',stop);
    }
  };
}
export type Chart = Awaited<ReturnType<ReturnType<typeof makeReader>>>[number];
