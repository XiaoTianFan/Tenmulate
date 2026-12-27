import * as THREE from 'three';
import type { VenueId } from '../../domain/environment';
import type { Point, VenueTrim } from './venueTrim';

const lamps = /^(LED diffuser|Court fixture diffuser|Court light diffusers|Frosted luminaire)$/;

export class FixtureUniforms {
  readonly fixtureLevel = new THREE.Uniform(0);
  readonly fixtureTint = new THREE.Uniform(new THREE.Color(0xf6f8ff));
}

/** The Blender exports merge all lenses by material. Recover the individual
 * diffusers in world units, independent of index order and quantization.
 * Lenses are under 1.7 m wide and separated by at least 6 m. */
export function lensBounds(root: THREE.Group) {
  const boxes: THREE.Box3[] = [];
  const p = new THREE.Vector3();
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !lamps.test(object.material.name)) return;
    const vertices = object.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).applyMatrix4(object.matrixWorld);
      let lens = boxes.find(box => box.distanceToPoint(p) < 2.0);
      if (!lens) boxes.push(lens = new THREE.Box3());
      lens.expandByPoint(p);
    }
  });
  return boxes;
}

/** Panels on the hard arena's upper lighting gallery follow the radius of
 * its eaves. The opaque cowls go into the roof batch. Each bank shares its
 * optical pass with the existing overhead lights. */
function galleryBanks(roof: VenueTrim, add: (a: Point, b: Point) => void) {
  const mount = (x: number, z: number, nx: number, nz: number) => {
    const point = (u: number, y: number, offset = 0): Point =>
      [x + nz * u + nx * offset, y, z - nx * u + nz * offset];
    roof.beam(point(-2.27, 25.49), point(2.27, 25.49), .52, .70, 0x46515a, true);
    for (const s of [-1, 1]) {
      roof.beam(point(s * 1.65, 25.8), point(s * 1.65, 26.83), .091, .091, 0x758188);
    }
    add(point(-2.18, 25.25, .28), point(2.18, 25.73, .28));
  };
  for (const sx of [-1, 1]) {
    for (const z of [-12, -4, 4, 12]) mount(sx * 43.4, z, -sx, 0);
    for (const sz of [-1, 1]) for (const angle of [.235, .525, .815, 1.105, 1.395]) {
      const x = sx * Math.cos(angle), z = sz * Math.sin(angle);
      mount(sx * 6.3 + x * 37.1, sz * 15.3 + z * 37.1, -x, -z);
    }
  }
}

/** Span ten of the original runway bays. The arch stands on the fixed skin
 * beyond the catwalk (|z| 20.88), clear of both moving leaves and carriages.
 * Twin lower ties and staggered diagonals form a triangular space truss. */
function endTrusses(roof: VenueTrim, add: (a: Point, b: Point) => void) {
  const bay = 86 / 22;
  const chord = 0x9eb8c8, web = 0x97adbd;
  for (const side of [-1, 1]) {
    const z = side * 22;
    const ridge = (i: number): Point =>
      [bay * i, 30.62 + 3.82 * (1 - i * i / 25), z];
    const tie = (i: number, offset: number): Point => [bay * i, 30.58, z + offset];
    for (const i of [-5, 5]) {
      const x = bay * i;
      roof.block(x, 28.1, z, .63, .30, 1.62, 0x8897a2);
      roof.beam([x, 28.24, z], ridge(i), .27, .36, web);
      roof.block(x, 30.58, z, .35, .26, 1.35, chord);
    }
    for (let i = -5; i < 5; i++) roof.beam(ridge(i), ridge(i + 1), .22, .205, chord);
    for (const offset of [-.51, .51]) {
      roof.beam(tie(-5, offset), tie(5, offset), .14, .13, chord);
      for (let i = -4; i <= 4; i += 2) {
        roof.beam(tie(i - 1, offset), ridge(i), .115, .115, web);
        roof.beam(ridge(i), tie(i + 1, offset), .115, .115, web);
      }
    }
    for (let i = -3; i <= 3; i += 2) {
      roof.beam(tie(i, -.51), tie(i, .51), .10, .10, web);
      roof.beam(tie(i, 0), ridge(i), .076, .076, web);
    }

    // Recessed end banks hang directly below the inboard runway chord.
    const limit = bay * 4, y = 26.51, face = side * 18.68;
    roof.beam([-limit, y, side * 18.94], [limit, y, side * 18.94], .43, .58, 0x374651, true);
    for (let i = -4; i <= 4; i += 2) {
      const x = i * bay;
      roof.beam([x, 26.75, side * 18.82], [x, 26.99, side * 18.82], .13, .17, 0x74808b);
    }
    // Keep the unlit diffusers visible behind the luminous faces.
    const half = bay / 2 - .58;
    for (let i = -4; i < 4; i++) {
      const x = bay * (i + .5);
      roof.block(x, y, side * 18.718, half * 2, .38, .052, 0x5a6b79);
      add([x + side * half, y - .19, face], [x - side * half, y + .19, face]);
    }
  }
}

