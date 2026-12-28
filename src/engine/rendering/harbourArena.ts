import type { Group } from 'three';
import type { Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const sides = [-1, 1];
const bone = 0xdce2e2, bright = 0xf3f5f5, silver = 0xa5afb5;
const spar = 0x75818e, dark = 0x293742;
const bays = 24;
const angle = (i: number) => i * Math.PI * 2 / bays;

// A spoke joins the outer compression ring to the floating oculus.
// Bow both the cross-ribs and the cloth between the parallel cables.
function cloth(i: number, t: number, lift = 0): Point {
  const theta = angle(i);
  const arch = 4 * (i % 1) * (1 - i % 1);
  const h = 33.7 - 3.95 * t + 3.2 * t * (1 - t) + arch * t * (4.85 - 3.24 * t);
  return [(12.8 + 43 * t) * Math.cos(theta), h + lift, (12.8 + 52 * t) * Math.sin(theta)];
}

function catwalk(i: number, h: number, d = 0): Point {
  return [(23.55 + d) * Math.cos(angle(i)), h, (25.8 + d) * Math.sin(angle(i))];
}

export function harbourBank(sx: number, sz: number): Point {
  const [x, y, z] = catwalk(2, 24.46, -.344);
  return [x * sx, y, z * sz];
}

export function harbourGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const windows = new VenueTrim();
  const lights = new VenueTrim();
  // The upper bowl sits under a band of clerestory windows. Keep the
  // glass opaque for mobile, with the louvers silhouetted on the sky.
  for (let i = 0; i < bays; i++) {
    const sill = (j: number, y: number): Point => [55.8 * Math.cos(angle(j)), y, 64.8 * Math.sin(angle(j))];
    const lower = (j: number): Point => [49 * Math.cos(angle(j)), 25.27, 58 * Math.sin(angle(j))];
    const at = (t: number, y: number): Point => {
      const a = sill(i, y), b = sill(i + 1, y);
      return [a[0] + t * (b[0] - a[0]), y, a[2] + t * (b[2] - a[2])];
    };
    const bottom = 26.18;
    trim.sheet(lower(i), lower(i + 1), at(1, bottom), at(0, bottom), silver, spar);
    trim.sheet(sill(i, 25.1), sill(i + 1, 25.1), sill(i + 1, .1), sill(i, .1), 0x576c7e, spar);
    trim.beam(at(0, 25), at(0, -.12), .7, .72, 0x84919e);
    trim.beam(at(0, 25.01), at(1, 25.01), .76, 2.44, silver);
    trim.beam(at(0, bottom), at(0, 29.86), .54, .56, bone);
    trim.beam(at(0, 29.78), at(1, 29.78), .53, .49, dark);
    windows.sheet(at(0, bottom), at(1, bottom), at(1, 29.75), at(0, 29.75), 0x9eb7c6, 0x9eb7c6);
    for (const y of [26.23, 27.12, 28, 28.85]) trim.beam(at(0, y), at(1, y), .19, .071, spar);
    for (let j = 1; j < (compact ? 2 : 4); j++) {
      const u = j / (compact ? 2 : 4);
      trim.beam(at(u, bottom), at(u, 29.76), .096, .094, dark);
    }
  }
  windows.install(root, true, 'Harbour clerestory');
  band(trim, 19.1, 13.86, .15, .59, 0x1c548c);
  band(trim, 19.08, 14.21, .23, .12, silver);
  band(trim, -.31, 2.45, .09, .22, 0x183c78);
  // A dark, uninterrupted baseline centre and low blue accents keep the
  // ball legible. Recessed side access lanes remain clear.
  for (const s of sides) {
    trim.block(0, 2.4, 23 * s, 12.6, .1, .13, 0x193ea2);
    lights.block(0, .13, 23.08 * s, 12.6, .062, .056, 0x1b43bc);
    for (const k of sides) {
      const z = k * 10.7;
      lights.block(14 * s, 2.34, z, .046, .07, 2.88, 0x4367ce);
      lights.block(14.08 * s, .18, k * 4.52, .046, .067, 8.96, 0x194fc5);
      trim.block(14.06 * s, 2.37, z, .4, .23, 3.16, 0x214473);
    }
  }
  lights.install(root, false, 'Harbour edge lighting');
}

/** Overlapping scalloped fabric panels, crossed cable stays and a raised
 * ventilated cap. All structural pieces leave together in cutaway. */
