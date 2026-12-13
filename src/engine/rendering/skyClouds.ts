import * as THREE from 'three';
import type { Sky } from 'three/addons/objects/Sky.js';
import type { resolveVenueLighting } from './venueLighting';

const FIELD_SIZE = 256;
let texels: Uint8Array | undefined;
const noonReturn = new THREE.Vector3(6.65, 7.1, 7.6);
const sunsetReturn = new THREE.Vector3(5.4, 3.75, 2.7);
const nightReturn = new THREE.Vector3(.24, .255, .28);

/** Periodic fractional Brownian motion. Build a small single-channel tile
 * once, then sample filtered mip levels instead of evaluating 40 sin hashes
 * per sky fragment. The same tile lights both the visible sky and its probe. */
function cloudDensity() {
  const size = FIELD_SIZE;
  const lattice = new Uint8Array(size * size);
  let seed = 0x452a127;
  for (let i = 0; i < lattice.length; i++) {
    seed = Math.imul(seed, 1664525) + 1013904223;
    lattice[i] = seed >>> 24;
  }
  const data = new Uint8Array(size * size);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let density = 0;
      for (let step = 32, weight = .46; step >= 1; step /= 2, weight *= .55) {
        const wrap = size / step - 1;
        const u = x / step, v = y / step;
        const i = u | 0, j = v | 0;
        const next = (i + 1) & wrap;
        const a = j * size, b = ((j + 1) & wrap) * size;
        const top = THREE.MathUtils.lerp(lattice[a + i], lattice[a + next], smooth(u - i));
        const bottom = THREE.MathUtils.lerp(lattice[b + i], lattice[b + next], smooth(u - i));
        density += THREE.MathUtils.lerp(top, bottom, smooth(v - j)) * weight;
      }
      data[y * size + x] = density;
    }
  }
  return data;
}

