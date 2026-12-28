import { radialPoint } from './bowlDetails';
import { floodRack } from './galleryDetails';
import { clubCourts, treeRow } from './venueGrounds';
import type { Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const bowl = bowls['hard-open-arena']!, rim = bowl.tiers[1].start;
const chalk = 0xf7f3e9, silver = 0xb9bfc0, zinc = 0x7b8286;
const iron = 0x394048, black = 0x20232a, glass = 0x334657, rust = 0xa53b2e;

export function riverbankBank(sx: number, sz: number): Point {
  return [19.05 * sx, 20.37, 13.2 * sz];
}

// An open air gap separates the club rooms from the fabric. The four
// red portal bents land outside the spectator ramp, not in the seats.
export function riverbankGallery(trim: VenueTrim, compact: boolean, band: Band) {
  band(trim, -.28, 2.49, .17, .31, black);
  band(trim, rim - .1, 5.71, .52, 12.02, 0x7c8185);
  band(trim, rim - .24, 11.64, 3.18, .36, silver);
  band(trim, rim - .57, 12.25, .17, .91, iron);
  band(trim, rim - .68, 12.78, .13, .08, silver);
  for (let i = 0; i < 52; i++) {
    const [x, z] = radialPoint(bowl, rim + .37, i / 52);
    trim.block(x, 5.76, z, .61, 11.97, .53, silver);
    const [u, v] = radialPoint(bowl, rim - .69, i / 52);
    trim.block(u, 12.31, v, .12, .91, .13, silver);
  }

  trim.block(0, -.67, 0, 480, .62, 480, 0x708565);
  trim.block(0, -.29, 0, 93, .18, 111, 0xbaa99a);
  for (const s of sides) {
    clubCourts(trim, 68 * s, -18, 2, 0x29699e, 0x205568);
    treeRow(trim, compact, 44 * s, -45, 0, 8, 12, 1.91);
    treeRow(trim, compact, -47, 58 * s, 7.8, 0, 13, 2.33);
    // A few staggered apartment blocks beyond the river-side approach.
    for (let j = -3; j <= 3; j++) {
      const h = 31 + 12 * Math.sin(j + .56 * s);
      const x = 21 * j, z = s * (98 + 23 * Math.sin(j + s));
      trim.block(x, h / 2 - .41, z, 17, h, 13.3, j % 2 ? 0xb09c88 : 0x8598a7);
      trim.block(x, h + .47, z, 9.42, 1.92, 6.8, zinc);
      for (let y = 8; y < h; y += compact ? 6.4 : 3.2)
        trim.block(x + s * 1.44, y, z - s * 6.65, 13.01, 1.21, .24, glass);
    }
    trim.block(0, 11.64, 43.92 * s, 31.4, .43, 6.9, silver);
    trim.block(0, 13.71, 45.38 * s, 31.09, 3.85, 3.34, glass);
    trim.block(0, 15.74, 43.9 * s, 32.42, .47, 7.31, 0x787470);
    trim.block(0, 15.62, 40.23 * s, 32.44, .72, .27, 0x4b4947);
    trim.block(0, 12.43, 41.6 * s, 30.97, .74, .22, 0x435468);
    trim.block(0, 12.87, 41.6 * s, 30.97, .09, .24, silver);
    for (let j = -8; j <= 8; j++) {
      trim.block(j * 1.93, 13.64, 43.62 * s, .079, 3.9, .21, zinc);
      if (j % 2 === 0) {
        if (Math.abs(j) > 2) trim.block(j * 1.93, 13.63, 41.22 * s, .21, 3.89, .24, silver);
        trim.block(j * 1.93, 5.74, 45 * s, .51, 11.94, .61, zinc);
      }
    }
    // Permanent enclosures for the high replay displays.
    trim.block(0, 13.98, s * 41.11, 7.28, 3.26, .48, black);
    for (const k of sides) {
      trim.block(k * 15.38, 13.69, 44 * s, .66, 3.9, 6.06, rust);
      for (const z of [15.84, 36.96]) {
        trim.block(s * 34.8, 7.86, k * z, 1.38, 16.39, 1.62, rust);
        trim.block(s * 34.8, 15.69, k * z, 1.66, .48, 2.24, silver);
        const seatEdge = z > 20 ? 28.32 : 33.69;
        trim.beam([s * 34.8, 9.03, k * z], [s * seatEdge, 11.59, k * (z - 5.31)], .52, .55, iron);
      }
    }
  }
}

// Bowstring fabric of varying span. The small rise along the building
// and larger crossfall make the inner edges and tied ribs concentric.
function lens(u: number, v: number, offset = 0): Point {
  const span = 4.8 + 13.5 * (1 - v * v);
  return [u * span, 25.32 + 1.58 * (1 - v * v) + span * .232 * (1 - u * u) + offset, v * 52.8];
}

export function riverbankRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const strips = compact ? 6 : 10;
  for (let i = -10; i <= 10; i++) {
    const v = i / 10, next = (i + 1) / 10;
    const tie = (u: number): Point => lens(u, v, -.37 - (lens(u, v)[1] - lens(1, v)[1]) * .82);
    for (let j = 0; j < strips; j++) {
      const a = 2 * j / strips - 1, b = a + 2 / strips;
      if (i < 10) roof.sheet(lens(a, v), lens(a, next), lens(b, next), lens(b, v), chalk, 0xfff2dc);
      roof.beam(lens(a, v, -.14), lens(b, v, -.14), .21, .21, zinc);
      roof.beam(tie(a), tie(b), .12, .12, silver);
      if (j) roof.beam(tie(a), lens(j % 2 ? b : a, v), .054, .055, iron);
    }
    for (const s of sides) {
      const outer = (z: number): Point => [s * 42.22, 23.69, z * 52.8];
      const edge = (z: number, h = 0) => lens(s, z, h);
      if (i < 10) {
        const a = edge(v), b = edge(next);
        roof.sheet(a, b, outer(next), outer(v), silver, zinc);
        roof.beam(a, b, .83, .58, chalk);
        roof.beam(edge(v, -1.31), edge(next, -1.31), .42, .36, zinc);
        roof.beam(edge(v, -1.31), b, .12, .135, silver);
        roof.beam(outer(v), outer(next), .42, .7, silver);
        roof.beam([34.8 * s, 20.97, a[2]], [34.8 * s, 20.97, b[2]], .44, .47, zinc);
        roof.beam([34.8 * s, 20.97, a[2]], [34.8 * s, 24.18, b[2]], .27, .27, silver);
      }
      const p: Point = [s * 34.8, 20.97, v * 52.8];
      roof.beam(edge(v), outer(v), .28, .52, zinc);
      roof.beam(edge(v, -1.31), p, .25, .28, silver);
      roof.beam(p, outer(v), .21, .26, zinc);
      roof.beam(p, [s * 34.8, 24.12, p[2]], .29, .24, silver);
      if (Math.abs(i) === 3 || Math.abs(i) === 7) {
        roof.block(p[0], 18.37, p[2], 1.29, 5.11, 1.57, rust);
        for (const k of sides) roof.beam([p[0], 17.1, p[2]], [p[0], p[1], p[2] + k * 4.61], .44, .49, zinc);
      }
    }
  }
  for (const s of sides) {
    // A separate service bridge and acoustic baffles hang between
    // the steel wing and the last row, leaving a continuous sky slit.
    roof.block(s * 22.2, 21.04, 0, .31, .25, 79.2, zinc);
    roof.block(s * 22.2, 23.51, 0, .31, .36, 79.2, silver);
    roof.block(s * 25.58, 19.96, 0, .32, 1.81, 76.35, black);
    roof.block(s * 19.46, 20.95, 0, .91, .22, 48.42, iron);
    for (let j = -7; j <= 7; j++) {
      const z = 5.28 * j;
      const span = lens(1, j / 10);
      const eave = span[1] + (23.69 - span[1]) * (22.2 - span[0]) / (42.22 - span[0]);
      roof.beam([s * 22.2, 21.04, z], [s * 22.2, eave, z], .19, .2, silver);
      roof.beam([s * 22.2, 21.04, z], [s * 25.58, 20.69, z], .23, .21, iron);
      if (j < 7) roof.beam([s * 22.2, 21.04, z], [s * 22.2, 23.51, z + 5.28], .2, .19, silver);
      if (Math.abs(j) < 5) roof.beam([s * 22.2, 21.04, z], [s * 19.46, 20.95, z], .24, .21, zinc);
    }
    for (const k of sides) {
      const [x, h, z] = riverbankBank(s, k);
      floodRack(roof, panel, (u, y, d) => [x + s * d, y, z + s * u], h, 20.88, 18, 1, iron);
    }
  }
}