export type LampPanel = (a: Point, b: Point, w?: number, h?: number) => void;

export function installLuminaires(
  root: THREE.Group, roof: VenueTrim, venue: VenueId, fixtures: FixtureUniforms,
  customRig?: (add: LampPanel) => void,
) {
  const boxes = customRig ? [] : lensBounds(root);
  if (!customRig && !boxes.length) return;
  const hard = venue === 'hard-open-arena';
  const grass = venue === 'grass-center-court';
  const outdoor = hard || grass || venue === 'clay-sunset-arena';
  const positions: number[] = [], uv: number[] = [], indices: number[] = [], offsets: number[] = [];
  const quad = (w: number, h: number) => {
    const n = positions.length / 3 - 4;
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    offsets.push(-w, -h, w, -h, w, h, -w, h);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const glow = (x: number, y: number, z: number, w: number, h: number) => {
    for (let i = 0; i < 4; i++) positions.push(x, y, z);
    quad(w, h);
  };
  const steel = 0x6b7376;
  const panel = (a: Point, b: Point, w = 5.4, h = 2.6) => {
    positions.push(...a, b[0], a[1], b[2], ...b, a[0], b[1], a[2]);
    quad(0, 0);
    glow((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, w, h);
  };
  if (customRig) customRig(panel);
  else if (hard) galleryBanks(roof, panel);
  if (hard && !customRig) for (const side of [-1, 1]) {
    roof.block(side * 21.5, 27.17, 0, .26, .24, 51.22, steel);
  }
  for (const bounds of boxes) {
    const { x, z } = bounds.getCenter(new THREE.Vector3());
    const y = bounds.min.y - .011;
    // Bolt the housings to the underside of the roof at both flanges.
    if (hard) {
      for (const sx of [-.46, .46]) roof.block(x + sx, 27.39, z, .072, 1.04, .12, steel);
      roof.block(x, 27.03, z, 1.15, .15, .24, steel);
    } else if (grass) {
      for (const dz of [-.27, .27]) {
        roof.beam([x, y + .25, z + dz], [Math.sign(x) * 30.52, 20.49, z + dz], .088, .125, steel);
      }
    }
    glow(x, y, z, outdoor ? 4 : 2.5, outdoor ? 2.15 : 1.34);
  }

  if (!customRig && hard && root.getObjectByName('Deep_paired_transverse_runway_trusses')) {
    endTrusses(roof, (a, b) => panel(a, b, 5.1, 1.7));
  }

  // Local lens scatter, batched in one depth-tested draw. The highlight
  // follows the fixture level and vanishes from above. No screen copy,
  // framebuffer or postprocess, and no additional dynamic lights.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('offset', new THREE.Float32BufferAttribute(offsets, 2));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      fixtureLevel: fixtures.fixtureLevel,
      tint: fixtures.fixtureTint,
    },
    vertexShader: `
      uniform float fixtureLevel;
      attribute vec2 offset;
      varying vec3 lens;
      varying float brightness;
      void main() {
        vec4 centre = modelViewMatrix * vec4(position, 1.);
        float incidence = (position.y - cameraPosition.y) / max(.1, length(centre.xyz));
        // The gallery arrays point horizontally across the bowl. Keep their
        // faces lit from the upper rows, unlike the down-facing lamps.
        bool gallery = offset.x == 0. || abs(offset.x) > 5.;
        brightness = fixtureLevel * (gallery ? smoothstep(-.045,.05,incidence) : smoothstep(.0,.17,incidence));
        lens = vec3(uv * 2. - 1., abs(offset.x));
        centre.xy += offset;
        centre.z += offset.x == 0. ? 0. : .16;
        // Cull a bank as a unit. The corners of an angled lens can
        // straddle the cutoff and must keep their projected positions.
        gl_Position = fixtureLevel > .002 ? projectionMatrix * centre : vec4(0.,0.,2.,1.);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying vec3 lens;
      varying float brightness;
      void main() {
        if (lens.z == 0.) {
          float bulb = abs(fract(lens.x * 4.) - .5);
          float aa = clamp(fwidth(lens.x) * .9, .01, .26);
          float lensPower = 1. - smoothstep(.39-aa, .39+aa, bulb);
          gl_FragColor = vec4(vec3(1.,.94,.79), min(1., brightness * (1.64 * lensPower + .1)));
          return;
        }
        float r = dot(lens.xy, lens.xy);
        float edge = max(0., 1. - r);
        float scatter = .57 / (1. + r * 19.);
        float flare = .136 * max(0., 1. - abs(lens.y) * 13.);
        float gain = lens.z > 5. ? 1.7 : 1.;
        vec3 warmth = lens.z > 5. ? vec3(1.,.66,.35) : vec3(1.,.84,.63);
        gl_FragColor = vec4(tint * warmth, min(.85, gain * brightness * edge * (scatter + flare)));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Luminaire scatter';
  mesh.userData.arenaPart = 'roof';
  root.add(mesh);
}