export function createCloudField() {
  // Share only the immutable texels across preview and session renderers.
  texels ??= cloudDensity();
  const map = new THREE.DataTexture(texels, FIELD_SIZE, FIELD_SIZE, THREE.RedFormat);
  map.name = 'Cloud optical depth';
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const clouds = /* glsl */ `
  float alt = max(0.0, direction.y);
  float nearSun = 1.0 / (1.0 + 21.0 * max(0.0, 1.0 - cosTheta));
  float late = 1. - smoothstep(-.02, .36, vSunDirection.y);
  float sunset = smoothstep(.03, .61, alt) * late;
  vec3 duskTop = vec3(.036, .09, .24);
  float haze = 1.0 - smoothstep(0.0, 0.51, alt);
  float fade = smoothstep(.015, .22, alt);
  vec3 hazeColor = mix(vec3(1.68, 2.0, 2.4), vec3(2.9, 1.35, .64), golden);
  vec3 sky = Lin * vec3(.005, .0054, .0059) + vec3(.016, .025, .046);
  sky = mix(sky, vec3(.20, .25, .43) + vec3(1.4, .73, .25) * nearSun, .45 * golden);
  sky = mix(sky, hazeColor, haze * (.4 + .4 * golden));
  sky += nearSun * mix(vec3(.35, .38, .42), vec3(2.45, .88, .13), golden);
  sky += vec3(1., .87, .62) * (.003 / (.0003 + max(0., 1. - cosTheta)));
  sky = mix(sky, duskTop, sunset * .79);
  vec3 night = mix(vec3(.017, .029, .061), vec3(.058, .075, .12), haze);

  // The projected cloud deck contracts toward the horizon. Sample into the
  // sun along its tangent to light the facing edges and shade deep billows.
  vec2 deck = direction.xz * (.159 / (.068 + alt));
  vec2 p = deck - cloudOffset + vec2(.094, .085);
  vec2 towardLight = vSunDirection.xz * alt - direction.xz * vSunDirection.y;
  float mainLayer = texture2D(field, p).r;
  float cap = texture2D(field, p + deck * .13).r;
  float fine = texture2D(field, p * 3.86 + vec2(.34, .27)).r;
  float upstream = texture2D(field, p + towardLight * .019).r;
  float upper = texture2D(field, p * vec2(.61, 1.42) - vec2(.7, .4)).r;
  float density = mix(max(mainLayer, cap - .062), fine, .185);
  float threshold = .55 - cover * (.15 + .18 * cover);
  float coverage = smoothstep(threshold - .012, threshold + .028, density);
  float thickness = smoothstep(.47, .74, density);
  float thicknessAbove = smoothstep(-.04, .11, cap - mainLayer);
  float light = clamp(.43 + .49 * thicknessAbove - .31 * thickness + 2.25 * (mainLayer - upstream), 0., 1.);
  vec3 shade = mix(vec3(.40, .54, .76), vec3(.20, .17, .24), golden);
  vec3 edge = mix(vec3(4.4, 4.4, 4.55), vec3(3.4, 1.42, .53), golden);
  edge = mix(edge, vec3(.76, .85, 1.09), sunset * .87);
  shade = mix(shade, vec3(.048, .073, .128), sunset * .91);
  vec3 cumulus = mix(shade, edge, light * light);
  cumulus += nearSun * edge * (1. - thickness);
  vec3 bank = mix(vec3(1.9, 2.0, 2.22), vec3(.46, .53, .67), storm);
  bank *= 1. + (.65 * (light - .58) + 1.08 * (upper - .5)) * fade;
  float veil = smoothstep(.53, .82, upper) * .29 * fade;
  sky = mix(sky, edge, veil);
  sky = mix(sky, bank, cover * .6);
  sky = mix(sky, mix(cumulus, bank, cover), coverage * fade);
  sky += L0 * .01 * (1. - cover) * (1. - .93 * coverage);
  night += vec3(.026, .024, .021) * (coverage * (.28 + .82 * thickness) * fade + storm);
  night += .025 * veil;
  texColor = mix(night, sky, daylight);
  // Normalize by the diffuse return before filtering. A cached probe can
  // then take the next preset's gain without a brightness spike.
  if (probe > .5) {
    texColor *= 1. + daylight * (2.55 - 1.2 * golden) * (1. - cover);
    texColor = mix(texColor, ground, smoothstep(.0, .28, -direction.y)) / ground.g;
  }
  gl_FragColor = vec4(texColor, 1.0);`;

export function installClouds(sky: Sky, field: THREE.DataTexture, offset: THREE.Vector2, probe: boolean) {
  sky.material.uniforms.showSunDisc!.value = probe ? 0 : .022;
  Object.assign(sky.material.uniforms, {
    field: { value: field }, cloudOffset: { value: offset },
    ground: { value: new THREE.Vector3(1, 1, 1) },
    probe: { value: Number(probe) }, daylight: { value: 1 }, golden: { value: 0 }, storm: { value: 0 }, cover: { value: 0 },
  });
  // Retain Sky's Preetham scattering model and output color management.
  sky.material.fragmentShader = `
    uniform sampler2D field;
    uniform vec2 cloudOffset;
    uniform vec3 ground;
    uniform float daylight, golden, storm, cover, probe;
  ` + sky.material.fragmentShader.replace(/\/\/ Clouds[\s\S]*?(?=#include <tonemapping_fragment>)/, clouds + '\n');
}

export function configureSky(sky: Sky, sun: THREE.Vector3, state: ReturnType<typeof resolveVenueLighting>) {
  const cover = state.cloud;
  const uniforms = sky.material.uniforms;
  uniforms.turbidity!.value = 2.3 + 2.55 * state.lowSun + 3.1 * cover;
  uniforms.rayleigh!.value = 2.04 - .46 * state.lowSun - .32 * cover;
  uniforms.mieCoefficient!.value = .0014 + .0016 * state.lowSun + .0008 * cover;
  uniforms.mieDirectionalG!.value = .66;
  (uniforms.sunPosition!.value as THREE.Vector3).copy(sun);
  uniforms.golden!.value = state.lowSun * (1 - cover) * (1 - .27 * THREE.MathUtils.smoothstep(sun.y, .16, .81));
  uniforms.daylight!.value = state.daylight;
  uniforms.cover!.value = cover;
  uniforms.storm!.value = state.rain;
  if (!uniforms.probe!.value) return 1;
  const ground = uniforms.ground!.value as THREE.Vector3;
  ground.copy(noonReturn).lerp(sunsetReturn, uniforms.golden!.value)
    .lerp(nightReturn, 1 - state.daylight * (1 - .79 * cover));
  return ground.y;
}
