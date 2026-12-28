import * as THREE from 'three';
import { radialPoint } from './bowlDetails';
import type { Band } from './upperDeck';
import { treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1];
const bowl = bowls['hard-open-arena']!;
const mid = bowl.tiers[1].start;
const rim = mid + bowl.tiers[1].rows * bowl.depth;
const ice = 0xb5c7d2, paint = 0xe2e4e1, silver = 0xc5cccf, white = 0xdadad4;
const steel = 0x8796a4, graphite = 0x3c4957, glass = 0x2c4759;
const red = 0x9a2326, blue = 0x1446ab;
const apertureX = 22.83, apertureZ = 27.16;
const frameCount = 16;

export function diamondBank(sx: number, sz: number): Point {
  return [23.42 * sx, 28.61, 16.24 * sz];
}

/** Different colours above and below the gallery, while retaining
 * the four existing seat moulds and their shared compact shaders. */
export function tintDiamondSeats(mesh: THREE.InstancedMesh, color: number) {
  if (!(mesh.material instanceof THREE.MeshStandardMaterial)) return;
  const palette = [0x649cb1, 0x4385a4, 0x5b99a9, 0x3784a6];
  const shade = Number(mesh.material.name.slice(-1)) - 1;
  const bottom = new THREE.Color(shade === 3 ? 0x6c252b : color);
  const top = new THREE.Color(palette[shade]);
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3();
  mesh.material.color.setHex(0xffffff);
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const y = p.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld).y;
    mesh.setColorAt(i, y < bowl.tiers[1].base ? bottom : top);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.userData.seatColourByDeck = true;
}

// Sample the sixteen frame ends at their physical joints. Interpolate
// along each chord so the glazed facade, columns and roof share a seam.
function outer(i: number, h: number, setback = 0): Point {
  const t = i * 2 * Math.PI / frameCount;
  const r = 55.8 + 8.34 * THREE.MathUtils.clamp((h - 2.81) / 26.47, 0, 1) - setback;
  return [r * Math.cos(t), h, (r + 9) * Math.sin(t)];
}

function lip(i: number, h: number, shift = 0): Point {
  const t = i * 2 * Math.PI / frameCount;
  const x = Math.cos(t), z = Math.sin(t), d = Math.max(Math.abs(x), Math.abs(z));
  return [(apertureX + shift) * x / d, h, (apertureZ + shift) * z / d];
}

const mix = (a: Point, b: Point, t: number): Point =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function facades(trim: VenueTrim, compact: boolean) {
  const bottom = 2.81, top = 29.28;
  for (let i = 0; i < frameCount; i++) {
    const at = (t: number, h: number, d = 0) => mix(outer(i, h, d), outer(i + 1, h, d), t);
    const wall = (h: number, end: number, d: number, color: number) =>
      trim.sheet(at(0, h, d), at(1, h, d), at(1, end, d), at(0, end, d), color, color);
    wall(-.18, bottom, 1.3, graphite);
    wall(bottom, top, 1.47, i % 2 ? glass : 0x40566a);
    for (const y of [bottom, 14.12, 22.64, 27.98]) trim.beam(at(0, y, 1.39), at(1, y, 1.39), .49, .36, steel);
    for (let j = 0; j < (compact ? 4 : 8); j++) {
      const u = j / (compact ? 4 : 8);
      trim.beam(at(u, -.12, 1.15), at(u, top, 1.26), .15, .16, graphite);
    }
    trim.beam(at(.33, 1.25), at(.67, 1.25), 2.74, 3.16, white, true);
    const foot = at(.5, bottom);
    for (const s of signs) {
      const shoulder = at(.5 + .5 * s, top);
      trim.beam(foot, shoulder, 2.11, 2.27, white, true);
      trim.beam(at(.5, 14.08), at(.5 + .247 * s, top), 1.31, 1.43, silver);
      trim.beam(at(.5, 7.21), at(.5 + .191 * s, 14.13), .86, .93, white);
      trim.beam(at(.5 + .21 * s, 14.13), at(.5 + .175 * s, 22.31), .66, .59, silver);
    }
    trim.beam(at(0, top), at(1, top), 2.55, 1.22, white, true);
    trim.beam(at(.28, 14.14), at(.72, 14.14), 1.67, .88, paint);
    trim.beam(at(.14, 22.36), at(.86, 22.36), 1.72, 1.14, white);
    trim.beam(at(.25, 22.41), at(.5, top), 1.08, 1.06, paint);
    trim.beam(at(.75, 22.41), at(.5, top), 1.08, 1.06, paint);
  }
}