export function harbourRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const ribs = compact ? 2 : 4;
  for (let i = 0; i < bays; i++) {
    const hub = (j: number, r: number, h: number): Point => [r * Math.cos(angle(j)), h, r * Math.sin(angle(j))];
    const a = (r: number, y: number) => hub(i, r, y);
    const b = (r: number, y: number) => hub(i + 1, r, y);
    const ring = (r: number, h: number, w: number, d: number, tint: number) =>
      roof.beam(a(r, h), b(r, h), w, d, tint);
    ring(12.76, 33.65, .58, .58, silver);
    ring(12.37, 35.42, .4, .25, silver);
    for (let j = 0; j < (compact ? 3 : 6); j++) ring(12.66, 34 + j * (compact ? .46 : .23), .34, .12, spar);
    roof.beam(a(12.8, 33.66), a(12.37, 35.42), .22, .22, dark);
    roof.sheet(a(.25, 37.07), b(.25, 37.07), b(12.48, 35.46), a(12.48, 35.46), bone, bright);
    roof.beam(a(.25, 37.03), a(12.48, 35.42), .14, .132, spar);
    // Each cross-rib supports an arched bay. Taper the fabric
    // to the gutter at the eave to close the outer scallops.
    const at = (j: number, t: number, lift = 0): Point => {
      const p = cloth(i + j / ribs, t, lift);
      if (t > 0 && t < 1) return p;
      const u = cloth(i, t, lift), v = cloth(i + 1, t, lift);
      return [u[0] + (v[0] - u[0]) * j / ribs, u[1], u[2] + (v[2] - u[2]) * j / ribs];
    };
    for (let n = 0; n < 4; n++) {
      const t = n / 4, next = t + .25;
      const cable = (k: number): Point => cloth(i, k, -8.3 * Math.sin(Math.PI * k) - .14);
      roof.beam(at(0, t), at(0, next), .35, .21, dark);
      roof.beam(cable(t), cable(next), .084, .083, spar);
      if (n) roof.beam(cable(t), at(0, t), .143, .14, silver);
      for (let j = 0; j < ribs; j++) {
        const underside = j === 0 || j === ribs - 1 ? 0xd5dfe9 : bright;
        roof.sheet(at(j, t), at(j + 1, t), at(j + 1, next), at(j, next), bone, underside);
        roof.beam(at(j, t), at(j + 1, t), .12, .14, silver);
        if (!compact && j === 2) roof.beam(at(j, t, -.029), at(j, next, -.029), .063, .059, 0xbfbfb6);
      }
    }
    roof.beam(at(0, 0), a(12.8, 33.49), .38, .25, silver);
    roof.beam(at(0, 1), at(ribs, 1), .68, .57, bone);
    const foot = catwalk(i, 25.21);
    roof.beam(foot, at(0, .25), .113, .114, silver);
    roof.beam(foot, a(12.8, 33.55), .088, .086, spar);
    roof.beam(foot, catwalk(i + 1, 25.21), .4, .38, bone);
    // Individual lens faces are tangent to the elliptical gallery.
    const angleI = angle(i);
    const lens = (u: number, h: number, d: number): Point => {
      const [x, , z] = catwalk(i, h, d);
      return [x - u * Math.sin(angleI), h, z + u * Math.cos(angleI)];
    };
    roof.beam(lens(0, 24.55, 0), foot, .22, .19, spar);
    roof.beam(lens(-1.35, 24.46, 0), lens(1.35, 24.46, 0), .65, .89, dark, true);
    panel(lens(-1.21, 24.46 - .29, -.344), lens(1.21, 24.46 + .29, -.344), 3.54, 1.53);
    if (i % 2 === 0) {
      const y = 25.68;
      roof.beam(a(12.55, 33.5), a(12.55, y), .067, .067, dark);
      roof.beam(a(12.55, y), b(12.55, y), .13, .13, spar);
      roof.beam(a(12.55, y), hub(i - 1, 12.55, y), .13, .13, spar);
      roof.beam(a(12.55, y), a(12.3, 24), .71, .77, dark, true);
    }
  }
  roof.block(0, 37.04, 0, .61, .16, .62, silver);
  for (const s of sides) {
    // Crossheads carry the end displays at the master suspension points.
    roof.block(0, 27.31, 38.3 * s, 7.9, .24, .44, dark);
    for (const k of sides) roof.beam([3.62 * k, 27.34, s * 38.3], [3.62 * k, 33.86, s * 38.3], .14, .138, silver);
  }
}
