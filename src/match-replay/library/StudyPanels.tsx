import { FirstPersonControls } from '../EditControls';
import type { StudyDisplay } from './studyDisplay';
import type { EyeSettings } from '../camera';
import { readZone } from './zones';
import { ZoneMap } from './ZoneMap';
import { cellId, fromLabels, phases, routeKey, toLabels, type Board, type RoutePhase } from './routes';
import { useState, useMemo, useEffect, useRef, type ReactNode } from 'react';
import { ArrowUpRight, EyeOff, ListVideo, Play, Download, X } from 'lucide-react';
import { courtIds, courtLabel, type CourtId } from '../../domain/venueSelection';
import { t } from '../../i18n/locale';
import { clipClock, videoCoverage } from './measure';
import { frameRate, type Movie, type makeReader, studyOrigin, type Catalog } from './catalog';
import { gameInferred, aceCredit, speedGroup, evidence, netPlayer, strokes, movieFor, recordUrl, chartUrl, shortName, slug, videoUrl, type Point } from './chart';
import { suggestedCourt } from './flight';
import { pointList, summarize } from './tactics';
import { routeSides, routePhases, zoneEvents, zoneLayers, zoneDepths, corners, pressureNames, courts, depths, depthBands, orientations, stanceBands, combinationLabel, kinds, targets, serves, stageName, tournament, cueNames, fmt, label, quantity, say, sources, types, eventName, widths, serveDepths, returnDepths, serviceKinds } from './labels';
import { download, studyFile } from './studyFile';
import { compare, decisionZones, narrowChoices, refinements, situation, toggleChoice, withChoice, type Scope } from './choices';
import { filterMatches, type Filter, sequenceKey, type Found, type byPair } from './search';

export function Overlay({ children, close }: { children:ReactNode; close:()=>void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  },[]);
  return <dialog className="tour-overlay" ref={dialog} onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="tour-overlay-inner">{children}</div>
  </dialog>;
}
function Title({ title,close }: { title:string;close:()=>void }) {
  return <header><h2>{title}</h2><button onClick={close} aria-label={say('Close','关闭')}><X/></button></header>;
}
const External = ({ href, children }: { href:string;children:ReactNode }) =>
  <a href={href} target="_blank" rel="noopener noreferrer">{children} <ArrowUpRight size={15}/></a>;

function Resolution({ movie }: { movie?: Movie }) {
  if (!movie?.reviewSize) return null;
  return <><br/>{say('Review copy','分析副本')} {movie.reviewSize.join('×')}
    {movie.opticalSize && <> · {say('Ball pass','小球复核')} {movie.opticalSize.join('×')}</>}</>;
}

