import { useState } from 'react';
import { Check, ChevronDown, RotateCcw, X } from 'lucide-react';
import { maxReplyMs, type Catalog } from './catalog';
import { shortName, slug } from './chart';
import { removeZone } from './zones';
import { coverageNames, zoneLabel, pressureNames, afterPoints, routeLabel, seriesLabel, courts, cueNames, depths, widths, serveDepths, returnDepths, label, orientations, directions, depthBands, stanceBands, serviceKinds, misses, results, rounds, say, serves, sources, targets, tournament, types, type Labels } from './labels';
import { pattern, patterns, type Key, type Filter } from './search';

type Option = [string,string];
const nameOptions = (c: Catalog): Option[] => c.players.map(p => [slug(p),p]);
const options = (labels: Labels): Option[] => Object.keys(labels).map(v => [v,label(labels,v)]);
const numbers = (n: number, start = 1) => Array.from({length:n},(_,i) => String(i+start));
const scores = ['0','15','30','40'].flatMap(s => ['0','15','30','40'].map(r => s+'-'+r)).concat(['AD-40','40-AD']);
const pairs = (values: string[]): Option[] => values.map(v => [v,v]);
const values = (c: Catalog, key: 'surface' | 'event' | 'round' | 'year') =>
  [...new Set(c.matches.map(m => key === 'year' ? m.key.slice(0,4) : m[key]))].sort();

export function PlayerPicker({ c, value, onChange, title }: {
  c: Catalog; value?: string; onChange: (v:string) => void; title: string;
}) {
  const selected = (value || '').split(',').filter(Boolean);
  const [open,setOpen] = useState(false);
  const names = c.players.filter(p=>selected.includes(slug(p))).map(shortName);
  return <div className="tour-multiple">
    <button type="button" aria-label={title} aria-expanded={open} onClick={() => setOpen(!open)}>
      <span>{names.length ? names.join(', ') : say('Any','不限')}</span><ChevronDown size={16}/>
    </button>
    {open && <div className="tour-choices">
      <button type="button" onClick={() => { onChange(''); setOpen(false); }}>{say('Any','不限')}</button>
      {nameOptions(c).map(([id,n]) => <label key={id}>
        <input type="checkbox" checked={selected.includes(id)} onChange={e =>
          onChange((e.target.checked ? [...selected,id] : selected.filter(k=>k!==id)).join(','))}/>{n}
      </label>)}
      <button type="button" onClick={() => setOpen(false)}>{say('Done','完成')}</button>
    </div>}
  </div>;
}

