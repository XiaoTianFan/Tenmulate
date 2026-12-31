import { memo } from 'react';
import type { Point } from './chart';
import type { Sequence } from './flight';
import { fromFilm, observed, annotation } from './measure';
import { say } from './labels';

// Coordinates use the same near end as the perspective view. Show only
// played strokes. Filled dots are tracked, rings are chart/model locations.
export const Overhead = memo(function Overhead({seq,p,active,clock,hideGuide}:{seq:Sequence;p:Point;active:number;clock?:number;hideGuide?:boolean}) {
  const s=seq.segments[active];
  const ball=clock==null?null:s.evaluate(Math.max(0,clock-s.start));
  const measured=!!observed(p,active)?.landing;
  const estimated=!!(fromFilm(p,active)?.bounce || annotation(p,active)?.bounce);
  const details=s.bounce==null?say('No bounce','未落地'):measured?say('Tracked','追踪'):estimated?say('Estimated','估算'):say('Modelled','模拟');
  return <figure className="tour-plan">
    <svg viewBox="-7.25 -16.75 14.5 33.5" role="img" aria-label={say('Rally from above','俯视球路')}>
      <g fill="none" strokeWidth=".1" stroke="#c2d5df">
        <rect x="-5.485" y="-11.885" width="10.97" height="23.77" fill="#163548"/>
        <path d="M-4.115 -11.885V11.885 M4.115 -11.885V11.885 M-4.115 -6.4H4.115 M-4.115 6.4H4.115 M0 -6.4V6.4"/>
        <path d="M-6.4 0H6.4" strokeWidth=".21" stroke="white"/>
      </g>
      {!hideGuide && seq.segments.slice(Math.max(0,active-5),active+1).map(({stroke, path, dest, bounce})=>{
        const on=stroke.i===active;
        const track=Array.from({length:17},(_,j)=>{
          const ix=Math.round(j*44/16)*3;
          return -path[ix]+','+-path[ix+2];
        }).join(' ');
        const color=on?'var(--accent)':'#94ccff';
        return <g key={stroke.i} opacity={on?1:Math.max(.21,.74-(active-stroke.i)*.11)}>
          <polyline points={track} fill="none" stroke={color} strokeWidth={on?.23:.14}/>
          {bounce!=null&&<circle cx={-dest.x} cy={-dest.z} r={on?.41:.24} stroke={color} strokeWidth=".2"
            fill={observed(p,stroke.i)?.landing?color:'#0c1e28'}/>}
        </g>;
      })}
      {ball&&<circle cx={-ball.x} cy={-ball.z} r={.35+Math.min(3,ball.y)*.07} fill="var(--accent)" stroke="#0b1d26" strokeWidth=".13"/>}
    </svg>
    {!hideGuide&&<figcaption>{details}</figcaption>}
  </figure>;
});