export function Sources({ c,p,close }: { c: Catalog; p?: Point; close:()=>void }) {
  const m = p?.chart.m, cue = p?.row[6], total = c.totals;
  const counts = p && videoCoverage(p.chart);
  const event = p?.row[8];
  const credited=p && aceCredit(p);
  const video = m && videoUrl(m,cue), movie=m && movieFor(m,cue);
  const fps=m && frameRate(m,cue);
  const fragment=p && m?.partial?.[p.n];
  const edited=p && m?.retimed?.includes(p.n);
  const rate=movie?.fps??m?.videoFps;
  const display=p && m?.radarDisplay?.[p.n];
  const tolerance=p && m?.contactTolerance?.[p.n], bySound=p && m?.audioOnlyShots?.[p.n];
  const speed=p&&speedGroup(p);
  const mph=p&&m&&(m.radarMph?.[p.n] || (speed==='broadcast' && m.speedSource==='mph' && p.row[5] ? Math.round(p.row[5]/1.609344) : undefined));
  const film=p?.row[13], trace=p?.row[9], marks=p?.row[10], service=p?.row[11], alt=p?.row[12];
  return <div className="tour-panel"><Title title={say('Sources & methods','来源与方法')} close={close}/>
    <section>
      {p && m && <>
        <h3>{eventName(m)}</h3>
        {gameInferred(m,p.game) && <p>{say('≈ Game inferred from reports. Point order and winners verified on film.',
          '≈ 局次根据报道推断。得分顺序和归属已通过录像核对。')}</p>}
        {bySound && <p>{say('Sound only for shots','仅凭声音定位的击球')} · {bySound.map(i=>'#'+i).join(' / ')}</p>}
        {fragment && <p><b>{edited?say('Edited footage · source time only','剪辑或慢动作 · 仅供定位'):say('Partial footage','录像片段不完整')}</b> · {say('Replay uses the chart','按逐拍记录回放')}
          {!!fragment.length && <> · {say('Visible shots','可定位的击球')} {fragment.map(([n,frame])=>'#'+n+
            (rate?' · '+(frame*rate[1]/rate[0]).toFixed(2)+' s':'')).join(' / ')}</>}</p>}
        {m.trackingTail?.includes(p.n) && <p>{say('Final attempt timed on film. Tracking ends one shot earlier.',
          '录像可定位末拍，追踪坐标截至前一拍。')}</p>}
        {p.end==='unresolved' && <p>{say('The winner of this point is known. The last action is unclear. Replay ends at the last confirmed contact.',
          '得分方已知，收尾未判明。回放截至最后可确认的触球。')}</p>}
        {p.end==='challenge' && <p>{say('The in call stood. The sequence ends at the reviewed shot. Later contacts do not count.',
          '挑战失败，维持界内判罚。回放截至被挑战的那一拍，判停后的触球不计入。')}</p>}
        {credited!=null && <p>{say('Event log','赛事记录')} · {credited?say('Ace','Ace 球'):say('No ace','未记 Ace')}
          {credited!==(p.end==='ace') && <> / {say('Chart','逐拍记录')} · {p.end==='ace'?say('Ace','Ace 球'):
            p.length>1?say('Return attempted','有接发触球'):say('Unreturned','未能回球')}</>}</p>}
        {display?.firstFault && <p>{say('First fault','一发失误')} · <External href={videoUrl(m,[display.firstFault[1],display.firstFault[1]+1,'score'])!}>
          {display.firstFault[0]} km/h · {say('Display','测速牌')} {(display.firstFault[1]/100).toFixed(2)} s</External></p>}
        {speed && <p>{display?.finalAt!=null ? (p.row[3]===2?say('Second serve','二发'):say('First serve','一发')) :
          speed==='broadcast'?say('Broadcast radar','转播测速牌'):
          speed==='tracking'?say('Tracking data','追踪数据'):say('Tournament log','赛事记录')}
          {mph && <> · {mph} mph</>} · {p.row[5]} km/h
          {display?.finalAt!=null && <> · <External href={videoUrl(m,[display.finalAt,display.finalAt+1,'score'])!}>
            {say('Display','测速牌')} {(display.finalAt/100).toFixed(2)} s</External></>}</p>}
        {m.scoreConflict && <p>{say('Service totals differ from the event record. Rates use the listed points.',
          '发球得分统计与赛事记录有出入，比例按已收录的分计算。')}</p>}
        {!!m.unordered && <p>{say('Points with game totals only','仅知局内得分总数的分')} · {m.unordered}</p>}
        {m.awards && <p>{say('Awarded without play','判罚或让局，无击球')} · {Object.keys(m.awards).map(n=>'#'+n).join(' · ')}</p>}
        {!!m.counted && <p>{say('Modelled from tournament counts','按赛事拍数模拟')} · {m.counted.length} / {m.ready}</p>}
        {evidence(p)==='counted' && <p>{say('The log gives the number of successful shots. A miss adds one final attempt. Unknown strokes have no inferred type or measured path.',
          '赛事统计记录有效拍数，失误另计最后一次击球。未知拍型保留为空，轨迹为模拟。')}</p>}
        {m.sparse && !m.video && m.constructed==='event' && <p>{say('From written reports. Serve targets, flight and timing are illustrative unless recorded.',
          '依据文字赛报。未记录的发球方向、轨迹和节奏为模拟。')}</p>}
        {m.excerpt && !m.counted && <p>{m.sparse ? say('Only documented examples. Numbers index the selections.',
          '只收录有依据的片段，序号为选分编号。') : m.constructed==='broadcast' ?
          say('The score log covers this match. Replay follows the available highlights.',
            '逐分比分覆盖全场，回放仅包含已核对的集锦片段。') : say('Scores cover the match. Replay is limited to individually documented points, often aces and double faults.',
          '含逐分比分。仅回放拍数和结果可核实的分，多为 Ace 和双误。')}
          </p>}
        <p>{c.players[m.a]} × {c.players[m.b]}<br/>{say('Charted by ','逐拍记录 ')}{m.by} · <External href={recordUrl(m)}>{say('Original record','查看记录')}</External>
          {m.chartSupplement && chartUrl(m.chartSupplement)!==recordUrl(m) && <> · <External href={chartUrl(m.chartSupplement)}>{say('Shot chart','逐拍记录')}</External></>}
          {m.crossCheck&&<> · <External href={m.crossCheck}>{say('Score check','比分核对')}</External></>}
        </p>
        <div className="tour-pairs">
          <span>{say('Playable points','可回放分数')}</span><strong>{m.sparse ? m.ready : m.ready+' / '+m.points}</strong>
          {!!m.eventTotal && <><span>{say('Listed / event total','收录分数 / 赛事总分')}</span><strong>{m.points} / {m.eventTotal}</strong></>}
          <span>{say('Video cues','录像定位')}</span><strong>{m.cues}{counts && !!m.cues && ' · '+clipClock(counts.clipSeconds)}</strong>
          {m.partial && <><span>{say('Partial or edited','片段或慢动作')}</span><strong>{Object.keys(m.partial).length}</strong></>}
          {counts && !!counts.timedPoints && <>
            <span>{say('Timed points','逐拍对齐的分')}</span><strong>{counts.timedPoints} · {clipClock(counts.timedSeconds)}</strong>
            <span>{say('Timed shots','已对齐击球')}</span><strong>{fmt(counts.timedHits)} / {fmt(m.shots)}</strong>
            <span>{say('First to last hit','每分首末拍间隔合计')}</span><strong>{clipClock(counts.firstToLastHitSeconds)}</strong>
            {counts.oneHitPoints>0 && <><span>{say('Single-hit points','仅一拍的分')}</span><strong>{fmt(counts.oneHitPoints)}</strong></>}
          </>}
          {counts && (!!counts.timedHits || !!counts.trackedLandings) && <>
            <span>{say('Film landings','录像估算落点')}</span><strong>{fmt(counts.filmLandings)}</strong>
            <span>{say('Tracked landings','独立追踪落点')}</span><strong>{fmt(counts.trackedLandings)}</strong>
            {!!counts.comparable && <><span>{say('Over 2 m apart','两者相差超 2 米')}</span>
              <strong>{counts.divergent} / {counts.comparable}</strong></>}
          </>}
          <span>{say('Recorded serves with speed','有测速的发球')}</span><strong>{m.speeds}</strong>
          {!!m.positions && <><span>{say('Points with tracking','有坐标的分')}</span><strong>{m.positions}</strong></>}
          {m.venue && <><span>{say('Recorded court','记录场地')}</span><strong>{m.venue}</strong></>}
        </div>
        {m.constructed==='broadcast' && <p>{say('Video review. Close calls keep their timing without a guessed stroke label. Scores can include points missing from the recording.','转播复核。动作不清时仅保留计时，比分可包含画面剪掉的分。')}</p>}
        {(m.constructed==='broadcast'||m.chartSupplement) && m.speedSource==='mph' && <p>
          {say('Courtside radar · mph converted to km/h. Unchanged readings omitted.','场边测速牌 · 英里/时换算为公里/时。未刷新的读数不计入。')}
        </p>}
        {m.annotation && <p>
          <External href={c.sources[m.annotation]}>{m.annotation==='lim'?'Gerald Lim · CC0 1.0':'Robert Seidl · CC BY 4.0'}</External><br/>
          {say('Manually charted broadcast estimates at 0.25 m resolution. ','转播人工标注，按 0.25 米取整。')}
          {m.annotation==='lim'?say('Contact and landing locations, plus broadcast serve speeds.','击球与落点坐标，测速来自转播。'):
            say('Player positions, serve locations and approximate intervals. The positions describe stances, not ball contacts.','双方站位、发球落点与估算回击时间。站位和触球点分开记录。')}
        </p>}
        {p.row[15]!=null && <div className="tour-pairs">
          <span>{say('Net point','上网分')}</span>
          <strong>{p.row[15] ? c.players[netPlayer(p)!] : say('No net credit','本分未标上网')}</strong>
        </div>}
        {event && <><h3>{say('Tournament record · Point ','赛事记录 · 第 ')}{p.n}{say('',' 分')}</h3>
          <div className="tour-pairs">
            {!!p.row[5] && <><span>{say('Serve','发球')}</span><strong>{p.row[5]} km/h</strong></>}
            {event[0] && <><span>{say('Serve width','发球横向落点')}</span><strong>{label(widths,event[0])}</strong></>}
            {event[1] && <><span>{say('Serve depth','发球深度')}</span><strong>{label(serveDepths,event[1])}</strong></>}
            {event[2] && <><span>{say('Return depth','接发落点')}</span><strong>{label(returnDepths,event[2])}</strong></>}
            {event[3]!=null && <><span>{c.players[m.a]}</span><strong>{event[3].toFixed(1)} m</strong></>}
            {event[4]!=null && <><span>{c.players[m.b]}</span><strong>{event[4].toFixed(1)} m</strong></>}
          </div></>}
        {(trace || marks || service) && <div className="tour-pairs">
          {service?.[1] && <><span>{say('Serve type','发球类型')}</span><strong>{label(serviceKinds,service[1])}</strong></>}
          {!!service?.[0] && <><span>{say('Rotation','转速')}</span><strong>{fmt(service[0])} rpm</strong></>}
          {trace && fps && <>
            <span>{say('Source frames','原片帧号')}</span><strong>{trace[0]}–{trace[1]-1} · {+(fps[0]/fps[1]).toFixed(2)} fps</strong>
            <span>{say('Contact / bounce frames','触拍帧数 / 落地帧数')}</span><strong>{trace[2].length} / {trace[3].filter(t=>t!=null).length}</strong>
          </>}
          {tolerance && <><span>{say('Contact timing','触拍时间误差估计')}</span>
            <strong title={tolerance.map((t,i)=>'#'+(i+1)+' ±'+t).join(' · ')}>±{Math.min(...tolerance)}{Math.min(...tolerance)!==Math.max(...tolerance)&&'–'+Math.max(...tolerance)} {say('frames','帧')}</strong></>}
          {film && <>
            <span>{say('Est. stances / bounces','估算站位 / 落点')}</span>
            <strong>{film.filter(h=>h?.[0]!=null).length} / {film.filter(h=>h?.[2]!=null).length}</strong>
          </>}
          {marks && <>
            <span>{say('Contacts / net / bounces','击球 / 过网 / 落地坐标')}</span>
            <strong>{marks.length} / {marks.filter(h=>h[3]!=null).length} / {marks.filter(h=>h[5]!=null).length}</strong>
          </>}
        </div>}
        {video && movie && <p><External href={video}>{movie.title}</External><br/>{movie.channel} · {label(sources,movie.sourceType)}<Resolution movie={movie}/>
          <br/>{cue ? label(cueNames,cue[2])+' · '+(cue[0]/100).toFixed(1)+'–'+(cue[1]/100).toFixed(1)+' s' : say('No timestamp for this point.','本分暂无录像时间码。')}</p>}
        {alt && <p><External href={videoUrl(m,alt)!}>{movieFor(m,alt)?.title}</External><Resolution movie={movieFor(m,alt)}/>
          <br/>{label(cueNames,alt[2])} · {(alt[0]/100).toFixed(1)}–{(alt[1]/100).toFixed(1)} s</p>}
        {[m.video,m.frameVideo,m.alternateVideo,...(m.otherVideos??[])].map(ref=>ref && ref!==movie && (!alt || ref!==movieFor(m,alt)) ?
          <p key={ref.id+'-'+(ref.page??0)}><External href={videoUrl({...m,video:ref})!}>{ref.title}</External><br/>
            {ref.channel} · {label(sources,ref.sourceType)} · {say('No timestamp','暂无定位')}<Resolution movie={ref}/></p> : null)}
        <button className="tour-primary" onClick={()=>download(m.key+'.tour.json',JSON.stringify(studyFile(c,p.chart),null,2))}>
          <Download size={16}/>{say('Download match JSON','下载本场 JSON')}</button>
        <p>{say('Contains every charted point, shot codes, video cues and statistics. Reopen in the library using Upload JSON.','含已有逐分记录、击球编码、录像时间码和统计。可从上传 JSON 入口回到本场。')}</p>
      </>}
      <h3>{say('Coverage','覆盖情况')} · {c.date}</h3>
      <p>{quantity(total.matches,'matches')} · {quantity(total.ready,'points')} · {quantity(total.shots,'shots')}<br/>
        {!!total.selections && <>{say('Selections','选分')} · {quantity(total.selections,'matches')} · {quantity(total.selectedPoints,'points')}<br/></>}
        {say('Matched video sources','匹配录像')} {total.videos} · {say('Points with timestamps','有时间码的分')} {fmt(total.cues)}
        {!!total.timedShots && <><br/>{say('Frame-timed contacts','逐帧计时的击球')} {fmt(total.timedShots)} · {say('Tracked contacts','有坐标的击球')} {fmt(total.contacts)}</>}</p>
      {total.clipCs!=null && <>
        <div className="tour-pairs">
          <span>{say('Video cues','录像定位')}</span><strong>{quantity(total.withCues,'matches')} · {clipClock(total.clipCs/100)}</strong>
          <span>{say('Timed shots','逐拍对齐')}</span><strong>{quantity(total.timedMatches,'matches')} · {clipClock(total.timedCs/100)}</strong>
          <span>{say('Fully timed','全场逐拍对齐')}</span><strong>{quantity(total.completeTimed,'matches')} · {clipClock(total.completeTimedCs/100)}</strong>
          {total.firstToLastCs!=null && <>
            <span>{say('First to last hit','每分首末拍间隔合计')}</span><strong>{clipClock(total.firstToLastCs/100)}</strong>
            <span>{say('Single-hit points','仅一拍的分')}</span><strong>{fmt(total.oneHitPoints)}</strong>
          </>}
        </div>
        <p>{say('Clips include brief lead-ins and tails. Hit spans run from the first to the last timed contact of each point. One hit adds zero seconds.',
          '每分只计主片段，包含前后留白。首末拍间隔只计该分首次到最后一次触拍的时间，仅一拍的分记为零秒。')}</p>
      </>}
      <p>{say('The player uses recorded contact, crossing and bounce marks or film timing when available. Other paths, rhythm, viewpoints and venues are modelled. Filters for tracked positions exclude estimates.',
        '回放优先使用已记录的触拍、过网及落地坐标，或原片计时。其余轨迹、节奏、镜头和场馆为模拟。追踪坐标筛选不含估算值。')}</p>
      {p?.row[14]&&<p>{say('This point includes manual annotations. Filter them separately from tracking.','本分含人工标注，可与追踪数据分开筛选。')}</p>}
      {(film || counts?.timedPoints) ? <p>{say('Film estimates use court lines and contact frames. The camera uses the hitter’s approximate position. A bounce needs a change in direction and at least five samples. Rounded to 0.5 m, unsuitable for line calls.',
        '录像估算依据场线和触拍帧。视角参考击球人站位，落点须有轨迹转折及至少五帧支持。按半米取整，不能用来判线。')}</p> : null}
      {marks && <p>{say('Positions rounded to 10 cm, heights to 5 cm. Clearance compares the ball centre with a model of the tape. Left and right face upcourt from the hitter.',
        '平面坐标取整至 10 厘米，高度至 5 厘米。净高为球心相对估算网带的高度，左右按击球者面朝对场区分。')}</p>}
      <p>{say('Video links may cover only part of a match. Score or clock matches are approximate. Gaps are excluded from playback. A short point includes its live serve and counts a terminal miss.',
        '录像可能只覆盖部分比赛。比分与时钟定位为近似值。回放跳过缺失的分。拍数计入有效发球与末拍失误。')}</p>
      <p>{say('Free for noncommercial study. Adapted from Jeff Sackmann, Tennis Abstract and Match Charting Project contributors.','仅供非商业学习。改编自 Jeff Sackmann、Tennis Abstract 及 Match Charting Project 志愿者的记录。')}</p>
      {c.sources.spotting && <p><External href={c.sources.spotting}>Hong et al. · ECCV 2022</External> · <External href={c.sources.tracking}>CourtVision</External></p>}
      <p><External href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</External> · <External href={studyOrigin}>{say('Data, source log & credits','数据、来源日志及署名')}</External></p>
    </section>
  </div>;
}
type Pair = NonNullable<ReturnType<typeof byPair>>;
export function History({c,pair,watch,close}:{c:Catalog; pair:Pair; watch:(id:number)=>void; close:()=>void}) {
  return <div className="tour-panel">
    <Title title={shortName(c.players[pair.a])+' '+pair.wins+' – '+pair.losses+' '+shortName(c.players[pair.b])} close={close}/>
    <section>
      <p>{quantity(pair.meetings.length,'matches')} · {fmt(pair.playable)} {say('playable','场可回放')}<br/>
        {say('All meetings on file, including retirements. Scores list the winner first. Play opens the available points.','全部已开赛交手，含退赛。胜方在前，点击播放已有的逐拍记录。')}</p>
      {pair.meetings.map(([winner,,year,event,round,,score,id,report],i)=><div key={i} className="tour-meeting">
        <div><span>{year} · {tournament(event)} · {stageName(event,round)}</span>
          <div><b>{shortName(c.players[winner])}</b> {score}{id!=null&&c.matches[id].excerpt&&(' · '+fmt(c.matches[id].ready)+say(' selected pts',' 分选段'))}</div></div>
        {id==null?<small>{say('Score only','仅赛果')}{report && <><br/><External href={report}>{say('Report','赛报')}</External></>}</small>:<button
          aria-label={say('Play match','回放比赛')+' '+eventName(c.matches[id])} onClick={()=>watch(id)}><Play size={16}/></button>}
      </div>)}
    </section>
  </div>;
}
export function CourtPanel({ p,c,view,setView,value,set,close,context,eye,tune,display,changeDisplay,venueEnabled }: {
  display:StudyDisplay; venueEnabled:boolean; changeDisplay:(mode:StudyDisplay)=>void;
  eye:EyeSettings;tune:(camera:EyeSettings)=>void;context?:boolean;p:Point;c:Catalog;view:string;setView:(v:string)=>void;
  value: CourtId | null;set:(court:CourtId|null)=>void;close:()=>void }) {
  const suggested = suggestedCourt(p.chart.m);
  return <div className="tour-panel">
    <Title title={say('Court and camera','场馆与镜头')} close={close}/>
    <section>
      <label className="tour-follow">{say('Rendering','画面模式')}
        <select value={display} onChange={e=>changeDisplay(e.target.value as StudyDisplay)}>
          <option value="auto">{say('Auto','自动')}{display==='auto'&&(venueEnabled?say(' · Full venue',' · 完整场馆'):say(' · Light court',' · 轻量球场'))}</option>
          <option value="arena">{say('Full venue','完整场馆')}</option>
          <option value="quick">{say('Light court','轻量球场')}</option>
          <option value="map">{say('Overhead only','仅俯视')}</option>
        </select>
      </label>
      <label className="tour-follow">{say('Follow across points','跨分跟随视角')}
        <select value={view} onChange={e=>setView(e.target.value)}>
          {context&&<option value="subject">{say('Player from previous point filter','上一分筛选的球员')}</option>}
          {(p.row[15] || view==='net') ? <option value="net">{say('Player at net · else server','上网球员 · 无标记跟随发球人')}</option> : null}
          <option value="hitter">{say('Hitter of the selected shot','所选拍的击球人')}</option>
          <option value="server">{say('Server','发球人')}</option>
          <option value="receiver">{say('Returner','接发人')}</option>
          {[p.chart.m.a,p.chart.m.b].map(id=><option key={id} value={slug(c.players[id])}>{c.players[id]}</option>)}
          <option value="3d">3D</option>
        </select>
      </label>
      {view!=='3d'&&<div className="tour-lens replay-tuning"><FirstPersonControls camera={eye} change={tune}/></div>}
      <h3>{say('Court','场馆')}</h3>
      <div className="tour-courts">
      <button aria-pressed={!value} onClick={()=>{set(null);close();}}>{say('By event','跟随赛事')} · {t(courtLabel(suggested))}</button>
      {courtIds.map(v=><button aria-pressed={v===value} key={v} onClick={()=>{set(v);close();}}>{t(courtLabel(v))}</button>)}
      </div>
    </section>
  </div>;
}


