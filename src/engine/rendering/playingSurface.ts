import * as THREE from 'three';
import type { PracticeHall } from '../../domain/environment';
import { venueHardCourtColors, type HardCourtRole } from '../../domain/hardCourtColors';
import { COURT, type SurfaceId } from '../../domain/court';
import { courtPaint } from './courtPaint';
import { NET_SUN_GLSL } from './filteredNet';

// The first two channels tile at grain scale. The other two are in absolute
// court coordinates so the marks continue from the court onto the apron.
const pixelsPerMetre = 24;
const width = 16 * pixelsPerMetre;
const height = 32 * pixelsPerMetre;
// Reserve half the vertical texels for the two busiest four-metre bands.
// The central 20 m occupy 16 atlas metres, each baseline uses 8. This keeps
// slide ridges distinct at a low angle without another texture or sampler.
const across = 14;
const packZ = (z: number) => .8 * z + 1.2 * (z - THREE.MathUtils.clamp(z, -10, 10));
const unpackZ = (v: number) => .5 * v + .75 * THREE.MathUtils.clamp(v, -8, 8);

export function createSurfaceAtlas() {
  let state = 955;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = random() * 255;
    data[i + 1] = random() * 255;
    data[i + 2] = 128;
  }

  // Lateral braking at the baseline, shorter pivots in the service boxes
  // and a few approach steps. Blue records the signed displacement of loose
  // material at either edge of a slide. Alpha records repeated compression.
  for (let i = 0; i < 680; i++) {
    const baseline = i < 460, approach = i >= 590;
    const x = (random() + random() - 1) * (approach ? 2.5 : 6.35);
    const z = (i % 2 ? 1 : -1) * (baseline
      ? COURT.halfLength + .33 + (random() + random() - 1) * 1.84
      : approach ? COURT.serviceLineFromNet + (random() + random() - 1) * 2.2 : 1 + random() * 9.7);
    const angle = baseline
      ? (random() - .5) * .93 - Math.sign(x * z) * .13
      : (random() - .5) * 3.14;
    const c = Math.cos(angle), s = Math.sin(angle);
    const length = (.078 + (approach ? .14 : .67) * random() ** 3.6) * pixelsPerMetre;
    const breadth = (.046 + .037 * random()) * pixelsPerMetre;
    const bend = (random() - .5) * Math.min(1.7, length / breadth * .46);
    const rx = (length * Math.abs(c) + 3 * breadth * Math.abs(s)) / pixelsPerMetre;
    const rz = (length * Math.abs(s) + 3 * breadth * Math.abs(c)) / pixelsPerMetre;
    const left = Math.max(3, Math.floor(((x - rx) / across + .5) * width));
    const right = Math.min(width - 3, Math.ceil(((x + rx) / across + .5) * width));
    const bottom = Math.max(3, Math.floor(packZ(z - rz) * pixelsPerMetre + height / 2));
    const top = Math.min(height - 3, Math.ceil(packZ(z + rz) * pixelsPerMetre + height / 2));
    const strength = (22 + random() * 85) * (approach ? .52 : 1);
    for (let y = bottom; y < top; y++) {
      const dy = (unpackZ((y + .5 - height / 2) / pixelsPerMetre) - z) * pixelsPerMetre;
      for (let u = left; u < right; u++) {
        const dx = (((u + .5) / width - .5) * across - x) * pixelsPerMetre;
        const a = (dx * c + dy * s) / length;
        if (Math.abs(a) > 1) continue;
        const b = (dy * c - dx * s) / breadth - bend * a * a;
        const d = Math.abs(b);
        if (d > 2.) continue;
        const offset = (y * width + u) * 4;
        const pressure = strength * (1 - a * a) * (.76 + .48 * data[offset + 1]! / 255);
        const lip = Math.max(0, 1 - Math.abs(d - 1.24) * 1.5);
        const slide = Math.max(0, 1 - d * d);
        data[offset + 2] += (.62 * lip - slide) * pressure;
        data[offset + 3] += (1 - d * .5) * pressure;
      }
    }
  }
  const atlas = new THREE.DataTexture(new Uint8Array(data.buffer), width, height);
  atlas.wrapS = atlas.wrapT = THREE.RepeatWrapping;
  atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  atlas.needsUpdate = true;
  return atlas;
}

