import * as T from 'three';
import { airHall } from '../../domain/airHall';
import { COURT } from '../../domain/court';
import { installMembrane } from './airHallFabric';
import { courtsideKit, exits, lightFittings } from './airHallFixtures';
import { COURT_PAINT_GLSL } from './courtPaint';
import { NET_COVERAGE_GLSL } from './filteredNet';
import { FixtureBatch, type Point } from './fixtureBatch';
import type { FixtureUniforms } from './venueLuminaires';

const { bay, halfDepth } = airHall;

function sideCourts(root: T.Group, group: T.Group, lamps: FixtureUniforms) {
  // These lanes are scenery only. Keep the centre surface and its anchors
  // as the sole target for appearance, shot planning and net collisions.
  const floors = new T.PlaneGeometry(bay,halfDepth*2).rotateX(-Math.PI/2);
  const paint = new T.ShaderMaterial({
    uniforms: { fixtureLevel: lamps.fixtureLevel, fixtureTint: lamps.fixtureTint },
    vertexShader: `varying vec2 p;
      void main() {
        p = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 p;
      uniform vec3 fixtureTint;
      uniform float fixtureLevel;
      ${COURT_PAINT_GLSL}
      void main() {
        vec2 q = abs(p);
        float inside = step(q.x,${COURT.doublesWidth/2})*step(q.y,${COURT.halfLength});
        float shadow = .53*smoothstep(15.,19.2,q.y) + .23*smoothstep(7.4,9.,q.x)
          + .15*exp(-q.y*7.);
        vec3 floorColor = mix(vec3(.045,.118,.221),vec3(.038,.069,.123),inside);
        vec3 color = mix(floorColor,vec3(.69,.74,.74),courtMarking(p));
        color *= mix(vec3(1.),fixtureTint,.18) * fixtureLevel * (1.-shadow);
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
  for (const sign of [-1,1]) {
    const side = new T.Group();
    side.name = 'Adjacent practice court';
    side.position.x = sign*bay;
    const floor = new T.Mesh(floors,paint);
    floor.position.y = -.012; // underlap the centre apron
    side.add(floor);
    for (const node of root.children) {
      if (node.userData.role === 'filtered-net' || node.name === 'Net cable, headband and centre strap') {
        side.add(node.clone());
      }
    }
    group.add(side);
  }
}

function dividers(group: T.Group, batch: FixtureBatch, performance: boolean) {
  const segments = performance ? 24 : 48;
  const xyz: number[] = [], uv: number[] = [], indices: number[] = [];
  for (const s of [-1,1]) {
    const x = s*bay/2;
    let prev: Point | undefined;
    for (let i = 0; i <= segments; i++) {
      const k = i/segments, z = (k-.5)*halfDepth*2;
      const y = 5.2-.64*Math.sin(k*Math.PI);
      const top: Point = [x,y,z];
      if (prev) batch.rod(prev,top,.008,0x52585a);
      prev = top;
      const index = xyz.length/3;
      xyz.push(x,.048,z,...top);
      uv.push(z/.051,0,z/.051,y/.051);
      if (i < segments) indices.push(index,index+1,index+2,index+1,index+3,index+2);
    }
    batch.rod([x,.058,-halfDepth],[x,.058,halfDepth],.024,0x161f22);
    for (const sign of [-1,1]) {
      // Drawn-back fabric stacks swell at the weighted bottom hem.
      const folds = performance ? 18 : 36;
      const edge = (i: number, j: number): Point => {
        const k = i/folds;
        return [x+.108*Math.sin(k*55+j*.54)+.052*Math.cos(k*29),j ? 5.11-.08*k : .047+.023*Math.sin(k*41),
          sign*(19.1-k*(j ? 1.85 : 2.62))];
      };
      for (let i = 0; i<folds; i++) {
        batch.panel(edge(i,0),edge(i+1,0),edge(i+1,1),edge(i,1),0x737c83,.39,.73);
        if (!(i%3)) batch.rod(edge(i,1),[x,5.19,edge(i,1)[2]],.021,0xc2c1b4);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const mat = new T.ShaderMaterial({
    vertexShader: `varying vec2 cell;
      void main() {
        cell=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 cell;
      ${NET_COVERAGE_GLSL}
      void main() {
        float coverage=weaveCoverage(cell,fwidth(cell),.021,110.);
        gl_FragColor=vec4(.006,.011,.013,.72*coverage);
        #include <colorspace_fragment>
      }`,
    side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,
  });
  mat.forceSinglePass=true;
  const divider = new T.Mesh(geo,mat);
  divider.name='Tensioned divider nets';
  group.add(divider);
}

export function installAirHall(root: T.Group, performance: boolean, lamps: FixtureUniforms) {
  const group = new T.Group(), shell = new T.Group();
  group.name = 'Practice Hall 2';
  shell.name = 'Air-supported vault';
  shell.userData.arenaPart = 'roof';
  group.add(shell);
  sideCourts(root,group,lamps);
  installMembrane(shell,performance,lamps);
  const high = new FixtureBatch(), low = new FixtureBatch();
  lightFittings(high,performance);
  exits(high,performance);
  dividers(shell,high,performance);
  high.addTo(shell,'Indirect lighting, airlocks and curtains');
  courtsideKit(low,performance);
  low.addTo(group,'Umpire chairs, benches and kit');
  root.add(group);
}
