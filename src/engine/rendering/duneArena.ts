import { cornerBoard, cornerFrame, galleryFrames, stands, standsProfile, type Band } from './upperDeck';
import { palm } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const signs = [-1, 1];
const ivory = 0xe4e4d8, warm = 0xe1b169, gold = 0xc9903b, chalk = 0xe7ddc3;
const sand = 0xc4b499, metal = 0x8e999b, glass = 0x283b4c, ink = 0x122e6a;
const blue = 0x19498d, plum = 0x7d2137, aqua = 0x428fa1;
const rig = (sx: number, sz: number) => cornerFrame(sx, sz, 24.6, 33.6);

export function duneBank(sx: number, sz: number): Point {
  return rig(sx, sz)(0, 29.76);
}

/** Four stepped, gold-and-sand tiled walls behind the corner galleries.
 * The top course is above the last row, with the screen rigs in front. */
function duneWalls(trim: VenueTrim, lamps: VenueTrim, compact: boolean) {
  for (const { at, span, side, end } of galleryFrames('dune-arena')) {
    const w = span / 2;
    const strip = (d: number, y: number, width: number, h: number, paint: number) => {
      const u = w + (d + width * .5) * (Math.SQRT2 - 1);
      trim.beam(at(-u, y, d), at(u, y, d), width, h, paint, true);
    };
    strip(1.69, 13.58, 4.76, 3.38, ivory);
    strip(-.81, 13.05, .41, 2.45, glass);
    strip(-1.61, 14.04, 1.46, .17, sand);
    strip(-1.12, 14.95, 2.92, .66, ink);
    strip(-2.56, 14.92, .166, .87, blue);
    strip(-2.64, 15.4, .17, .12, ivory);
    strip(-1.36, 11.92, .87, .35, ivory);
    const n = Math.round(span / (compact ? 5.5 : 2.94));
    for (let i = 0; i < n; i++) {
      const t = -w + (i + .5) * span / n;
      trim.beam(at(t, 12.01, -1.06), at(t, 14.16, -1.06), .14, .17, ivory);
      if (i % 2 === 0) lamps.beam(at(t + .21, 13.74, -1.06), at(t + 1.46, 13.74, -1.06), .09, .17, 0xfec172);
    }
    if (side || end) {
      strip(10.29, 11.26, .47, 22.94, chalk);
      strip(10.11, 22.71, .8, .24, ivory);
      for (const y of [3.87, 9.41, 14.83, 20.35]) strip(10.62, y, .21, .32, sand);
      continue;
    }
    strip(9.96, 11.44, .62, 23.26, chalk);
    strip(10.33, 22.92, .93, .31, ivory);
    const u = w + 9.61 * (Math.SQRT2 - 1);
    // Stagger the tile seams between rows. A pair of bronze stair motifs
    // climbs out of the darker band at the base of each gallery.
    for (let i = 0; i < 12; i++) {
      const a = -u + i * u / 6, b = a + u / 6;
      const j = (i + (at(0, 0)[0] < 0 ? 3 : 0)) % 6;
      trim.beam(at(a, 22.47 - j * .86, 9.6), at(b, 22.47 - j * .86, 9.6), .18, .847, gold);
      trim.beam(at(a, 21.61 - j * .86, 9.6), at(b, 21.61 - j * .86, 9.6), .18, .847, warm);
      if (!compact) {
        trim.beam(at(a, 19.08, 9.62), at(a, 22.95, 9.62), .11, .044, sand);
        trim.beam(at(a, -.22, 10.5), at(a, 22.93, 10.5), .43, .24, chalk);
      }
    }
    strip(9.48, 16.02, .32, 1.42, ink);
    strip(9.43, 15.27, .34, .13, blue);
  }
}

