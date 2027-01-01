import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, List, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { autoArena, displayPreference, saveDisplay, type StudyDisplay } from './studyDisplay';
import { defaultEye } from '../camera';
import { addZone } from './zones';
import { AppHeader, type AppRoute } from '../../components/AppHeader';
import { useLocale } from '../../i18n/locale';
import type { CourtId } from '../../domain/venueSelection';
import { checkActive } from './studyFetch';
import { loadCatalog, makeReader, type Catalog } from './catalog';
import { byPair, ids, filterMatches, matchOnly, browseTarget, pointId, readLink, search, studyUrl, type Filter, type Pane, type Found, usesStroke } from './search';
import { slug, type Point } from './chart';
import { RivalryPicker } from './RivalryPicker';
import { rivalryQuery } from './rivalries';
import { ClipList } from './ClipList';
import { clipId, clipIndex, clipKey, clipLimit, localClips, readClips, storeClips } from './clips';
import { GameNavigator } from './GameNavigator';
import { say } from './labels';
import { decisionAt, practiceScore } from './choices';
import { FiltersPanel } from './FiltersPanel';
import { ResultsRail } from './ResultsRail';
import { StudyPlayer, type Cursor } from './StudyPlayer';
import { ChoicePanel, CourtPanel, History, Numbers, Overlay, Sources } from './StudyPanels';
import './study.css';