let atlas: THREE.DataTexture | undefined;
let users = 0;
// Keep the CPU pixels and material owners across a WebGL context reset.
export function releaseSurfaceUpload() { atlas?.dispose(); }

function acquireAtlas(material: THREE.Material) {
  atlas ??= createSurfaceAtlas();
  users++;
  const release = () => {
    material.removeEventListener('dispose', release);
    if (--users === 0) {
      atlas?.dispose();
      atlas = undefined;
    }
  };
  material.addEventListener('dispose', release);
  return atlas;
}

// The mineral dye changes the hue of the court, loose powder and marks
// transferred to the line tapes. Keep the same clay grain and worn tracks.
function clayFinish(blue: boolean) {
  return `
    float drag = texture2D(courtAtlas, courtPoint * vec2(.008,.14)).r - .5;
    float dust = max(0., skid) * (1. + .66 * drag + .26 * grit.y) + .15 * traffic * (1. - .61 * footfall);
    diffuseColor.rgb *= vec3(1.035,.753,.791) * (1. + .53 * grit.x + .22 * drag + .17 * turf);
    diffuseColor.rgb *= 1. + .41 * min(0., skid) + .123 * traffic - .10 * footfall;
    ${blue ? `
    float earth = diffuseColor.r;
    diffuseColor.rgb = vec3(.068, .255, .535) * earth + vec3(.128, .223, .328) * dust;`
      : 'diffuseColor.rgb += vec3(.298,.139,.068) * dust;'}
    vec3 chalk = mix(vec3(.82,.79,.685), diffuseColor.rgb, .045 + .24 * footfall + .32 * dust);
    float rake = .18;
    float polish = .12;`;
}

function grassFinish(dry: boolean) {
  return `
    // Opposite mowing passes lay the blades in alternating directions.
    // Reverse the nap on the return view without replacing the authored map.
    float along = dot(normalize(vViewPosition), viewMatrix[2].xyz);
    float lean = clamp(1. - diffuseColor.g / lawnMean, -.25, .25);
    diffuseColor.rgb *= 1. + lean * (.13 + 1.57 * smoothstep(-.44, .98, along));
    // Thin the leaf tips first. Compressed clippings and exposed soil are
    // concentrated under the feet, not spread evenly across the whole band.
    vec2 approach = vec2(courtPoint.x * .85, courtAbs.y - ${COURT.serviceLineFromNet});
    float steps = .335 * (1. - smoothstep(.0, 1.18, dot(approach, approach)));
    float thinning = smoothstep(.33, .95, traffic * .90 + steps + .58 * footfall + .32 * grit.y);
    float earth = smoothstep(.31, 1.08, footfall + .27 * traffic + .47 * turf);
    vec3 worn = mix(vec3(.491,.35,.117), vec3(.222,.124,.058), earth);
    ${dry ? `
    // The dry club lawn shows broader braking patches at both ends
    // and scuffs inside the service line. Reuse the same wear atlas.
    vec2 laneWear = vec2(courtAbs.x * .237, (courtAbs.y - 12.18) * .48);
    float drySoil = 1. - smoothstep(.16, 1.36, dot(laneWear, laneWear) - .84 * turf);
    float trampling = .23 * (1. - smoothstep(1.3, 3.7, courtAbs.x)) * (1. - smoothstep(7., 14., courtAbs.y));
    thinning = clamp(thinning + .68 * drySoil + .32 * steps + .14 * footfall + trampling, 0., .99);
    worn = mix(vec3(.47,.311,.157), vec3(.269,.162,.069), earth);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.28,.19,.085), .13 + .1 * coarse.x);` : ''}
    diffuseColor.rgb *= vec3(.962,1.025,.69);
    diffuseColor.rgb = mix(diffuseColor.rgb, worn, thinning * .89);
    diffuseColor.rgb *= 1. + .65 * grit.x + .26 * turf + .14 * skid;
    vec3 chalk = vec3(.79,.80,.68) * (1. + .24 * grit.x - .13 * footfall);
    float rake = .25;
    float polish = .06;`;
}

