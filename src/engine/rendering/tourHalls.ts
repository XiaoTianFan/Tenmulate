import type { Group } from 'three';
import { galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const sides = [-1, 1];
const silver = 0x8194b2, spar = 0x515e73, dark = 0x1c2536, cable = 0x343e48;
const mint = 0x16c4c0, golden = 0xe09c5c;
type Hall = 'vienna-indoor' | 'rotterdam-indoor';

export function viennaBank(sx: number, sz: number): Point {
  return [sx * 16.88, 21.4, sz * 16.2];
}
export function rotterdamBank(sx: number, sz: number): Point {
  return [sx * 18.61, 22.3, sz * 16.4];
}

/** The same lower grandstand accepts two temporary side tribunes.
 * Stage sets take the place of the upper end rows in both halls. */
export function hallGallery(root: Group, trim: VenueTrim, style: Hall, compact: boolean, band: Band) {
  const vienna = style === 'vienna-indoor';
  const light = new VenueTrim(), high = new VenueTrim();
  const face = vienna ? 0x162e54 : 0x14272b, accent = vienna ? 0x3773cc : mint;
  const top = vienna ? 15.28 : 15.93;
  trim.block(0, -.47, 0, 143, .48, 126, 0x151d24);
  band(trim, -.32, 2.44, .097, .22, face);
  // Ground the display friezes on a dark promenade with warm portals
  // and a continuous rail on the audience side.
  for (const { at, span, side, end } of galleryFrames(style)) {
    const w = span / 2 + .2;
    const color = end ? 0x162539 : face;
    trim.beam(at(-w, 13.72), at(w, 13.72), .58, 3.92, color, true);
    trim.beam(at(-w, top, .75), at(w, top, .75), 2.4, .74, face, true);
    trim.beam(at(-w, top - .57), at(w, top - .57), 1.18, .51, dark, true);
    const count = Math.round(span / 5);
    for (let i = 0; i < count; i++) {
      const t = (i + .5) * span / count - span / 2;
      const portal = side && (i === 1 || i === count - 2);
      const glass = portal ? 0x694f45 : i % 2 ? 0x294263 : 0x212c44;
      trim.beam(at(t - 2.2, 13.27, -.32), at(t + 2.2, 13.27, -.32), .09, 2.31, glass);
      const glow = portal ? 0xe7b778 : vienna ? 0x5d7bb3 : 0x93745e;
      light.beam(at(t - 2.19, 14.21, -.38), at(t + 2.19, 14.21, -.38), .05, portal ? .36 : .09, glow);
      for (const k of sides) {
        const u = t + k * 2.27;
        trim.beam(at(u, 11.84, -.36), at(u, top, -.36), .18, .17, dark);
      }
      if (!compact) trim.beam(at(t, 11.84, -.36), at(t, 14.68, -.36), .091, .087, dark);
    }
    trim.beam(at(-w, 12.3, -1.51), at(w, 12.3, -1.51), .14, 1.11, face, true);
    trim.beam(at(-w, 12.93, -1.51), at(w, 12.93, -1.51), .09, .11, silver);
    if (vienna) {
      for (let j = 0; j < count; j++) {
        const t = (j + .5) * span / count - span / 2;
        light.beam(at(t - 1.17, top, -.47), at(t + 1.17, top, -.47), .053, .23, 0x4879b9);
      }
    } else {
      light.beam(at(-w, top + .05, -.47), at(w, top + .05, -.47), .06, .365, 0x027b88);
      light.beam(at(-w, top - .14, -.51), at(w, top - .14, -.51), .05, .079, mint);
      for (let j = 0; j < count; j++) {
        const t = (j + .5) * span / count - span / 2;
        light.beam(at(t - .82, top + .09, -.51), at(t + .82, top + .09, -.51), .053, .18, 0x53dfdd);
      }
    }
    if (!side) continue;
    const endZ = span / 2;
    for (const s of sides) {
      // Edge cheeks conceal the open wedges behind the seating.
      const a = at(s * endZ, top - 1.06), b = at(s * endZ, top - 1.06, 17.05);
      const c = at(s * endZ, vienna ? 24.27 : 26.65, 17.05);
      trim.sheet(a, b, c, at(s * endZ, top - .15, 0), color, color);
      trim.beam(at(s * endZ, top - .43, -.14), at(s * endZ, top - .43, 17.1), .45, .49, dark);
    }
    for (let j = 1; j <= 5; j++) {
      const t = (j / 6 - .5) * span;
      const { rows, inset, base, tread, rise } = standsProfile[style];
      for (let n = 0; n < rows; n += compact ? 2 : 1) {
        const d = inset + n * tread;
        const y = base + n * rise;
        light.beam(at(t - .45, y + .06, d - .032), at(t + .45, y + .06, d - .032), .071, .123, accent);
      }
    }
  }
  if (vienna) {
    // Blue floods are aimed across the court from a transverse truss.
    for (let i = -4; i <= 4; i++) for (const k of sides) {
      high.block(i * 3.84, 23.17, 12.21 * k, 1.31, .36, .48, 0x396dff);
    }
  } else {
    // A graphic skyline and fan of amber bars give the end stage a
    // different scale to the central four-sided display.
    for (const k of sides) {
      for (let i = -16; i <= 16; i++) {
        const h = .95 + ((i + 18) * 7) % 6 * .43;
        const x = i * 1.32;
        high.block(x, 20 + h * .5, 42.6 * k, 1.29, 6.86 - h, .095, i % 2 ? 0x08696f : 0x0b817e);
        if (i % 3 === 0) high.block(x, 16.82 + h * .72, 42.55 * k, .085, h * .8, .12, 0x138f93);
        if (i % 2 === 0) high.beam([x * .84, 23.56, 42.19 * k], [x * 1.04, 26.42, 42.19 * k], .11, .12, golden);
      }
      high.block(0, 16.73, 42.5 * k, 43.6, .082, .14, mint);
      for (const t of [-6.11, -2.44, 2.44, 6.11]) {
        trim.block(k * 14.03, 2.33, t, .063, .08, 3.62, 0x135252);
        light.block(k * 13.99, 2.33, t, .042, .052, 3.61, mint);
      }
    }
  }
  light.install(root, false, vienna ? 'Vienna stair lights' : 'Rotterdam gallery lights');
  high.install(root, true, vienna ? 'Blue transverse floods' : 'Harbour skyline lights');
}

/** Stage rigging rises behind the lower gallery. Take the masking and
 * the display together when cutting the hall open for the bowl view. */
function stage(roof: VenueTrim, style: Hall) {
  const vienna = style === 'vienna-indoor';
  const top = vienna ? 15.28 : 15.93, h = vienna ? 26.65 : 30.48;
  for (const { at, span, side } of galleryFrames(style)) {
    if (side) continue;
    const w = span / 2 + .2;
    roof.beam(at(-w, (h + top) / 2, 1.58), at(w, (h + top) / 2, 1.58), 3.2, h - top, 0x0b121c, true);
    const count = Math.round(span / 2.5);
    for (let i = 0; i < count; i++) {
      const t = -w + 2 * i * w / count;
      roof.beam(at(t, top, -.05), at(t, h, -.05), .13, .14, 0x1a2133);
    }
  }
}

/** Folded sound baffles step around the two end screens. Alternate
 * recessed and projecting faces instead of baking a wall graphic. */
function diffusers(roof: VenueTrim, s: number, compact: boolean) {
  const at = (x: number, y: number, depth: number): Point => [x, y, s * (43.66 - depth)];
  for (const k of sides) for (let j = 0; j < 4; j++) {
    const y = 16 + 2.44 * j;
    const count = compact ? 4 : 6, span = 12.6 / count;
    for (let n = 0; n < count; n++) {
      const a = k * (7.6 + n * span), b = a + k * span * .5, c = a + k * span;
      const low = .09 + .48 * ((j + n) % 2), high = 1.2 - low;
      const tint = (j + n) % 2 ? 0x9fb0d1 : 0x6f8db5;
      roof.sheet(at(a, y, low), at(b, y + .17, high), at(b, y + 1.92, high), at(a, y + 2.15, low), tint, tint);
      roof.sheet(at(b, y + .17, high), at(c, y, low), at(c, y + 2.15, low), at(b, y + 1.92, high), 0x334971, 0x334971);
      roof.beam(at(a, y + .9, -.39), at(a, y + .9, low), .17, .17, dark);
    }
  }
  roof.block(0, 20.38, 43.05 * s, 14.31, 6.43, 1.4, dark);
  roof.block(0, 17.3, 42.32 * s, 14, .087, .14, 0x7399c2);
}

export function viennaRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // The ceiling folds down at the centreline and rises over the seating.
  stage(roof, 'vienna-indoor');
  const y = (x: number) => 26.62 + .118 * Math.abs(x);
  const edge = 51.5;
  for (const s of sides) {
    const at = (x: number, z: number, offset = 0): Point => [s * x, y(x) + offset, z];
    for (let i = 0; i < 12; i++) {
      const a = edge * i / 12, b = a + edge / 12;
      roof.sheet(at(a, -46 * s), at(a, 46 * s), at(b, 46 * s), at(b, -46 * s),
        0x677590, i % 2 ? 0xa2b3d6 : 0xabb9da);
      if (i > 0 || s > 0) roof.beam(at(a, -46), at(a, 46), .069, .19, 0x414966);
      for (let j = -5; j <= 5; j++) {
        if ((i + 3 * j) % 4 === 0) roof.block(s * (a + 2.1), y(a) + .09, 7.82 * j, 2.41, .25, 1.74, dark);
        if (!compact) roof.beam(at(a, j * 7.82), at(b, j * 7.82), .05, .17, spar);
      }
    }
    roof.block(edge * s, 24.22, 0, .52, 17.12, 92, dark);
    // A full-width end return fills the triangular gable above the stage.
    for (const k of sides) {
      roof.sheet([0, 15.43, 45.7 * k], at(edge, 45.7 * k, 15.43 - y(edge)),
        at(edge, 45.7 * k), [0, y(0), 45.7 * k], dark, dark);
    }
    diffusers(roof, s, compact);
    const x = 17.32 * s;
    for (const k of sides) {
      const u = x + .42 * k;
      for (const h of [22.08, 23.41]) roof.block(u, h, 0, .13, .14, 68.2, silver);
      for (let n = -16; n < 16; n++) {
        const z = n * 2.13;
        roof.beam([u, n % 2 ? 22.08 : 23.41, z], [u, n % 2 ? 23.41 : 22.08, z + 2.13], .11, .106, silver);
        if (!compact && n % 2 === 0)
          roof.beam([u, n % 2 ? 23.41 : 22.08, z], [u, n % 2 ? 22.08 : 23.41, z + 2.13], .091, .089, silver);
        if (n % 4 === 0) roof.beam([u, 23.41, z], [u, y(u), z], .078, .08, cable);
      }
    }
    for (let n = -4; n <= 4; n++) {
      const z = 8.1 * n;
      roof.block(x, 21.81, z, .86, .44, 3.05, dark);
      roof.block(x, 21.42, z, .81, .54, 2.86, 0x6d88a8);
      for (let i = -2; i <= 2; i++) roof.block(x, 21.41, z + i * .596, .86, .48, .49, 0xc3cddd);
      panel([s * 16.88, 21.18, z - s * 1.38], [s * 16.88, 21.62, z + s * 1.38], 3.91, 1.88);
    }
    for (const h of [23.62, 24.56]) roof.block(0, h, 12.21 * s, 35.67, .124, .6, spar);
    for (let i = -9; i < 9; i++) {
      const x = i * 1.94;
      roof.beam([x, i % 2 ? 23.62 : 24.56, 12.21 * s], [x + 1.94, i % 2 ? 24.56 : 23.62, 12.21 * s], .13, .11, cable);
      if (!(i % 2)) roof.block(x, 23.4, 12.21 * s, 1.41, .47, .61, dark);
      if (!(i % 4)) roof.beam([x, 24.56, 12.21 * s], [x, y(x), 12.21 * s], .094, .087, cable);
    }
  }
}