function towerBases(trim: VenueTrim, lamps: VenueTrim, compact: boolean) {
  for (const sx of signs) for (const sz of signs) {
    const at = rig(sx, sz);
    const bay = (d: number, y: number, span: number, depth: number, h: number, color: number) =>
      trim.beam(at(-span / 2, y, d), at(span / 2, y, d), depth, h, color, true);
    bay(2.06, 14.13, 10.51, 6.25, 4.61, ink);
    bay(-1.62, 14.83, 10.34, 1.42, 3.62, blue);
    bay(1.72, 16.94, 10.55, 6.02, 1.27, ink);
    bay(-1.37, 17, 9.56, .26, .69, glass);
    for (let j = -3; j <= 3; j++) {
      lamps.beam(at(j * 1.2 - .38, 17.17, -1.51), at(j * 1.2 + .38, 17.17, -1.51), .061, .17, j % 3 ? warm : metal);
    }
    bay(1.96, 17.63, 10.77, 6.57, .18, chalk);
    bay(3.55, 18.52, 7.75, 3.33, 1.81, sand);
    bay(2.22, 19.4, 8.92, 6.75, .44, ivory);
    bay(2.27, 19.67, 8.14, 6.4, .18, chalk);
    for (const s of signs) {
      const u = s * 3.9;
      trim.beam(at(u, 17.56, .29), at(u, 19.6, .29), .67, .57, ivory);
      trim.beam(at(u, 17.56, 5.18), at(u, 19.6, 5.18), .68, .55, ivory);
      trim.beam(at(u, 19.74, .28), at(u * .6, 19.74, .28), .41, .33, metal);
    }
    if (sx === sz) {
      const board = cornerBoard('dune-arena', sx);
      // Flush support projects from the service block. The screen housing
      // itself is registered by the dynamic speed display pass.
      trim.beam(board.at(-4.29, board.y, .47), board.at(4.29, board.y, .47), 1.11, 4.03, ink, true);
    } else {
      bay(-2.29, 14.99, 7.95, .41, 2.12, glass);
      bay(-2.46, 16.12, 8.38, .61, .23, ivory);
      for (const u of [-2.69, -.81, .81, 2.69]) {
        trim.beam(at(u, 13.91, -2.53), at(u, 16.14, -2.53), .13, .11, metal);
      }
    }
    if (!compact) for (let i = -3; i <= 3; i++) {
      trim.beam(at(i * 1.2, 16.62, -1.52), at(i * 1.2, 17.46, -1.52), .09, .082, metal);
    }
  }
  const { rows, base, inset, tread, rise } = standsProfile['dune-arena'];
  const top = base + (rows - 1) * rise, rear = inset + rows * tread;
  for (const { at, span, bays } of stands('dune-arena')) {
    for (let i = 0; i <= bays * 2; i++) {
      const t = span * ((i + .5) / (bays * 2 + 1) - .5);
      trim.beam(at(t, top + .91, rear), at(t, top + 4.68, rear), .085, .081, chalk);
      const color = i % 2 ? ink : plum;
      const y = top + 4.6;
      trim.sheet(at(t, y, rear), at(t + 1.39, y - .21, rear + .4),
        at(t + 1.39, y - .97, rear + .4), at(t, y - .76, rear), color, color);
      trim.sheet(at(t, y, rear - .01), at(t + .33, y - .048, rear + .087),
        at(t + .33, y - .808, rear + .087), at(t, y - .76, rear - .01), chalk, chalk);
    }
  }
}

function paving(trim: VenueTrim, lamps: VenueTrim, compact: boolean) {
  trim.block(0, -.51, 0, 440, .56, 440, 0x928064);
  trim.block(0, -.32, 0, 124, .27, 149, sand);
  for (const s of signs) {
    trim.block(0, -.17, s * 80, 210, .09, 9, chalk);
    trim.block(s * 67, -.12, 0, 9, .065, 192, chalk);
    for (const k of signs) for (let i = 0; i < (compact ? 3 : 5); i++) {
      const u = (i * 12 + 7.9) * k;
      palm(trim, compact, s * 56, u, -.23, 10.71 + .85 * Math.sin(u + s));
      palm(trim, compact, u, s * 67, -.23, 11.52 + .92 * Math.cos(u + k));
    }
    // Broken silhouette of office towers beyond the precinct. Alternating
    // reflective and warm panels remain legible in the evening setting.
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 18 + 21 * s;
      const z = s * (114 + (i * 19) % 42);
      const h = 42 + 23 * Math.cos(i * 8 - .3 * s) ** 2 + (i === 6 ? 16 : 0);
      trim.block(x, h * .5 - .2, z, 12.08, h, 14.57, i % 2 ? 0x556973 : 0x485664);
      trim.block(x, h - .42, z, 12.4, 1.13, 14.98, metal);
      trim.block(x, h + 1.34, z, 9.87, 2.64, 12.83, glass);
      if (i % 3 === 1) trim.block(x, h + 4.7, z, .41, 8.22, .45, chalk);
      for (let j = 3; j < h - 2; j += compact ? 8 : 4) {
        const u = x + Math.cos(j + i) * 2.91;
        lamps.block(u, j, z - 7.33 * s, 5.11, .74, .25, (i + j) % 3 === 1 ? warm : 0x86afb5);
        if (!compact && (i + j) % 2 === 0) {
          lamps.block(x - Math.sign(x) * 6.1, j, z + 1.71, .25, .69, 6.14, 0xb0c6ce);
        }
      }
    }
  }
}

