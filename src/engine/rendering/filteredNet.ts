import * as THREE from 'three';
import { COURT } from '../../domain/court';
import { netHeightAt } from '../trajectory/physics';
import { FixtureBatch } from './fixtureBatch';

const pitchMetres = .042;
const cordRadius = .0022;
const bandDepth = .062;
const groundGap = .009;
const rows = Math.round((COURT.netPostHeight - bandDepth - groundGap) / pitchMetres);
const netHalf = COURT.doublesWidth / 2 + .914;
// The simulated rise tops out just outside the doubles sideline. Include
// those shoulders as exact mesh columns so the cable never cuts the corner.
const shoulder = COURT.doublesWidth / 2 + .15;
const segments = 64;
function cableStation(i: number, end: number) {
  if (i === 0) return -end;
  if (i === segments) return end;
  return shoulder * (i - segments / 2) / (segments / 2 - 1);
}

/** Integrate each thread across the pixel footprint instead of thresholding a
 * minified alpha texture. Unresolved weave converges to its area coverage. */
export const NET_COVERAGE_GLSL = `
  float threadIntegral(float x, float duty) {
    return floor(x) * duty + min(fract(x), duty);
  }
  float threadCoverage(float coordinate, float footprint, float duty) {
    float width = max(footprint, .0001);
    float center = coordinate + duty * .5;
    return clamp((threadIntegral(center + width * .5, duty)
      - threadIntegral(center - width * .5, duty)) / width, 0., 1.);
  }
  float weaveCoverage(vec2 uv, vec2 footprint, float duty, float rowCount) {
    // Doubled yarn at the impact zone, and a bound lower edge.
    float yarn = duty * (1. + .36 * smoothstep(rowCount - 5.1, rowCount - 4.9, uv.y));
    float a = threadCoverage(uv.x, footprint.x, yarn);
    float b = threadCoverage(uv.y, footprint.y, yarn);
    float hem = 1. - smoothstep(.16 - footprint.y * .5, .16 + footprint.y * .5, uv.y);
    return max(hem, 1. - (1. - a) * (1. - b));
  }
`;

/** Trace the sun ray to the weave only where it reaches the net plane. The
 * ordinary depth map cannot resolve 4 mm cords without stippling the court.
 * Apply transmittance to the direct beam before the roof shadow, leaving
 * sky, floodlights and already-shaded areas untouched. */
export const NET_SUN_GLSL = `
  #if NUM_DIR_LIGHTS > 0
    ${NET_COVERAGE_GLSL}
    void courtSun(const in DirectionalLight sun, out IncidentLight light) {
      getDirectionalLightInfo(sun, light);
      vec3 ray = (vec4(light.direction, 0.) * viewMatrix).xyz;
      float t = -courtPoint.y / (abs(ray.z) < .0001 ? .0001 : ray.z);
      vec2 hit = vec2(courtPoint.x + t * ray.x, t * ray.y);
      vec2 footprint = fwidth(hit);
      if (t > 0. && hit.y > 0. && hit.y < 1.12 && abs(hit.x) < ${netHalf}) {
        vec2 blur = max(footprint, vec2(.001)) + t * .009;
        // Same centre, end height and shoulder as the collision profile.
        float x = min(1., abs(hit.x) / ${shoulder});
        float top = ${COURT.netCenterHeight} + ${COURT.netPostHeight - COURT.netCenterHeight} * pow(x, 1.7);
        vec2 uvScale = vec2(${1 / pitchMetres}, ${rows}. / (top - ${bandDepth + groundGap}));
        vec2 uv = (hit + vec2(${netHalf}, -${groundGap})) * uvScale;
        float coverage = weaveCoverage(uv, blur * uvScale, ${cordRadius * 2 / pitchMetres}, ${rows}.);
        float edge = .5 * blur.y;
        float tape = smoothstep(-edge, edge, hit.y - top + ${bandDepth});
        float centre = 1. - smoothstep(.025 - .5 * blur.x, .025 + .5 * blur.x, abs(hit.x));
        float panel = smoothstep(-edge, edge, hit.y - ${groundGap}) * (1. - smoothstep(-edge, edge, hit.y - top));
        light.color *= 1. - panel * mix(coverage, 1., max(centre, tape));
      }
    }
    #define getDirectionalLightInfo courtSun
  #endif
`;

/** The legacy headband was two disconnected sheets straddling the collision
 * height. Close the crown over the cable, with its top on the playable edge. */
