import { readZone } from './zones';
import { readRoute } from './routes';
import { getLocale } from '../../i18n/locale';
import { sequenceFilter, type Pairing } from './search';
import type { Catalog } from './catalog';
import { endsInError, shortName, strokes, type Stroke, type Point } from './chart';
import type { Match } from './catalog';

export const say = (en: string, zh: string) => getLocale() === 'zh-CN' ? zh : en;
export type Labels = Record<string, [string,string]>;
export const label = (labels: Labels, value: string) => labels[value] ? say(...labels[value]) : value;
export const coverageNames: Labels = {
  film:['Any timed points','含逐拍对时'],timed:['Every played point timed','全场逐拍对时'],
  partial:['Partial timing','部分逐拍对时'],cued:['Clip timing only','仅回合对时'],
  charts:['Match charts','逐拍比赛'],complete:['Every played point','全部实战分可回放'],
  checked:['Complete · service totals agree','全场回放 · 发球统计吻合'],
  selected:['Selections only','仅选分'],all:['Include selections','含选分'],
};
export const widths: Labels = { W:['Wide','外角'], BW:['Body / wide','追身偏外'], B:['Body','追身'], BC:['Body / T','追身偏内'], C:['T','内角'] };
export const serveDepths: Labels = { CTL:['Near line','贴线'], NCTL:['Off line','不贴线'] };
export const returnDepths: Labels = { D:['Deep','深区'], ND:['Not deep','非深区'] };
export const kinds: Labels = {
  serve:['Serve','发球'], f:['Forehand','正手'], b:['Backhand','反手'], r:['FH slice','正手切削'], s:['BH slice','反手切削'],
  v:['FH volley','正手截击'], z:['BH volley','反手截击'], o:['Overhead','高压'], p:['BH overhead','反手高压'],
  u:['FH drop shot','正手放短'], y:['BH drop shot','反手放短'], l:['FH lob','正手挑高'], m:['BH lob','反手挑高'],
  h:['FH half volley','正手半截击'], i:['BH half volley','反手半截击'], j:['FH drive volley','正手凌空抽击'],
  k:['BH drive volley','反手凌空抽击'], t:['Trick shot','非常规击球'], q:['Unknown stroke','击球类型不详'],
};
export const types: Labels = {
  forehand:['All forehands','全部正手'], backhand:['All backhands','全部反手'], slice:['Slices','切削'],
  volley:['Volleys','截击'], drop:['Drop shots','放短'], lob:['Lobs','挑高'], smash:['Smashes','高压'], ...kinds,
};
export const depthBands: Labels = { short:['Service box','发球区内'],mid:['Mid court','中场'],deep:['Deep','底线深区'],long:['Long','出底线'] };
export const orientations: Labels = { '1':['Left','左侧'],'2':['Centre','中路'],'3':['Right','右侧'] };
export const stanceBands: Labels = {
  front:['Inside service line','发球线内'], inside:['Service line to baseline','发球线至底线'],
  behind:['Behind baseline < 2 m','底线后不足 2 米'], back:['Behind baseline ≥ 2 m','底线后至少 2 米'],
};
export const directions: Labels = { cross:['Crosscourt','斜线'], line:['Down the line','直线'], centre:['Through centre','中路'] };
export const serviceKinds: Labels = { Flat:['Flat','平击'],Slice:['Slice','侧旋'],Kick:['Kick','上旋'],Pronated:['Pronated','内旋'] };
export const pressureNames:Labels={
  break:['Break point','破发点'],hold:['Server game point','发球方局点'],even:['Deuce','平分'],
  decider:['No-ad deciding point','无占先决胜分'],breaker:['Tiebreak','抢七'],normal:['Other scores','其他比分'],
};
export const afterPoints:Labels={
  won:['Won a point','得分'], lost:['Lost a point','丢分'], wonRun:['Won 2+ in a row','连得至少两分'],lostRun:['Lost 2+ in a row','连丢至少两分'],
  matchMissed:['Missed match point','错过赛点'], matchSaved:['Saved match point','挽救赛点'],
  setMissed:['Missed set point','错过盘点'], setSaved:['Saved set point','挽救盘点'],
  breakMissed:['Missed break point','错过破发点'], breakSaved:['Saved break point','化解破发点'],
  winner:['Hit a winner','打出制胜分'], miss:['Made a shot error','击球失误'],
  unforced:['Made an unforced error','非受迫失误'], forced:['Made a forced error','受迫失误'],
  ace:['Served an ace','发出 Ace'],double:['Double faulted','双误'],
  longWin:['Won in 9+ shots','九拍以上得分'], longLoss:['Lost in 9+ shots','九拍以上丢分'],
};
export const results: Labels = {
  unresolved:['Finish unclear','收尾未判明'],
  challenge:['Call upheld · point awarded','挑战判罚 · 维持原判'],
  error:['Error · unclassified','失误 · 类型未明'],
  fhWinner:['Forehand winner','正手制胜分'], bhWinner:['Backhand winner','反手制胜分'], winner:['Winner','制胜分'],
  ace:['Ace','Ace 球'], unreturned:['Unreturned serve','接发未能回球'], double:['Double fault','双误'],
  forced:['Forced error','受迫失误'], unforced:['Unforced error','非受迫失误'], gap:['Uncharted','缺失'],
};
export const targets: Labels = {
  '1':['To FH corner (R)','右手球员正手位'], '2':['Middle','中路'], '3':['To BH corner (R)','右手球员反手位'],
};
export const serves: Labels = { '4':['Wide','外角'], '5':['Body','追身'], '6':['T','内角'] };
// The chart codes never flip. Only the labels for a specified receiver do.
export function corners(c:Catalog, receiver:number) {
  const hand=c.hands?.[receiver];
  if (!hand) return targets;
  const fh:[string,string]=['FH corner','正手位'], bh:[string,string]=['BH corner','反手位'];
  return {'1':hand==='R'?fh:bh,'2':targets['2'],'3':hand==='R'?bh:fh} satisfies Labels;
}
export function combinationLabel(v:Pairing) {
  const to=v.target ? label(v.kind==='serve'?serves:targets,v.target) : say('Uncharted target','方向未记录');
  return label(types,v.kind)+' · '+to+' → '+(v.reply?label(types,v.reply):say('End','结束'));
}
export const routePhases:Labels = {
  serve:['Serve','发球'], return:['Return','接发'], rally:['Rally','相持'],
};
export const routeSides:Labels = {
  ...serves, deuce:['Deuce','一区'], ad:['Ad','二区'],
  forehand:['FH side','正手位'], middle:['Middle','中路'], backhand:['BH side','反手位'],
};
export const zoneLayers:Labels={
  track:['Tracking','追踪坐标'],film:['Film estimate','录像估算'],hand:['Hand chart','人工标注'],
};
export const zoneEvents:Labels={
  incoming:['Incoming bounce','来球落点'],bounce:['Target bounce','出球落点'],contact:['Ball contact','击球点'],stance:['Player position','击球站位'],
};
export const zoneDepths:Labels={
  ...depthBands, ...stanceBands, long:['Past baseline','底线外'],
  front:['Forecourt','网前'], inside:['Inside','底线内'], behind:['Back < 2 m','后退 < 2 米'], back:['Back ≥ 2 m','后退 ≥ 2 米'],
};
export function zoneLabel(c:Catalog,key:string) {
  const v=readZone(c,key);
  return v ? [shortName(c.players[v.actor]),label(routePhases,v.phase),label(zoneLayers,v.source),
    label(zoneEvents,v.event),label(orientations,v.lane)+' / '+label(zoneDepths,v.depth)].join(' · ') : say('Unknown area','无法识别区域');
}
export function routeLabel(c:Catalog,key:string) {
  const v=readRoute(c,key);
  return v ? [shortName(c.players[v.actor]),label(routePhases,v.phase),
    label(routeSides,v.from)+' → '+label(routeSides,v.to)].join(' · ') : say('Unknown direction','无法识别线路');
}
export function seriesLabel(c:Catalog,key:string) {
  const v=sequenceFilter(c,key);
  return v ? shortName(c.players[v.actor])+' · '+combinationLabel(v) : say('Unavailable sequence','无效组合');
}
export const depths: Labels = { '7':['Short','浅区'], '8':['Mid depth','中深区'], '9':['Deep','深区'] };
export const misses: Labels = {
  n:['Net','下网'], d:['Long','过长'], w:['Wide','出边线'], x:['Long and wide','边线与底线出界'], g:['Foot fault','脚误'], '!':['Shank','打框'], e:['Unspecified','未知'],
};
export const sources: Labels = {
  clips:['Broadcast excerpts','转播片段'], video:['Has video','有录像来源'], broadcast:['Full broadcast','全场录像'], condensed:['Condensed','精剪'],
  highlights:['Highlights','集锦'], chart:['Chart only','仅逐拍记录'],
};
export const modes: Labels = {
  matches:['Matches','比赛'], games:['Games','局'], points:['Points','分'], shots:['Shots','拍'],
};
export const cueNames: Labels = {
  frames:['Contact frames','触拍帧对齐'], anchor:['Reviewed clip','已复核片段'], score:['Score aligned','比分对齐'], clock:['Clock estimate','时间推算'],
};
export const rounds: Labels = {
  F:['Final','决赛'], SF:['Semifinal','半决赛'], QF:['Quarterfinal','四分之一决赛'], RR:['Round robin','小组赛'],
  R16:['Round of 16','十六强'], R32:['Round of 32','三十二强'], R64:['Round of 64','六十四强'], R128:['Round of 128','首轮'], BR:['Bronze match','铜牌赛'],
};
export const courts: Labels = { Grass:['Grass','草地'], Clay:['Clay','红土'], Hard:['Hard','硬地'], 'Indoor hard':['Indoor hard','室内硬地'], Carpet:['Carpet','地毯'] };
export const tournament = (event:string) => getLocale() === 'zh-CN' ? ({
  Wimbledon:'温网', 'Roland Garros':'法网', 'US Open':'美网', 'Australian Open':'澳网', 'Tour Finals':'年终总决赛',
  'Indian Wells Masters':'印第安维尔斯', 'Monte Carlo Masters':'蒙特卡洛', 'Rome Masters':'罗马', 'Madrid Masters':'马德里',
  'Cincinnati Masters':'辛辛那提', 'Shanghai Masters':'上海', 'Miami Masters':'迈阿密', 'Paris Masters':'巴黎大师赛',
  'Masters Cup':'大师杯', 'Canada Masters':'加拿大', Olympics:'奥运会', 'Davis Cup Finals':'戴维斯杯决赛阶段', 'Davis Cup World Group F':'戴维斯杯决赛',
  'Davis Cup World Group QF':'戴维斯杯八强', 'Davis Cup World Group SF':'戴维斯杯半决赛',
  'Davis Cup World Group PO':'戴维斯杯附加赛', 'Davis Cup World Group R1':'戴维斯杯首轮',
  'Davis Cup WG PO SUI vs GBR':'戴维斯杯附加赛', 'Davis Cup WG PO SUI vs SCG':'戴维斯杯附加赛',
  'NextGen Finals':'新生力量总决赛', 'Antwerp':'安特卫普', 'Stuttgart':'斯图加特', 'Nice':'尼斯', 'Laver Cup':'拉沃尔杯',
} as Record<string,string>)[event] ?? event : event;
export const stageName = (event:string, round:string)=> /^Davis Cup/.test(event) && round==='RR' ? say('Singles','单打') : label(rounds,round);
export const eventName = (m: Match) => `${m.key.slice(0,4)} · ${tournament(m.event)} · ${stageName(m.event,m.round)}${m.excerpt?say(" · Selections"," · 选分"):""}`;
export const fmt = (n: number) => n.toLocaleString('en-US');
export const quantity = (value: number, unit: keyof typeof modes) => say(
  fmt(value) + ' ' + (value === 1 ? ({ matches:'match', points:'point', games:'game', shots:'shot' } as Record<string,string>)[unit] : unit),
  fmt(value) + (unit === 'matches' ? ' 场比赛' : ' ' + modes[unit][1]));