export function diamondGallery(root: THREE.Group, trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.47, 0, 448, .53, 448, 0x648059);
  trim.block(0, -.28, 0, 154, .24, 182, 0xa6a9aa);
  for (const s of signs) {
    trim.block(s * 82, -.18, 0, 8, .09, 260, silver);
    trim.block(0, -.19, s * 99, 270, .058, 9, silver);
    const n = compact ? 8 : 14;
    treeRow(trim, compact, s * 91, -76, 0, 145 / n, n);
    treeRow(trim, compact, -78, s * 109, 153 / n, 0, n);
  }
  facades(trim, compact);
  band(trim, -.32, 2.45, .17, .25, blue);
  band(trim, -.33, 2.65, .19, .1, paint);
  band(trim, mid - .36, 13.95, .21, .47, steel);
  band(trim, rim - .31, 25.73, .31, .72, white);
  band(trim, rim - .41, 26.22, .16, .24, graphite);
  const light = new VenueTrim();
  band(light, mid - .54, 13.92, .14, .33, 0x154cbd);
  band(light, mid - .55, 14.11, .14, .06, 0x75c5ec);
  band(light, mid - .53, 12.06, .18, .35, 0x0b41a7);
  for (let i = 0; i < 32; i++) {
    const at = (d: number, t: number, h: number): Point => {
      const a = radialPoint(bowl, d, i / 32), b = radialPoint(bowl, d, (i + 1) / 32);
      return [a[0] + t * (b[0] - a[0]), h, a[1] + t * (b[1] - a[1])];
    };
    light.beam(at(mid - .64, .19, 13.87), at(mid - .64, .41, 13.87), .081, .085, 0xa6d2fb);
    if (i % 8 === 3) {
      // Recessed red portals flank the actual four entrance voids.
      for (const t of [.06, .94]) {
        trim.beam(at(mid + .18, t, 13.78), at(mid + .18, t, 16.12), .25, .26, red, true);
        trim.beam(at(mid + .26, t, 14.96), at(mid + 3.05, t, 14.96), .19, 2.22, red, true);
      }
      trim.beam(at(mid + .12, .05, 16.05), at(mid + .12, .95, 16.05), .5, .28, red, true);
    }
    for (const t of [.23, .65]) {
      trim.beam(at(rim - .48, t, 25.71), at(rim - .48, t + .14, 25.71), .12, .33, glass);
      light.beam(at(rim - .54, t + .02, 25.69), at(rim - .54, t + .11, 25.69), .088, .15, 0x9dbfce);
    }
  }
  light.install(root, false, 'Double blue club ribbons');
}

/** Faceted silver annulus between the rectangular oculus and the outer
 * V frames. An exposed grid of ribs carries the acoustic soffit. */
