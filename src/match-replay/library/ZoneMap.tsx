import { useEffect, useRef, useState } from 'react';
import { phases, type Board, type RoutePhase } from './routes';
import { depthOrder, events, lanes, sources, zoneKey, type Layer, type Plot, type ZoneEvent } from './zones';
import { fmt, label, orientations, quantity, routePhases, say, zoneDepths, zoneEvents, zoneLayers } from './labels';

function Scatter({plot}:{plot:Plot}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=ref.current?.getContext('2d');
    if(!ctx)return;
    const out=plot.event==='bounce';
    // Off-court observations up to ±13 by ±22 m are legal in the
    // tracking feed. Expand the whole plot rather than clipping a miss.
    let extent=1;
    for(let j=0;j<plot.marks.length;j+=2) {
      extent=Math.max(extent,Math.abs(plot.marks[j])/7,Math.abs(plot.marks[j+1])/18);
    }
    const m=20/extent;
    const x=(u:number)=>150-m*u, z=(v:number)=>(out?380:20)-m*v;
    ctx.fillStyle='#102431';
    ctx.fillRect(0,0,300,400);
    ctx.strokeStyle='#93acba';
    ctx.lineWidth=1.8;
    ctx.setLineDash([]);
    const line=(a:number,b:number,c:number,d:number)=>{
      ctx.beginPath();
      ctx.moveTo(x(a),z(b));
      ctx.lineTo(x(c),z(d));
      ctx.stroke();
    };
    const end=out?11.885:-11.885,service=out?6.4:-6.4;
    ctx.fillStyle='#163547';
    ctx.fillRect(x(4.115),out?z(end):z(0),8.23*m,11.885*m);
    for(const u of [-5.485,-4.115,4.115,5.485])line(u,0,u,end);
    line(-5.485,end,5.485,end);
    line(-4.115,service,4.115,service);
    line(0,0,0,service);
    ctx.lineWidth=4;
    line(-6.1,0,6.1,0);
    ctx.lineWidth=1;
    ctx.setLineDash([4,5]);
    ctx.strokeStyle='#587e92';
    for(const u of [-1.37,1.37])line(u,0,u,(out?18:-18)*extent);
    const cut=plot.event==='incoming'||out?9.1:13.885;
    line(-7,out?cut:-cut,7,out?cut:-cut);
    const n=plot.marks.length/2;
    ctx.fillStyle='rgba(213,243,104,'+Math.max(.12,Math.min(.92,6/Math.sqrt(n)))+')';
    for(let j=0;j<plot.marks.length;j+=2) {
      ctx.beginPath();
      ctx.arc(x(plot.marks[j]),z(plot.marks[j+1]),n>1000?2.6:3.6,0,Math.PI*2);
      ctx.fill();
    }
  },[plot]);
  return <canvas aria-hidden="true" ref={ref} width={300} height={400}/>;
}

export function ZoneMap({name,plots,boards,watch,zones}:{
  name:string; plots:Map<string,Plot>; boards:Record<RoutePhase, Board>;
  watch:(key:string)=>void; zones?:string;
}) {
  const [phase,setPhase]=useState<RoutePhase>('rally');
  const [layer,setLayer]=useState<Layer>('track');
  const [event,setEvent]=useState<ZoneEvent>();
  const all=[...plots.values()];
  if(!all.length)return null;
  const lock=zones?.split('~').map(key=>key.split('.')[3])??[];
  const part=all.some(p=>p.phase===phase)?phase:all[0].phase;
  const here=all.filter(p=>p.phase===part);
  const source=here.some(p=>p.source===layer)?layer:sources.find(s=>here.some(p=>p.source===s))!;
  const available=here.filter(p=>p.source===source);
  const choose=available.filter(p=>!lock.includes(p.event));
  const plot=choose.find(p=>p.event===event)??choose.sort((a,b)=>b.marks.length-a.marks.length)[0]??available[0];
  const caption=[name,label(routePhases,part),label(zoneLayers,source),label(zoneEvents,plot.event)].join(' · ');
  const n=plot.marks.length/2;
  const peak=Math.max(...[...plot.cells.values()].map(v=>v.count));
  const locked=lock.includes(plot.event);
  return <div className="tour-zone">
    <div className="tour-route-heading">
      <b>{say('Court zones','球场分区')}</b>
      <span>{say('Located','已定位')} {fmt(n)} / {fmt(boards[part].eligible)}</span>
    </div>
    <div className="tour-route-tabs" role="group" aria-label={name+' · '+say('Court zones','球场分区')}>
      {phases.map(p=><button key={p} disabled={!all.some(v=>v.phase===p)} aria-pressed={p===part}
        onClick={()=>setPhase(p)}>{label(routePhases,p)}</button>)}
    </div>
    <div className="tour-zone-options">
      <select value={source} aria-label={say('Coordinate source','坐标来源')} onChange={e=>setLayer(e.target.value as Layer)}>
        {sources.filter(s=>here.some(v=>v.source===s)).map(s=><option key={s} value={s}>{label(zoneLayers,s)}</option>)}
      </select>
      <select value={plot.event} aria-label={say('Location','定位项目')} onChange={e=>setEvent(e.target.value as ZoneEvent)}>
        {events.filter(s=>available.some(v=>v.event===s) && (!choose.length || !lock.includes(s)))
          .map(s=><option key={s} value={s}>{label(zoneEvents,s)}</option>)}
      </select>
    </div>
    <div className="tour-zone-layout">
      <Scatter plot={plot}/>
      <table aria-label={caption}>
        <thead><tr><th scope="col">{say('Zone','区域')}</th>{lanes.map(l=><th key={l} scope="col">{label(orientations,l)}</th>)}</tr></thead>
        <tbody>{depthOrder(plot.event).map(d=><tr key={d}>
          <th scope="row">{label(zoneDepths,d)}</th>
          {lanes.map(l=>{
            const v=plot.cells.get(l+'.'+d);
            if(!v)return <td key={l}>—</td>;
            const title=[caption,label(orientations,l),label(zoneDepths,d),quantity(v.count,'shots'),
              say('Won','得分')+' '+v.wins+'/'+v.points,quantity(v.matches.size,'matches')].join(' · ');
            return <td key={l}><button disabled={locked} aria-label={title} title={title} onClick={()=>watch(zoneKey(name,v))}
              style={{backgroundColor:'rgba(22,147,142,'+(0.08+Math.sqrt(v.count/peak)*.69)+')'}}>
              <strong>{fmt(v.count)}</strong><small>{Math.round(v.wins*100/v.points)}%</small>
              <small>{fmt(v.wins)}/{fmt(v.points)}</small>
            </button></td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
    <small>{say('Hitter facing up · shots · point win % · won/played','击球人朝上 · 拍数 · 胜率 · 得分/总分')}</small>
  </div>;
}
