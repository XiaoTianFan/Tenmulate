import { COURT } from '../../domain/court';
import type { Vec3 } from '../../domain/vector';
import { venueHardCourtColors } from '../../domain/hardCourtColors';
import type { EnvironmentConfiguration } from '../../domain/environment';
import { courtMaterial } from '../../domain/venueSelection';
import type { ReplayFrame } from '../timeline';
import { lensFor } from './perspective';

const p=(x:number,z:number,y=0):Vec3=>({x,y,z});
const box=(x:number,z:number,u:number,v:number)=>[p(x,z),p(u,z),p(u,v),p(x,v)];
const singles=COURT.singlesWidth/2, doubles=COURT.doublesWidth/2;
const base=COURT.halfLength, service=COURT.serviceLineFromNet, post=doubles+.914;
const playing=box(-doubles,-base,doubles,base);
const stripes=[
  box(-.025,-service,.025,service),
  ...[-1,1].flatMap(i=>[
    box(-doubles,i*base,doubles,i*(base-.09)),
    box(-singles,i*service,singles,i*(service-.05)),
    box(-.025,i*base,.025,i*(base-.19)),
    ...[singles,doubles].map(x=>box(i*x,-base,i*(x-.05),base)),
  ]),
];
const heightAt=(x:number)=>COURT.netCenterHeight+(COURT.netPostHeight-COURT.netCenterHeight)*(x/post)**2;
const net=Array.from({length:33},(_,i)=>post*(i/16-1));
const top=net.map(x=>p(x,0,heightAt(x)));
const tape=[...top,...net.map(x=>p(x,0,heightAt(x)-.06)).reverse()];
const mesh=[...top,p(post,0),p(-post,0)];
const fence=[[-10.6,20.7],[10.6,20.7],[10.6,-20.7],[-10.6,-20.7],[-10.6,20.7]];
const surrounds=fence.slice(1).map(([u,v],i)=>{
  const [x,z]=fence[i];
  return (lo:number,hi:number,from=0,to=1)=>{
    const a=x+(u-x)*from,b=z+(v-z)*from,c=x+(u-x)*to,d=z+(v-z)*to;
    return [p(a,b,lo),p(c,d,lo),p(c,d,hi),p(a,b,hi)];
  };
});
type Fill=string|CanvasGradient;
export function drawCourt(ctx:CanvasRenderingContext2D, frame:ReplayFrame, env:EnvironmentConfiguration,w:number,h:number) {
  const {point,clip,horizon}=lensFor(frame.camera,w,h);
  const surface=courtMaterial(env);
  const colours=surface==='clay'?{court:'#b35838',runoff:'#a74d2c'}:
    surface==='grass'?{court:'#42784c',runoff:'#376646'}:
    env.hardCourtColors??venueHardCourtColors(env.venue,env.hardCourtStyle,env.arenaStyle);
  function polygon(path:Vec3[],fill:Fill) {
    const xy=clip(path);
    if(xy.length<3)return;
    ctx.beginPath();for(const q of xy)ctx.lineTo(q.x,q.y);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  }
  function line(a:Vec3,b:Vec3,color:string,width:number) {
    const xy=clip([a,b],false);
    if(xy.length!==2)return;
    ctx.beginPath();ctx.moveTo(xy[0].x,xy[0].y);ctx.lineTo(xy[1].x,xy[1].y);
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  const sky=ctx.createLinearGradient(0,0,0,Math.max(1,horizon));
  sky.addColorStop(0,'#0b1720');sky.addColorStop(1,'#324754');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  polygon(box(-65,-65,65,65),colours.runoff);
  polygon(playing,colours.court);
  if(surface==='grass') {
    for(let j=0;j<12;j++) polygon(box(-10.6,(j-6)*3.2,10.6,(j-6)*3.2+1.6),'#ceff9010');
  }
  for(const a of stripes)polygon(a,'#eef5ef');
  for(const face of surrounds){
    polygon(face(0,3.8),'#102b35');
    polygon(face(0,.13),'#071b22');
    polygon(face(3.8,5.8),'#1a3241');
    for(let j=0;j<4;j++) polygon(face(3.94+j*.46,4.04+j*.46),'#264553');
    for(let j=0;j<8;j++) {
      polygon(face(.2,3.49,j/8+.002,(j+1)/8-.002),'#173844');
      polygon(face(3.59,3.66,j/8+.002,(j+1)/8-.002),j%4===0?'#bbc976':'#557680');
    }
  }
  const flight=frame.path, b=frame.ball;
  function path(far:boolean) {
    if(!flight)return;
    const side=frame.camera.behindBaseline+base>=0?1:-1;
    let a=p(flight[0],flight[2],flight[1]);
    for(let i=3;i<flight.length;i+=3) {
      const d=p(flight[i],flight[i+2],flight[i+1]);
      if(((a.z+d.z)*side>=0)===far)line(a,d,'#d9fc57',2);
      a=d;
    }
  }
  ctx.lineCap='round';
  if(frame.mark) {
    const {point:v,pulse,opacity}=frame.mark;
    const disk=(r:number)=>Array.from({length:24},(_,j)=>p(v.x+r*Math.cos(j*Math.PI/12),v.z+r*Math.sin(j*Math.PI/12),.01));
    ctx.globalAlpha=opacity;
    polygon(disk(.24+.1*pulse),'#e7ff86');polygon(disk(.15+.1*pulse),'#344532');
    ctx.globalAlpha=1;
  }
  if(b) {
    const shadow=point(p(b.x,b.z));
    if(shadow){
      const r=Math.min(26,Math.max(2,shadow.metre*.084));
      ctx.fillStyle='#06171b78';ctx.beginPath();ctx.ellipse(shadow.x,shadow.y,r,.46*r,0,0,2*Math.PI);ctx.fill();
    }
  }
  path(true);
  polygon(mesh,'#09182080');
  for(const x of net)line(p(x,0),p(x,0,heightAt(x)),'#09131ca6',.8);
  for(let j=1;j<8;j++)line(p(-post,0,.11*j),p(post,0,.11*j),'#101c2370',.8);
  polygon(tape,'#f3f6e9');
  for(const x of [-post,post,0]){
    const w=x ? .052 : .023;
    polygon([p(x-w,0),p(x+w,0),p(x+w,0,heightAt(x)),p(x-w,0,heightAt(x))],x?'#0b1920':'#e5ecde');
  }
  path(false);
  const q=b&&point(b);
  if(!q)return;
  const radius=Math.max(4,Math.min(w*.12,COURT.ballRadius*q.metre));
  const light=ctx.createRadialGradient(q.x-radius*.3,q.y-radius*.45,0,q.x,q.y,radius);
  light.addColorStop(0,'#ffffcf');light.addColorStop(.54,'#e5fc4d');light.addColorStop(1,'#afce1a');
  ctx.fillStyle=light;ctx.beginPath();ctx.arc(q.x,q.y,radius,0,Math.PI*2);ctx.fill();
  ctx.lineWidth=1.3;ctx.strokeStyle='#1a2a18';ctx.stroke();
}