export function rotterdamRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // Black box hall, deep longitudinal trusses and a suspended media cube.
  stage(roof, 'rotterdam-indoor');
  roof.block(0, 31.35, 0, 106.43, .83, 94.66, 0x11191c);
  for (const s of sides) {
    roof.block(52.87 * s, 23.41, 0, .47, 15.48, 94.61, 0x172428);
    roof.block(0, 23.41, 47.11 * s, 105.56, 15.48, .47, 0x111a1e);
    roof.block(0, 21.4, 43.15 * s, 44.67, 10.62, .9, 0x092b35);
    for (let n = 1; n <= 5; n++) {
      const x = n * 9.5 * s;
      for (const h of [27.42, 30.74]) roof.block(x, h, 0, .43, .5, 94, cable);
      const count = compact ? 12 : 20;
      for (let j = 0; j < count; j++) {
        const z = 94 * j / count - 47;
        roof.beam([x, j % 2 ? 27.42 : 30.74, z], [x, j % 2 ? 30.74 : 27.42, z + 94 / count], .19, .21, cable);
      }
    }
    for (let i = 0; i < 5; i++) roof.block(0, 27.82, 9.4 * (i + .5) * s, 105.4, .39, .3, cable);
    const x = s * 19;
    for (const h of [23.1, 24.06]) roof.block(x, h, 0, .34, .19, 71.8, dark);
    for (let n = -14; n < 14; n++) {
      const z = n * 2.56;
      roof.beam([x, n % 2 ? 23.1 : 24.06, z], [x, n % 2 ? 24.06 : 23.1, z + 2.56], .09, .13, silver);
      if (n % 4 === 0) roof.beam([x, 24.06, z], [x, 27.37, z], .089, .088, cable);
    }
    for (let i = -4; i <= 4; i++) {
      const z = i * 8.2;
      roof.block(x, 22.81, z, .46, .61, 2.51, cable);
      for (const k of [-1, 0, 1]) {
        const t = z + 1.31 * k;
        roof.block(x, 22.3, t, .74, .71, 1.02, dark);
        roof.block(x - .34 * s, 22.3, t, .094, .43, .88, silver);
        panel([s * 18.61, 22.09, t - s * .39], [s * 18.61, 22.51, t + s * .39], 2.18, 1.42);
      }
    }
    // Two gantries pick up all four corners of the video cube.
    roof.block(0, 27.34, s * 3.38, 19.41, .27, .42, silver);
    for (const k of sides) {
      roof.block(3.38 * k, 24.26, s * 3.38, .087, 6.24, .088, silver);
      roof.block(4.07 * k, 19.72, 4.07 * s, .13, 3.74, .13, cable);
    }
  }
  roof.block(0, 19.72, 0, 8.15, 3.67, 8.15, dark);
  for (const h of [17.89, 21.55]) roof.block(0, h, 0, 8.43, .12, 8.43, 0x138c8a);
}