export function FiltersPanel({ c, q, apply, close }: {
  c: Catalog; q: Filter; apply: (q: Filter) => void; close: () => void;
}) {
  const [draft,update] = useState(q);
  const set = (key: Key,v: string) => update(d => {
    const next = {...d,[key]: v || undefined};
    if (['players','opponents','surface','event','year','round','champion','source','coverage'].includes(key)) next.match = undefined;
    if(key==='players'||key==='opponents') { delete next.zone; delete next.route; delete next.sequence; }
    if (key==='atNet' && v==='none') delete next.netPlayer;
    if (key==='after' && !v) { delete next.afterPlayer; delete next.response; }
    return next;
  });
  const select = (k: Key,title: string,opts: Option[]) => <label>{title}
    <select value={draft[k] ?? ''} onChange={e=>set(k,e.target.value)}>
      <option value="">{k==='coverage'?say('Auto','自动'):say('Any','不限')}</option>
      {opts.map(([key,v])=><option value={key} key={key}>{v}</option>)}
    </select>
  </label>;
  const numeric = (k: Key,title: string,max: number,min=1) => <label>{title}
    <input type="number" inputMode="numeric" min={min} max={max} placeholder="—" value={draft[k] || ''} onChange={e=>set(k,e.target.value)}/>
  </label>;
  const multi = (k: Key,title:string) => <div className="tour-multi-field">{title}
    <PlayerPicker c={c} title={title} value={draft[k]} onChange={v => set(k,v)}/></div>;
  const invalid = [['min','max'],['minSpeed','maxSpeed'],['minRun','maxRun'],['minSpin','maxSpin'],['minTempo','maxTempo'],['arriveMin','arriveMax'],['minNet','maxNet'],['minHeight','maxHeight']].some(([a,b]) => Number(draft[a as Key]) > Number(draft[b as Key]));
  const shots = options(types), returns = shots.filter(([k])=>k!=='serve');
  const has = (...keys:Key[]) => keys.some(k=>draft[k]);
  const scored = has('year','event','round','champion','set','game','gameType','gameWinner','closing','setScore','score','pressure','chance','chanceFor','source','coverage','cue','evidence');
  return <form className="tour-filters" onSubmit={e => { e.preventDefault(); if(!invalid) apply(draft); }}>
    <header><h2>{say('Filters','筛选')}</h2><button type="button" onClick={close} aria-label={say('Close','关闭')}><X/></button></header>
    <section>
      {draft.zone?.split('~').map((key,i)=><button key={i} type="button" className="tour-limit"
        onClick={()=>set('zone',removeZone(draft.zone!,key)??'')}>{zoneLabel(c,key)} <X size={16}/></button>)}
      {draft.route && <button type="button" className="tour-limit" onClick={()=>set('route','')}>
        {routeLabel(c,draft.route)} <X size={16}/></button>}
      {draft.sequence && <button type="button" className="tour-limit" onClick={()=>set('sequence','')}>
        {seriesLabel(c,draft.sequence)} <X size={16}/></button>}
      {draft.clips && <button type="button" className="tour-limit" onClick={()=>set('clips','')}>
        {say('Within this shot list','仅限这组击球')} <X size={16}/></button>}
      {draft.match && <button type="button" className="tour-limit" onClick={()=>set('match','')}>
        {say('Within selected match','仅限当前比赛')} <X size={16}/></button>}
      <div className="tour-templates">
        {patterns.map(([en,zh,part])=><button type="button" key={en}
          aria-pressed={Object.entries(part).every(([k,v])=>draft[k as Key]===v)}
          onClick={()=>update(pattern(draft,part))}>{say(en,zh)}</button>)}
      </div>
      <fieldset>
        {multi('players',say('Players','球员'))}{multi('opponents',say('Opponents','对手'))}
        {multi('server',say('Point server','本分发球方'))}{multi('winner',say('Point won by','得分方'))}
        {select('outcome',say('Finish','结束方式'),options(results).filter(([v])=>v!=='gap'))}
        {select('surface',say('Surface','场地'),options(courts))}
        {numeric('min',say('Min shots','最少拍数'),250)}{numeric('max',say('Max shots','最多拍数'),250)}
      </fieldset>
      <p>{say('The live serve counts as shot 1. A first fault is separate.','有效发球记作第 1 拍，一发失误另计。')}</p>
      <details open={scored}>
        <summary>{say('Match, game & score','比赛、局与比分')}</summary>
        <fieldset>
          {select('event',say('Event','赛事'),values(c,'event').map(v=>[v,tournament(v)]))}
          {select('year',say('Year','年份'),pairs(values(c,'year').reverse()))}
          {select('round',say('Round','轮次'),options(rounds))}
          {select('champion',say('Match won by','比赛胜者'),nameOptions(c))}
          {numeric('set',say('Set','第几盘'),5)}{numeric('game',say('Game in set','盘内局序'),200)}
          {select('gameType',say('Game type','局类型'),options({service:['Service games only','发球局（不含抢七）'],hold:['Hold','保发'],break:['Break','破发'],breaker:['Tiebreak','抢七']}))}
          {select('gameWinner',say('Game won by','该局胜者'),nameOptions(c))}
          {select('closing',say('Serving situation','发球局处境'),options({
            forSet:['Serving for the set','发球胜盘局'],forMatch:['Serving for the match','发球胜赛局'],
            staySet:['Serving to stay in the set','失守即丢盘'],stayMatch:['Serving to stay in the match','失守即输球'],
          }))}
          {select('setScore',say('Sets before play','本分前盘分'),options({
            deciding:['Deciding set','决胜盘'],ahead:['Server ahead','发球方领先'],behind:['Server behind','发球方落后'],tied:['Level','双方打平'],
          }))}
          {select('pressure',say('Situation','关键分'),options(pressureNames))}
          {select('score',say('Server score first','比分（发球方在前）'),[...pairs(scores),['unknown',say('Unknown','小分未知')]])}
          {select('chance',say('Set or match point','盘点或赛点'),options({
            set:['Set point','盘点'],setWon:['Set point converted','兑现盘点'],setSaved:['Set point saved','挽救盘点'],
            match:['Match point','赛点'],matchWon:['Match point converted','兑现赛点'],matchSaved:['Match point saved','挽救赛点'],
          }))}
          {multi('chanceFor',say('Set / match point for','拿到盘点或赛点的球员'))}
          {select('coverage',say('Coverage','记录范围'),options(coverageNames))}
          {select('source',say('Match source','比赛来源'),options(sources))}
          {select('evidence',say('Shot record','逐拍依据'),options({
            identified:['All stroke types known','拍型完整'],unknown:['Some strokes unknown','含未知拍型'],
            excludeCounts:['Exclude count-based replays','排除按拍数模拟'],
            counted:['Tournament count','赛事拍数'],timed:['Frame timing','录像计时'],
            tracked:['Tracked marks','追踪坐标'],manual:['Manual marks','人工坐标'],
          }))}
          {select('cue',say('Point footage','得分片段'),options({yes:['Any timestamp','有时间码'],fragment:['Partial or edited','片段或慢动作'],...cueNames}))}
        </fieldset>
      </details>
      <details open={has('after')}><summary>{say('Between points','相邻分')}</summary>
        <fieldset>
          {select('after',say('Previous point','上一分'),options(afterPoints))}
          {draft.after&&multi('afterPlayer',say('Player','上一分对应球员'))}
          {draft.after&&select('response',say('Same player now','该球员本分表现'),options({
            won:['Won the point','得分'],lost:['Lost the point','丢分'],winner:['Hit a winner','制胜分'],
            miss:['Made a shot error','击球失误'],double:['Double faulted','双误'],
          }))}
        </fieldset>
        <p>{say('Same game only. Results count the response. Shot errors exclude double faults.','限同一局的连续记录。只统计后一分。击球失误不含双误。')}</p>
      </details>
      <details open={has('side','attempt','serve','fault','aceCredit','speedFrom','minSpeed','maxSpeed','return','depth','third','fourth','miss')}><summary>{say('First four shots','前四拍')}</summary>
        <fieldset>
          {select('side',say('Serve side','发球区'),options({deuce:['Deuce court','平分区'],ad:['Ad court','占先区']}))}
          {select('attempt',say('Serve number','发球次序'),options({1:['First serve','一发'],2:['Second serve','二发']}))}
          {select('serve',say('Serve target','发球方向'),options(serves))}
          {select('fault',say('First fault','一发失误'),options(misses))}
          {select('aceCredit',say('Ace cross-check','Ace 对照'),options({
            reported:['Event reported an ace','赛事记为 Ace'],both:['Both recorded an ace','两方均记为 Ace'],
            dispute:['Different calls','两方判定不一'],checked:['All checked points','已对照的分'],
          }))}
          {numeric('minSpeed',draft.speedFrom==='paired'?say('2nd min km/h','二发最低 km/h'):say('Min km/h','最低时速 km/h'),300)}
          {numeric('maxSpeed',draft.speedFrom==='paired'?say('2nd max km/h','二发最高 km/h'):say('Max km/h','最高时速 km/h'),300)}
          {select('speedFrom',say('Speed source','球速来源'),options({
            broadcast:['Broadcast radar','转播测速牌'],paired:['Both serves on radar','一发失误和二发均有测速'],
            tournament:['Tournament log','赛事记录'],tracking:['Tracking data','追踪数据'],
          }))}
          {select('return',say('Return','接发'),returns)}{select('depth',say('Return depth','接发深度'),options(depths))}
          {select('third',say('Serve +1','第三拍'),returns)}{select('fourth',say('Return +1','第四拍'),returns)}
        </fieldset>
      </details>
      <details open={has('actor','shot','target','wing','incomingWing','phase','position','reply','miss','setup','setupTarget','shotRole','prior','follow','change','ending','incomingTarget','replyTarget','followTarget','arriveMin','arriveMax')}><summary>{say('Shot sequence','连续击球')}</summary>
        <fieldset>
          {multi('actor',say('Hitter','击球人'))}{select('shot',say('Stroke','技术'),shots)}
          {select('target',say('Direction','方向'),options({...targets,...serves,known:['Recorded direction','方向有记录'],unknown:['Uncharted target','方向未记录']}))}
          {c.hands && select('wing',say('To opponent’s side','打向对方哪一侧'),options({forehand:['Forehand corner','正手位'],backhand:['Backhand corner','反手位']}))}
          {c.hands && select('incomingWing',say('Incoming to hitter’s side','来球到本方哪一侧'),options({forehand:['Forehand corner','正手位'],backhand:['Backhand corner','反手位']}))}
          {select('phase',say('Shot in point','拍序'),options({1:['Serve','发球'],2:['Return','接发'],3:['Serve +1','第三拍'],4:['Return +1','第四拍'],rally:['Shot 3 onwards','第三拍起'],later:['Shot 5 onwards','第五拍起'],last:['Last shot','最后一拍']}))}
          {select('position',say('Court position','站位'),options({net:['At net','网前'],approach:['Approach','上网'],baseline:['Non-net stroke','非网前击球']}))}
          {select('shotRole',say('Hitter’s role','击球人角色'),options({server:['Server','发球方'],receiver:['Receiver','接发方']}))}
          {select('setup',say("Hitter's previous shot",'本方上一拍'),shots)}
          {select('setupTarget',say('Previous target','本方上一拍方向'),options({...targets,...serves}))}
          {select('prior',say('Incoming stroke','对手来球'),shots)}
          {select('incomingTarget',say('Incoming target','对手来球方向'),options({...targets,...serves}))}
          {numeric('arriveMin',say('Incoming min · ms','来球至少 ms'),maxReplyMs)}
          {numeric('arriveMax',say('Incoming max · ms','来球至多 ms'),maxReplyMs)}
          {select('reply',say('Reply','对手下一拍'),returns)}
          {select('replyTarget',say('Reply target','对手回球方向'),options(targets))}
          {select('follow',say('Own follow-up','本方再下一拍'),returns)}
          {select('followTarget',say('Follow-up target','本方再下一拍方向'),options(targets))}
          {select('change',say('Own prior target','对比本方上次击球'),options({repeat:['Same lane','同一方向'],switch:['Changed lane','变线']}))}
          {select('ending',say('Hitter result','击球结果'),options({win:['Won point','赢下该分'],lose:['Lost point','输掉该分'],finish:['Won on this shot','本拍直接得分'],force:['Forced a miss','迫使对手失误'],miss:['Missed this shot','本拍失误']}))}
          {select('miss',say('Final miss','末拍失误'),options(misses))}
        </fieldset>
        <p>{say('Incoming time runs from the previous contact to this one. Numbered directions assume a right-handed receiver. Corner filters use each player’s playing hand and exclude serves.','来球用时从上一拍触球算到本拍。方向编号以右手为准，正反手位按球员惯用手换算，发球除外。')}</p>
      </details>
      <details open={has('positions','annotated','fromZone','toZone','landing','line','minNet','maxNet','minHeight','maxHeight','minTempo','maxTempo')}>
        <summary>{say('Shot location & timing','击球位置与节奏')}</summary>
        <fieldset>
          {select('positions',say('Location data','空间记录'),options({yes:['Tracked points','含坐标的分']}))}
          {select('line',say('Path across court','线路'),options(directions))}
          {select('fromZone',say('Contact lane','触球区'),options(orientations))}
          {select('toZone',say('Bounce lane','落点区'),options(orientations))}
          {select('landing',say('Bounce depth','落点深度'),options(depthBands))}
          {select('annotated',say('Manual record','人工标注'),options({
            contact:['Ball contact','球拍触球点'],bounce:['Landing','落点'],hitter:['Hitter position','击球方站位'],
            receiver:['Receiver position','对手站位'],interval:['Time to reply','回击用时']}))}
          {numeric('minHeight',say('Min contact · cm','触球高度下限 cm'),520,0)}
          {numeric('maxHeight',say('Max contact · cm','触球高度上限 cm'),520,0)}
          {numeric('minNet',say('Min over net · cm','过网余量下限 cm'),1900,0)}
          {numeric('maxNet',say('Max over net · cm','过网余量上限 cm'),1900,0)}
          {numeric('minTempo',say('Min to reply · ms','到回击至少 ms'),maxReplyMs)}
          {numeric('maxTempo',say('Max to reply · ms','到回击至多 ms'),maxReplyMs)}
        </fieldset>
        <p>{say('Lanes and depths here use tracking. Left and right face the net. Net clearance uses the ball centre.','本栏球区和深度使用追踪数据。左右以击球人面向球网为准，过网余量按球心估算。')}</p>
      </details>
      <details open={has('film','filmIn','filmInDepth','stanceLane','stanceDepth','filmOut','filmOutDepth')}>
        <summary>{say('Film estimates · stance & bounces','录像估算 · 站位与落点')}</summary>
        <fieldset>
          {select('filmIn',say('Incoming lane','来球落点'),options(orientations))}
          {select('filmInDepth',say('Incoming depth','来球深度'),options(depthBands))}
          {select('stanceLane',say('Hitter lane','击球人站位'),[...options(orientations),['outside',say('Outside singles','单打边线外')]])}
          {select('stanceDepth',say('Hitter depth','击球人纵深'),options(stanceBands))}
          {select('filmOut',say('Outgoing lane','回球落点'),options(orientations))}
          {select('filmOutDepth',say('Outgoing depth','回球深度'),options(depthBands))}
          {select('film',say('Required estimate','所需估算'),options({stance:['Hitter position','击球人站位'],bounce:['Outgoing bounce','回球落点']}))}
        </fieldset>
        <p>{say('Both balls use the current hitter’s left and right. Estimates are rounded to 0.5 m. Missing observations are skipped.',
          '来球和回球均以当前击球人面向球网的左右为准。估算取整至半米，缺少所选记录的击球会跳过。')}</p>
      </details>
      <details open={has('spin','minSpin','maxSpin','width','serveDepth','trackedReturn','atNet','netPlayer','moved','minRun','maxRun')}><summary>{say('Tournament tracking','赛事追踪数据')}</summary>
        <fieldset>
          {select('spin',say('Serve type','发球类型'),options(serviceKinds))}
          {select('width',say('Serve width','发球横向落点'),options(widths))}
          {select('serveDepth',say('Serve depth','发球深度'),options(serveDepths))}
          {select('trackedReturn',say('Tracked return','接发落点'),options(returnDepths))}
          {numeric('minSpin',say('Min spin · rpm','最低转速 rpm'),6000)}
          {numeric('maxSpin',say('Max spin · rpm','最高转速 rpm'),6000)}
          {select('atNet',say('Net point','上网分'),options({
            yes:['Either player','任一方上网'],server:['Server','发球方上网'],receiver:['Receiver','接发方上网'],
            winner:['Won at net','上网得分'],loser:['Lost at net','上网失分'],
            serverWin:['Server won at net','发球方上网得分'],receiverWin:['Receiver won at net','接发方上网得分'],
            none:['No net credit','本分未标上网'],
          }))}
          {draft.atNet!=='none' && multi('netPlayer',say('Player at net','上网球员'))}
          {select('moved',say('Distance run by','跑动距离归属'),options({total:['Both combined','双方合计'],server:['Server','发球方'],receiver:['Receiver','接发方'],winner:['Point winner','得分方'],loser:['Point loser','失分方']}))}
          {numeric('minRun',say('Min metres','最少米数'),500)}{numeric('maxRun',say('Max metres','最多米数'),500)}
        </fieldset>
        <p>{say('Net points use the tournament’s record for the whole point. Distance defaults to both players combined. Missing records are excluded.','上网按赛事逐分记录统计，跑动距离默认为双方合计。缺失记录不计入筛选。')}</p>
      </details>
    </section>
    {invalid && <p role="alert">{say('Minimum exceeds maximum.','最小值超过最大值。')}</p>}
    <footer><button type="button" onClick={()=>update({})}><RotateCcw size={15}/>{say('Reset','重置')}</button>
      <button type="submit" className="tour-primary" disabled={invalid}><Check size={17}/>{say('Show results','显示结果')}</button></footer>
  </form>;
}
