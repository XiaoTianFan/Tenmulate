import { airHall } from '../../domain/airHall';
import { COURT } from '../../domain/court';
import type { FixtureBatch, Point } from './fixtureBatch';

const { bay, halfDepth, skirt, rise, lightAngles } = airHall;
const ivory = 0xe7e5d8, steel = 0x989e9b, rubber = 0x142128;

// Small uplights point into the white skin. Register their suspension
// points with the diffuse footprints in the membrane shader.
export function lightFittings(batch: FixtureBatch, performance: boolean) {
  function pendant(x: number, y: number, z: number) {
    batch.rod([x,y+.19,z],[x,y+.92,z],.013,steel);
    batch.rod([x,y,z],[x,y+.11,z],.13,0x303239);
    batch.rod([x,y+.11,z],[x,y+.17,z],.223,0x52565a);
    batch.rod([x,y+.17,z],[x,y+.196,z],.217,ivory);
    if (performance) return;
    for (const dx of [-.18,.18]) {
      batch.rod([x+dx,y+.15,z],[x+dx*.19,y+.35,z],.012,steel);
      batch.box([x+dx,y+.09,z],[.086,.09,.24],0x444852);
    }
  }
  for (const sign of [-1,1]) {
    for (let i = -5; i <= 5; i++) if (i % 4) {
      for (const a of lightAngles) {
        pendant(i*bay/4, skirt+rise*Math.sin(a)-.84, sign*(halfDepth*Math.cos(a)-.18));
      }
    }
    for (let i = -2; i <= 2; i++) {
      pendant(sign*(1.5*bay-.94),skirt+2.12,i*5);
      batch.rod([sign*(1.5*bay-.94),skirt+3,i*5],[sign*1.5*bay,skirt+3,i*5],.028,steel);
    }
  }
}

function highChair(batch: FixtureBatch, side: number, performance: boolean) {
  const at = (x: number, y: number, z: number): Point => [side*(8.01+x),y,z];
  for (const s of [-1,1]) {
    for (const a of [-1,1]) {
      batch.rod(at(a*.41,.064,s*1.12),at(a*.32,2.31,s*.29),.048,ivory,'coated');
      batch.rod(at(a*.41,.091,s*1.12),at(a*.41,.034,s*1.12),.065,rubber);
    }
    for (let k = 1; k <= 6; k++) {
      const z = s*(1.14-.118*k);
      batch.box(at(0,k*.31,z),[.784-.021*k,.061,.128],ivory);
    }
    batch.rod(at(-.51,2.36,s*.32),at(.44,2.36,s*.32),.034,ivory);
    batch.rod(at(.42,2.36,s*.32),at(.42,2.04,s*.32),.032,ivory);
    batch.rod(at(-.48,.13,s*1.08),at(-.39,.13,s*1.08),.123,rubber);
    batch.rod(at(-.493,.13,s*1.08),at(-.388,.13,s*1.08),.056,steel);
    batch.panel(at(s*.384,.67,-.83),at(s*.384,.67,.83),
      at(s*.34,1.88,.42),at(s*.34,1.88,-.42),0xe0ded0,.64,1);
    if (!performance) {
      batch.rod(at(s*.37,.68,-.83),at(s*.37,.68,.83),.028,ivory);
      batch.rod(at(s*.3,1.1,-.7),at(s*.3,1.83,.45),.021,steel);
    }
  }
  batch.box(at(0,2.025,0),[.82,.105,.94],ivory);
  batch.box(at(0,2.133,0),[.51,.127,.55],0x234b71);
  batch.box(at(.245,2.33,0),[.082,.464,.54],0x20426d,-.095*side);
  batch.box(at(-.408,2.353,0),[.165,.038,.77],0xd5cfc4);
  batch.box(at(-.404,1.83,0),[.059,.044,.91],steel);
}

/** Soft racket bag with a broad tail, zipper and a narrow handle end.
 * Use the same fixture batch as the seats so extra detail costs no draw. */
function racketBag(batch: FixtureBatch, at: (x: number,y: number,z: number) => Point, low: boolean, fast: boolean) {
  const tone = low ? 0x243247 : 0x653736;
  const p = (x: number,y: number,z: number) => at(x+(low ? -.46 : -.09),y+(low ? .012 : .494),z+(low ? .35 : -.53));
  const ribs = [
    [-.43,.074,.17],[-.39,.14,.292],[-.24,.165,.353],[.035,.163,.325],[.29,.113,.235],[.398,.094,.205],[.43,.066,.137],
  ] as const;
  const sides = fast ? 6 : 12;
  const rim = (i: number, j: number) => {
    const [z,r,h] = ribs[i], a = (j+.5)*Math.PI*2/sides, y = .5+.5*Math.cos(a);
    return p(r*Math.sin(a),h*y,z);
  };
  for (let i = 1; i<ribs.length; i++) {
    for (let j = 0; j<sides; j++) {
      const color = i === 1 || i === ribs.length-1 ? rubber : j === 1 || j === sides-2 ? 0x7a8c9b : tone;
      batch.panel(rim(i-1,j),rim(i,j),rim(i,j+1),rim(i-1,j+1),color,.76,.86);
    }
    if (!fast) batch.rod(rim(i-1,0),rim(i,0),.009,steel,'fabric');
  }
  for (const i of [0,ribs.length-1]) {
    for (let j = 0; j < sides/2-1; j++) {
      batch.panel(rim(i,j),rim(i,j+1),rim(i,sides-j-2),rim(i,sides-j-1),rubber);
    }
  }
  if (fast) return;
  for (const sign of [-1,1]) {
    batch.rod(p(sign*.122,.17,-.219),p(sign*.046,.415,-.127),.016,rubber,'fabric');
    batch.rod(p(sign*.046,.415,-.127),p(sign*.045,.39,.067),.016,rubber,'fabric');
    batch.rod(p(sign*.045,.39,.067),p(sign*.124,.154,.173),.016,rubber,'fabric');
  }
  if (low) {
    batch.rod(p(.027,.177,.284),p(.009,.229,.583),.019,ivory,'fabric');
    batch.rod(p(.009,.229,.58),p(.008,.233,.6),.024,rubber);
  }
}

