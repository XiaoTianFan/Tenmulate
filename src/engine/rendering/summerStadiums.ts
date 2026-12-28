import { cornerBoard, cornerFrame, galleryFrames, stands, standsProfile, type Band } from './upperDeck';
import { treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

type SummerStyle = 'maple-arena' | 'park-arena';
const signs = [-1, 1];
const ink = 0x162743, glass = 0x29414e, chalk = 0xd7d9d9, steel = 0x778490;
const rust = 0xa1462e, charcoal = 0x303b47, butter = 0xd5c8a2, poppy = 0xa63330;
const rig = (maple: boolean, sx: number, sz: number) => maple
  ? cornerFrame(sx, sz, 37.57, 25.81, .86)
  : cornerFrame(sx, sz, 29.5, 32.78);

export function mapleBank(sx: number, sz: number): Point {
  return rig(true, sx, sz)(0, 36.27);
}

export function parkBank(sx: number, sz: number): Point {
  return rig(false, sx, sz)(0, 32.86);
}

/** Two shaded rows over the public walk. The fascia above the windows
 * carries the front aisle of the upper stand, including at the corners. */
function suites(trim: VenueTrim, lamps: VenueTrim, style: SummerStyle, compact: boolean) {
  const maple = style === 'maple-arena';
  const { base } = standsProfile[style];
  for (const { at, span, side, end } of galleryFrames(style)) {
    const w = span / 2;
    const stripe = (d: number, y: number, depth: number, h: number, color: number) => {
      // Extend the outer mitre of an octagonal band to meet its neighbour.
      const u = w + (d + depth / 2) * (Math.SQRT2 - 1);
      trim.beam(at(-u, y, d), at(u, y, d), depth, h, color, true);
    };
    stripe(-1.46, 12.98, .36, 2.37, ink);
    stripe(-1.67, 12.01, .134, .12, maple ? butter : steel);
    stripe(-1.74, 13.98, .26, .18, maple ? chalk : rust);
    stripe(-1.66, 14.32, .12, .52, ink);
    stripe(-1.69, 14.59, .15, .062, maple ? butter : rust);
    stripe(1.92, 13.06, 5.79, 1.89, charcoal);
    stripe(2.97, (13.97 + base) / 2, 4.2, base - 13.97, glass);
    stripe(.54, base - .27, 4.88, .54, chalk);
    stripe(-1.83, base - .39, .31, 1.14, ink);
    stripe(-2, base + .2, .15, .084, maple ? butter : rust);
    stripe(-1.91, base - 1, .17, .078, maple ? chalk : steel);
    if (!maple && (side || end)) {
      // Short contrasting panels sit just proud of the navy cap rail.
      const sections = side ? 5 : 4;
      const paint = [0x244e89, poppy, 0xa7332e, 0x1a477b, 0x203e79];
      for (let i = 0; i < sections; i++) {
        const t = -w + span * (i + .5) / sections;
        trim.beam(at(t - 2.61, base - .41, -2.02), at(t + 2.61, base - .41, -2.02), .095, .94, paint[i]);
        trim.beam(at(t - 2.59, base - .7, -2.09), at(t - 1.83, base - .7, -2.09), .079, .1, chalk);
      }
    }
    const n = Math.round(span / (compact ? 4.5 : 2.3));
    for (let i = 0; i < n; i++) {
      const t = -w + i * span / n;
      trim.beam(at(t, 14.16, .80), at(t, base - .31, .80), .093, .122, steel);
      if (i % 2 === 0) trim.beam(at(t, 11.85, -1.74), at(t, 13.86, -1.74), .19, .18, steel);
      if (i % 2 === 0) {
        lamps.beam(at(t + .39, base - 1.16, .78), at(t + 1.69, base - 1.16, .78), .093, .107,
          maple ? 0xffcd89 : 0xb6d7e3);
      }
    }
  }
}

function mapleStairs(trim: VenueTrim, compact: boolean) {
  // Eight steel escape stairs, detached from the ends of the demountable
  // stands. Each pair carries a lighting mast and a media platform.
  for (const sx of signs) for (const sz of signs) for (const mast of [false, true]) {
    const at = mast ? rig(true, sx, sz) : cornerFrame(sx, sz, 17.74, 50.77, .38);
    const h = mast ? 17.74 : 19.73, d = mast ? .8 : .24;
    const w = mast ? 1.34 : 2.15;
    for (const u of [-w, w]) {
      for (const r of [d - .9, d + 2.71]) trim.beam(at(u, -.19, r), at(u, h, r), .27, .28, steel);
      if (compact) trim.beam(at(u, 6.27, d), at(u, h, d + 2.7), .18, .18, steel);
    }
    const step = h / 6;
    for (let i = 0; i < 6; i++) {
      const y = (i + 1) * step;
      trim.beam(at(-w - .15, y - .12, d + .9), at(w + .15, y - .12, d + .9), 3.91, .25, steel, true);
      if (!compact) {
        const u = i % 2 ? w : -w;
        trim.beam(at(u, y - step, d - .7), at(-u, y, d + 2.1), 1.38, .24, steel);
        trim.beam(at(u, y - step, d + 2.7), at(-u, y, d + 2.7), .14, .16, chalk);
      }
    }
    trim.beam(at(-w - .31, h + .35, d + .94), at(w + .31, h + .35, d + .94), 4.38, .84, ink, true);
    if (!mast && sx === sz) {
      const board = cornerBoard('maple-arena', sx);
      for (const u of [-1.78, 1.78]) trim.beam(board.at(u, h, .47), board.at(u, board.y, .47), .33, .31, charcoal);
      trim.beam(board.at(-2, board.y, .43), board.at(2, board.y, .43), .65, .55, charcoal);
    }
  }
}

function parkPress(trim: VenueTrim, lamps: VenueTrim, compact: boolean) {
  // Freestanding operations cabins partially close the four open corners.
  // A narrow floor-to-ceiling screened shaft carries each upper booth.
  for (const sx of signs) for (const sz of signs) {
    const at = cornerFrame(sx, sz, 27.25, 36.25);
    const t = 4.35 * sx * sz;
    const box = (y: number, d: number, w: number, h: number, depth: number, color: number) =>
      trim.beam(at(t - w / 2, y, d), at(t + w / 2, y, d), depth, h, color, true);
    box(9.42, 6.93, 7.47, 19.43, 6.16, 0x717879);
    box(20.88, 5.11, 10.72, 5.37, 8.69, 0xc1c6c6);
    box(20.44, .72, 10.33, 1.08, .13, glass);
    for (const u of [-3.54, -1.18, 1.18, 3.54]) {
      lamps.beam(at(t + u - .38, 20.74, .63), at(t + u + .38, 20.74, .63), .11, .107, 0xffdfa3);
    }
    box(21.21, .46, 10.81, .28, .68, chalk);
    box(23.63, 5.11, 11, .3, 8.76, charcoal);
    box(24, 5.09, 6.8, .7, 6.46, steel);
    for (const s of signs) {
      trim.beam(at(t + s * 4.9, 17.13, .98), at(t + s * 4.9, 18.68, .98), .34, .36, charcoal);
      trim.beam(at(t + s * 4.9, 17.13, .98), at(t + s * 3.50, 14.1, 4.94), .28, .28, charcoal);
    }
    if (!compact) for (let j = -4; j <= 4; j++) {
      const u = t + j * 1.18;
      trim.beam(at(u, 19.86, .62), at(u, 21.2, .62), .078, .1, chalk);
      trim.beam(at(u, 21.3, .74), at(u, 23.56, .74), .09, .055, steel);
    }
    if (sx === sz) {
      const board = cornerBoard('park-arena', sx);
      for (const u of [-3.24, 3.24]) trim.beam(board.at(u, 17.02, .32), board.at(u, board.y + 2, .32), .22, .25, charcoal);
    }
    const tower = rig(false, sx, sz);
    trim.beam(tower(0, 13.17, .55), tower(0, 18.08, .55), .98, 1.07, charcoal, true);
  }
}

function summerGrounds(trim: VenueTrim, style: SummerStyle, compact: boolean) {
  const maple = style === 'maple-arena';
  trim.block(0, -.49, 0, 425, .49, 425, maple ? 0x557144 : 0x648250);
  trim.block(0, -.29, 0, 127, .24, 145, 0xa2a09a);
  for (const s of signs) {
    trim.block(0, -.19, s * 77, 196, .087, 6.42, 0xbfb7a7);
    trim.block(s * 68, -.13, 0, 7.44, .081, 201, 0xbfb7a7);
    for (const k of signs) {
      const n = compact ? 4 : 7;
      treeRow(trim, compact, 73 * s, 7 * k, 0, k * 59 / n, n);
      treeRow(trim, compact, 5 * k, 84 * s, k * 62 / n, 0, n);
      for (let i = 0; i < 3; i++) {
        const u = (52 + i * 19 + 7 * s) * k, z = s * (118 + k * 23 - i * 3);
        const h = (maple ? 27 : 14) + 6 * Math.sin(i + s + k);
        trim.block(u, h / 2 - .24, z, 11.74, h, 13, i % 2 ? steel : 0x848f92);
        trim.block(u, h, z, 12.04, .54, 13.52, chalk);
        trim.block(u, h + .52, z, 5.7, 1, 4.83, steel);
        for (let j = 2; j < h; j += compact ? 6 : 3) trim.block(u, j, z, 11.89, .84, 13.12, 0x4a5a68);
      }
    }
  }
  if (!maple) {
    // Two slender spires punctuate the low park skyline.
    trim.block(18, 8.78, -96, 24, 18, 23, 0x8b7768);
    for (const x of [9, 27]) {
      trim.block(x, 12.43, -84, 5.16, 25.47, 5.16, 0x998c77);
      trim.block(x, 22, -84, 5.29, 2.26, 5.29, charcoal);
      trim.block(x, 25.19, -84, 5.53, .47, 5.53, chalk);
      for (let j = 0; j < 4; j++) {
        const p = (i: number, r: number, y: number): Point => [x + r * Math.cos(i * Math.PI / 2), y, -84 + r * Math.sin(i * Math.PI / 2)];
        trim.sheet(p(j, 3.65, 25.36), p(j + 1, 3.65, 25.36), p(j + 1, .17, 35.88), p(j, .17, 35.88), 0x3a5959, 0x3a5959);
      }
      trim.block(x, 35.74, -84, .145, 2.58, .145, charcoal);
    }
  }
  // Small cloth banners behind the wind barriers catch light on both faces.
  for (const { at, span, bays, end } of stands(style)) {
    const { base, rise, rows, inset, tread } = standsProfile[style];
    const rear = inset + rows * tread, top = base + (rows - 1) * rise;
    if (maple && !end) continue;
    for (let j = 0; j < bays; j++) {
      const t = span * ((j + .5) / bays - .5);
      const y = top + (maple ? 3.82 : 4.72);
      trim.beam(at(t, top, rear), at(t, y, rear), .096, .088, chalk, true);
      const color = j % 2 ? 0xb42f2b : 0x214478;
      trim.sheet(at(t, y, rear), at(t + .87, y - .12, rear + .31),
        at(t + .87, y - 1.07, rear + .31), at(t, y - .95, rear), color, color);
      trim.sheet(at(t + .87, y - .12, rear + .31), at(t + 1.62, y, rear + .24),
        at(t + 1.62, y - .95, rear + .24), at(t + .87, y - 1.07, rear + .31), color, color);
    }
  }
}

export function summerGallery(trim: VenueTrim, lamps: VenueTrim, style: SummerStyle, compact: boolean, band: Band) {
  band(trim, -.29, 2.46, .15, .25, ink);
  band(trim, -.32, 2.64, .17, .082, style === 'maple-arena' ? steel : rust);
  band(trim, 16.62, 11.91, .33, .24, ink);
  suites(trim, lamps, style, compact);
  if (style === 'maple-arena') mapleStairs(trim, compact);
  else parkPress(trim, lamps, compact);
  summerGrounds(trim, style, compact);
}

export function mapleRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const sx of signs) for (const sz of signs) {
    const at = rig(true, sx, sz);
    const h = mapleBank(sx, sz)[1];
    for (const u of [-1.19, 1.19]) {
      roof.beam(at(u, 18, .51), at(u, h + .76, .51), .33, .35, steel, true);
      roof.beam(at(u, 27, .51), at(u, h + .31, .51), .35, .37, chalk);
      roof.beam(at(u, h - 1.9, .51), at(u * 2.45, h - .58, .43), .13, .15, steel);
    }
    for (const y of [26.41, 27.59, h - .66, h + .65]) roof.beam(at(-1.37, y, .51), at(1.37, y, .51), .3, .22, charcoal);
    for (let i = -2; i <= 2; i++) {
      const u = i * .39;
      roof.beam(at(u, 26.4, .51), at(u, 27.61, .51), .28, .21, charcoal);
    }
    for (let row = -1; row <= 1; row++) {
      const y = h + row * .76;
      roof.beam(at(-3.47, y, .341), at(3.47, y, .341), .53, .72, steel, true);
      for (let j = -2; j <= 2; j++) {
        const u = j * 1.37;
        if (!compact) roof.beam(at(u - .56, y, .068), at(u + .56, y, .068), .089, .59, 0x899698, true);
        panel(at(u - .54, y - .26), at(u + .54, y + .26), 3.32, 1.84);
      }
    }
  }
}

