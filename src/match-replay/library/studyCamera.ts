import type { Position, ViewShot } from '../../../collaboration/match/view.mjs';
import type { Vec3 } from '../../domain/vector';
import { type EyeSettings, defaultMovement } from '../camera';
import { eyePath, planGaze } from '../gaze';
import { headMotion } from '../movement';
import type { Point } from './chart';
import type { Sequence } from './flight';
import { annotation, fromFilm } from './measure';

const clamp = (n:number, low:number, high:number) => Math.max(low, Math.min(n, high));
const smooth = (v:number) => v*v*(3-2*v);
const ground = (x:number,z:number): Position => [clamp(x,-9,9),0,z];
const between = (a:Position,b:Position,t:number): Position =>
  ground(a[0]+(b[0]-a[0])*t,a[2]+(b[2]-a[2])*t);

// Estimates for the camera only. In particular, a return contact is not
// evidence of the receiver's position at the instant of the serve.
function supports(p:Point, near:number, segments:Sequence['segments'], own:boolean) {
  const mirror = p.server===near ? 1 : -1;
  const side = own ? -1 : 1;
  const plants = segments.map(({stroke,hit},i):Position|null => {
    const manual=annotation(p,i);
    if ((stroke.actor===near)!==own) {
      const loc=manual?.receiver;
      if (loc && mirror*loc.z*side>0) return ground(mirror*loc.x,side*clamp(Math.abs(loc.z),.65,18));
      if (!i) return ground(side*(p.side==='ad'?-2.41:2.41),side*13.45);
      return null;
    }
    const stance=manual?.stance ?? fromFilm(p,i)?.stance;
    const lateral=stance ? clamp(stance.x*mirror,hit.x-1.45,hit.x+1.45) : hit.x*.81;
    const back=hit.z*side+.8;
    const depth=stance?.z==null ? back : clamp(stance.z*mirror*side,back-.23,back+1.15);
    return ground(lateral, side*clamp(depth,.75,18));
  });
  return plants.map((known,i) => {
    if(known) return known;
    // At the other player's impact, favour a modest recovery towards
    // centre over committing fully to the future direction of their shot.
    const prev=plants[i-1]!;
    const next=plants[i+1];
    const recover=ground(prev[0]*.57,prev[2]);
    if (!next) return recover;
    const gap=segments[i].start-segments[i-1].start;
    const time=gap/(segments[i+1].start-segments[i-1].start);
    const weight=clamp(1.25-gap,.17,.78);
    return between(recover,between(prev,next,time),weight);
  });
}

/** Only ball and court are drawn. Use the same camera solver as local
 * reconstruction. A hidden response must not affect gaze, zoom or strides,
 * including during the look-ahead window just before the shot. */
export function studyCamera(p:Point, near:number, seq:Sequence, settings:EyeSettings,
  locate:(seconds:number)=>number, hiddenFrom?:number) {
  const segments=hiddenFrom==null ? seq.segments : seq.segments.slice(0,hiddenFrom+1);
  const viewer=supports(p,near,segments,true), opponent=supports(p,near,segments,false);
  const hits:ViewShot[]=segments.map((s,i)=>{
    const {x,y,z}=s.hit, tMs=s.start*1000;
    const blind=i===hiddenFrom;
    const end=blind ? s.hit : s.evaluate(s.duration);
    return {actor:String(s.stroke.actor), shotId:String(i),tMs,viewer:viewer[i],opponent:opponent[i],
      basis:'estimated', samples:blind ? [[tMs,x,y,z]] :
        [[tMs,x,y,z],[tMs+s.duration*1000,end.x,end.y,end.z]],
      bounce:blind || s.bounce===null ? null :
        {tMs:tMs+s.bounce*1000,floor:[s.dest.x,0,s.dest.z]}};
  });
  const connected=(i:number)=>i>0&&i<hits.length;
  const steered=eyePath(hits,connected,hiddenFrom==null && !!segments.at(-1)?.stroke.net &&
    segments.at(-1)?.stroke.actor===near);
  const motion=headMotion(hits,String(near),undefined,connected,settings.splitStep??defaultMovement.splitStep,
    settings.footwork??defaultMovement.footwork);
  const support=(ms:number,i:number,list:Position[]):Vec3=>{
    const a=list[i],b=list[i+1];
    const d=b ? (ms-hits[i].tMs)/(hits[i+1].tMs-hits[i].tMs) : 0;
    const [x,,z]=b ? between(a,b,smooth(clamp(d,0,1))) : a;
    return {x,y:0,z};
  };
  const feetAt=(ms:number,i:number)=>steered(ms,i,support(ms,i,viewer));
  const end=hiddenFrom==null ? seq.duration*1000 : hits[hiddenFrom].tMs;
  const gaze=planGaze(0,end,ms=>{
    const i=Math.min(locate(ms/1000),hits.length-1);
    const current=hits[i], next=hits[i+1], s=segments[i];
    const incoming=s.stroke.actor!==near ? current : undefined;
    const contact=incoming ? next : current;
    return {feet:feetAt(ms,i),opponent:support(ms,i,opponent),
      ball:i===hiddenFrom ? s.hit : s.evaluate(ms/1000-s.start),incoming,contact,next,
      outgoing:contact};
  },settings);
  return (time:number,aspect:number,i:number)=>{
    const ms=clamp(time,0,end);
    i=Math.min(i,hits.length-1);
    const camera=gaze(ms,aspect,feetAt(ms,i)), shift=motion(ms,i);
    return {...camera,eyeHeight:camera.eyeHeight+shift.y,lateral:camera.lateral+shift.x,
      behindBaseline:camera.behindBaseline-shift.z,pitch:camera.pitch+shift.pitch,yaw:camera.yaw+shift.yaw};
  };
}