function crown(roof: VenueTrim, compact: boolean) {
  const segments = compact ? 2 : 4;
  for (let i = 0; i < frameCount; i++) {
    const at = (t: number, d: number, lift: number): Point => {
      const a = mix(lip(i, 31.17), lip(i + 1, 31.17), t);
      const b = mix(outer(i, 29.21, -1.05), outer(i + 1, 29.21, -1.05), t);
      const p = mix(a, b, d);
      return [p[0], p[1] + lift, p[2]];
    };
    roof.beam(at(0, 0, .94), at(1, 0, .94), .83, 3.42, paint, true);
    roof.beam(at(0, .016, -.52), at(1, .016, -.52), .74, .51, steel);
    roof.beam(at(0, 1, .76), at(1, 1, .76), .36, 1.28, ice);
    roof.beam(at(0, .014, -.38), at(0, 1, -.47), .71, .94, white, true);
    for (let k = 0; k < segments; k++) {
      const u = k / segments, v = (k + 1) / segments;
      const skin = (d: number) => 2.63 - d * 1.22 + .66 * Math.sin(Math.PI * d);
      const roofColor = k % 2 ? silver : 0xb9c5ca;
      for (let j = 0; j < 4; j++) {
        const d = j / 4, e = (j + 1) / 4;
        roof.sheet(at(u, d, skin(d)), at(v, d, skin(d)), at(v, e, skin(e)), at(u, e, skin(e)), roofColor, roofColor);
        roof.sheet(at(u, d, 0), at(v, d, 0), at(v, e, 0), at(u, e, 0), white, white);
        roof.beam(at(u, d, skin(d)), at(u, e, skin(e)), .12, .13, ice);
        roof.beam(at(u, d, -.11), at(v, d, -.11), .22, .34, paint);
      }
      roof.beam(at(u, 0, -.27), at(u, 1, -.23), .23, .45, silver);
      if (!compact) for (let j = 0; j < 8; j++) {
        const d = (j + .5) / 8;
        roof.beam(at(u, d, -.064), at(v, d, -.064), .13, .14, steel);
      }
    }
  }
}

/** Two translucent-looking parked leaves on straight north and south
 * runways. Their shape follows a parabolic section, never the ball path. */
function parkedLeaves(roof: VenueTrim, compact: boolean) {
  const segments = compact ? 8 : 14;
  for (const s of signs) {
    const at = (i: number, z: number, lift = 0): Point => {
      const t = i * 2 / segments - 1;
      return [t * 23.63, 34.97 + 4.32 * (1 - t * t) + lift, s * z];
    };
    for (const side of signs) {
      roof.block(side * 23.63, 34.16, s * 27.86, .78, .84, 55.48, graphite);
      roof.block(side * 23.63, 34.61, s * 27.86, .39, .17, 55.48, paint);
      roof.block(side * 23.63, 34.91, s * 41.14, 1.01, .46, 27.71, silver);
      for (let j = 28; j <= 55; j += 4.46) {
        const bottom = 33.68 - (j - 28) * .069;
        roof.block(side * 23.63, (34 + bottom) / 2, s * j, 1.17, 34.1 - bottom, .39, white);
      }
    }
    for (let i = 0; i < segments; i++) {
      roof.sheet(at(i, 27.41), at(i + 1, 27.41), at(i + 1, 54.83), at(i, 54.83), paint, paint);
      roof.beam(at(i, 27.42), at(i, 54.86), .145, .23, steel);
      for (let j = 0; j <= 4; j++) {
        const z = 27.42 + j * 6.85;
        roof.beam(at(i, z), at(i + 1, z), .25, .25, white);
        if (j === 0 || j === 4) {
          roof.beam(at(i, z, -.67), at(i + 1, z, -.67), .18, .2, silver);
          roof.beam(at(i, z, i % 2 ? 0 : -.67), at(i + 1, z, i % 2 ? -.67 : 0), .1, .1, silver);
        }
      }
    }
  }
}

export function diamondRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  crown(roof, compact);
  parkedLeaves(roof, compact);
  for (const sx of signs) for (const sz of signs) {
    const [x, h, centre] = diamondBank(sx, sz);
    const at = (z: number, y: number, inset = 0): Point => [x + sx * inset, y, z];
    roof.beam(at(centre - 9.6, h + .91, .46), at(centre + 9.6, h + .91, .46), .51, .34, graphite, true);
    for (const offset of [-9.14, -4.57, 0, 4.57, 9.14]) {
      const z = centre + sz * offset;
      roof.beam(at(z, h + .61, .46), at(z, 31.13, .46), .18, .18, graphite);
      roof.beam(at(z - 1.66, h, .37), at(z + 1.66, h, .37), .55, 1.34, graphite, true);
      roof.beam(at(z - 1.26, h + .61, .46), at(z + 1.26, h + .61, .46), .22, .31, steel);
      for (const y of [h - .28, h + .28]) {
        if (!compact) roof.beam(at(z - 1.39, y, .081), at(z + 1.39, y, .081), .093, .54, steel);
        panel(at(z - 1.34 * sx, y - .225), at(z + 1.34 * sx, y + .225), 4.22, 1.79);
      }
    }
  }
}