export function parkRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const sx of signs) for (const sz of signs) {
    const at = rig(false, sx, sz);
    const h = parkBank(sx, sz)[1];
    roof.beam(at(0, 17.84, .55), at(0, h + 1.9, .55), .48, .47, charcoal, true);
    roof.beam(at(0, 17.85, .55), at(0, h - 6, .55), .58, .61, 0x242e3c);
    for (const s of signs) {
      roof.beam(at(.51 * s, 18, .59), at(.51 * s, h + .77, .59), .07, .11, steel);
      roof.beam(at(0, h - 2.12, .55), at(2.07 * s, h - .69, .55), .13, .16, steel);
    }
    for (let y = 18.24; y < h - 1; y += compact ? 1.37 : .64) roof.beam(at(-.54, y, .59), at(.54, y, .59), .12, .096, steel);
    roof.beam(at(-1.53, h - 3.33, .55), at(1.53, h - 3.33, .55), .27, .18, steel);
    roof.beam(at(-2.47, h + 1.56, .57), at(2.47, h + 1.56, .57), .52, .09, chalk, true);
    for (const s of signs) {
      const t = s * 1.43;
      roof.beam(at(t - 1.26, h, .33), at(t + 1.26, h, .33), .51, 2.54, steel, true);
      roof.beam(at(t, h + 1.19, .56), at(t, h + 1.69, .56), .12, .17, steel);
      roof.beam(at(t, h - 3.37, .48), at(t, h - 3.16, .24), .31, .28, charcoal, true);
      for (let i = -1; i <= 1; i++) {
        const y = h + .81 * i;
        roof.beam(at(t - 1.13, y, .077), at(t + 1.13, y, .077), .1, .69, charcoal, true);
        for (let j = -1; j <= 1; j++) {
          const u = t + j * .76;
          panel(at(u - .29, y - .285), at(u + .29, y + .285), 2.48, 1.57);
        }
      }
    }
  }
}
