import { COURT } from '../../domain/court';
import { cameraRotationRadians } from '../../domain/camera';
import type { Vec3 } from '../../domain/vector';
import type { ReplayFrame } from '../timeline';

// TennisScene faces +Z on the near end. Transform to lens space before
// projecting. Near-side tramlines and the flight can cross behind the eye.
export function lensFor(camera: ReplayFrame['camera'], width: number, height: number) {
  const { pitch,yaw }=cameraRotationRadians(camera);
  const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(pitch),v=Math.sin(pitch);
  const scale=width*.5/Math.tan(camera.fov*Math.PI/360);
  function transform(p:Vec3) {
    const x=p.x-camera.lateral, y=p.y-camera.eyeHeight, z=p.z+COURT.halfLength+camera.behindBaseline;
    const back=s*x+c*z;
    return {x:c*x-s*z,y:u*y+v*back,z:v*y-u*back};
  }
  const screen=(p:Vec3)=>({x:width*.5+p.x*scale/p.z, y:height*.5-p.y*scale/p.z, metre:scale/p.z});
  const near=.065;
  const point=(v:Vec3)=>{
    const p=transform(v);
    return p.z<near?null:screen(p);
  };
  function clip(path:Vec3[],closed=true) {
    const visible:Vec3[]=[];
    let a=closed?transform(path[path.length-1]):null;
    for(const v of path) {
      const b=transform(v);
      if(a && (a.z>=near)!==(b.z>=near)) {
        const t=(near-a.z)/(b.z-a.z);
        visible.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:near});
      }
      if(b.z>=near)visible.push(b);
      a=b;
    }
    return visible.map(screen);
  }
  return {point,clip,horizon:height*.5+scale*Math.tan(pitch)};
}
