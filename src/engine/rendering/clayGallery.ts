import * as THREE from 'three';
import type { FixtureUniforms } from './venueLuminaires';
import type { VenueTrim } from './venueTrim';

// South end, above the paired entries. The first four rows and the
// scoreboard sit outdoors. The remaining rows continue behind the glass.
const front = 48.64, base = 17.68, floor = 2.55, half = 23.5;
const limestone = 0xded6c6, gasket = 0x263033, sill = 0x788387;

/** A single layer of tinted glazing preserves the actual occupants, seats
 * and parallax behind each bay. No scene copy or refraction render. */
export function installClayGallery(root: THREE.Group, trim: VenueTrim, fixtures: FixtureUniforms) {
  const glass = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { fixtureLevel: fixtures.fixtureLevel },
    vertexShader: `
      varying vec3 pane;
      void main() {
        pane = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 pane;
      uniform float fixtureLevel;
      void main() {
        vec3 view = normalize(cameraPosition - pane);
        float u = pane.x / 2.;
        float v = (pane.y - ${base}) / ${floor};
        float bay = fract((floor(u) + 12.) * .384 + floor(v) * .846);
        float h = fract(v);
        // Small changes in pane tilt break up the reflected roof line.
        float eye = -view.y + .044 * (bay - .5);
        float grazing = 1. - abs(view.z);
        float light = 1. - smoothstep(.19, 1., fixtureLevel);
        float sky = smoothstep(.03, .44, eye) * (.82 + .18 * bay);
        float fascia = abs(.18 - eye + .036 * h);
        float shade = smoothstep(0., .21, min(h, 1. - h));
        float width = max(.006, fwidth(u));
        float seam = 1. - smoothstep(.0, width, abs(fract(u + .5) - .5));
        float transom = 1. - smoothstep(.0, max(.007, fwidth(h)), abs(h - .68));
        vec3 tint = vec3(.009, .018, .024) + light * sky * vec3(.064, .105, .139);
        tint *= (.83 + .36 * bay) * (.54 + .46 * shade) * (.73 + .27 * smoothstep(.02, .07, fascia));
        // Warm ceiling strips one room behind the facade.
        float strip = abs(h - .78 - .25 * eye);
        float lamp = (1. - smoothstep(.009, .035 + fwidth(v), strip)) *
          smoothstep(.17, .27, abs(fract(.5 * u + .35 * view.x) - .5));
        tint += vec3(.37, .24, .12) * lamp * (.08 + .88 * fixtureLevel) * (.16 + .84 * bay);
        tint *= 1. - .57 * max(seam, transom);
        gl_FragColor = vec4(tint, min(.94, .64 + .13 * (1. - shade) + .24 * grazing + .095 * bay));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, floor * 3), glass);
  panel.name = 'Clay south stand glazing';
  panel.position.set(0, base + 1.5 * floor, front);
  panel.rotation.y = Math.PI;
  root.add(panel);

  // Recess the glazing behind three continuous deck edges. A solid
  // surround picks up the existing screen and its suspension rods.
  trim.block(0, 19.52, front - .064, 6.70, 3.4, .173, gasket);
  for (let row = 0; row <= 3; row++) {
    const y = base + row * floor;
    const h = row === 3 ? .38 : row === 0 ? .24 : .15;
    const inset = row === 3 ? 1.39 : .44;
    for (const k of [-1, 1]) {
      const gap = row === 1 ? 3.26 : 0;
      const centre = k * (half + gap) * .5, span = half - gap;
      trim.block(centre, y, front - inset * .5, span, h, inset + .10, limestone);
      trim.block(centre, y - h * .5, front - inset, span, .083, .065, gasket);
      trim.beam([k * gap, y + .13, front - .11], [k * half, y + .13, front - .11], .082, .11, sill);
    }
  }
  for (let i = -11; i <= 11; i++) {
    const major = i % 3 === 0;
    const bottom = Math.abs(i) <= 1 ? 21.22 : base;
    trim.beam([2 * i, bottom, front - .04], [2 * i, base + 3 * floor, front - .04],
      major ? .20 : .058, .18, major ? 0x485252 : gasket);
  }
  for (const k of [-1, 1]) {
    trim.block(k * half, 21.49, front - .52, .80, 7.99, 1.44, limestone);
    trim.block(k * (half - .51), 21.49, front - .25, .24, 7.87, .54, 0x807d74);
    // The portal crowns are 17.60 m. Carry the bottom rail onto them.
    trim.block(k * 6, 17.61, front - .16, 2.93, .12, .52, 0x565c58);
  }
}