function fitBand(root: THREE.Group, center: number, z: number) {
  const trim = new FixtureBatch();
  const tape = 0xedece1, binding = 0x222c2a;
  // Depth below the cable, offset from the mesh and relative brightness.
  const profile = [
    [bandDepth, .009, .57], [bandDepth - .004, .010, .96],
    [.013, .010, .83], [.004, .009, 1], [0, .004, 1],
  ] as const;
  const end = netHalf - .034;
  for (let i = 0; i < segments; i++) {
    const x = cableStation(i, end), q = cableStation(i + 1, end);
    const h = netHeightAt(x), k = netHeightAt(q);
    for (const sign of [-1, 1]) {
      for (let j = 1; j < profile.length; j++) {
        const [a, u, shadeA] = profile[j - 1]!, [b, v, shadeB] = profile[j]!;
        trim.panel([center + x, h - a, z + sign * u], [center + q, k - a, z + sign * u],
          [center + q, k - b, z + sign * v], [center + x, h - b, z + sign * v], tape, shadeA, shadeB);
      }
    }
    trim.panel([center + x, h, z - .004], [center + q, k, z - .004],
      [center + q, k, z + .004], [center + x, h, z + .004], tape);
    trim.panel([center + x, h - bandDepth, z - .009], [center + q, k - bandDepth, z - .009],
      [center + q, k - bandDepth, z + .009], [center + x, h - bandDepth, z + .009], 0xa3a499);
  }
  for (const sign of [-1, 1]) {
    trim.box([center + sign * (end - .021), .51, z], [.041, 1, .014], binding);
  }
  const h = COURT.netCenterHeight;
  trim.box([center, h / 2, z], [.05, h, .028], 0xf6f5ea);
  trim.box([center, .028, z], [.06, .053, .034], binding);
  for (const y of [.107, .121]) trim.box([center, y, z], [.056, .005, .035], 0x85908b);
  const band = trim.addTo(root, 'Net cable, headband and centre strap');
  band.userData.role = 'net-band';
  // Its shadow is part of NET_SUN_GLSL.
  band.castShadow = false;
}

/** Keep the original asset registration. Use the shared collision profile
 * only for venues with an identified tape and preserve unknown net bounds. */
export function installFilteredNet(root: THREE.Group): THREE.Mesh | null {
  root.updateWorldMatrix(true, true);
  const sources: THREE.Mesh[] = [], tapes: THREE.Mesh[] = [];
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    if (['woven-net', 'performance-net'].includes(object.userData.role)) sources.push(object);
    if (/net (tape|headband) and cent(er|re|ral) strap/i.test(object.userData.name ?? object.name.replaceAll('_', ' '))) {
      tapes.push(object);
    }
  });
  if (!sources.length) return null;
  const bounds = new THREE.Box3();
  for (const mesh of sources) bounds.union(new THREE.Box3().setFromObject(mesh));
  const center = bounds.getCenter(new THREE.Vector3());
  const fitted = tapes.length > 0;
  const half = fitted ? netHalf - .04 : (bounds.max.x - bounds.min.x) / 2;
  const bottom = fitted ? groundGap : bounds.min.y;
  const geometry = new THREE.BufferGeometry(), positions: number[] = [], uv: number[] = [], indices: number[] = [];
  const pitch = Number(sources[0]!.userData.meshPitch) || pitchMetres;
  const duty = 2 * (Number(sources[0]!.userData.cordRadius) || cordRadius) / pitch;
  const rowCount = fitted ? rows : Math.round((bounds.max.y - bottom) / pitch);
  const inverse = root.matrixWorld.clone().invert();
  const point = new THREE.Vector3();
  const steps = fitted ? segments : 48;
  for (let i = 0; i <= steps; i++) {
    const x = fitted ? cableStation(i, half) : half * (2 * i / steps - 1);
    const top = fitted ? netHeightAt(x) - bandDepth + .001 : bounds.max.y - .156 * (1 - (x / half) ** 2);
    for (const y of [bottom, top]) {
      point.set(center.x + x, y, center.z).applyMatrix4(inverse);
      positions.push(point.x, point.y, point.z);
      uv.push((x + netHalf) / pitch, y === bottom ? 0 : rowCount);
    }
    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({
    color: 0x222b28, emissive: 0x090e0d, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  material.forceSinglePass = true;
  material.onBeforeCompile = shader => {
    shader.uniforms.netDuty = { value: duty };
    shader.uniforms.netRows = { value: rowCount };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 netUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nnetUv = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
      `#include <common>\nvarying vec2 netUv; uniform float netDuty, netRows;\n${NET_COVERAGE_GLSL}`)
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
        diffuseColor.a *= weaveCoverage(netUv, fwidth(netUv), netDuty, netRows);`);
  };
  material.customProgramCacheKey = () => 'filtered-tennis-net-v2';
  const net = new THREE.Mesh(geometry, material);
  net.name = 'Filtered net weave';
  net.userData.role = 'filtered-net';
  net.receiveShadow = true;
  for (const mesh of sources) mesh.visible = false;
  if (fitted) {
    for (const tape of tapes) tape.visible = false;
    fitBand(root, center.x, center.z);
  }
  root.add(net);
  return net;
}
