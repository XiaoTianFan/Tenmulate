import { frameRate, type Marks } from './catalog';
import type { Point } from './chart';
import { COURT } from '../../domain/court';

export function netProfile(x:number) {
  return COURT.netCenterHeight + (1.07-COURT.netCenterHeight) * Math.min(1, (x / 5.485) ** 2);
}
/** Ball centre above the nominal tape, not the free space below the ball. */
export const clearance = (m: Marks) => m[3]===null || m[4]===null ? undefined : m[4]/20-netProfile(m[3]/10);
export function observed(p:Point,i:number) {
  const m=p.row[10]?.[i];
  if(!m) return null;
  return {
    contact:{x:m[0]/10,z:m[1]/10,height:m[2]/20},
    crossing:m[3]!=null&&m[4]!=null ? {x:m[3]/10,height:m[4]/20,margin:Math.round(clearance(m)!*100)/100} : null,
    landing:m[5]!=null&&m[6]!=null ? {x:m[5]/10,z:m[6]/10} : null,
  };
}
export function fromFilm(p:Point,i:number) {
  const row=p.row[13]?.[i];
  if (!row) return null;
  const [x,z,u,v,support]=row;
  return {
    stance:x!=null ? {x:x/2,z:z!=null?z/2:null} : null,
    bounce:u!=null && v!=null ? {x:u/2,z:v/2,support} : null,
  };
}
export function annotation(p:Point,i:number) {
  const row=p.row[14]?.[i];
  if(!row)return null;
  function xy(x:number|null,z:number|null) {
    return x!=null&&z!=null?{x:x/4,z:z/4}:null;
  }
  return { contact:xy(row[0],row[1]),bounce:xy(row[2],row[3]),stance:xy(row[4],row[5]),
    receiver:xy(row[6],row[7]),toReplyMs:row[8] };
}
export function elapsed(p:Point,i:number) {
  const trace=p.row[9], fps=frameRate(p.chart.m,p.row[6]);
  if(!trace||!fps) return;
  const frame=trace[2][i], bounce=trace[3][i], reply=trace[2][i+1];
  if(frame==null) return;
  const sec=fps[1]/fps[0];
  return { frame, bounce, offset:(frame-trace[2][0])*sec,
    toBounce:bounce!=null?(bounce-frame)*sec:undefined, toReply:reply!=null?(reply-frame)*sec:undefined };
}
export const laneOf = (x:number) => x > 1.37?'1':x < -1.37?'3':'2';
/** A film lane is relative to the player making the decision, including
 * when the observation belongs to the previous (incoming) ball. */
export const filmLane = (halfMetres:number,i:number) => laneOf((i%2?-1:1)*halfMetres/2);
export const stanceBand = (halfMetres:number) => {
  const z=Math.abs(halfMetres)/2;
  return z<=6.4 ? 'front' : z<=11.885 ? 'inside' : z<13.885 ? 'behind' : 'back';
};
/** Always face the current hitter upcourt. */
export const shotLane = (m: Marks,i:number,landing:boolean) => {
  const x=m[landing?5:0];
  return x==null?'':laneOf((i%2?-1:1)*x/10);
};
export const depthOf = (z:number) => Math.abs(z)<=6.4?'short':Math.abs(z)<=9.1?'mid':Math.abs(z)<=11.95?'deep':'long';
