import * as THREE from 'three';
import { windVelocityFromEnvironment, type EnvironmentConfiguration, type VenueId } from '../../domain/environment';
import type { VenueTrim } from './venueTrim';

const ivory = 0xf8f2dd, madder = 0xb72d39, marine = 0x16457a, pine = 0x046052, ochre = 0xe7ac32;
const panels = [
  [pine, ivory, pine], [marine, ivory, madder], [ivory, ochre, marine],
  [madder, ivory, madder], [marine, marine, ivory], [ivory, pine, ivory],
  [madder, ochre, madder], [ivory, marine, pine], [pine, ivory, madder],
  [marine, ivory, marine], [ivory, madder, ivory],
];
const pennants = new WeakMap<THREE.Object3D, {
  seconds: THREE.Uniform<number>; axis: THREE.Uniform<THREE.Vector2>; fill: THREE.Uniform<number>;
}>();
const name = 'Clay arena pennants';

// Keep the hoist on the mast. The free edge hangs under its own weight
// in still air, opens downwind and bends around folds travelling outwards.
// Its tangent gives each fold a changing normal without a per-frame upload.
const fabric = /* glsl */ `
  float u = uv.x;
  float phase = position.x * .88 - pennantTime * (1.5 + 7.5 * pennantFill);
  float impulse = sin(.31 * phase + .56 * position.x);
  float fullness = pennantFill * (.94 + .06 * impulse);
  float span = .34 + .63 * fullness;
  float drop = sqrt(1. - span * span);
  vec2 axis = pennantAxis;
  vec2 across = vec2(-axis.y, axis.x);
  float crest = phase + u * 8. + uv.y * .75;
  float fold = 15. * u - uv.y * 1.1 + phase * 1.42;
  float ripple = (.035 + .083 * fullness) * sin(crest) + .052 * sin(fold);
  float slope = 8. * (.035 + .083 * fullness) * cos(crest) + .78 * cos(fold);
  vec2 tangent = axis * (1.94 * span) + across * (ripple + u * slope);
  objectNormal = normalize(vec3(tangent.y, 0., -tangent.x));
`;
const billow = /* glsl */ `
  transformed.xz += axis * (1.94 * u * span + .030) + across * (u * ripple);
  transformed.y -= 1.94 * u * drop * (.74 + .26 * u) - u * fullness * (.074 * sin(crest) + .09 * impulse);
`;

/** The fixed north fascia has a level sill at 27.2 m, clear of the
 * retracting wings. All stanchions share the canopy hardware batch. */
export function installPennants(root: THREE.Group, venue: VenueId, roof: VenueTrim,
  mount = { z: 31.15, base: 27.23, spacing: 4.55 }) {
  if (venue !== 'clay-sunset-arena') return;
  const xyz: number[] = [], rgb: number[] = [], uv: number[] = [], indices: number[] = [];
  const color = new THREE.Color();
  panels.forEach((stripes, i) => {
    const { z, base, spacing } = mount;
    const x = (i - 5) * spacing, top = base + 4.31;
    roof.block(x, base, z, .36, .12, .34, 0x777873);
    roof.block(x, base + .2, z, .13, .35, .13, 0x505858);
    roof.beam([x, base + .25, z], [x, top, z], .061, .061, 0xb5b9b7, true);
    roof.block(x, top, z, .098, .098, .098, 0xb4975f);
    const horizontal = i % 3 === 1;
    const columns = horizontal ? 12 : 4, rows = horizontal ? 2 : 4;
    for (let band = 0; band < 3; band++) {
      // Duplicate the two colour seams only. All folds within each panel
      // use the same indexed vertices, in a single double-sided draw.
      for (let row = 0; row <= rows; row++) for (let col = 0; col <= columns; col++) {
        const u = horizontal ? col / 12 : (band * 4 + col) / 12;
        const v = horizontal ? (band + row / rows) / 3 : row / rows;
        xyz.push(x, top - .135 - 1.23 * v, z);
        uv.push(u, v);
        color.setHex(stripes[band]).multiplyScalar(u === 0 ? .68 : v === 1 ? .87 : 1);
        rgb.push(color.r, color.g, color.b);
        if (col && row) {
          const end = xyz.length / 3 - 1, prev = end - columns - 1;
          indices.push(prev - 1, prev, end, prev - 1, end, end - 1);
        }
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 2.2;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .91, side: THREE.DoubleSide });
  const seconds = new THREE.Uniform(0), axis = new THREE.Uniform(new THREE.Vector2(1, 0)), fill = new THREE.Uniform(0);
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { pennantTime: seconds, pennantAxis: axis, pennantFill: fill });
    shader.vertexShader = 'uniform float pennantTime, pennantFill; uniform vec2 pennantAxis;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + fabric)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + billow);
  };
  material.customProgramCacheKey = () => 'clay-pennants-v1';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.userData.arenaPart = 'roof';
  pennants.set(mesh, { seconds, axis, fill });
  root.add(mesh);
}

/** Rebind on a venue or weather change. Rendering only writes one float. */
export function bindPennants(arena: THREE.Group, configuration: EnvironmentConfiguration) {
  const mesh = arena.getObjectByName(name);
  const state = mesh && pennants.get(mesh);
  if (!state) return;
  const wind = windVelocityFromEnvironment(configuration);
  const speed = configuration.windSpeedMps;
  if (speed > 0) state.axis.value.set(wind.x / speed, wind.z / speed);
  else state.axis.value.set(1, 0);
  state.fill.value = 1 - Math.exp(-speed / 3.2);
  return state.seconds;
}
