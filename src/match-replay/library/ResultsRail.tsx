import { Bookmark, ArrowRight, Grid3X3, ChartNoAxesCombined, ChevronLeft, ChevronRight, Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale } from '../../i18n/locale';
import type { Catalog } from './catalog';
import { gameLabel, gameNumber, player, shortName, slug, strokes, versus } from './chart';
import { removeZone } from './zones';
import { coverageNames, zoneLabel, afterPoints, routeLabel, seriesLabel, finishLabel, wonLabel, eventName, fmt, label, modes, quantity, say, sources, strokeLabel } from './labels';
import { allTimed, byPair, groups, ids, type Filter as Query, type Found, type Pane } from './search';

const pageSize=60;
const upper = (v:number) => String(v).padStart(2,'0');
export function ResultsRail({ c,blind,rows,indices,browse,query,pane,row,hit,change,tab,select,exit,filters,source,clips,count,stats,history,rivalries,hide,pending }: {
  c:Catalog; pending?:boolean; blind:boolean; rows:Found[];indices:number[];browse:boolean;query:Query;pane:Pane;row:number;hit:number;
  change:(q:Query, pane?:Pane)=>void; tab:(mode:Pane)=>void;select:(i:number,hit?:number)=>void;
  clips:()=>void; count:number; exit:()=>void;filters:()=>void;source:()=>void;stats:()=>void;history:()=>void;rivalries:()=>void;hide:()=>void;
}) {
  const [input,setInput]=useState('');
  const [page,setPage]=useState(0);
  const list=useRef<HTMLDivElement>(null);
  const grouped=useMemo(()=>{
    if (browse) return indices.map(i=>({start:0, size:c.matches[i].ready, match:c.matches[i]}));
    if (pane!=='games' && pane!=='matches') return [];
    return groups(rows,pane==='games'?'game':'match').map(g=>({...g,match:rows[g.start].p.chart.m}));
  },[browse,c,indices,rows,pane]);
  const offsets=useMemo(()=>{
    const a=[0];if(pane==='shots')for(const {p,hits} of rows)a.push(a[a.length-1]+(hits?.length??p.length));
    return a;
  },[rows,pane]);
  const focus=rows[row]?.p, m=focus?.chart.m;
  const matchSearch=pane==='matches' ? input.trim().toLowerCase().split(/\s+/).filter(Boolean) : [];
  const visible=matchSearch.length ? grouped.filter(group=>{
    const g=group.match;
    const s=[c.players[g.a],c.players[g.b],c.searchNames?.[g.a],c.searchNames?.[g.b],eventName(g),g.key,g.surface].join(' ').toLowerCase();
    return matchSearch.every(word=>s.includes(word));
  }) : grouped;
  const total=pane==='points'?rows.length:pane==='shots'?offsets.at(-1)!:visible.length;
  const last=Math.max(0,Math.ceil(total/pageSize)-1);
  const offset=page*pageSize;
  const activeHit = rows[row]?.hits?.indexOf(hit)??hit;
  const active=pane==='points'?row:pane==='shots'?(activeHit<0?-1:offsets[row]+activeHit):visible.findIndex(g=>browse?g.match===m:row>=g.start&&row<g.start+g.size);
  useEffect(()=>{setInput('');},[pane]);
  useEffect(()=>{setPage(0);},[pane,query]);
  useEffect(()=>{if(active>=0)setPage(Math.floor(active/pageSize));},[active,rows,pane]);
  useEffect(()=>{if(list.current)list.current.scrollTop=0;},[page,pane,input,rows]);
  useEffect(()=>{
    const el=list.current, item=el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!el||!item) return;
    const a=el.getBoundingClientRect(),b=item.getBoundingClientRect();
    if(b.bottom>a.bottom||b.top<a.top)el.scrollTop+=b.top-a.top-(a.height-b.height)/2;
  },[row,hit,rows,page,pane]);
  const options=ids(query.players,c),opp=ids(query.opponents,c);
  const pair=options.length===1&&opp.length===1&&options[0]!==opp[0]&&options[0]>=0&&opp[0]>=0;
  // Playback moves the cursor through the rail. Keep the match list stable
  // until the scope or localized labels change.
  const language=useLocale();
  const showMatches=pane!=='matches';
  const matchOptions=useMemo(()=>showMatches && indices.map(i=>{
    const m=c.matches[i];
    return <option key={m.key} value={m.key}>{eventName(m)}{!pair?' · '+versus(m,c):''}</option>;
  }),[c,indices,pair,showMatches,language]);
  const one=options.length===1&&!opp.length&&options[0]>=0;
  const head=pair?shortName(c.players[options[0]])+' × '+shortName(c.players[opp[0]]):one?c.players[options[0]]:options.length||opp.length?say('Selected players','所选球员'):say('All players','全部球员');
  const activeCount=Object.entries(query).filter(([k,v])=>v&&k!=='match').length;
  const record=byPair(c,query);
  const choosePlayers=(v:string)=>{
    if(v==='multi')return filters();
    const [players,opponents]=v.split('~');
    change({...query,players,opponents,match:undefined,sequence:undefined,route:undefined,zone:undefined,set:undefined,game:undefined,actor:undefined,server:undefined,winner:undefined,champion:undefined,gameWinner:undefined,chanceFor:undefined,afterPlayer:undefined,netPlayer:undefined},'matches');
  };
  const withMatch=(match?:string)=>change({...query,match,set:undefined,game:undefined},match?'points':'matches');
  const items=[];
  let ix=0;
  if(pane==='shots'){
    let a=0,b=rows.length;
    while(a<b){const mid=(a+b)>>>1;if(offsets[mid+1]<=offset)a=mid+1;else b=mid;}
    ix=a;
  }
  for(let i=offset;i<Math.min(offset+pageSize,total);i++){
    if(pane==='matches'||pane==='games'){
      const {start,size,match:v}=visible[i];
      if(pane==='matches'){
        items.push(<button key={v.key} className="tour-match-result" aria-current={m===v} onClick={()=>withMatch(v.key)}>
          <div><b>{versus(v,c)}</b><small>{eventName(v)}</small>
            <em>{v.sparse?(browse?say('Selected points','选分'):[...new Set(rows[start].p.chart.games.filter(g=>g[5].some(t=>t[4])).map(g=>g[0]))].map(s=>say('S'+s,'第'+s+'盘')).join(' ')):v.scoreConflict?say('Check service totals','发球统计有出入'):v.excerpt?v.ready+' / '+v.points:allTimed(v)?say('Full match timed','全场逐拍对时'):v.positions?say('Tracked','含坐标'):v.frames?say('Partial timing','部分逐拍对时'):label(sources,v.video?.sourceType??'chart')} · {quantity(size,'points')}
              {!!v.cues && !allTimed(v) && <span className="tour-footage-count" title={v.frames?say('Timed points / replay points','逐拍对时分数 / 可回放分数'):say('Points linked to clips','可定位原片分数')}>{v.frames?say('Timed','逐拍')+' '+v.frames+'/'+v.ready:say('Clips','片段')+' '+v.cues}</span>}</em></div><ChevronRight size={17}/></button>);
      }else{
        const p=rows[start].p,game=p.game;
        const server=game[3]?say('Tiebreak','抢七'):shortName(c.players[p.server])+' '+say('serving','发球');
        items.push(<button className="tour-match-result" key={i} aria-current={focus?.game===game} onClick={()=>change({...query,match:v.key,set:String(game[0]),game:String(gameNumber(game))},'points')}>
          <div><b>{say('Set','盘')} {game[0]} · {say('Game','局')} {gameLabel(v,game)} · {server}</b>
            <small>{eventName(v)} · {versus(v,c)}</small>
            <em>{quantity(size,'points')} · {!blind&&game[4]?shortName(c.players[player(v,game[4]-1)])+' '+say('won','拿下'):'—'}</em></div><ChevronRight size={17}/></button>);
      }
      continue;
    }
    if(pane==='shots')while(offsets[ix+1]<=i)ix++;
    const j=pane==='shots'?ix:i;
    const {p,hits}=rows[j],g=p.game,v=p.chart.m,prior=rows[j-1]?.p;
    const shot=pane==='shots'?(hits?.[i-offsets[j]]??i-offsets[j]):undefined;
    if(i===offset||((shot===undefined||i===offsets[j])&&prior?.game!==g)){
      items.push(<div className="tour-group" key={'g'+i}>
        {(!query.match&&(i===offset||prior?.chart.m!==v))&&<button onClick={()=>withMatch(v.key)}>{versus(v,c)} · {eventName(v)}</button>}
        <div><b>{say('Set','盘')} {g[0]}</b><b>{say('Game','局')} {gameLabel(v,g)}</b>
          <span>• {g[3]?say('Tiebreak','抢七'):shortName(c.players[p.server])+' '+say('serving','发球')}</span></div>
      </div>);
    }
    const s=shot===undefined?null:strokes(p)[shot];
    items.push(<button key={i} className="tour-result" aria-current={row===j&&(shot===undefined||shot===hit)} onClick={()=>select(j,shot??0)}>
      <span className={p.row[6]?'tour-timed':''} title={p.row[6]?say('Timestamp available','可定位原片'):undefined}>{upper(p.n)}</span>
      <span>{s?'#'+(s.i+1):blind?'·':p.pressure==='unknown'?'—':p.row[2].replace('-','–')}</span>
      <div><b>{s||blind?shortName(c.players[s?.actor??p.server]):wonLabel(c,p)}</b><small>{blind?s?say('Hitting','击球方'):say('Serving','发球方'):s?strokeLabel(c,p,s):finishLabel(c,p)}</small></div>
      <strong>{s||blind?'':p.length}</strong>
    </button>);
  }
  return <aside className="tour-rail">
    <header><button onClick={exit} aria-label={say('Back to match replay','返回比赛回放')}><ChevronLeft/></button>
      <h2>{say('Tour library','巡回赛片库')}</h2>
      <button disabled={pending} aria-label={say('Filtered stats','筛选统计')} onClick={stats}><ChartNoAxesCombined size={20}/></button>
      <button onClick={filters} aria-label={say('Advanced filters','高级筛选')}><Filter size={19}/></button>
      <button className="tour-mobile" onClick={hide} aria-label={say('Close','关闭')}><X size={20}/></button>
    </header>
    <nav>{(['matches','games','points','shots'] as Pane[]).map(mode=><button key={mode} disabled={pending && mode!=='matches'} aria-pressed={pane===mode}
      onClick={()=>{
        if(mode==='matches'&&query.match)withMatch();
        else if(mode==='games'&&query.match&&query.game)change({...query,set:undefined,game:undefined},'games');
        else tab(mode);
      }}>{label(modes,mode)}</button>)}</nav>
    <div className="tour-scope">
      <div className="tour-rival-entry">
      <select aria-label={say('Player or rivalry','球员或交手组合')} value={pair?query.players+'~'+query.opponents:one?query.players:options.length||opp.length?'multi':''}
        onChange={e=>choosePlayers(e.target.value)}>
        <option value="">{say('All players','全部球员')}</option>
        <option value="multi">{options.length&&!pair&&!one?head:say('Select several…','选择多名球员…')}</option>
        <optgroup label={say('Players','球员')}>{c.players.map(p=><option key={p} value={slug(p)}>{p}</option>)}</optgroup>
        <optgroup label={say('Head to head','历史交手')}>{c.rivalries.map(([a,b,,,n])=>{
          const id=slug(c.players[a])+'~'+slug(c.players[b]);
          return <option key={id} value={pair&&options[0]===b&&opp[0]===a?query.players+'~'+query.opponents:id}>
            {shortName(c.players[a])} × {shortName(c.players[b])} · {n||say("Results only","仅战绩")}</option>;
        })}</optgroup>
      </select>
      <button onClick={rivalries} aria-haspopup="dialog" aria-label={say('Head to head','交手索引')} title={say('Head to head','交手索引')}>
        <Grid3X3 size={16}/>{say('H2H','交手')}
      </button>
      </div>
      {pane==='matches'?<div className="tour-find-row">
        <label className="tour-find"><Search size={16}/><input value={input} type="search" aria-label={say('Player, tournament or year','球员、赛事或年份')} placeholder={say('Player, event, year','球员、赛事、年份')}
        onChange={e=>{setInput(e.target.value);setPage(0);}}/></label>
        <select aria-label={say('Coverage','记录范围')} value={query.coverage??''} data-active={!!query.coverage}
          title={query.coverage?label(coverageNames,query.coverage):say('Coverage','记录范围')}
          onChange={e=>change({...query,coverage:e.target.value||undefined,match:undefined,set:undefined,game:undefined},'matches')}>
          <option value="">{say('Coverage','记录范围')}</option>
          {Object.keys(coverageNames).map(key=><option key={key} value={key}>{label(coverageNames,key)}</option>)}
        </select>
      </div>:
        <select aria-label={say('Select match','选择比赛')} value={query.match??''} onChange={e=>withMatch(e.target.value||undefined)}>
          <option value="">{say('All matching events','全部符合条件的比赛')}</option>
          {matchOptions}
        </select>}
      {query.clips && <button className="tour-series" onClick={()=>change({...query,clips:undefined},pane)}
        aria-label={say('Remove shot list filter','移除击球清单筛选')}>
        <span>{say('Within shot list','仅限击球清单')}</span><X size={15}/></button>}
      {query.after && <button className="tour-series" onClick={()=>change({...query,after:undefined,afterPlayer:undefined,response:undefined},pane)}
        aria-label={say('Remove previous point filter','移除相邻分筛选')}>
        <span>{say('After','上一分')} · {label(afterPoints,query.after)}</span><X size={15}/></button>}
      {query.zone?.split('~').map((key,i)=><button key={i} className="tour-series" title={zoneLabel(c,key)}
        aria-label={say('Remove area','移除区域')+' · '+zoneLabel(c,key)} onClick={()=>change({...query,zone:removeZone(query.zone!,key)},pane)}>
        <span>{zoneLabel(c,key)}</span><X size={15}/></button>)}
      {query.route && <button className="tour-series" onClick={()=>change({...query,route:undefined},pane)}
        aria-label={say('Remove direction','移除线路筛选')} title={routeLabel(c,query.route)}>
        <span>{routeLabel(c,query.route)}</span><X size={15}/></button>}
      {query.sequence && <button className="tour-series" onClick={()=>change({...query,sequence:undefined},pane)}
        aria-label={say('Remove sequence','移除组合筛选')} title={seriesLabel(c,query.sequence)}>
        <span>{seriesLabel(c,query.sequence)}</span><X size={15}/></button>}
      {record && <button className="tour-h2h" disabled={!record.meetings.length} onClick={history}
        aria-label={say('All meetings','全部交手')} title={say('All meetings in the results archive','赛果库内全部已开赛交手，含退赛')}>
        <b>{shortName(c.players[record.a])}</b><span>{record.wins} – {record.losses}</span>
        <b>{shortName(c.players[record.b])}</b><ChevronRight size={15}/></button>}
    </div>
    <div className="tour-count"><b>{quantity(total,pane)}</b>
      {activeCount>0&&<button onClick={()=>change({},'matches')} aria-label={say('Reset','重置')}><X size={15}/></button>}
      <button onClick={filters}><SlidersHorizontal size={16}/>{say('Filters','筛选')}{activeCount?' · '+activeCount:''}</button></div>
    <div ref={list} className="tour-items">{items}
      {!total && record?.playable===0?<div className="tour-empty">
        {say('Results only. No shot chart for this pairing.','仅有赛果，暂无此组合的逐拍记录。')}
        <button onClick={history}>{say('See results','查看战绩')}</button>
      </div>:!total&&<div className="tour-empty">{say('No results','无结果')}<button onClick={()=>{setInput('');change({},'matches');}}>{say('Reset filters','重置筛选')}</button></div>}
    </div>
    {last>0&&<div className="tour-pages"><button disabled={!page} onClick={()=>setPage(page-1)} aria-label={say('Previous page','上一页')}><ChevronLeft size={18}/></button>
      <span>{fmt(offset+1)}–{fmt(Math.min(total,offset+pageSize))} / {fmt(total)}</span>
      <button disabled={page>=last} onClick={()=>setPage(page+1)} aria-label={say('Following page','下一页')}><ChevronRight size={18}/></button></div>}
    <footer className="tour-rail-end">
      <button onClick={clips} aria-haspopup="dialog"><Bookmark size={16}/>{say('Saved','收藏')} {count}</button>
      <button className="tour-attribution" onClick={source}><span>{say('Sources & methods','来源与方法')}</span><ArrowRight size={16}/></button>
    </footer>
  </aside>;
}
