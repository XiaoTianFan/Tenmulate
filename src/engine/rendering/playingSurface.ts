import * as THREE from 'three';
import { COURT, type SurfaceId } from '../../domain/court';

// Pack two independent grain fields and two court-wide masks into one atlas.
// Only the grain tiles. Rubber transfer and sliding marks have unique positions
// across both halves of the court and continue onto the apron.
const pixelsPerMetre = 24;
const width = 16 * pixelsPerMetre;
const height = 32 * pixelsPerMetre;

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

  // Short paired pivots and longer lateral slides. A displaced lip of loose
  // material follows each slide. Accumulated traffic thins the grass sward.
  for (let i = 0; i < 560; i++) {
    const nearBaseline = i < 400;
    const x = (random() + random() - 1) * 5.9;
    const z = (i % 2 ? 1 : -1) * (nearBaseline
      ? COURT.halfLength + .36 + (random() + random() - 1) * 1.65
      : 1 + random() * 9.5);
    const angle = (random() - .5) * (nearBaseline ? 1.3 : 3);
    const c = Math.cos(angle), s = Math.sin(angle);
    const length = (.09 + .52 * random() ** 3) * pixelsPerMetre;
    const breadth = (.04 + .06 * random()) * pixelsPerMetre;
    const ox = x * pixelsPerMetre + width / 2, oy = z * pixelsPerMetre + height / 2;
    const reach = Math.ceil(length + 2 * breadth);
    const strength = 24 + random() * 80;
    for (let y = Math.floor(oy) - reach; y <= oy + reach; y++) {
      for (let u = Math.floor(ox) - reach; u <= ox + reach; u++) {
        const a = ((u - ox) * c + (y - oy) * s) / length;
        const b = ((y - oy) * c - (u - ox) * s) / breadth - .4 * a * a;
        const r = a * a + b * b;
        if (r > 3) continue;
        const offset = (y * width + u) * 4;
        const scuff = r < 1 ? r - 1 : .45 * (1 - Math.abs(2 - r));
        data[offset + 2] += scuff * strength;
        data[offset + 3] += (1 - r / 3) * strength;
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

const treatment: Record<SurfaceId, string> = {
  grass: `
    // Worn turf reveals straw and finally the soil below it.
    float thinning = smoothstep(.22, .98, traffic + .39 * footfall + .18 * grit.x);
    diffuseColor.rgb *= vec3(.81,.91,.79) * (1. + .55 * grit.x + .24 * turf);
    vec3 worn = mix(vec3(.47,.32,.093), vec3(.24,.137,.061), footfall);
    diffuseColor.rgb = mix(diffuseColor.rgb, worn, thinning * .87);
    diffuseColor.rgb *= 1. + .23 * skid;
    float rake = .18;
    float polish = .06;`,
  clay: `
    // Coarse brick dust piles up beside burnished slide tracks.
    float drag = texture2D(courtAtlas, courtPoint * vec2(.008,.14)).r - .5;
    diffuseColor.rgb *= vec3(1.12,1.05,.96) * (1. + .47 * grit.x + .17 * drag + .17 * turf);
    diffuseColor.rgb *= (1. + .52 * skid + .14 * traffic);
    float rake = .14;
    float polish = .12;`,
  hard: `
    // Acrylic aggregate scatters grazing light. Rubber scuffs dull the blue.
    diffuseColor.rgb *= 1. + .34 * grit.x + .115 * turf + .14 * min(0., skid);
    diffuseColor.rgb *= mix(vec3(1.), vec3(1.27,1.14,1.05), traffic);
    float rake = .085;
    float polish = .17;`,
};

type Override = { colorA: { value: THREE.Color }; colorB: { value: THREE.Color }; wetness: { value: number } };

/** An authored surface and a user-selected alternative share metre-scale
 * texture coordinates, independent of each venue export's UV layout. */
export function dressSurface(material: THREE.MeshStandardMaterial, surface: SurfaceId, override?: Override) {
  if (material.userData.courtDetail === surface) return;
  const atlasTexture = material.userData.courtDetail ? atlas! : acquireAtlas(material);
  material.userData.courtDetail = surface;
  if (material.map) material.map.anisotropy = 4;
  const stripes = override && surface === 'grass'
    ? 'diffuseColor.rgb *= .82 + .34 * step(.5, fract(courtPoint.x / 2.2));' : '';
  material.customProgramCacheKey = () => 'court-surface-v2-' + surface + (override ? '-alternative' : '');
  material.onBeforeCompile = shader => {
    shader.uniforms.courtAtlas = { value: atlasTexture };
    if (override) Object.assign(shader.uniforms, {
      courtColorA: override.colorA, courtColorB: override.colorB, courtRain: override.wetness,
    });
    shader.vertexShader = 'varying vec2 courtPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncourtPoint = (modelMatrix * vec4(position, 1.)).xz;');
    shader.fragmentShader = `varying vec2 courtPoint;
      uniform sampler2D courtAtlas;
      ${override ? 'uniform vec3 courtColorA, courtColorB; uniform float courtRain;' : ''}
      ` + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 grit = texture2D(courtAtlas, courtPoint * vec2(.28,.14)).rg - .5;
        vec2 coarse = texture2D(courtAtlas, courtPoint * vec2(.015,.0075)).rg - .5;
        vec4 printMap = texture2D(courtAtlas, clamp(courtPoint / vec2(16.,32.) + .5, .002, .998));
        float skid = 2. * printMap.b - 1.;
        float footfall = printMap.a;
        float turf = coarse.x + .55 * (printMap.r - .5);
        vec2 courtAbs = abs(courtPoint);
        vec2 offset = vec2(courtPoint.x * .19, (courtAbs.y - 12.22) * .76);
        float traffic = (1. - smoothstep(.0, 1.4, dot(offset,offset))) * (.73 + .43 * turf + .21 * coarse.y);
        ${override ? 'diffuseColor.rgb = mix(courtColorA, courtColorB, .48 + .22 * turf);' : ''}
        ${stripes}
        ${treatment[surface]}
        // Light occlusion beneath the net, at post bases and near sideboards.
        vec2 post = courtAbs - vec2(6.399,0.);
        float occlusion = .33 * max(0., 1. - dot(post,post) * 7.);
        occlusion += .095 * (1. - smoothstep(.0,.44,courtAbs.y)) * (1. - smoothstep(6.,6.5,courtAbs.x));
        occlusion += .28 * smoothstep(7.4,11.,max(courtAbs.x,courtAbs.y - 8.));
        diffuseColor.rgb *= 1. - occlusion;
        float rainFilm = ${override ? 'courtRain' : '1. - smoothstep(.38,.89,roughness)'};
        diffuseColor.rgb *= 1. - rainFilm * (.12 + .07 * coarse.y);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + .17 * grit.y + .09 * turf
          - polish * (traffic + .3 * footfall) - rainFilm * ${override ? '.46' : '.07'}, .23, 1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 slope = grit + .13 * coarse;
        normal = normalize(normal + mat3(viewMatrix) * vec3(slope.x,0.,slope.y) * rake);`);
  };
  material.needsUpdate = true;
}