export function duneGallery(trim: VenueTrim, lamps: VenueTrim, compact: boolean, band: Band) {
  band(trim, -.3, 2.47, .16, .29, blue);
  band(trim, -.34, 2.67, .17, .09, ivory);
  band(trim, 16.54, 11.97, .41, .33, ink);
  for (const side of signs) for (const k of signs) {
    // Raised planters line the straight wall, stopping before the tunnels.
    const x = side * 14.24, z = 4.51 * k;
    trim.block(x, 2.78, z, .47, .26, 7.53, ivory);
    trim.block(x, 2.98, z, .45, .22, 7.48, 0x446937);
    for (let j = 0; j < (compact ? 7 : 14); j++) {
      const u = z - 3.49 + 7.01 * j / (compact ? 7 : 14);
      trim.block(x - side * .12, 3.08, u, .29, .11 + .09 * Math.sin(u) ** 2, .31, j % 3 ? chalk : plum);
    }
  }
  duneWalls(trim, lamps, compact);
  towerBases(trim, lamps, compact);
  paving(trim, lamps, compact);
}

export function duneRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const sx of signs) for (const sz of signs) {
    const at = rig(sx, sz);
    const h = duneBank(sx, sz)[1];
    for (const s of signs) {
      const u = s * 3.83;
      roof.beam(at(u, 19.74, .3), at(u, h + 1.19, .3), .29, .31, ivory, true);
      roof.beam(at(u, 19.73, 4.92), at(u, h + .29, .39), .24, .31, ivory);
      roof.beam(at(u, 23.4, 3.22), at(u, 24.76, .3), .19, .25, ivory);
      roof.beam(at(u, 20.94, .3), at(.41 * s, 19.82, .3), .13, .15, metal);
      roof.beam(at(s * 5.23, h - 1.15, .36), at(s * 5.23, h + 1.07, .36), .18, .21, ivory);
      roof.beam(at(s * 5.19, h + .81, .36), at(s * 5.8, h + .81, .36), .31, .25, metal);
      roof.beam(at(s * 5.51, h + .81, .14), at(s * 5.82, h + .81, .14), .22, .19, chalk, true);
    }
    for (const y of [h - 1.08, h + 1.05]) roof.beam(at(-5.39, y, .38), at(5.39, y, .38), .32, .27, ivory, true);
    roof.beam(at(-3.91, h, .38), at(3.91, h, .38), .57, .8, metal, true);
    roof.beam(at(-3.85, 21.21, .35), at(3.85, 21.21, .35), .22, .19, ivory);
    roof.beam(at(-3.73, 24.85, .33), at(3.73, 24.85, .33), .14, 7.12, ink, true);
    roof.beam(at(-3.63, 22.09, .21), at(3.63, 22.09, .21), .073, .14, aqua);
    for (let i = -4; i <= 4; i++) {
      const t = i * .83;
      if (!compact) {
        roof.beam(at(t, h, .34), at(t, h + 1.06, .34), .093, .115, ivory);
        roof.beam(at(t - .35, h, .078), at(t + .35, h, .078), .11, .6, chalk, true);
        roof.beam(at(t, h - 1.19, .22), at(-t, 21.38, .22), .054, .058, blue);
      }
      panel(at(t - .32, h - .28), at(t + .32, h + .28), 2.93, 1.64);
    }
  }
}