export function ChoicePanel({ c,p,hit,reader,close,watch }: {
  c:Catalog; p:Point; hit:number; reader:ReturnType<typeof makeReader>; close:()=>void; watch:(q:Filter,practice?:boolean)=>void;
}) {
  const [scope,setScope]=useState<Scope>('match');
  const [retry,refresh]=useState(0);
  const shot=strokes(p)[hit];
  const opponent=shot.actor===p.chart.m.a?p.chart.m.b:p.chart.m.a;
  const lanes=scope==='tour'?targets:corners(c,opponent);
  const [narrow,limit]=useState<string[]>([]);
  const options=useMemo(()=>({...refinements(p,hit),...decisionZones(c,p,hit)}),[c,p,hit]);
  const available=Object.keys(options).filter(key=>scope!=='match'||key!=='surface');
  const q=useMemo(()=>{
    return narrowChoices(situation(c,p,hit,scope),options,narrow);
  },[c,p,hit,scope,narrow,options]);
  const optionTitle=(key:string)=>{
    const o=options[key];
    const z=o.zone&&readZone(c,o.zone);
    if(z)return label(zoneEvents,z.event)+' · '+label(orientations,z.lane)+' / '+label(zoneDepths,z.depth);
    switch(key){
      case 'spin': return label(serviceKinds,o.spin!);
      case 'height': return say('Contact height','触球高度')+' · '+o.minHeight+'–'+o.maxHeight+' cm';
      case 'surface': return label(courts,o.surface!);
      case 'pressure': return label(pressureNames,o.pressure!);
      case 'role': return shot.actor===p.server?say('Serving','本方发球'):say('Returning','本方接发');
      case 'speed': return o.minSpeed+'–'+o.maxSpeed+' km/h';
      case 'setup': return say('Previous','本方上拍')+' · '+label(kinds,o.setup!)+' '+label(hit===2?serves:lanes,o.setupTarget!);
      case 'depth': return say('Return','接发')+' · '+label(depths,o.depth!);
      case 'incoming': return say('Incoming','来球')+' · '+o.arriveMin+'–'+o.arriveMax+' ms';
      case 'contact': return say('Contact lane','触球横区')+' · '+label(orientations,o.fromZone!);
      case 'bounce': return say('Bounce','来球落点')+' · '+label(orientations,o.filmIn!)+' / '+label(depthBands,o.filmInDepth!);
      default: return say('Stance','站位')+' · '+label(orientations,o.stanceLane!)+(o.stanceDepth?' / '+label(stanceBands,o.stanceDepth):'');
    }
  };
  const groups=['','track','hand'].map(source=>({
    source,keys:available.filter(key=>source?key.startsWith(source+'-'):!options[key].zone),
  })).filter(group=>group.keys.length);
  const [page,set]=useState<{ q:Filter; result?:ReturnType<typeof compare> }>();
  useEffect(()=>{
    const cancel=new AbortController();
    void reader(filterMatches(c,q),cancel.signal).then(data=>{
      if(!cancel.signal.aborted)set({q,result:compare(c,data,q)});
    }).catch(()=>{if(!cancel.signal.aborted)set({q});});
    return ()=>cancel.abort();
  },[c,q,reader,retry]);
  const opt=page?.q===q?page.result:undefined;
  const known=opt?.options.reduce((n,line)=>n+(line.target?line.count:0),0)??0;
  const phase=hit===0?say('Serve','发球'):hit===1?say('Return','接发'):hit===2?say('Serve +1','第三拍'):
    hit===3?say('Return +1','第四拍'):say('Shot 5 onwards','第五拍起');
  const context=[q.side&&(q.side==='deuce'?say('Deuce court','平分区'):say('Ad court','占先区')),
    q.attempt&&(q.attempt==='1'?say('First serve','一发'):say('Second serve','二发')),
    q.prior&&q.prior!=='serve'&&label(kinds,q.prior), q.incomingTarget&&label(hit===1?serves:corners(c,shot.actor),q.incomingTarget)].filter(Boolean).join(' · ');
  const pct=(n:number,d:number)=>(n*100/d).toFixed(1)+'%';
  return <div className="tour-panel">
    <Title title={say('Compare choices','比较处理方式')} close={close}/>
    <section className="tour-decisions">
      <div className="tour-choice-tabs">
        {(['match','pair','tour'] as const).map(key=><button key={key} aria-pressed={key===scope} onClick={()=>setScope(key)}>
          {key==='match'?say('This match','本场'):key==='pair'?say('Head to head','双方交手'):say('All opponents','全部对手')}
        </button>)}
      </div>
      <h3>{shortName(c.players[shot.actor])} · {phase}</h3>
      <div>{hit>1?say('Facing ','来球 · '):''}{context||say('Any incoming ball','不限来球')}</div>
      {groups.map(({source,keys})=><div key={source} className="tour-choice-limits" role="group"
        aria-label={source?label(zoneLayers,source):say('Match conditions','匹配条件')}>
        {source&&<small>{label(zoneLayers,source)}</small>}
        {keys.map(key=><button key={key} aria-pressed={narrow.includes(key)} data-condition={key}
          onClick={()=>limit(keys=>toggleChoice(keys,key))}>{optionTitle(key)}</button>)}
      </div>)}
      <p>{scope==='match'?(p.chart.m.excerpt?say('Selected points only.','本场仅收录选分。'):eventName(p.chart.m)+' ·'):
        say('Excludes selections.','已排除选分。')} {say('Both won and lost points.','包含得分与失分。')}</p>
      {page?.q!==q?<p role="status">{say('Looking for similar situations…','正在查找相似局面…')}</p>:
        !opt?<button onClick={()=>{set(undefined);refresh(n=>n+1);}}>{say('Retry','重试')}</button>:
        !opt.total?<p>{say('No charted examples in this group.','该组没有匹配记录。')}</p>:<>
          <div className="tour-choice-actions">
            <button className="tour-choice-all" onClick={()=>watch(q)}>
              <ListVideo size={17}/>{say('Watch all','查看全部')} · {quantity(opt.total,'shots')}
            </button>
            {known>0&&<button onClick={()=>watch({...q,target:'known'},true)}
              title={say('Predict each recorded direction from the hitter’s end','从击球人视角预判每个有方向记录的球')}>
              <EyeOff size={17}/>{say('Predict','预判')} · {quantity(known,'shots')}
            </button>}
          </div>
          <div className="tour-choice-sample">
            <span>{quantity(opt.points,'points')} · {quantity(opt.matches,'matches')}</span>
            <span>{shortName(c.players[shot.actor])} · {say('Won','得分率')} {pct(opt.won,opt.points)} ({fmt(opt.won)}/{fmt(opt.points)})</span>
          </div>
          <div className="tour-choice-head"><span>{say('Shot / share','击球 / 占比')}</span><span>{say('Points won','得分率')}</span></div>
          {opt.options.map(line=>{
            const selected=line.kind===shot.kind&&line.target===shot.target;
            return <button className="tour-choice-line" key={line.kind+line.target} aria-current={selected} onClick={()=>watch(withChoice(q,line))}>
              <span><b>{label(kinds,line.kind)} · {line.target?label(hit?lanes:serves,line.target):say('Uncharted target','方向未记录')}</b>
              <small>{selected&&<em>#{hit+1} · </em>}{fmt(line.count)}/{fmt(opt.total)} · {pct(line.count,opt.total)}</small>
              <i><i style={{width:line.count*100/opt.total+'%'}}/></i></span>
              <span><b>{pct(line.won,line.points)}</b><small>{fmt(line.won)}/{fmt(line.points)}</small></span>
            </button>;
          })}
          <p>{say('Share counts strokes. Each option counts a point once. Small samples can swing widely.',
            '占比按拍数计算。每种处理方式下同一分只计一次。小样本波动大。')}</p>
        </>}
    </section>
  </div>;
}

function DirectionMap({name,boards,watch}:{
  name:string; boards:Record<RoutePhase, Board>; watch:(key:string)=>void;
}) {
  const [selected,select]=useState<RoutePhase>();
  const phase=selected && boards[selected].eligible ? selected :
    phases.reduce((best,p)=>boards[p].mapped>boards[best].mapped?p:best);
  const b=boards[phase];
  if(!phases.some(p=>boards[p].mapped))return null;
  const destinations=toLabels(phase);
  const from=phase==='serve'?say('Serve side','发球区'):phase==='return'?say('Serve','对手发球'):say('Received','来球');
  const caption=from+' → '+say('Target','出球');
  return <div className="tour-route">
    <div className="tour-route-tabs" role="group" aria-label={say('Directions','线路分布')+' · '+name}>
      {phases.map(p=><button key={p} disabled={!boards[p].eligible} aria-pressed={p===phase}
        onClick={()=>select(p)}>{label(routePhases,p)}</button>)}
    </div>
    <div className="tour-route-heading">
      <b>{caption}</b><span>{say('Coded','已记录')} {fmt(b.mapped)} / {fmt(b.eligible)}</span>
    </div>
    <table aria-label={name+' · '+label(routePhases,phase)+' · '+caption}>
      <thead><tr><th scope="col">{from}</th>{destinations.map(d=><th scope="col" key={d}>{label(routeSides,d)}</th>)}</tr></thead>
      <tbody>{fromLabels(phase).map(u=>{
        const cells=destinations.map(d=>b.cells.get(cellId(u,d)));
        const total=cells.reduce((n,v)=>n+(v?.count??0),0);
        return <tr key={u}><th scope="row">{label(routeSides,u)}</th>
          {cells.map((v,j)=>{
            if(!v)return <td key={destinations[j]}>—</td>;
            const key=routeKey(name,v), rate=Math.round(100*v.wins/v.points)+'%';
            const n=Math.round(100*v.count/total);
            const title=[name, label(routeSides,v.from)+' → '+label(routeSides,v.to), quantity(v.count,'shots'),
              n+'% '+say('of row','行占比'), say('Won','得分')+' '+v.wins+'/'+v.points,
              quantity(v.matches.size,'matches')].join(' · ');
            return <td key={v.to}><button onClick={()=>watch(key)} aria-label={title} title={title}
              style={{backgroundColor:'rgba(40,139,207,'+(0.09+n*.0055)+')'}}>
              <strong>{fmt(v.count)}</strong><small>{rate}</small><small>{fmt(v.wins)}/{fmt(v.points)}</small>
            </button></td>;
          })}
        </tr>;
      })}</tbody>
    </table>
    <small>{say('Shots · win % · points won/played. Blue shows row share.','拍数 · 胜率 · 得分/总分。蓝色深浅表示行内占比。')}</small>
  </div>;
}

export function Numbers({ c,rows,close,example,charts,watch,route,zone,zones }: { zone:(key:string)=>void; zones?:string; route:(key:string)=>void; watch:(key:string)=>void; charts:()=>void; c:Catalog; rows:Found[]; close:()=>void; example:(row:number,hit:number)=>void }) {
  const tally=useMemo(()=>summarize(rows,c),[rows,c]);
  const hits=tally.reduce((n,item)=>n+item.hits,0);
  const ratio = (n:number,d:number) => d ? `${(100*n/d).toFixed(1)}%   ${fmt(n)}/${fmt(d)}` : '—';
  return <div className="tour-panel">
    <Title title={say('Filtered stats','筛选统计')} close={close}/>
    <section>
      {rows.some(r=>evidence(r.p)==='counted') && <p>{say('Modelled from tournament counts','按赛事拍数模拟')} · {rows.filter(r=>evidence(r.p)==='counted').length} / {rows.length}</p>}
      {rows.some(r=>r.p.chart.m.excerpt) && <p>{say('Includes selected examples. Rates describe the list only.','含选分，胜率只反映当前样本。')}
        {rows.some(r=>!r.p.chart.m.excerpt)&&<button onClick={charts}>{say('Exclude selections','排除选分')}</button>}</p>}
      <p>{quantity(rows.length,'points')} · {quantity(hits,'shots')}<br/>{say('Each point counts once per sequence. Choose a row to study every occurrence.','每种组合按不重复的分计算胜率。点选一行查看全部实例。')}</p>
      <button disabled={!rows.length} onClick={()=>download('points-'+c.edition+'.csv',pointList(c,rows,location.origin+location.pathname),'text/csv;charset=utf-8')}>
        <Download size={16}/>{say('Point list · CSV','逐分清单 · CSV')}</button>
      {tally.map(s=><div key={s.id}>
        <h3>{c.players[s.id]}</h3><div className="tour-pairs">
          {!!s.responses&&<><span>{say('After their selected action','该球员完成所选动作后得分')}</span><strong>{ratio(s.responsesWon,s.responses)}</strong></>}
          <span>{say('Points won','得分率')}</span><strong>{ratio(s.won,s.total)}</strong>
          <span>{say('On serve','发球得分')}</span><strong>{ratio(s.hold,s.served)}</strong>
          <span>{say('On return','接发得分')}</span><strong>{ratio(s.converted,s.returning)}</strong>
          {!!s.netKnown&&<>
            <span>{say('Net points won','上网得分')}</span><strong>{ratio(s.netWon,s.atNet)}</strong>
            <span>{say('Won against net player','对手上网时得分')}</span><strong>{ratio(s.vsNetWon,s.againstNet)}</strong>
            <span>{say('Net records','有上网记录的分')}</span><strong>{fmt(s.netKnown)} / {fmt(s.total)}</strong>
          </>}
          <span>{say('Break points saved','挽救破发点')}</span><strong>{ratio(s.saved,s.pressure)}</strong>
          {!!s.setChances&&<><span>{say('Set points converted','兑现盘点')}</span><strong>{ratio(s.setsClosed,s.setChances)}</strong></>}
          {!!s.setFaced&&<><span>{say('Set points saved','挽救盘点')}</span><strong>{ratio(s.setSaved,s.setFaced)}</strong></>}
          {!!s.matchChances&&<><span>{say('Match points converted','兑现赛点')}</span><strong>{ratio(s.matchesClosed,s.matchChances)}</strong></>}
          {!!s.matchFaced&&<><span>{say('Match points saved','挽救赛点')}</span><strong>{ratio(s.matchSaved,s.matchFaced)}</strong></>}
          <span>{say('Winners incl. aces','制胜分（含 Ace）')}</span><strong>{s.attacking}</strong>
          <span>{say('Unforced incl. doubles','非受迫失误（含双误）')}</span><strong>{s.errors}</strong>
          {s.examples!==s.total&&<><span>{say('As matched hitter','作为命中筛选的击球人')}</span><strong>{ratio(s.examplesWon,s.examples)}</strong></>}
        </div>
        {!!s.plots.size&&<ZoneMap name={c.players[s.id]} plots={s.plots} boards={s.routes} watch={zone} zones={zones}/>}
        {!!s.hits&&<DirectionMap name={c.players[s.id]} boards={s.routes} watch={route}/>}
        {!!s.hits&&<div className="tour-sequences">
          <div><b>{say('Stroke → reply','击球 → 对手回球')}</b><span>{quantity(s.hits,'shots')}</span></div>
          {s.top.map(v=>{
            const title=combinationLabel(v), key=sequenceKey(c.players[s.id],v);
            const prompt=c.players[s.id]+' · '+title;
            return <div key={key} className="tour-sequence">
              <button onClick={()=>watch(key)} title={say('Open sequence','查看全部实例')}>
                <ListVideo size={17}/><span>{title}
                  <small>{quantity(v.count,'shots')} · {quantity(v.matches.size,'matches')}</small></span>
                <strong>{ratio(v.won,v.total)}</strong>
              </button>
              <button aria-label={say('Play one example','播放单例')+' · '+prompt} title={say('Play one example','播放单例')}
                onClick={()=>example(...v.first)}><Play size={14}/></button>
            </div>;
          })}
        </div>}
        </div>)}
    </section>
  </div>;
}
