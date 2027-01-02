import { useMemo, useState } from 'react';
import { Clapperboard, Play, X } from 'lucide-react';
import type { Catalog } from './catalog';
import { gameInferred, gameNumber, shortName, type Point, versus } from './chart';
import { available, gameMap, gameQuery, type Pool } from './gameMap';
import { resultLabel, eventName, quantity, say } from './labels';
import type { Filter, Found } from './search';

const setName=(n:number)=>say('Set '+n,'第 '+n+' 盘');
const gameName=(n:number)=>say('Game '+n,'第 '+n+' 局');

export function GameNavigator({c,p,rows,q,blind,watch,close}:{
  c:Catalog;p:Point;rows:Found[];q:Filter;blind:boolean;
  watch:(query:Filter,at?:Point)=>void;close:()=>void;
}) {
  const {chart}=p, {m}=chart;
  const {sets,chosen}=useMemo(()=>gameMap(chart,rows),[chart,rows]);
  const [id,focus]=useState([p.game[0],gameNumber(p.game)]);
  const current=sets[id[0]-1].slots[id[1]-1];
  const [mode,pick]=useState<Pool>('all');
  const name=(n:number)=>shortName(c.players[n]);
  const count=(v:typeof current|typeof sets[number])=>available(v,mode);
  const total=sets.reduce((n,s)=>n+count(s),0);
  const go=(set?:number,game?:number,point?:Point)=>watch(gameQuery(chart,q,mode,set,game),point);
  const inferred=say('Game inferred','局次为推断');
  const first=current.points[0], serving=current.game?.[3]?say('Tiebreak','抢七'):first?name(first.server)+say(' serving',' 发球'):'';
  const awarded=(slot:typeof current)=>slot.points.length>0 && slot.points.every(t=>m.awards?.[t.n]==='game');
  const awardLabel=say('Game awarded','判罚整局');
  const title=say('Match map','盘局导航');
  return <div className="tour-panel">
    <header><h2>{title}</h2><button onClick={close} aria-label={say('Close','关闭')}><X/></button></header>
    <section className="tour-map">
      <b>{versus(m,c)}</b>
      <p>{eventName(m)}</p>
      <div className="tour-choice-tabs">
        {(['all','filtered','film'] as const).map(k=><button key={k} aria-pressed={k===mode}
          disabled={k==='film'&&!m.cues} onClick={()=>pick(k)}>
          {k==='filtered'?say('Current filter','当前筛选'):k==='film'?say('With footage','有原片定位'):say('All playable','所有可回放分')}
        </button>)}
      </div>
      <div className="tour-map-summary">
        <span>{quantity(total,'points')} · {sets.reduce((sum,s)=>sum+s.slots.filter(a=>count(a)>0).length,0)} {say('games','局')}</span>
        <button disabled={!total} onClick={()=>go()}><Play size={14}/>{say('Queue all','全部连播')}</button>
      </div>
      <div className="tour-map-legend">
        <span>{say('Game / points','局序 / 分数')}</span>
        <span><i/>{say('Has footage','含原片定位')}</span>
        <span>— {say('Unavailable','无可用分')}</span>
      </div>
      {sets.map(set=>!!set.slots.length && (!set.ready ?
        <div key={set.set} className="tour-map-gap"><b>{setName(set.set)}</b>
          <span>{quantity(set.slots.length,'games')} · {say('No playable points','暂无可回放分')}</span></div>:
        <div className="tour-map-set" key={set.set}>
        <button className="tour-map-set-name" disabled={!count(set)} onClick={()=>go(set.set)}
          aria-label={say('Queue ','连播')+setName(set.set)+' · '+quantity(count(set),'points')}>
          <b>{setName(set.set)}</b><span>{quantity(count(set),'points')}</span>{!!count(set)&&<Play size={13}/>}
        </button>
        <div className="tour-map-grid">
          {set.slots.map(s=>{
            const n=count(s), movie=mode==='filtered'?s.points.some(t=>chosen.has(t.n)&&t.row[6]):!!s.filmed;
            return <button key={s.index} disabled={!n && !awarded(s)} aria-pressed={s===current}
              aria-current={p.game===s.game?'location':undefined}
              aria-label={[setName(s.set),gameName(s.index),gameInferred(m,s.game)?inferred:'',awarded(s)?awardLabel:quantity(n,'points'),movie?say('With footage','含原片定位'):''].filter(Boolean).join(' · ')}
              onClick={()=>focus([s.set,s.index])}>
              <strong>{gameInferred(m,s.game)&&'≈'}{s.index}</strong><small>{awarded(s)?say('Award','判罚'):n||'—'}</small>{movie&&<i/>}
            </button>;
          })}
        </div>
      </div>))}
      <div className="tour-map-summary">
        <span>{setName(current.set)} · {gameName(current.index)}{gameInferred(m,current.game)&&' · '+inferred}<br/><b>{awarded(current)?awardLabel:serving}</b></span>
        <button className="tour-primary" disabled={!count(current)} onClick={()=>go(current.set,current.index)}>
          <Play size={15}/>{quantity(count(current),'points')}
        </button>
      </div>
      <div className="tour-map-list">
        {current.points.map(point=>{
          const enabled=point.length>0 && (mode==='all'||(mode==='film'?!!point.row[6]:chosen.has(point.n)));
          return <button key={point.n} disabled={!enabled} aria-current={point.n===p.n?'true':undefined}
            onClick={()=>go(current.set,current.index,point)}>
            <small>{m.sparse?say('Sel. ','选 '):'#'}{point.n}</small>
            <b>{point.pressure==='unknown'?'—':point.row[2].replace('-','–')}</b>
            <span>{point.winner===null ? say('Order unknown','顺序未知') : m.awards?.[point.n] ? (awarded(current)?awardLabel:say('Penalty point','罚分'))+(blind?'':' · '+name(point.winner)) : !point.length?say('Score only','仅比分'):blind?name(point.server)+say(' serves',' 发球'):resultLabel(c,point)}</span>
            {point.row[6]&&<Clapperboard size={16} aria-label={say('Timestamp','原片定位')}/>}
          </button>;
        })}
      </div>
      <p>{m.sparse&&say('Numbers follow the selection. ','按选分编号。')}
        {say('The server’s point score comes first.','分数均为发球方在前。')}</p>
    </section>
  </div>;
}
