import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { EyeSettings } from '../camera';
import { QuickCourt } from './QuickCourt';
import type { StudyDisplay } from './studyDisplay';
import { Overhead } from './overhead';
import { Bookmark, Map as MapIcon, EyeOff, Split, ArrowUpRight, ChartNoAxesCombined, ChevronLeft, ChevronRight, Expand, List, Minimize, Pause, Play, Repeat, Repeat1, Route, Share2, SkipBack, SkipForward, SlidersHorizontal } from 'lucide-react';
import { switchCourt, type CourtId } from '../../domain/venueSelection';
import { ReplayCourt } from '../ReplayCourt';
import { homeOrbit } from '../orbit';
import { OrbitControls } from '../OrbitControls';
import type { ReplayRenderer } from '../guide';
import type { ReplayFrame } from '../timeline';
import type { Catalog } from './catalog';
import { netPlayer, gameLabel, opportunity, setsAt, shortName, sideScore, slug, videoUrl, type Point, type Stroke } from './chart';
import { afterPoints, corners, courts, cueNames, finishLabel, wonLabel, resultLabel, label, stageName, say, strokeLabel, tournament } from './labels';
import { indexAt, model, sequence, suggestedCourt } from './flight';
import { shotBasis, landingDifference, annotation, observed, elapsed, depthOf, filmLane, fromFilm } from './measure';
import { depthBands, orientations, serviceKinds, serves, kinds } from './labels';
import { decisionAt, type practiceScore } from './choices';
import { queueStep, type Found } from './search';

const pad = (n:number) => String(n).padStart(2,'0');
const elapsedText = (s:number) => pad(Math.floor(s/60)) + ':' + pad(Math.floor(s%60)) + '.' + Math.floor(s*10%10);
function Score({ c,p,open }: { c:Catalog;p:Point;open:()=>void }) {
  const m=p.chart.m, sets=setsAt(p.chart,p.game), chance=opportunity(p);
  const situation=p.pressure==='unknown' ? say('Point score unknown','本分前小分未知') : chance?.match ? say('Match point','赛点') : chance ? say('Set point','盘点')
    : p.pressure==='decider' ? say('Deciding point','决胜分') : p.pressure==='break' ? say('Break point','破发点') : '';
  return <div className="tour-score">
    <button onClick={open} aria-haspopup="dialog" title={say('Match map','盘局导航')}
      aria-label={say('Match map','盘局导航')+' · '+p.game[0]+' / '+gameLabel(m,p.game)}>
      {say('Set','盘')} {p.game[0]} · {say('Game','局')} {gameLabel(m,p.game)}
      {m.excerpt&&say(' · Selected',' · 选分')}<ChevronRight size={14}/>
    </button>
    {situation && <small>{situation}{chance ? ' · '+shortName(c.players[chance.player]) : ''}</small>}
    {[m.a,m.b].map((id,k)=><div key={id}>
      <strong>{shortName(c.players[id])}{p.server===id && <i aria-label={say('Server','发球方')}/>}</strong>
      <span>{sets[k]}</span><span>{p.game[k+1]}</span><b>{sideScore(p,id)}</b>
    </div>)}
  </div>;
}
function ShotIcon({ stroke }: { stroke:Stroke }) {
  return <svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    {stroke.i===0 ? <><circle cx="16" cy="16" r="11"/><path d="M6 12Q14 12 14 5M18 27Q18 20 26 20"/></>
      : <g transform="rotate(42 16 16)"><ellipse cx="16" cy="10" rx="7.1" ry="8.6"/><path d="M12 17L16 23L20 17M16 22V31" strokeWidth="2.4"/></g>}
  </svg>;
}

function basisLabel(p:Point,i:number) {
  switch (shotBasis(p,i)) {
    case 'trackedLanding': return say('Tracked bounce','追踪落点');
    case 'filmLanding': return say('Film estimate','录像估算落点');
    case 'manualLanding': return say('Marked bounce','人工标注落点');
    case 'trackedContact': return say('Tracked contact','追踪触球');
    case 'manualContact': return say('Marked contact','人工标注触球');
    case 'timed': return say('Timed · modelled','按录像计时 · 模拟球路');
    case 'counted': return say('Count-based model','按拍数模拟');
    case 'modelled': return say('Modelled flight','模拟球路');
  }
}