type CourtFinish = SurfaceId | 'blue-clay' | 'hill-grass';
const treatment: Record<CourtFinish, string> = {
  grass: grassFinish(false),
  'hill-grass': grassFinish(true),
  clay: clayFinish(false),
  'blue-clay': clayFinish(true),
  hard: `
    // A fine silica tooth, abraded high-traffic areas and dark rubber transfer.
    diffuseColor.rgb *= 1. + .37 * grit.x + .105 * turf + .22 * min(0., skid);
    diffuseColor.rgb += (.010 + .007 * turf) * traffic + .006 * footfall;
    vec3 chalk = vec3(.84,.855,.82) * (1. + .10 * grit.x - .075 * footfall);
    float rake = .12;
    float polish = .13;`,
};

// The 256 px delivery maps have essentially uniform acrylic and clay
// pigment and roughness. Read their final mip once per slab vertex instead
// of filtering up to four maps per fragment. Grain and wear still come from
// the shared atlas. Keep the full albedo on grass for its mowing pattern.
function compactFinish(shader: { vertexShader: string; fragmentShader: string }, grass: boolean) {
  shader.vertexShader = `varying vec4 slabFinish;
    ${grass ? '' : 'uniform sampler2D map;'}
    #ifdef USE_ROUGHNESSMAP
      uniform sampler2D roughnessMap;
    #endif
    ` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      slabFinish = vec4(1.);
      ${grass ? '' : 'slabFinish.rgb = textureLod(map, vec2(.5), 8.).rgb;'}
      #ifdef USE_ROUGHNESSMAP
        slabFinish.a = textureLod(roughnessMap, vec2(.5), 8.).g;
      #endif`);
  shader.fragmentShader = 'varying vec4 slabFinish;\n' + shader.fragmentShader
    .replace('#include <map_fragment>', grass ? '#include <map_fragment>' : 'diffuseColor.rgb *= slabFinish.rgb;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * slabFinish.a;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness;')
    .replace('#include <normal_fragment_maps>', '');
}

// Keep the same uniform object across shader cache hits, material changes
// and GPU restoration. A zero scale selects the original authored albedo.
const pigments = new WeakMap<THREE.MeshStandardMaterial, THREE.Vector4>();
const luminance = (color: THREE.Color) => .2126 * color.r + .7152 * color.g + .0722 * color.b;
export function setHardCourtPigment(material: THREE.MeshStandardMaterial, original: string, hex?: string) {
  const tint = pigments.get(material);
  if (!tint) return;
  if (!hex || hex.toLowerCase() === original) {
    tint.set(0, 0, 0, 0);
    return;
  }
  const linear = new THREE.Color(hex);
  const mean = luminance(new THREE.Color(original));
  tint.set(linear.r, linear.g, linear.b, 1 / Math.max(.001, mean));
}

type Override = { colorA: { value: THREE.Color }; colorB: { value: THREE.Color }; wetness: { value: number } };

/** An authored surface and a user-selected alternative share metre-scale
 * texture coordinates, independent of each venue export's UV layout. */