export function endLabel(p: Point) {
  if (p.end !== 'winner') return label(results,p.end);
  const s = strokes(p).at(-1)!;
  if (s.kind==='q') return label(results,p.end);
  const type = label(kinds,s.kind);
  return say(type + ' winner', type + '制胜分');
}
export const wonLabel = (c: Catalog,p: Point) => p.winner===null?say('Order unknown','顺序未知'):shortName(c.players[p.winner])+say(' wins',' 得分');
export function finishLabel(c:Catalog,p: Point) {
  const m=p.chart.m;
  const other=shortName(c.players[p.winner===m.a?m.b:m.a]);
  const finish=endLabel(p);
  return endsInError(p) ? say(other+'’s '+finish.toLowerCase(),other+' '+finish) : finish;
}
export function resultLabel(c:Catalog,p: Point) {
  return wonLabel(c,p)+' · '+finishLabel(c,p);
}
export function strokeLabel(c:Catalog,p: Point, s: Stroke) {
  const a = label(kinds,s.kind);
  if (s.i === p.length - 1) return p.end === 'winner' || !s.i ? [endLabel(p),s.miss && s.miss!=='e' && label(misses,s.miss)].filter(Boolean).join(' · ')
    : [a, (s.miss!=='e' && label(misses,s.miss)) || label(results,p.end)].join(' · ');
  const receiver=s.actor===p.chart.m.a?p.chart.m.b:p.chart.m.a;
  return [a, label(s.i ? corners(c,receiver) : serves,s.target), label(depths,s.depth), s.approach && say('Approach','上网')].filter(Boolean).join(' · ');
}