function ShotFacts({p,i}:{p:Point;i:number}) {
  const h=observed(p,i), manual=annotation(p,i), film=fromFilm(p,i), at=elapsed(p,i), serve=!i && p.row[11];
  const prior=p.row[13]?.[i-1], current=p.row[13]?.[i];
  if (!h && !at && !serve && !manual && !film && !prior) return null;
  const zone=(x:number, z:number|null,stance=false)=> {
    const lane=label(orientations,filmLane(x,i));
    const side=stance && Math.abs(x)>8.23?say('Wide ','边线外·')+lane:lane;
    return side+(z==null?'':' ≈'+Math.abs(z/2).toFixed(1)+' m');
  };
  const gap=landingDifference(p.row,i);
  const cm=(v:number)=>Math.round(v*100)+' cm';
  const ms=(v:number)=>Math.round(v*1000)+' ms';
  return <div className="tour-facts">
    {serve && serve[1] && <span>{label(serviceKinds,serve[1])}{serve[0] && <b>{serve[0]} rpm</b>}</span>}
    {h && <span>{say('Contact','触球')}<b>{cm(h.contact.height)}</b></span>}
    {h?.crossing && <span>{say('Net','球网')}<b>{h.crossing.margin>=0?'+':''}{cm(h.crossing.margin)}</b></span>}
    {h?.landing && <span>{label(depthBands,depthOf(h.landing.z))}<b>{Math.abs(h.landing.z).toFixed(1)} m</b></span>}
    {prior?.[2]!=null && <span>{say('Est. in','来球估算')}<b>{zone(prior[2],prior[3])}</b></span>}
    {current?.[0]!=null && <span>{say('Est. stance','站位估算')}<b>{zone(current[0],current[1],true)}</b></span>}
    {current?.[2]!=null && <span>{say('Est. out','回球估算')}<b>{zone(current[2],current[3])}</b></span>}
    {gap!=null && <span>{say('Film vs track','估算与追踪偏差')}<b>{gap>2?'⚠ ':''}{gap.toFixed(2)} m</b></span>}
    {manual?.bounce && <span>{say('Est. depth','标注深度')}<b>≈{Math.abs(manual.bounce.z).toFixed(2)} m</b></span>}
    {manual?.toReplyMs!=null&&<span>{say('Reply','标注回击时间')}<b>≈{manual.toReplyMs} ms</b></span>}
    {manual?.stance&&<span>{say('Hitter · net','击球人距网')}<b>≈{Math.abs(manual.stance.z).toFixed(1)} m</b></span>}
    {manual?.receiver&&<span>{say('Opponent · net','对手距网')}<b>≈{Math.abs(manual.receiver.z).toFixed(1)} m</b></span>}
    {manual?.contact&&<span>{say('Contact · net','触球距网')}<b>≈{Math.abs(manual.contact.z).toFixed(1)} m</b></span>}
    {at && <span>{say('Frame','触拍帧')}<b>{at.frame}</b></span>}
    {at?.toBounce!=null && <span>{say('Bounce','至落地')}<b>{ms(at.toBounce)}</b></span>}
    {at?.toReply!=null && <span>{say('Reply','至回击')}<b>{ms(at.toReply)}</b></span>}
  </div>;
}