export function dressSurface(material: THREE.MeshStandardMaterial, surface: SurfaceId, override?: Override,
  style?: { id: PracticeHall; role: HardCourtRole } | 'blue-clay' | 'hill-grass' | 'milan-indoor') {
  const hall = typeof style === 'object' ? style : undefined;
  const finish = (surface === 'clay' && style === 'blue-clay') || (surface === 'grass' && style === 'hill-grass')
    ? style : surface;
  const dome = hall?.id === 'air-hall';
  const pigment = hall && (dome ? new THREE.Color(venueHardCourtColors('timber-hall', hall.id)[hall.role])
    : hall.role === 'court' ? new THREE.Color(.064,.245,.171) : new THREE.Color(.084,.085,.103));
  const paint = pigment ? `diffuseColor.rgb = vec3(` + pigment.toArray().join(',') + ');' : '';
  const singlesOnly = style === 'milan-indoor';
  const detail = singlesOnly ? finish + '-singles' : finish;
  if (material.userData.courtDetail === detail) return;
  const atlasTexture = material.userData.courtDetail ? atlas! : acquireAtlas(material);
  material.userData.courtDetail = detail;
  const compact = !override && material.map?.width === 256 && material.map.height === 256;
  if (material.map && (!compact || surface === 'grass')) material.map.anisotropy = 4;
  if (surface === 'hard' && !pigments.has(material)) pigments.set(material, new THREE.Vector4(0, 0, 0, 0));
  const stripes = override && surface === 'grass'
    ? `float lawnMean = .5 * (courtColorA.g + courtColorB.g);
       float lane = abs(fract(courtPoint.x / 2.74) - .5);
       float edge = max(.001, fwidth(courtPoint.x) / 5.48);
       diffuseColor.rgb *= .82 + .36 * smoothstep(.25 - edge, .25 + edge, lane);` : '';
  material.customProgramCacheKey = () => 'court-surface-v4-' + detail + (hall ? hall.id + hall.role : '') + (override ? '-alternative' : compact ? '-compact' : '');
  material.onBeforeCompile = shader => {
    shader.uniforms.courtAtlas = { value: atlasTexture };
    if (surface === 'hard') shader.uniforms.hardCourtPigment = { value: pigments.get(material)! };
    if (surface === 'grass' && !override) {
      // Authored turf has a fixed green reflectance. Surface overrides
      // share their uniform set across cached programs and compute the
      // mean from the live court or runoff palette in the shader.
      const green = material.name === 'Original striped ryegrass' ? .231
        : material.name === 'Textured grass runoff' ? .150 : .188;
      shader.uniforms.lawnMean = { value: green };
    }
    if (override) Object.assign(shader.uniforms, {
      courtColorA: override.colorA, courtColorB: override.colorB, courtRain: override.wetness,
    });
    shader.vertexShader = 'varying vec2 courtPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncourtPoint = (modelMatrix * vec4(position, 1.)).xz;');
    shader.fragmentShader = `varying vec2 courtPoint;
      uniform sampler2D courtAtlas;
      ${surface === 'hard' ? 'uniform vec4 hardCourtPigment;' : ''}
      ${surface === 'grass' && !override ? 'uniform float lawnMean;' : ''}
      ${courtPaint(singlesOnly)}
      ${override ? 'uniform vec3 courtColorA, courtColorB; uniform float courtRain;' : ''}
      ` + shader.fragmentShader
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${NET_SUN_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${paint}
        vec2 grit = texture2D(courtAtlas, courtPoint * ${surface === 'grass' ? 'vec2(.46,.106)' : 'vec2(.46,.23)'}).rg - .5;
        vec2 coarse = texture2D(courtAtlas, courtPoint * vec2(.015,.0075)).rg - .5;
        float packedZ = .8 * courtPoint.y + 1.2 * (courtPoint.y - clamp(courtPoint.y, -10., 10.));
        vec2 tracks = vec2(courtPoint.x / ${across}., packedZ / 32.) + .5;
        vec4 printMap = texture2D(courtAtlas, clamp(tracks, .003, .997), -.32);
        float skid = 2. * (printMap.b - .50196);
        float footfall = printMap.a;
        float turf = coarse.x + .55 * (printMap.r - .5);
        vec2 courtAbs = abs(courtPoint);
        vec2 offset = vec2(courtPoint.x * .194, (courtAbs.y - 12.20) * .993);
        float traffic = (1. - smoothstep(.0, 1.42, dot(offset,offset))) * (.77 + .52 * turf + .26 * coarse.y);
        ${override ? 'diffuseColor.rgb = mix(courtColorA, courtColorB, .48 + .095 * turf);' : ''}
        ${surface === 'hard' ? `
        if (hardCourtPigment.w > 0.) {
          // Carry the source slab's fine value variation into the new pigment.
          float grain = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722)) * hardCourtPigment.w;
          diffuseColor.rgb = hardCourtPigment.rgb * clamp(grain, .58, 1.55);
        }` : ''}
        ${stripes}
        ${treatment[finish]}
        float paint = courtMarking(courtPoint);
        diffuseColor.rgb = mix(diffuseColor.rgb, chalk, paint);
        // Gentle bounce falloff. Local occlusion at equipment feet and wall
        // joints is batched separately so openings do not get a dark fringe.
        ${dome ? `
        // The apron runs directly into the neighbouring courts. Occlude
        // benches, chair feet, net posts and the curved membrane skirt.
        vec2 bench = max(vec2(0.),abs(courtAbs-vec2(8.37,2.7))-vec2(.18,1.26));
        vec2 chair = max(vec2(0.),abs(courtAbs-vec2(8.04,0.))-vec2(.36,.95));
        vec2 table = max(vec2(0.),abs(courtAbs-vec2(8.06,4.47))-vec2(.22,.23));
        vec2 gear = max(vec2(0.),abs(courtAbs-vec2(7.89,3.14))-vec2(.09,.38));
        float shade = min(.82,.08 + .5 * pow(smoothstep(15.,19.2,courtAbs.y),2.)
          + .05 * cos(courtPoint.y * .88) + .4 * exp(-4.8 * length(bench))
          + .45 * exp(-4. * length(chair)) + .31 * exp(-7. * length(table))
          + .41 * step(0.,courtPoint.x*courtPoint.y) * exp(-9. * length(gear)) + .45 * exp(-8. * distance(courtAbs,vec2(6.4,0.))));` : hall ? `
        // Wall falloff and small contact shadows for the bench and posts.
        float shade = clamp(.066*smoothstep(4.6,10.,courtAbs.x)+.14*smoothstep(10.7,18.4,courtAbs.y)
          +.27*pow(smoothstep(7.4,9.74,courtAbs.x),5.)+.29*pow(smoothstep(17.3,18.7,courtAbs.y),3.)
          +.034*cos(1.23*courtAbs.y)+.064*exp(-abs(courtPoint.y)*2.1),0.,.68);
        vec2 post = max(vec2(0.),abs(vec2(courtAbs.x-6.48,courtPoint.y))-vec2(.13,.044));
        vec2 bench = max(vec2(0.),abs(courtPoint-vec2(-7.8,-2.94))-vec2(.12,1.));
        shade = min(.79,shade+.52*exp(-9.*length(post))+.49*exp(-3.91*length(bench))
          +.28*exp(-3.7*distance(courtPoint,vec2(-7.64,-.86))));` :
        'float shade = .10 * smoothstep(8.5,12.,max(courtAbs.x,courtAbs.y - 9.));'}
        shade += .085 * (1. - smoothstep(.0,.36,courtAbs.y)) * (1. - smoothstep(6.,6.5,courtAbs.x));
        float rainFilm = ${override ? 'courtRain' : surface === 'clay'
          ? 'clamp((.98 - roughness) / .26, 0., 1.)' : 'clamp((.90 - roughness) * 2., 0., 1.)'};
        rainFilm *= clamp(.94 + .38 * turf - .24 * coarse.y, .62, 1.24);
        diffuseColor.rgb *= (1. - shade) * (1. - rainFilm * (${surface === 'clay' ? '.25' : '.15'} + .08 * coarse.y));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float buff = polish * (.72 * traffic + .3 * footfall) + .065 * paint;
        roughnessFactor = clamp(roughnessFactor + .16 * grit.y + .087 * turf
          - buff - rainFilm * ${override ? (surface === 'clay' ? '.30' : '.49') : '.07'}, .25, 1.);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${surface === 'clay' ? `
          // Dry brick dust scatters broad white highlights, while compacted
          // tracks, wet areas and the line tapes retain a stronger reflection.
          float gloss = .31 + .69 * min(1., paint + rainFilm + .21 * footfall);
          reflectedLight.directSpecular *= gloss;
          reflectedLight.indirectSpecular *= gloss;` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 slope = grit + .13 * coarse;
        normal = normalize(normal + mat3(viewMatrix) * vec3(slope.x,0.,slope.y) * rake * (1. - .33 * paint));`);
    if (compact) compactFinish(shader, surface === 'grass');
  };
  material.needsUpdate = true;
}
