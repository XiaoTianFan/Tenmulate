import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, List, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { AppHeader, type AppRoute } from '../../components/AppHeader';
import { useLocale } from '../../i18n/locale';
import type { CourtId } from '../../domain/venueSelection';
import { loadCatalog, makeReader, type Catalog, type Chart } from './catalog';
import { byPair, ids, filterMatches, pointId, readLink, search, studyUrl, type Filter, type Pane, type Found, usesStroke } from './search';
import { slug, type Point } from './chart';
import { RivalryPicker } from './RivalryPicker';
import { rivalryQuery } from './rivalries';
import { GameNavigator } from './GameNavigator';
import { say } from './labels';
import { FiltersPanel } from './FiltersPanel';
import { ResultsRail } from './ResultsRail';
import { StudyPlayer, type Cursor } from './StudyPlayer';
import { ChoicePanel, CourtPanel, History, Numbers, Overlay, Sources } from './StudyPanels';
import './study.css';

type Props = { onRoute: (route:AppRoute)=>void; exit: ()=>void };
type Panel = 'rivalries' | 'map' | 'choices' | 'history' | 'court' | 'filters' | 'source' | 'stats';
function defaultEnd(q: Filter) {
  if(q.sequence)return 'hitter';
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
  const [read,setRead]=useState(false);
  const study=(open:boolean)=>{
    if(open&&pane==='shots')tab('points');
    setRead(open);
  };
  const [view,setView]=useState(()=>link.view || defaultEnd(link.q));
  const [activeStroke,track]=useState(0);
  const [pivot,focus]=useState(0);
  const [panel,open]=useState<Panel>();
  const [court,configure]=useState<CourtId|null>(null);
  const [expanded,expand]=useState(false);
  const [retry,reload]=useState(0);
  const [toast,notify]=useState('');
  const reader=useMemo(()=>makeReader(c),[c]);
  const [page,setPage]=useState<{ query:Filter; rows:Found[]; failed?:boolean }>();
  const pending=page?.query!==q||page?.failed;
  const [progress,loaded]=useState('');
  const anchor=useRef(link.point);
  const browseOnLoad=useRef(false);
  const initialMode=useRef(link.pane);
  const [initialHit,setInitialHit]=useState(link.hit);
  const indices=useMemo(()=>filterMatches(c,q),[c,q]);
  const scope=useMemo(()=>filterMatches(c,q,false),[c,q]);
  const pair=useMemo(()=>byPair(c,q),[c,q]);
  const select=useCallback((row:number,hit=0,play=false,lead=false,keepList=false)=>{
    put(last=>({row,hit,play,lead,nonce:last.nonce+1}));track(hit);if(!keepList)show(false);
  },[]);
  useEffect(()=>{
    const job=new AbortController();
    const data: Chart[]=[];
    const load=async()=>{
      const charts=await reader(indices,job.signal,(a,b)=>{if(!job.signal.aborted)loaded(a+' / '+b);});
      if(job.signal.aborted)return;
      data.push(...charts);
      const rows=search(c,data,q);
      const where=anchor.current?rows.findIndex(({p})=>pointId(p)===anchor.current):-1;
      const initial=where>=0?where:!Object.keys(q).length&&rows[4]?.p.chart.i===0?4:0;
      const first=rows[initial];
      const saved=where>=0&&initialHit>=0&&initialHit<first.p.length&&
        (initialMode.current!=='shots'||!first.hits||first.hits.includes(initialHit));
      const hit=saved?initialHit:initialMode.current==='shots'?first?.hits?.[0]??0:0;
      // Never show another match while a specific shared point is unresolved.
      if(anchor.current&&where<0)notify(say('Saved point unavailable. Showing matching results.','所存分数已不可用，现显示筛选结果。'));
      setPage({query:q,rows});select(initial,hit,false,initialMode.current==='shots',browseOnLoad.current);
      browseOnLoad.current=false;
    };
    loaded('');
    void load().catch(()=>{if(!job.signal.aborted)setPage({query:q,rows:[],failed:true});});
    return()=>job.abort();
  },[reader,indices,q,retry,select,initialHit]);
  const rows=page?.rows??[],p=rows[cursor.row]?.p;
  const choices=useMemo(()=>q.match?scope:[...new Set(rows.map(r=>r.p.chart.i))],[q.match,rows,scope]);
  useEffect(()=>{
    if (!pending) history.replaceState(history.state,'',studyUrl(q,pane,p,pane==='shots'?cursor.hit:activeStroke,view));
  },[pending,q,pane,p,activeStroke,view,cursor]);
  useEffect(()=>{
    if(!toast)return;
    const id=setTimeout(()=>notify(''),4000);
    return()=>clearTimeout(id);
  },[toast]);
  const share=async (hit:number)=>{
    const path=studyUrl(q,pane,p,hit,view);
    history.replaceState(history.state,'',path);
    try{await navigator.clipboard.writeText(location.href);notify(say('Link copied','已复制链接'));}
    catch{notify(say('Copy the link in the address bar','请复制地址栏中的链接'));}
  };
  function change(query:Filter, mode?:Pane, leavePrediction=false, at?:Point) {
    const current=Object.fromEntries(Object.entries(query).filter(([,v])=>!!v));
    anchor.current=at?pointId(at):'';setInitialHit(-1);
    initialMode.current=mode??(current.sequence||usesStroke(current)?'shots':'points');
    if(leavePrediction)setRead(false);
    else if(read&&initialMode.current==='shots')initialMode.current='points';
    setQuery(current); tab(initialMode.current);open(undefined);expand(false);
    if (['3d','server','receiver'].includes(view) && Object.keys(current).length) return;
    setView(defaultEnd(current));
  }
  const close=()=>open(undefined);
  const shell='tour'+(list?' tour-list-open':'')+(expanded?' tour-expanded':'');
  return <main className={shell}>
    <AppHeader route="replay" onRoute={onRoute}/>
    {pending?<div className="tour-loading">
      <button onClick={exit}><ChevronLeft size={18}/>{say('Match replay','比赛回放')}</button>
      {page?.failed?<><strong role="alert">{say('Could not load the complete selection.','未能完整加载所选记录。')}</strong>
        <button onClick={()=>{setPage(undefined);reload(retry+1);}}><RotateCcw size={17}/>{say('Retry','重试')}</button></>:
        <span role="status">{say('Opening tour library…','正在打开巡回赛片库…')} {progress}</span>}
    </div>:<>
      <ResultsRail c={c} blind={read} rows={rows} indices={choices} query={q} pane={pane} row={cursor.row} hit={pane==='shots'?cursor.hit:activeStroke} change={change} tab={mode=>{
          if(mode==='shots'&&p&&pane!=='shots'){
            const hits=rows[cursor.row].hits;
            const target=hits&&!hits.includes(activeStroke)?hits[0]:activeStroke;
            // Changing tabs is a browse action. Keep the mobile results open until a row is picked.
            select(cursor.row,target,false,true,true);
          }
          tab(mode);
        }}
        exit={exit} select={(i,h)=>select(i,h,false,pane==='shots')} rivalries={()=>open('rivalries')} history={()=>open('history')} filters={()=>open('filters')} stats={()=>open('stats')} source={()=>open('source')} hide={()=>show(false)}/>
      {p?<StudyPlayer c={c} blind={read} setBlind={study} paused={!!panel||list} shots={pane==='shots'} results={rows} cursor={cursor} select={select} track={track} view={view || slug(c.players[p.chart.m.a])} setView={setView}
        court={court} configure={()=>open('court')} showList={()=>show(true)} stats={()=>open('stats')} map={()=>open('map')}
        choices={hit=>{focus(hit);open('choices');}} sources={()=>open('source')} share={share} expanded={expanded} expand={()=>expand(v=>!v)}/>:
        <div className="tour-empty">
          <h2>{pair?.playable===0?say('This pairing has results only.','此组合仅有赛果。'):say('No playable points match these conditions.','没有符合条件的可回放分。')}</h2>
          {!!pair?.meetings.length&&<button onClick={()=>open('history')}>{say('All meetings','全部交手')}</button>}
          <button onClick={()=>open('filters')}><SlidersHorizontal size={17}/>{say('Edit filters','调整筛选')}</button>
          <button onClick={()=>change({},'matches')}><List size={16}/>{say('All matches','全部比赛')}</button>
        </div>}
    </>}
    {panel && <Overlay close={close}>
      {panel==='rivalries'?<RivalryPicker c={c} close={close} blind={read}
          first={pair?.a??ids(q.players,c).find(i=>i>=0)??p?.chart.m.a??0}
          second={pair?.b??p?.chart.m.b??-1}
          watch={(selection,mode)=>{
            const query=rivalryQuery(c,selection,mode);
            browseOnLoad.current=mode==='matches';
            change(query,mode==='matches'?'matches':'points');
            setView(slug(c.players[selection.player]));
          }}/>:
        panel==='map'&&p?<GameNavigator c={c} p={p} rows={rows} q={q} blind={read} close={close}
          watch={(query,at)=>{change(query,'points',false,at);setView(view);}}/>:
        panel==='history'&&pair?<History c={c} pair={pair} close={close} watch={i=>
        change({players:q.players,opponents:q.opponents,match:c.matches[i].key},'points')}/>:
        panel==='filters'?<FiltersPanel c={c} q={q} apply={v=>change(v)} close={close}/>:
        panel==='choices'&&p?<ChoicePanel p={p} hit={pivot} c={c} reader={reader} close={close}
          watch={query=>{change(query,'shots',true);setView('hitter');}}/>:
        panel==='stats'?<Numbers rows={rows} c={c} close={close}
          watch={sequence=>{change({...q,sequence},'shots');setView('hitter');}} charts={()=>change({...q,coverage:'charts',match:undefined},pane)} example={(i,h)=>{close();setView('hitter');select(i,h,true,true);}}/>:
        panel==='court' && p ?<CourtPanel p={p} view={view} setView={setView} c={c} value={court} set={configure} close={close}/>:<Sources c={c} p={p} close={close}/>}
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
      {failed?<><strong role="alert">{say('The library is unavailable. Local replay is still available.','片库暂时不可用，仍可使用本地回放。')}</strong>
        <button onClick={()=>{error(false);retry(attempt+1);}}>{say('Retry','重试')}</button></>:
        <span role="status">{say('Loading matches…','正在加载比赛…')}</span>}</div>
  </main>;
}