export type Cursor = { context?:boolean; backTo?:number; row:number; hit:number; nonce:number; play:boolean; lead?:boolean };
type PlayerProps = {
  display:StudyDisplay; venueEnabled:boolean;
  transport:{
    eye:EyeSettings;
    rate:number; setRate:(v:number)=>void; guide:boolean; showGuide:(v:boolean)=>void;
    plan:boolean; setPlan:(v:boolean)=>void;
    mode:'queue'|'one'|'once'; cycle:(v:'queue'|'one'|'once')=>void;
  };
  previousMatch?:(play:boolean)=>void; nextMatch?:(play:boolean)=>void;
  practice:ReturnType<typeof practiceScore>; blind:boolean; setBlind:(v:boolean)=>void; paused:boolean;
  c:Catalog; shots:boolean; results:Found[]; cursor:Cursor; select:(row:number, hit?:number, play?:boolean, lead?:boolean, keepList?:boolean, context?:boolean)=>void; after?:string;
  track:(hit:number)=>void; view:string; setView:(v:string)=>void; court:CourtId|null; configure:()=>void; sources:()=>void; stats:()=>void; map:()=>void;
  saved:number[]; save:(i:number)=>void;
  choices:(i:number)=>void; showList:()=>void; share:(index:number)=>void; expanded:boolean; expand:()=>void;
};
export function StudyPlayer({ display,venueEnabled,c,practice,transport,previousMatch,nextMatch,blind:predict,setBlind,paused,shots:shotMode,after,results,cursor,select,track,view,setView,court,configure,sources,stats,map,choices,save,saved,showList,share,expanded,expand }:PlayerProps) {
  const {row,hit,nonce,play,lead}=cursor;
  const selected=results[row], context=selected.context;
  const before=!!cursor.context&&!!context;
  const found:Found=before?{p:context.previous}:selected, p=found.p, m=p.chart.m;
  const shots=!before&&shotMode, blind=predict&&!before;
  const responseHit=shotMode?cursor.backTo??selected.hits?.[0]??0:0;
  const returnToResult=useCallback((start:boolean)=>select(row,responseHit,start,shotMode),[row,responseHit,select,shotMode]);
  const orbit=view==='3d';
  const anchor=found.hits?.includes(hit)?hit:found.hits?.[0]??hit;
  const decision=decisionAt(found,hit,!!lead);
  const follow=view==='hitter'?((blind?decision:anchor)%2===0?'server':'receiver'):view;
  const end=follow==='net' ? netPlayer(selected.p)??selected.p.server :
    follow==='subject'&&context ? context.subject : follow==='server' ? p.server : follow==='receiver' ? (p.server===m.a?m.b:m.a)
    : view===slug(c.players[m.b]) ? m.b : m.a;
  const near=orbit ? m.a : end;
  const seq=useMemo(()=>sequence(p,near),[p,near]);

  const venue=court ?? suggestedCourt(m);
  const env=useMemo(()=>{
    const env=switchCourt(venue);
    if(!court && venue==='marseille-indoor' && m.key.startsWith('2021'))
      return {...env,audience:'empty' as const};
    if(!court && m.event==='Australian Open' && venue==='hard-open-arena') return {...env,hardCourtColors:{court:'#15539b',runoff:'#378cc3'}};
    if(!court && m.event==='Canada Masters' && m.key.startsWith('2004'))
      return {...env,hardCourtColors:{court:'#5b537b',runoff:'#769552'}};
    if(!court && m.event==='US Open' && Number(m.key.slice(0,4)) < 2005)
      return {...env,hardCourtColors:{court:'#467864',runoff:'#508562'}};
    return env;
  },[venue,court,m.event,m.key]);
  const camera=useRef(homeOrbit), lens=useRef<ReplayFrame['camera'] | null>(null);
  const renderer=useRef<ReplayRenderer|null>(null);
  const clock=useRef(0), request=useRef(0), stamp=useRef(0);
  const [time,report]=useState(0), [running,run]=useState(false);
  const {eye,rate,setRate,guide,showGuide,plan,setPlan,mode,cycle}=transport;
  const [rig,updateRig]=useState<{ venue:CourtId; state:'loading'|'ready'|'unsupported'|'error' }>();
  const onState=useCallback((state:'loading'|'ready'|'unsupported'|'error')=>updateRig({venue,state}),[venue]);
  const ready=rig?.venue===venue ? rig.state : 'loading';
  // The court and clock are independent. A late arena joins at the current
  // camera and clock time. Never stall the player behind an asset or GPU.
  const [projectionError,failProjection]=useState(false);
  const fallback=useCallback(()=>failProjection(true),[]);
  const arena=display==='arena'||display==='auto'&&venueEnabled;
  useLayoutEffect(()=>{if(!arena)updateRig(undefined);},[arena]);
  const displayArena=arena && ready==='ready';
  const flat=display==='map'||!displayArena && projectionError;
  const quick=!flat&&!displayArena;
  const active=indexAt(seq,time);
  const [shown,reveal]=useState(false);
  const [guess,choose]=useState('');
  const [counted,credit]=useState(false);
  const hidden=blind&&!shown;
  const maskRadar=hidden&&decision===0;
  const hiddenFrom=hidden?decision:undefined;
  const timeline=useMemo(()=>model(p,near,seq,maskRadar,eye,hiddenFrom),[p,near,seq,maskRadar,eye,hiddenFrom]);
  const hold=useRef(0);
  const earlier=found.includeSetup?2:found.leadIn?1:0;
  const playFrom=shots ? earlier && anchor>=earlier
    ? Math.max(0,seq.segments[anchor-earlier].start-.12)
    : Math.max(0,seq.segments[anchor].start-.72) : 0;
  // Include the reply. The scrubber and stroke cards always retain the entire point.
  const playTo=shots?(seq.segments[anchor+(found.followUp?3:2)]?.start??seq.duration):seq.duration;
  const previous=useMemo(()=>before?undefined:queueStep(results,row,anchor,shots,-1),[before,results,row,anchor,shots]);
  const following=useMemo(()=>before ? {row,hit:responseHit} : queueStep(results,row,anchor,shots,1),[before,results,row,anchor,shots,responseHit]);
  // Avoid restarting the playback clock as the parent tracks each stroke.
  const jumpNext=useRef(nextMatch);
  jumpNext.current=nextMatch;
  const pivot=seq.segments[decision];
  const freeze=Math.max(0,pivot.start-.10);
  const predictFrom=shots && earlier ? Math.min(playFrom,Math.max(0,freeze-1.55)) : Math.max(0,freeze-1.55);
  const waiting=hidden && time>=freeze-.005;
  const visibleEnd=hidden?Math.max(freeze,.005):seq.duration;
  const lastCard=hidden?decision:p.length-1;
  const stake=pivot.stroke;
  const receiver=stake.actor===m.a?m.b:m.a;
  const options=decision ? corners(c,receiver) : serves;
  const tally=practice.totals();
  const score=tally.attempted?say('Correct ','命中 ')+tally.right+'/'+tally.attempted:'';
  const respond=useCallback((choice:string)=>{
    credit(practice(p,decision,choice).counted);
    hold.current=performance.now()+1700; choose(choice); reveal(true); run(true);
  },[practice,p,decision]);
  useEffect(()=>{track(active);},[track,active]);
  const cards=useRef<HTMLDivElement>(null);
  const move=useCallback((at:number) => {
    const t=Math.min(seq.duration,Math.max(at,0));
    clock.current=t*1000; stamp.current=performance.now(); report(t);
  },[seq.duration]);
  const advance=useCallback((to:ReturnType<typeof queueStep>,start:boolean)=>{
    if(to)select(to.row,to.hit,start,shotMode);
  },[select,shotMode]);
  useLayoutEffect(()=>{
    const s=seq.segments[hit] ?? seq.segments[0];
    reveal(false); choose('');
    move(blind?predictFrom:shots&&lead?playFrom:s.start+(lead&&hit ? -.72 : play ? 0 : Math.min(.19,s.duration*.27)));
    run(blind?!!freeze:play);
  },[p,nonce,hit,play,lead,move,blind,freeze,predictFrom,playFrom,shots]);
  useEffect(()=>{if(paused)run(false);},[paused]);
  useLayoutEffect(()=>{camera.current=homeOrbit;},[venue]);
  useLayoutEffect(()=>{
    const el=cards.current, card=el?.children[active] as HTMLElement | undefined;
    if (el && card) {
      if (card.offsetLeft<el.scrollLeft || card.offsetLeft+card.offsetWidth>el.scrollLeft+el.clientWidth) {
        el.scrollLeft=card.offsetLeft-(el.clientWidth-card.offsetWidth)/2;
      }
    }
  },[active,p,expanded]);
  const toggle=useCallback(()=>{
    if(waiting) {respond('');return;}
    if(clock.current>=1000*playTo-1) move(playFrom);
    run(v=>!v);
  },[move,playTo,playFrom,waiting,respond]);
  const jump=useCallback((ix:number)=>{
    run(false);move(Math.min(seq.segments[ix].start+.02,hidden?freeze:Infinity));
  },[seq,move,hidden,freeze]);
  useEffect(()=>{
    if (!running || paused) return;
    let last=0;
    stamp.current=performance.now();
    function tick(now:number) {
      // Do not skip a clip if a driver blocks on its first frame.
      clock.current+=Math.max(0,Math.min(125,now-stamp.current))*rate;
      stamp.current=now;
      if (hidden && clock.current>=1000*freeze) {
        move(freeze);run(false);return;
      }
      if (clock.current>=1000*playTo) {
        if(blind && now<hold.current) {
          move(playTo);
          request.current=requestAnimationFrame(tick);
          return;
        }
        if (before) { returnToResult(true); return; }
        if (mode==='one') {
          if(blind){reveal(false);choose('');move(predictFrom);}
          else move(playFrom);
        }
        else if (mode==='queue' && following) { advance(following,true); return; }
        else if (mode==='queue' && jumpNext.current) { jumpNext.current(true); return; }
        else { move(playTo); run(false); return; }
      }
      if (now-last>38) {report(clock.current/1000);last=now;}
      request.current=requestAnimationFrame(tick);
    }
    request.current=requestAnimationFrame(tick);
    const pause=()=>{if(document.hidden)run(false);};
    document.addEventListener('visibilitychange',pause);
    return ()=>{cancelAnimationFrame(request.current);document.removeEventListener('visibilitychange',pause);};
  },[running,paused,mode,playTo,playFrom,advance,following,rate,move,hidden,freeze,predictFrom,blind,before,returnToResult]);
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if (document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey||
          (e.target as Element)?.closest?.('input,select,textarea,button,a,[contenteditable]')) return;
      if(e.code==='Space') { e.preventDefault();toggle(); }
      if(e.key==='ArrowLeft') {e.preventDefault();jump(Math.max(0,active-1));}
      if(e.key==='ArrowRight'){e.preventDefault();jump(Math.min(lastCard,active+1));}
      if(e.key==='Escape'&&expanded)expand();
    }
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[toggle,active,jump,lastCard,expanded,expand]);
  const cue = found.alternate ? p.row[12] : p.row[6];
  const video=videoUrl(m,cue);
  const loopText=before?say('Continue to matching point','接续播放命中分'):mode==='queue'?say('Continue through selection','连续播放筛选结果'):mode==='one'?
    shots&&found.followUp?say('Loop this sequence','循环本组合'):shots?say('Repeat this shot and reply','循环本拍及回应'):say('Repeat this point','循环本分'):
    shots&&found.followUp?say('Stop after this sequence','本组合结束后暂停'):shots?say('Stop after the reply','回应后暂停'):say('Stop after this point','本分结束后暂停');
  const action=(fn:()=>void)=>()=>{run(false);fn();};
  const pinned=saved.includes(active);
  const saveLabel=(pinned?say('Unsave shot','取消收藏'):say('Save shot','收藏这一拍'))+' #'+(active+1);
  const outcome=hidden?say('Read the play','判断线路'):resultLabel(c,p);
  return <article className="tour-player">
    <header className="tour-heading">
      <button className="tour-mobile" onClick={action(showList)} aria-label={say('Browse','浏览')}><List size={22}/></button>
      <div><h1>{c.players[m.a]} <span>vs</span> {c.players[m.b]}</h1>
        <p>{tournament(m.event)} {m.key.slice(0,4)} <i>/</i> {stageName(m.event,m.round)} <i>/</i> {label(courts,m.surface)}</p>
      </div>
      <button className="tour-stats-toggle" onClick={action(stats)} aria-label={say('Filtered stats','筛选统计')}><ChartNoAxesCombined size={19}/></button>
      <button disabled={before} onClick={()=>{if(!blind)setView('hitter');setBlind(!blind);}} aria-pressed={predict}
        aria-label={say('Predict the shot','预判落点')} title={say('Pause before contact, then reveal the shot','触拍前暂停，预判后揭晓')}>
        <EyeOff size={18}/><span>{say('Predict','预判')}</span></button>
      <button onClick={action(configure)} aria-label={say('Court and camera','场馆与镜头')} title={say('Court and camera','场馆与镜头')}><SlidersHorizontal size={19}/><span>{say('Settings','设置')}</span></button>
    </header>
    <div className="tour-stage">
      {arena&&<ReplayCourt timeline={timeline} environment={env} clock={clock} offset={0} guide={guide&&!hidden} orbit={orbit?camera:undefined}
        listener={lens} renderer={renderer} ballOnly onRigState={onState}/>}
      {quick&&<QuickCourt timeline={timeline} environment={env} clock={clock} guide={guide&&!hidden}
        orbit={orbit?camera:undefined} listener={lens} onError={fallback}/>}
      {quick&&arena&&ready!=='ready'&&<span className="tour-render-state" role="status">
        {ready==='loading'?say('Loading venue','场馆加载中'):say('Light court · Venue unavailable','轻量球场 · 场馆不可用')}
      </span>}
      {flat&&<div className="tour-flat">
        <Overhead seq={seq} active={active} p={p} clock={time} hideGuide={hidden||!guide}/>
        {projectionError&&display!=='map'&&<span role="status">{say('Overhead · 3D unavailable','俯视 · 3D 暂不可用')}</span>}
      </div>}
      {orbit&&!flat && <OrbitControls camera={camera} lens={lens}/>}
      <div className="tour-situation">
        <Score c={c} p={p} open={action(map)}/>
        {blind && shown && <div className="tour-verdict" role="status">
          {guess && (guess===stake.target?say('Correct · ','猜中 · '):say('Actual · ','实际 · '))}
          {label(kinds,stake.kind)}{stake.target?' · '+label(options,stake.target):''}
          {score&&<small>{score}{guess&&!counted&&say(' · replay',' · 重看')}</small>}
        </div>}
      </div>
      {context&&after&&!waiting&&<button className="tour-context" aria-label={before?say('Return to matching point','返回命中分'):say('Play preceding point','连看上一分')}
        title={label(afterPoints,after)} onClick={()=>before?returnToResult(false):select(row,0,true,false,false,true)}>
        {before?<SkipForward size={15}/>:<Play size={15}/>}
        <span>{before?say('Back to','返回')+' #'+selected.p.n:say('Play','连看')+' #'+context.previous.n+' → #'+selected.p.n}</span>
        <b>{shortName(c.players[context.subject])} · {label(afterPoints,after)}</b>
      </button>}
      <button className="tour-badge" onClick={action(sources)} title={say('Sources for this shot','本拍依据')}>
        <Route size={18}/>{hidden?say('Sources','来源'):seq.segments[active]?.modelledMiss
          ?say('Modelled miss','失误落点模拟'):basisLabel(p,active)}
      </button>
      {plan&&!flat&&!hidden&&<Overhead seq={seq} active={active} p={p}/>}
      {guide && !hidden && !flat && <ShotFacts p={p} i={active}/>}
      {waiting && <div className="tour-predict">
        <b>{shortName(c.players[stake.actor])} · #{decision+1} · {stake.target?say('Where next?','会打向哪？'):say('Direction unknown','方向未记录')}</b>
        {score&&<small>{score}</small>}
        <div>{stake.target && Object.keys(options).map(k=><button key={k} onClick={()=>respond(k)}>
          {label(options,k)}</button>)}
          <button className="tour-primary" onClick={()=>respond('')}>{say('Reveal','揭晓')}</button>
        </div>
      </div>}
    </div>
    <div className="tour-deck">
      <div className="tour-row">
        <div className="tour-pov">
          {[m.a,m.b].map(id=><button key={id} aria-pressed={!orbit&&near===id} onClick={()=>setView(slug(c.players[id]))}>
            {shortName(c.players[id])} {say('POV','视角')}</button>)}
          <button aria-pressed={orbit} onClick={()=>setView('3d')}>3D</button>
        </div>
        <div className="tour-tools">
          <button aria-label={say('Overhead map','俯视小图')} title={say('Overhead map','俯视小图')} disabled={hidden||flat}
            aria-pressed={plan&&!hidden} onClick={()=>setPlan(!plan)}><MapIcon size={18}/></button>
          <button aria-label={say('Show path','显示球路')} title={say('Show path','显示球路')} disabled={hidden} className={guide&&!hidden?'active':''} aria-pressed={guide&&!hidden} onClick={()=>showGuide(!guide)}><Route size={20}/></button>
          <button onClick={()=>share(blind?decision:shots?anchor:active)} aria-label={say('Copy link','复制链接')}><Share2 size={17}/></button>
          {video && cue ? <a title={label(cueNames,cue[2])} className="tour-link" href={video} onClick={()=>run(false)} target="_blank" rel="noopener noreferrer">
            <span>{say('Source','原片')}</span><ArrowUpRight size={18}/></a>
          : <button aria-label={say('Source','来源')} onClick={action(sources)}><span>{say('Source','来源')}</span><ArrowUpRight size={18}/></button>}
        </div>
      </div>
      <div className="tour-clock">
        <div className="tour-progress"><div style={{width:Math.min(100,time/visibleEnd*100)+'%'}}/>
          {seq.segments.slice(1,lastCard+1).map(s=>s.start<visibleEnd&&<i key={s.start} style={{left:100*s.start/visibleEnd+'%'}}/>)}</div>
        <input aria-label={say('Point timeline','本分时间轴')} type="range" min="0" max={visibleEnd} step=".005" disabled={hidden&&!freeze}
          value={Math.min(time,visibleEnd)} onChange={e=>{run(false);move(Math.min(+e.target.value,hidden?freeze:Infinity));}}/>
      </div>
      <div className="tour-row tour-controls">
        <button disabled={!previous&&!previousMatch} onClick={()=>previous?advance(previous,running):previousMatch?.(running)} aria-label={shots?say('Previous selection','上一条结果'):say('Previous point','上一分')}><SkipBack size={18}/></button>
        <button className="tour-primary" onClick={toggle} aria-label={running?say('Pause','暂停'):say('Play','播放')}>
          {running?<Pause size={20} fill="currentColor"/>:<Play size={20} fill="currentColor"/>}
        </button>
        <button disabled={!following&&!nextMatch} onClick={()=>following?advance(following,running):nextMatch?.(running)} aria-label={shots?say('Following selection','下一条结果'):say('Following point','下一分')}><SkipForward size={18}/></button>
        <output>{elapsedText(time)} {!hidden&&<span>/ {elapsedText(seq.duration)}</span>}</output>
        <select value={rate} aria-label={say('Playback speed','播放速度')} onChange={e=>setRate(+e.target.value)}>
          {[.25,.5,.75,1,1.25,1.5,2].map(r=><option key={r} value={r}>{r}×</option>)}</select>
        <button onClick={expand} aria-label={expanded?say('Exit focus','退出专注'):say('Focus','专注视图')}>{expanded?<Minimize size={18}/>:<Expand size={18}/>}</button>
        <button disabled={before} title={loopText} aria-label={loopText} className={mode==='once'?'':'active'} onClick={()=>cycle(mode==='queue'?'one':mode==='one'?'once':'queue')}>
          {!before&&mode==='one'?<Repeat1 size={19}/>:<Repeat size={19}/>}</button>
      </div>
    </div>
    <div className="tour-strokes">
      <header><strong>{m.sparse?say('Selection','选分'):say('Point','第')} {p.n}{!m.sparse&&say('',' 分')}</strong><i>/</i>
        <b title={outcome}>{hidden?outcome:<>{wonLabel(c,p)}<em>{finishLabel(c,p)}</em></>}</b>
        <span>{say('Set','盘')} {p.game[0]} · {say('Game','局')} {gameLabel(m,p.game)}</span>
        <button className="tour-pin" disabled={hidden} aria-pressed={pinned&&!hidden} onClick={action(()=>save(active))}
          aria-label={hidden?say('Save shot','收藏这一拍'):saveLabel} title={saveLabel}>
          <Bookmark size={17} fill={pinned&&!hidden?'currentColor':'none'}/>
        </button>
        <button className="tour-compare" disabled={hidden} onClick={action(()=>choices(active))}
          aria-label={say('Compare choices','比较处理方式')+' · #'+(active+1)} title={say('Compare choices','比较处理方式')}>
          <Split size={16}/>{say('Choices','对照')} #{active+1}
        </button>
        <button disabled={!active} onClick={()=>jump(active-1)} aria-label={say('Previous stroke','上一拍')}><ChevronLeft size={18}/></button>
        <button disabled={active>=lastCard} onClick={()=>jump(active+1)} aria-label={say('Following stroke','下一拍')}><ChevronRight size={18}/></button>
      </header>
      <div ref={cards} className="tour-cards">
        {seq.segments.slice(0,lastCard+1).map(({stroke:s},i)=><button key={i} disabled={hidden&&i===decision} onClick={()=>jump(i)} aria-current={active===i}
          className={(shots?anchor===i:found.hits?.includes(i))?'tour-hit':''}>
          <strong>{pad(i+1)}</strong>{hidden&&i>=decision?<EyeOff size={22}/>:<ShotIcon stroke={s}/>}
          <div><b>{shortName(c.players[s.actor])}</b><span>{hidden&&i>=decision?'—':strokeLabel(c,p,s)}{!hidden&&!i&&p.row[5]?' · '+p.row[5]+' km/h':''}</span></div>
        </button>)}
      </div>
    </div>
  </article>;
}