function teamBench(batch: FixtureBatch, side: number, sign: number, performance: boolean) {
  const at = (x: number, y: number, z: number): Point => [side*(8.35+x),y,sign*(2.79+z)];
  for (const z of [-1.01,0,1.01]) {
    for (const x of [-.19,.19]) {
      batch.box(at(x,.213,z),[.063,.413,.069],steel);
      batch.box(at(x,.02,z),[.072,.04,.08],rubber);
    }
    batch.box(at(0,.414,z),[.5,.043,.07],ivory);
    batch.box(at(.258,.608,z),[.06,.531,.054],steel,-.18*side);
  }
  for (let k = 0; k < 5; k++) batch.box(at(.2-.1*k,.463,0),[.088,.056,2.55],ivory);
  for (let k = 0; k < 3; k++) batch.box(at(.211+.022*k,.593+.118*k,0),[.053,.104,2.55],ivory,-.18*side);
  // Kit and drinks beside a low table. Offset the bags between ends.
  const long = side*sign > 0;
  racketBag(batch,at,long,performance);
  batch.box(at(-.29,.434,1.681),[.56,.045,.613],ivory);
  for (const x of [-.52,-.06]) for (const z of [1.424,1.94]) batch.box(at(x,.206,z),[.038,.412,.038],ivory);
  if (performance) return;
  for (const k of [-1,1]) {
    batch.bottle(at(-.274+.133*k,.457,1.69-.056*k),0x829dab,k<0 ? 0xb94236 : 0x186cab);
  }
  batch.box(at(0,.529,.69),[.381,.068,.406],long ? 0x95a0b1 : 0xdad4c5);
  batch.box(at(-.211,.369,.69),[.056,.369,.406],long ? 0x8d9ca2 : 0xcfc8bd);
}

export function courtsideKit(batch: FixtureBatch, performance: boolean) {
  for (const s of [-1,1]) {
    highChair(batch,s,performance);
    for (const sign of [-1,1]) teamBench(batch,s,sign,performance);
    for (const center of [-bay,0,bay]) {
      const x = center + s*(COURT.doublesWidth/2+.914);
      batch.rod([x,0,0],[x,1.108,0],.047,0x142925);
      batch.rod([x,1.09,0],[x,1.126,0],.056,0x263834);
      batch.box([x,.037,0],[.24,.07,.176],rubber);
      batch.box([x+s*.05,.885,0],[.112,.107,.107],0x313a39);
      batch.rod([x+s*.138,.88,0],[x+s*.138,.758,0],.013,steel);
      batch.rod([x+s*.138,.758,0],[x+s*.228,.758,0],.017,rubber);
    }
  }
}

/** Recessed door skins, rolled seals and push bars in the pressure locks.
 * The wider service lock has individual shutter slats. */
export function exits(batch: FixtureBatch, performance: boolean) {
  function lock(x: number, z: number, nx: number, nz: number, service: boolean) {
    const half = service ? 1.04 : .59;
    const at = (u: number, y: number, d: number): Point => [x+u*nz+nx*d,y,z-u*nx+nz*d];
    const box = (u: number,y: number,d: number,w: number,h: number,b: number,c: number) =>
      batch.box(at(u,y,d),nx ? [b,h,w] : [w,h,b],c);
    box(0,1.15,.114,2*half+.48,2.3,.23,0x142324);
    box(0,1.051,.239,2*half,2.102,.054,0x707c7b);
    for (const side of [-1,1]) {
      box((half+.048)*side,1.14,.25,.083,2.28,.15,steel);
      box(half*side*.5,1.06,.279,half-.055,2.062,.024,0x9ca29d);
      if (!service) box(half*side*.51,.98,.309,half-.116,.051,.051,0x364442);
    }
    if (service) for (let i = 0; i < 14; i++) box(0,.15*i+.041,.3,half*2,.018,.02,0x5e6869);
    box(0,2.177,.248,half*2+.184,.131,.085,steel);
    box(0,2.328,.27,.53,.185,.055,0x165538);
    box(0,2.331,.301,.288,.061,.02,ivory);
    const rim = (a: number, d: number) => at((half+.253)*Math.cos(a),2.28+.718*Math.sin(a),d);
    const segments = performance ? 9 : 18;
    for (let i = 0; i < segments; i++) {
      const a = i*Math.PI/segments, b = (i+1)*Math.PI/segments;
      batch.panel(rim(a,.26),rim(b,.26),at((half+.253)*Math.cos(b),2.25,.254),at((half+.253)*Math.cos(a),2.25,.254),0x112123,.8,.57);
      batch.panel(rim(a,.26),rim(b,.26),rim(b,0),rim(a,0),0x1e3436);
      batch.rod(rim(a,.276),rim(b,.276),.032,0x293839);
    }
  }
  for (const s of [-1,1]) {
    lock(s*20.8,halfDepth*s,0,-s,false);
    lock(s*1.5*bay,-1.87,-s,0,false);
    lock(s*1.5*bay,1.43,-s,0,true);
  }
}
