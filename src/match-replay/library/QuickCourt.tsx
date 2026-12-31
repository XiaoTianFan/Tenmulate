import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { EnvironmentConfiguration } from '../../domain/environment';
import { courtId } from '../../domain/venueSelection';
import type { Orbit } from '../orbit';
import type { ReplayFrame } from '../timeline';
import type { model } from './flight';
import { say } from './labels';
import { drawCourt } from './paintCourt';

/** A second projection of the selected flight. No model download, new
 * physics, stadium textures or GPU context. Observe the playback and
 * gesture refs directly so a drag still works while the clock is paused. */
export function QuickCourt({ timeline,environment,guide,clock,orbit,listener,onError }: {
  timeline:ReturnType<typeof model>; environment:EnvironmentConfiguration; guide:boolean;
  clock:RefObject<number>; orbit?:RefObject<Orbit>; listener:RefObject<ReplayFrame['camera']|null>;
  onError:()=>void;
}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    const el=canvas.current!, ctx=el.getContext('2d',{alpha:false});
    if(!ctx){onError();return;}
    const context=ctx;
    let width=0,height=0,previous=NaN,last:Orbit|undefined,id=0;
    function size(){
      width=el.clientWidth;height=el.clientHeight;
      if(!width||!height)return;
      const scale=Math.min(2,window.devicePixelRatio||1);
      el.width=Math.round(scale*width);el.height=Math.round(scale*height);
      context.setTransform(el.width/width,0,0,el.height/height,0,0);
      previous=NaN;
    }
    function paint() {
      const t=clock.current, pos=orbit?.current;
      if(width&&height&&(t!==previous||pos!==last)){
        previous=t;last=pos;
        const frame=timeline.frameAt(t,width/height,guide,pos,courtId(environment));
        listener.current=frame.camera;
        drawCourt(context,frame,environment,width,height);
        el.dataset.ballPhase=frame.ball?'replay':'none';
      }
      id=requestAnimationFrame(paint);
    }
    size();paint();
    const observer=new ResizeObserver(size);
    observer.observe(el);
    return ()=>{cancelAnimationFrame(id);observer.disconnect();};
  },[timeline,environment,guide,clock,orbit,listener,onError]);
  return <canvas className="tour-quick" ref={canvas} aria-label={say('Court perspective','球场透视图')}/>;
}
