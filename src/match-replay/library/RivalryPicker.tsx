import { ArrowLeftRight, ChevronRight, X } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import type { Catalog } from './catalog';
import { shortName } from './chart';
import { fmt, quantity, say } from './labels';
import { rivalryIndex, type Measure, type Rivalry } from './rivalries';

const metrics:Measure[]=['matches','points','footage'];
const metricName=(m:Measure)=>m==='matches'?say('Matches','可回放场次'):m==='points'?say('Points','可回放分'):say('With footage','有原片的分');
const initials=(player:string)=>shortName(player).split(' ').at(-1)!.slice(0,3).toUpperCase();

export function RivalryPicker({c, first, second, close, watch, blind}:{
  c:Catalog; first:number; second:number; close:()=>void; blind:boolean;
  watch:(pair:Rivalry,mode:Measure)=>void;
}) {
  const grid=useMemo(()=>rivalryIndex(c),[c]);
  const [player,setPlayer]=useState(first);
  const [opponent,setOpponent]=useState(second);
  const [mode,measure]=useState<Measure>('matches');
  const maximum=Math.max(1,...grid.flatMap(row=>[...row.values()].map(pair=>pair[mode])));
  const opponents=[...grid[player].values()].sort((a,b)=>b[mode]-a[mode] || b.matches-a.matches || a.opponent-b.opponent);
  const pair=grid[player].get(opponent)??opponents[0];
  const setPair=(x:number,y:number)=>{setPlayer(x);setOpponent(y);};
  const name=(entry:Rivalry)=>c.players[entry.player]+' × '+c.players[entry.opponent];
  const info=(entry:Rivalry)=>name(entry)+' · '+metricName(mode)+' '+fmt(entry[mode]);
  const active=(entry:Rivalry)=>entry===pair;
  const tint=(n:number)=>n?'rgba(72,157,219,'+(.1+.61*Math.sqrt(n/maximum))+')':undefined;
  const move=(e:KeyboardEvent<HTMLButtonElement>,i:number,j:number)=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
    const dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
    const next=e.currentTarget.closest('table');
    for(let k=1;k<c.players.length;k++){
      const target=next?.querySelector<HTMLButtonElement>(`[data-cell="${i+dy*k}-${j+dx*k}"]`);
      if(target){target.focus();setPair(i+dy*k,j+dx*k);break;}
    }
  };
  return <div className="tour-panel tour-rivalries">
    <header><h2>{say('Head to head','交手索引')}</h2>
      <button onClick={close} aria-label={say('Close','关闭')}><X/></button>
    </header>
    <div className="tour-rival-controls">
      <select value={player} aria-label={say('Viewpoint player','视角球员')} onChange={e=>setPair(Number(e.target.value),-1)}>
        {c.players.map((p,i)=><option key={p} value={i} disabled={!grid[i].size}>{p}</option>)}
      </select>
      <div>{metrics.map(key=><button key={key} aria-pressed={mode===key} onClick={()=>measure(key)}>{metricName(key)}</button>)}</div>
    </div>
    <section>
      <table aria-label={say('Player by opponent','球员和对手')}>
        <thead><tr><th>{say('POV ↓   Opponent →','视角 ↓   对手 →')}</th>{c.players.map((p,i)=><th scope="col" key={p}
          data-active={i===pair?.opponent}><abbr title={p}>{initials(p)}</abbr></th>)}</tr></thead>
        <tbody>{c.players.map((p,i)=><tr key={p}>
          <th scope="row" data-active={player===i}>{shortName(p)}</th>
          {c.players.map((other,j)=>{
            const entry=grid[i].get(j);
            return <td key={other}>{entry?<button type="button" data-cell={i+'-'+j}
              aria-pressed={active(entry)} aria-label={info(entry)} title={info(entry)}
              onKeyDown={e=>move(e,i,j)} tabIndex={active(entry)?0:-1}
              style={{backgroundColor:active(entry)?undefined:tint(entry[mode])}}
              onClick={()=>setPair(i,j)}>{fmt(entry[mode])}</button>:i===j?'':'·'}</td>;
          })}
        </tr>)}</tbody>
      </table>
      <div className="tour-rival-list" key={player+'-'+mode}>{opponents.map(entry=><button key={entry.opponent}
        aria-label={info(entry)} aria-pressed={active(entry)}
        onClick={()=>setOpponent(entry.opponent)}>
        <span>{c.players[entry.opponent]}</span>
        <b>{fmt(entry[mode])}</b><ChevronRight size={15}/>
      </button>)}</div>
    </section>
    {pair && <footer>
      <div className="tour-rival-brief" aria-live="polite">
        <div><b>{shortName(c.players[player])}</b>
          <strong>{blind?'×':pair.wins+' – '+pair.losses}</strong><b>{shortName(c.players[pair.opponent])}</b>
          <button aria-label={say('Swap players','交换视角')} title={say('Swap players','交换视角')} onClick={()=>setPair(pair.opponent,player)}>
            <ArrowLeftRight size={17}/></button>
        </div>
        <small>{say('Playable','可回放')} {fmt(pair.matches)} / {fmt(pair.wins+pair.losses)}
          {pair.selections>0 && say(' incl. '+pair.selections+' selections','（含 '+pair.selections+' 场选分）')}
          {' · '}{quantity(pair.points,'points')}{' · '}{say('Timestamped','原片定位')} {say(fmt(pair.footage)+' in '+quantity(pair.withFootage,'matches'),fmt(pair.footage)+' 分 / '+fmt(pair.withFootage)+' 场')}</small>
      </div>
      <button className="tour-primary" disabled={!pair[mode]} onClick={()=>watch(pair,mode)}>
        {mode==='matches'?say('Browse matches','浏览比赛'):mode==='points'?say('View all points','查看全部分'):say('View linked points','查看有原片的分')}
        <ChevronRight size={18}/>
      </button>
    </footer>}
  </div>;
}