type Props = { onRoute: (route:AppRoute)=>void; exit: ()=>void };
type Panel = 'saved' | 'rivalries' | 'map' | 'choices' | 'history' | 'court' | 'filters' | 'source' | 'stats';
function defaultEnd(q: Filter) {
  if(q.sequence||q.route||q.zone||q.clips)return 'hitter';
  if(q.after&&!q.actor)return 'subject';
  if (!q.actor && (q.netPlayer || q.atNet && q.atNet!=='none')) return 'net';
  const first=[q.actor,q.winner,q.server].find(v=>v&&!v.includes(','));
  if(first)return first;
  if(usesStroke(q) || q.outcome || q.third || q.fourth || q.return)return 'hitter';
  return q.players&&!q.players.includes(',')?q.players:'';
}
function Library({ c,exit,onRoute }: Props & { c:Catalog }) {
  const [link]=useState(readLink);
  const [q,setQuery]=useState<Filter>(link.q);
  const [pane,tab]=useState<Pane>(link.pane);
  const [cursor,put]=useState<Cursor>({row:0,hit:0,nonce:0,play:false});
  const [list,show]=useState(false);
  const [read,setRead]=useState(link.predict);
  const [practice,replaceScore]=useState(practiceScore);
  const study=(on:boolean)=>{
    if(on)replaceScore(()=>practiceScore());
    setRead(on);
  };
  const [view,setView]=useState(()=>(link.view==='subject'&&!link.q.after?'':link.view) || defaultEnd(link.q));
  const [activeStroke,track]=useState(0);
  const [pivot,focus]=useState(0);
  const [panel,open]=useState<Panel>();
  const [eye,tune]=useState(defaultEye);
  const [display,chooseDisplay]=useState(displayPreference);
  const [venueEnabled,enableVenue]=useState(false);
  const displayMode=(v:StudyDisplay)=>{chooseDisplay(v);saveDisplay(v);};
  useEffect(()=>{
    if(display!=='auto')return;
    let active=true;
    void autoArena().then(ok=>{if(active)enableVenue(ok);});
    return ()=>{active=false;};
  },[display]);
  const [court,configure]=useState<CourtId|null>(null);
  const [expanded,expand]=useState(false);
  const [rate,setRate]=useState(1), [guide,showGuide]=useState(true), [plan,setPlan]=useState(false);
  const [mode,cycle]=useState<'queue'|'one'|'once'>('queue');
  const [retry,reload]=useState(0);
  const [toast,notify]=useState('');
  const [clips,setClips]=useState(localClips);
  const [temporary,sessionOnly]=useState(false);
  const pins=useMemo(()=>clipIndex(clips.join('~')),[clips]);
  useEffect(()=>{
    const resync=(e:StorageEvent)=>{
      if(!temporary && (e.key===clipKey||e.key===null))setClips(localClips());
    };
    window.addEventListener('storage',resync);
    return ()=>window.removeEventListener('storage',resync);
  },[temporary]);
  function revise(next:string[]){
    const persisted=storeClips(next);
    setClips(next);
    sessionOnly(!persisted);
    return persisted;
  }
  function save(point:Point,hit:number){
    const id=clipId(pointId(point),hit);
    const added=!clips.includes(id);
    if(added&&clips.length>=clipLimit){
      notify(say('List full. Remove a saved shot first.','收藏已满，请先移除一拍。'));
      open('saved');
      return;
    }
    const ok=revise(added ? [id,...clips] : clips.filter(k=>k!==id));
    notify(!ok?say('Kept in this tab only','仅在本页暂存'):added?say('Shot saved · Browse → Saved','已收藏 · 浏览 → 收藏'):say('Removed from saved shots','已取消收藏'));
  }
  const reader=useMemo(()=>makeReader(c),[c]);
  const [page,setPage]=useState<{ query:Filter; rows:Found[]; browse?:boolean; failed?:boolean }>();
  const failed=page?.query===q&&!!page.failed;
  const pending=page?.query!==q||failed;
  const directory=pending && pane==='matches' && matchOnly(q);
  const [progress,loaded]=useState('');
  const anchor=useRef(link.point);
  const browseOnLoad=useRef(false);
  // The index already knows every match-level count. Read point shards only
  // for the viewed match until a drill-down or statistic needs the whole pool.
  const intent=useRef<{stats?:boolean; step?:{index:number; direction:1|-1; play:boolean}}>({});
  const initialMode=useRef(link.pane);
  const [initialHit,setInitialHit]=useState(link.hit);
  const initialContext=useRef(link.context);
  const indices=useMemo(()=>filterMatches(c,q),[c,q]);
  const scope=useMemo(()=>filterMatches(c,q,false),[c,q]);
  const pair=useMemo(()=>byPair(c,q),[c,q]);
  const select=useCallback((row:number,hit=0,play=false,lead=false,keepList=false,context=false,resume?:number)=>{
    put(last=>({row,hit,play,lead,context,backTo:context?resume??(last.row===row?last.hit:undefined):undefined,nonce:last.nonce+1}));track(hit);if(!keepList)show(false);
  },[]);
  useEffect(()=>{
    const job=new AbortController();
    const load=async()=>{
      const {stats,step}=intent.current;
      const target=stats?undefined:step?.index??browseTarget(c,indices,q,initialMode.current,anchor.current);
      const readRows=async(which:number[])=>{
        const data=await reader(which,job.signal,(a,b)=>{if(!job.signal.aborted)loaded(b>1?a+' / '+b:'');});
        checkActive(job.signal);
        if(data.length<10)return search(c,data,q);
        // Match boundaries also reset the tactical context. Yield between
        // slices so a second selection can cancel expensive all-player filters.
        const found:Found[]=[];
        let start=0, work=0, at=performance.now();
        for(let i=0;i<data.length;i++){
          work+=data[i].m.shots;
          if(work<4500&&i<data.length-1)continue;
          found.push(...search(c,data.slice(start,i+1),q));
          start=i+1;
          work=0;
          if(performance.now()-at>=14 && start<data.length){
            loaded(say('Searching','正在筛选')+' '+start+' / '+data.length);
            await new Promise(resolve=>setTimeout(resolve,0));
            checkActive(job.signal);
            at=performance.now();
          }
        }
        return found;
      };
      let browse=target!=null;
      let rows=await readRows(target==null?indices:[target]);
      const where=anchor.current?rows.findIndex(({p})=>pointId(p)===anchor.current):-1;
      // An outdated bookmark falls back in the same order as a complete search.
      if (browse && anchor.current && where<0) {
        rows=await readRows(indices);
        browse=false;
      }
      if (job.signal.aborted) return;
      const initial=step ? (step.direction===1?0:Math.max(0,rows.length-1)) :
        where>=0?where:!Object.keys(q).length&&rows[4]?.p.chart.i===0?4:0;
      const first=rows[initial];
      const context=!!(initialContext.current&&where>=0&&first?.context);
      const source=context?first.context!.previous:first?.p;
      const saved=where>=0&&initialHit>=0&&initialHit<source.length&&(context||
        initialMode.current!=='shots'||!first.hits||first.hits.includes(initialHit));
      const hit=saved?initialHit:context?0:initialMode.current==='shots'?first?.hits?.[0]??0:0;
      // Never show another match while a specific shared point is unresolved.
      if(anchor.current&&where<0)notify(say('Saved point unavailable. Showing matching results.','所存分数已不可用，现显示筛选结果。'));
      if(q.clips&&Object.keys(q).length===1&&rows.reduce((n,r)=>n+(r.hits?.length??0),0)!==readClips(q.clips).length)
        notify(say('Some saved shots are unavailable.','部分收藏的击球已不可用。'));
      const resume=context && link.backTo>=0 && link.backTo<first.p.length &&
        (!first.hits || first.hits.includes(link.backTo)) ? link.backTo : first?.hits?.[0]??0;
      setPage({query:q,rows,browse});
      select(initial,hit,!!step?.play,!context&&initialMode.current==='shots',browseOnLoad.current,context,resume);
      intent.current={};
      if (stats) open('stats');
      browseOnLoad.current=false;
    };
    loaded('');
    void load().catch(()=>{if(!job.signal.aborted)setPage({query:q,rows:[],failed:true});});
    return()=>job.abort();
  },[c,reader,indices,q,retry,select,initialHit,link.backTo]);
  const rows=useMemo(()=>pending?[]:page?.rows??[],[pending,page]);
  const current=rows[cursor.row];
  const context=!!(cursor.context&&current?.context);
  const p=context?current.context!.previous:current?.p;
  const browse=directory||!pending&&!!page?.browse;
  const choices=useMemo(()=>browse?indices:q.match?scope:[...new Set(rows.map(r=>r.p.chart.i))],[browse,indices,q.match,rows,scope]);
  const atMatch=browse&&p?indices.indexOf(p.chart.i):-1;
  function adjacentMatch(direction:1|-1,play:boolean) {
    const index=indices[atMatch+direction];
    if (!browse || index==null) return;
    intent.current={step:{index,direction,play}};
    initialContext.current=false;
    anchor.current='';initialMode.current='matches';setInitialHit(-1);
    setQuery({...q});
  }
  function fullPool(mode:Pane,stats=false) {
    intent.current={stats};
    anchor.current=p?pointId(p):'';
    initialMode.current=mode;
    setInitialHit(activeStroke);
    browseOnLoad.current=list;
    tab(mode);
    setQuery({...q});
  }
  const statistics=()=>browse?fullPool(pane,true):open('stats');
  useEffect(()=>{
    if (pending) return;
    const hit=read&&current&&!context?decisionAt(current,cursor.hit,!!cursor.lead)
      : !context&&pane==='shots'?cursor.hit:activeStroke;
    history.replaceState(history.state,'',studyUrl(q,pane,current?.p,hit,view,context,cursor.backTo,read));
  },[pending,q,pane,current,activeStroke,view,cursor,context,read]);
  useEffect(()=>{
    if(!toast)return;
    const id=setTimeout(()=>notify(''),4000);
    return()=>clearTimeout(id);
  },[toast]);
  const share=async (hit:number)=>{
    const path=studyUrl(q,pane,current?.p,hit,view,context,cursor.backTo,read);
    history.replaceState(history.state,'',path);
    try{await navigator.clipboard.writeText(location.href);notify(say('Link copied','已复制链接'));}
    catch{notify(say('Copy the link in the address bar','请复制地址栏中的链接'));}
  };
  function change(query:Filter, mode?:Pane, leavePrediction=false, at?:Point) {
    intent.current={};
    // Refreshing the directory must not dismiss an open mobile filter list.
    browseOnLoad.current=mode==='matches' && list;
    if (mode!=='matches') show(false);
    const current=Object.fromEntries(Object.entries(query).filter(([,v])=>!!v));
    anchor.current=at?pointId(at):'';setInitialHit(-1);initialContext.current=false;
    initialMode.current=mode??(current.sequence||current.route||current.zone||current.clips||usesStroke(current)?'shots':'points');
    if(leavePrediction)setRead(false);
    setQuery(current); tab(initialMode.current);open(undefined);expand(false);
    if (['3d','server','receiver'].includes(view) && Object.keys(current).length) return;
    setView(defaultEnd(current));
  }
  const close=()=>open(undefined);
  const shell='tour'+(list?' tour-list-open':'')+(expanded?' tour-expanded':'');
  return <main className={shell}>
    <AppHeader route="replay" onRoute={onRoute}/>
    {(!pending || directory)&&<ResultsRail c={c} pending={pending} clips={()=>open('saved')} count={clips.length} browse={browse} blind={read} rows={rows} indices={choices} query={q} pane={pane} row={cursor.row} hit={context?(current?.hits?.[0]??0):pane==='shots'?cursor.hit:activeStroke} change={change} tab={mode=>{
          if(browse&&mode!=='matches'){fullPool(mode);return;}
          if (context) select(cursor.row,mode==='shots'?current.hits?.[0]??0:0,false,mode==='shots',true);
          else if(mode==='shots'&&p&&pane!=='shots'){
            const hits=rows[cursor.row].hits;
            const target=hits&&!hits.includes(activeStroke)?hits[0]:activeStroke;
            // Changing tabs is a browse action. Keep the mobile results open until a row is picked.
            select(cursor.row,target,false,true,true);
          }
          tab(mode);
        }}
        exit={exit} select={(i,h)=>select(i,h,false,pane==='shots')} rivalries={()=>open('rivalries')} history={()=>open('history')} filters={()=>open('filters')} stats={statistics} source={()=>open('source')} hide={()=>{browseOnLoad.current=false;show(false);}}/>}
    {pending?<div className={directory?'tour-empty':'tour-loading'}>
      {failed?<strong role="alert">{say('Could not load the complete selection.','未能完整加载所选记录。')}</strong>:
        <span role="status">{say('Loading points…','正在加载逐分记录…')} {progress}</span>}
      <div className="tour-row">
        <button onClick={()=>{setPage(undefined);reload(retry+1);}}><RotateCcw size={17}/>{say('Retry','重试')}</button>
        {directory?<button className="tour-loading-list" onClick={()=>{browseOnLoad.current=true;show(true);}}><List size={17}/>{say('Browse','浏览比赛')}</button>:
          <button onClick={()=>{change({},'matches');browseOnLoad.current=true;show(true);}}><List size={17}/>{say('All matches','全部比赛')}</button>}
        {!directory&&<button onClick={()=>open('filters')}><SlidersHorizontal size={17}/>{say('Filters','筛选')}</button>}
      </div>
      {!directory&&<button onClick={exit}><ChevronLeft size={18}/>{say('Match replay','比赛回放')}</button>}
    </div>:p?<StudyPlayer c={c} display={display} venueEnabled={venueEnabled} blind={read} saved={pins.hits.get(pointId(p))??[]} save={hit=>save(p,hit)}
        transport={{eye,rate,setRate,guide,showGuide,plan,setPlan,mode,cycle}}
        previousMatch={atMatch>0 ? play=>adjacentMatch(-1,play) : undefined}
        nextMatch={atMatch>=0 && atMatch+1<indices.length ? play=>adjacentMatch(1,play) : undefined} practice={practice} setBlind={study} paused={!!panel||list} shots={pane==='shots'} results={rows} cursor={cursor} select={select} after={q.after} track={track} view={view || slug(c.players[p.chart.m.a])} setView={setView}
        court={court} configure={()=>open('court')} showList={()=>show(true)} stats={statistics} map={()=>open('map')}
        choices={hit=>{focus(hit);open('choices');}} sources={()=>open('source')} share={share} expanded={expanded} expand={()=>expand(v=>!v)}/>:
        <div className="tour-empty">
          <h2>{pair?.playable===0?say('This pairing has results only.','此组合仅有赛果。'):say('No playable points match these conditions.','没有符合条件的可回放分。')}</h2>
          {!!pair?.meetings.length&&<button onClick={()=>open('history')}>{say('All meetings','全部交手')}</button>}
          <button onClick={()=>open('filters')}><SlidersHorizontal size={17}/>{say('Edit filters','调整筛选')}</button>
          <button onClick={()=>change({},'matches')}><List size={16}/>{say('All matches','全部比赛')}</button>
        </div>}
    {panel && <Overlay close={close}>
      {panel==='saved'?<ClipList c={c} reader={reader} blind={read} clips={clips} temporary={temporary} close={close}
        remove={id=>revise(clips.filter(k=>k!==id))} watch={(ids,mode)=>{
          change({clips:ids.join('~')},mode==='points'?'points':'shots');
          study(mode==='practice');cycle('queue');setView('hitter');
        }}/>:
        panel==='rivalries'?<RivalryPicker c={c} close={close} blind={read}
          first={pair?.a??ids(q.players,c).find(i=>i>=0)??p?.chart.m.a??0}
          second={pair?.b??p?.chart.m.b??-1}
          watch={(selection,mode)=>{
            const query=rivalryQuery(c,selection,mode);
            browseOnLoad.current=mode==='matches';
            change(query,mode==='matches'?'matches':'points');
            setView(slug(c.players[selection.player]));
          }}/>:
        panel==='map'&&p?<GameNavigator c={c} p={p} rows={rows} q={q} blind={read} close={close}
          watch={(query,at)=>{change(query,'points',false,at);setView(view==='subject'&&current.context&&!query.after?slug(c.players[current.context.subject]):view);}}/>:
        panel==='history'&&pair?<History c={c} pair={pair} close={close} watch={i=>
        change({players:q.players,opponents:q.opponents,match:c.matches[i].key},'points')}/>:
        panel==='filters'?<FiltersPanel c={c} q={q} apply={v=>change(v)} close={close}/>:
        panel==='choices'&&p?<ChoicePanel p={p} hit={pivot} c={c} reader={reader} close={close}
          watch={(query,practice=false)=>{
            change(query,'shots',!practice);
            if(practice){study(true);cycle('queue');}
            setView('hitter');
          }}/>:
        panel==='stats'?<Numbers rows={rows} c={c} close={close}
          zones={q.zone} zone={key=>{change({...q,zone:addZone(q.zone,key)},'shots');setView('hitter');}}
          route={route=>{change({...q,route},'shots');setView('hitter');}}
          watch={sequence=>{change({...q,sequence},'shots');setView('hitter');}} charts={()=>change({...q,coverage:'charts',match:undefined},pane)} example={(i,h)=>{close();setView('hitter');select(i,h,true,true);}}/>:
        panel==='court' && p ?<CourtPanel venueEnabled={venueEnabled} display={display} changeDisplay={displayMode} eye={eye} tune={tune} p={p} context={!!q.after} view={view} setView={setView} c={c} value={court} set={configure} close={close}/>:<Sources c={c} p={p} close={close}/>}
    </Overlay>}
    {toast&&<span role="status" className="tour-toast">{toast}</span>}
  </main>;
}
export default function TourLibrary(props: Props) {
  useLocale();
  const [catalog,set]=useState<Catalog>(),[failed,error]=useState(false),[attempt,retry]=useState(0);
  useEffect(()=>{
    const job=new AbortController();
    loadCatalog(job.signal).then(data=>{if(!job.signal.aborted)set(data);}).catch(()=>{if(!job.signal.aborted)error(true);});
    return()=>job.abort();
  },[attempt]);
  if(catalog)return <Library c={catalog} {...props}/>;
  return <main className="tour"><AppHeader route="replay" onRoute={props.onRoute}/>
    <div className="tour-loading"><button onClick={props.exit}><ChevronLeft size={18}/>{say('Match replay','比赛回放')}</button>
      {failed?<strong role="alert">{say('The library is unavailable. Local replay is still available.','片库暂时不可用，仍可使用本地回放。')}</strong>:
        <span role="status">{say('Loading matches…','正在加载比赛…')}</span>}
      <button onClick={()=>{error(false);retry(attempt+1);}}><RotateCcw size={17}/>{say('Retry','重试')}</button></div>
  </main>;
}
