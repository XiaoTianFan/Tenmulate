import * as T from 'three';
import { airHall } from '../../domain/airHall';
import type { FixtureUniforms } from './venueLuminaires';

const { bay, halfDepth, skirt, rise, lightAngles } = airHall;
const end = 1.5 * bay, pitch = bay / 16;
const pi = Math.PI;

// Local coordinates travel with the roll, including where it turns into
// the gable. No screen-space light sprites or photographic backplates.
const membrane = `
  uniform float fixtureLevel;
  uniform vec3 fixtureTint;
  varying vec3 world, cloth;
  float sq(float x) { return x*x; }
  float spot(float x, float y) {
    float d = sq(x) + .74*sq(y);
    return .28*exp(-d*.30) + .62*exp(-d*1.2) + 1.48*exp(-d*5.4);
  }
  void main() {
    float u = cloth.x, v = cloth.y, roll = fract(u);
    float edge = min(roll, 1.-roll);
    float lip = max(.002, fwidth(u)*.56);
    float line = (1.-smoothstep(.004-lip,.004+lip,edge)) * min(1.,.027/lip);
    float weld = exp(-edge*29.) * .52 + line * .33;
    float puff = sin(3.14159*roll);
    float phase = floor(u)*45.13;
    // Short compression wrinkles gather at the welds. Break up the
    // direction along each cell so the fabric does not look woven.
    float crease = 4.7*v + 6.1*roll + sin(v*2.4 + phase)*1.34
      + sin(roll*7.8 + v*1.35 + phase)*.69 + phase;
    float folds = .42*sin(3.51*crease) + .32*sin(5.12*crease + 1.3) + .26*sin(1.7*crease);
    folds *= 1.-smoothstep(.11,.33,fwidth(v));
    float base = mix(.64,1.,sqrt(max(0.,puff))) - weld*.44 + .032*sin(phase);
    float brightness = clamp(fixtureLevel, .2,1.5);
    vec3 white = mix(vec3(.92,.96,1.),fixtureTint,.21);
    vec3 rgb;
    if (cloth.z < -.5) {
      // A dark coated skirt below the welded white rolls. A little
      // reflected light falls on the lower hem from the playing floor.
      float hem = 1.-smoothstep(.0,.045,abs(v-.11));
      float fall = smoothstep(0.,.24,v)*.5 + .45 + .08*sin(v*.7);
      rgb = vec3(.0017,.025,.023)*fall*(base + folds*.065 + .08*cos(roll*6.28)-hem*.19);
      rgb *= .92 + .09*cos(.68*world.x+world.z*.07);
      rgb *= 1.-.27*smoothstep(5.1,5.45,v);
      rgb *= 1.-.38*smoothstep(23.,26.7,abs(world.x))*smoothstep(14.,19.,abs(world.z));
    } else {
      bool gable = cloth.z > 3.5;
      float a = min(cloth.z,3.141593-cloth.z);
      float x = abs(mod(world.x+${bay/2},${bay})-${bay/2});
      float dx = min(abs(x-${bay/4}), ${bay/2}-x);
      float pools = spot(dx*.93, (a-${lightAngles[0]})*11.5) +
                    spot(dx*.84, (a-${lightAngles[1]})*15.4);
      float foot = (a-${lightAngles[0]})*11.5 + .97;
      float shade = smoothstep(-.21,.14,foot + .12*puff+.042*folds+.045*min(sq(dx),4.));
      float reflection = dot(normalize(cameraPosition-world), normalize(vec3(0.,-sin(cloth.z),-cos(cloth.z))));
      if (gable) {
        float span = abs(world.z);
        pools = spot((mod(span+2.5,5.)-2.5)*.94,v-3.) * (1.-smoothstep(13.,18.,span));
        shade = smoothstep(1.98,2.17,v+.15*puff);
        reflection = .8;
      }
      // These are uplights. The diffuser is just above the fixture,
      // leaving a scalloped strip of cooler, unlit membrane below.
      float sheen = pow(max(0.,1.-abs(reflection)),3.) * (.19+.38*folds);
      float grain = sin(crease*1.42+roll*1.6)*.015 + folds*(.034+.11*sheen);
      float gloss = exp(-sq((roll-.12)*7.)) * (.52 + .48*sin(v*9.1+phase));
      float ribs = max(.18,base + grain + .06*cos(roll*6.28+1.85));
      vec3 ambient = vec3(.174,.19,.209)*ribs * (.96+shade*.18);
      vec3 light = mix(vec3(1.,.918,.76),fixtureTint,.42);
      rgb = ambient*white + (ribs * light * pools + sheen*white)*shade;
      rgb += white * (.128 * exp(-sq((roll-.071)*31.)) + gloss*(.055+.32*pools)) * shade;
      rgb *= mix(.51, 1., smoothstep(5.26,5.86,world.y));
    }
    gl_FragColor = vec4(max(vec3(.0),rgb * brightness),1.);
    #include <colorspace_fragment>
  }
`;

export function installMembrane(parent: T.Group, performance: boolean, lamps: FixtureUniforms) {
  const pos: number[] = [], st: number[] = [], indices: number[] = [];
  const divisions = performance ? 3 : 6, arches = performance ? 36 : 72;
  const rolls = 48 * divisions;
  function surface(cols: number, rows: number, point: (s: number, t: number) => void) {
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const a = pos.length / 3, b = a + cols + 1;
      point(i/cols, j/rows);
      if (i < cols && j < rows) indices.push(a,a+1,b+1,a,b+1,b);
    }
  }
  // Elliptical section with individual inflated cells. The perimeter
  // extends into the end skirts slightly to close corner and eave seams.
  surface(rolls, arches, (s, t) => {
    const x = (s-.5)*2*end, a = pi*t, u = x/pitch;
    const depth = .104*Math.abs(Math.sin(u*pi)) * (1+.084*Math.sin(5*a+u));
    pos.push(x*1.002,skirt + (rise-depth)*Math.sin(a) - .066 - depth*.85,(halfDepth-depth)*Math.cos(a));
    st.push(u, 15*a, a);
  });
  for (const side of [-1,1]) {
    surface(rolls, 2, (s,t) => {
      const u = (s-.5)*48;
      pos.push(u*pitch*1.002, t*(skirt+.018)-.04, side*(halfDepth-.055*Math.abs(Math.sin(u*pi))));
      st.push(u, t*skirt,-1);
    });
    surface(32*divisions, 3, (s,t) => {
      const z = (s-.5)*2*(halfDepth+.15), u = z/pitch, depth = .07*Math.abs(Math.sin(u*pi));
      pos.push(side*(end-depth),t*(skirt+.012)-.04,z);
      st.push(u,t*skirt,-1);
    });
    surface(arches*2, 12, (s,t) => {
      const z = Math.cos(s*pi)*halfDepth, u = z/pitch;
      const y = t*(.1+rise*Math.sin(s*pi)) - .12;
      pos.push(side*(end-.01-.12*Math.abs(Math.sin(u*pi))),skirt+y,z);
      st.push(u,y,4);
    });
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('roll',new T.Float32BufferAttribute(st,3));
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    uniforms: { fixtureLevel: lamps.fixtureLevel, fixtureTint: lamps.fixtureTint },
    vertexShader: `attribute vec3 roll; varying vec3 world, cloth;
      void main() {
        world = (modelMatrix * vec4(position,1.)).xyz;
        cloth = roll;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: membrane, side: T.DoubleSide, toneMapped: false,
  });
  const mesh = new T.Mesh(geometry,material);
  mesh.name = 'Welded air cells, end caps and coated skirt';
  parent.add(mesh);
}
