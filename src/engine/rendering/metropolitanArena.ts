import { floodRack, galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';
import { clubCourts, treeRow } from './venueGrounds';

const signs = [-1, 1];
const blue = 0x18345c, navy = 0x122139, zinc = 0x8691a0, porcelain = 0xe2e4dc;
const iron = 0x496077, glass = 0x1e303e, deck = standsProfile['metropolitan-hard'];
const rear = deck.inset + deck.rows * deck.tread, top = deck.base + (deck.rows - 1) * deck.rise;
type Metropolitan = 'metropolitan-open' | 'metropolitan-hard';

/** Two narrow boxes between the courtside stand and the steep upper
 * sections. Both eras use the same seated positions and access galleries. */
export function metropolitanGallery(trim: VenueTrim, lamps: VenueTrim, compact: boolean, band: Band, style: Metropolitan) {
  const open = style === 'metropolitan-open';
  trim.block(0, -.84, 0, 380, .74, 412, 0x637d56);
  trim.block(0, -.445, 0, 165, .42, 177, 0xadb4ae);
  for (const s of signs) {
    treeRow(trim, compact, 78 * s, -74, 0, 9, 17, 1.43);
    clubCourts(trim, 110 * s, -23, 2, 0x305281, 0x193655);
    clubCourts(trim, 110 * s, 23, 2, 0x305281, 0x193655);
    trim.block(0, -.3, s * 93, 164, .22, 8.3, 0xd9d4c6);
    trim.block(s * 86, -.32, 0, 6.4, .23, 195, 0xc7c2b5);
    if (!open) for (const k of signs) for (const [x, z] of [[69, 36], [30, 75]]) {
      trim.block(x * s, 15.57, z * k, 1.68, 31.56, 1.62, zinc);
      trim.block(x * s, .98, z * k, 2.98, 2.28, 3.08, 0xb3b7ba);
      for (const y of [8.7, 18, 27]) trim.block(x * s, y, z * k, 1.85, .4, 1.86, iron);
    }
  }
  band(trim, -.19, 2.41, .148, .18, blue);
  band(trim, 16.49, 12.19, .27, .70, blue);
  band(trim, 16.49, 12.56, .29, .063, zinc);
  for (const frame of galleryFrames(style)) {
    const { at, span, end } = frame;
    const rail = galleryBand(trim, frame);
    const rim = galleryEdge(span, rear);
    // Deep concrete spandrels. End screens sit on the structure, clear
    // of the last row, even when the overhead apparatus is cut away.
    rail(top + 1.95, rear + .31, .57, 1.75, open ? 0xc2b6a4 : zinc);
    rail(top + 2.89, rear + .31, .76, .17, porcelain);
    rail(top - .9, rear + .32, .64, 1.87, 0xaeada7);
    if (end) {
      trim.beam(at(-6.96, 36.85, rear - .15), at(6.96, 36.85, rear - .15), .85, 6.08, navy, true);
      for (const s of signs) trim.beam(at(4.6 * s, 32.45, rear + .35), at(4.6 * s, 39.66, rear + .35), .3, .47, zinc);
    }
    for (const [i, y, d] of [[0, 14.06, 0], [1, 16.88, 1.16]]) {
      rail(y - 1.42, d - .07, .51, 2.84, navy);
      rail(y - .27, d - .42, 1.37, .44, zinc);
      rail(y + .15, d - .58, .22, .41, blue);
      rail(y + .54, d - .58, .085, .061, porcelain);
      rail(y - 1.64, d - .36, .14, 1.62, glass);
      const count = Math.ceil(span / 4), w = galleryEdge(span, d - .47);
      for (let j = 0; j < count; j++) {
        const t = w * (2 * j / count - 1);
        trim.beam(at(t, y - 2.72, d - .47), at(t, y + .55, d - .47), .135, .14, zinc);
        if ((j + i) % 3) lamps.beam(at(t + .29, y - .94, d - .44), at(t + 2.25, y - .94, d - .44),
          .048, .083, (j + i) % 2 ? 0xffd69b : 0xd7e5fd);
        if (!compact) trim.beam(at(t, y - 2.54, d - .46), at(t + 1.05, y - 1.15, d - .46), .06, .077, iron);
      }
    }
    rail(18.10, 1.83, .23, 2.21, glass);
    rail(19.52, 1.18, 2.52, .62, blue);
    rail(19.62, -.11, .11, .82, 0x1d4c82);
    galleryBand(lamps, frame)(19.25, -.185, .06, .064, 0x72c8fd);
    // Ground the upper terrace in a separate pedestrian concourse.
    const bays = Math.ceil(rim / 4);
    for (let i = 0; i < bays; i++) {
      const t = rim * (2 * i / bays - 1);
      trim.beam(at(t, -.27, rear + .37), at(t, top + 1.32, rear + .37), .63, .73, 0xb6bdc2);
      trim.beam(at(t, 9.16, rear + .37), at(t + 2 * rim / bays, 19.02, rear + .37), .38, .38, iron);
    }
    for (const h of [9.16, 19.02]) rail(h, rear + .45, 1.56, .66, porcelain);
  }
  // Flanking flower tubs leave the unlettered central backdrop intact.
  for (const x of [-7.92, 7.92]) for (const z of [-22.48, 22.48]) {
    trim.block(x, .43, z, 1.33, .86, .63, blue);
    trim.block(x, .89, z, 1.41, .15, .66, navy);
    for (let j = 0; j < (compact ? 13 : 23); j++) {
      const a = j * 2.4, h = 1.16 + .14 * Math.cos(j * .65);
      const p: Point = [x + .62 * Math.sin(a), h, z + .29 * Math.cos(a)];
      trim.beam([x + .38 * Math.sin(a), .91, z], p, .15, .162, 0x384e31);
      trim.block(...p, .16, .13, .16, j % 3 ? 0xe68f33 : 0xcd3f29);
    }
  }
}

/** Open bowl with a row of flagpoles and outboard floodlight gantries. */
export function openBowlBank(sx: number, sz: number): Point {
  return [sx * (deck.x + rear - .64), 39.78, 14 * sz];
}

export function openBowlRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const frame of galleryFrames('metropolitan-open')) {
    const { at, span, side, end } = frame;
    const n = side || end ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const t = galleryEdge(span, rear) * ((2 * i + 1) / n - 1);
      if (end && Math.abs(t) < 7) continue;
      roof.beam(at(t, top + 2.34, rear + .44), at(t, 40.13, rear + .44), .13, .125, zinc, true);
      const flag = (u: number, v: number): Point => at(t + u, 39.87 + v - .05 * u, rear + .44 + .23 * Math.sin(u * 2));
      for (const u of [0, .9]) roof.sheet(flag(u, 0), flag(u, -.89), flag(u + .9, -.89), flag(u + .9, 0),
        i % 2 ? blue : 0x1d7a86, i % 2 ? 0x244877 : 0x156577);
    }
    if (end) continue;
    for (const sign of side ? signs : [1]) {
      const z = side ? sign * 14 : 0;
      const mount = (u: number, y: number, d: number) => at(z - u, y, rear - .64 + d);
      for (const s of signs) {
        roof.beam(mount(5.1 * s, 34, 1.1), mount(5.1 * s, 40.77, 1.1), .31, .32, zinc);
        roof.beam(mount(5.1 * s, 37.22, 1.1), mount(4.29 * s, 39.78, .43), .19, .18, iron);
      }
      floodRack(roof, panel, mount, 39.78, 11.8, compact ? 6 : 10, 3);
    }
  }
}

// An independent octagonal frame surrounds the upper bowl. Two barrel
// vaults park above the wings, leaving a 76 m square of unobstructed sky.
const clear = 38;
export function metropolitanBank(sx: number, sz: number): Point {
  return [sx * (clear - .91), 41.3, 19 * sz];
}

export function metropolitanRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const count = compact ? 10 : 16;
  for (const k of signs) for (const side of [true, false]) {
    const outer = side ? 69 : 75, half = 105 - outer;
    const at = (t: number, y: number, d: number): Point => side ? [k * d, y, t] : [t, y, k * d];
    const edge = (r: number, h = 0, d = 0) => at(r * clear, 49.5 - 4.5 * r * r + h, clear + d);
    const foot = (r: number, h = 0) => at(r * half, 38.81 + h, outer);
    for (let i = 0; i < count; i++) {
      const a = 2 * i / count - 1, b = a + 2 / count, c = (a + b) / 2;
      const fabric = i % 2 ? 0xe9e9e2 : 0xe3e3de;
      roof.sheet(edge(a), edge(b), foot(b), foot(a), fabric, fabric);
      roof.beam(foot(a), foot(b), .81, .79, porcelain);
      roof.beam(edge(a), edge(b), .81, .8, porcelain);
      roof.beam(edge(a, -4.41, .18), edge(b, -4.41, .18), .63, .63, porcelain);
      roof.beam(edge(a, -4.41, .18), edge(c), .36, .34, porcelain);
      roof.beam(edge(c), edge(b, -4.41, .18), .36, .34, porcelain);
      roof.beam(foot(a, -.41), edge(a, -.32), .27, .54, zinc);
      roof.beam(foot(a, -.41), edge(c, -4.41), .29, .31, porcelain);
      roof.beam(foot(a, -.43), foot(b, -.43), .54, .61, zinc);
      if (!compact) {
        roof.beam(edge(a, -4.41, .18), edge(b, -.34, 6.23), .26, .23, iron);
        roof.beam(foot(b, -.48), edge(c, -4.41), .24, .24, porcelain);
      }
      if (!side) continue;
      // Parked sliding panels overlap the perimeter, visibly separate
      // from the lower ring on both the interior and the skyline.
      const leaf = (t: number, d: number, h = 0) => edge(t, 2.04 + h, d);
      for (const d of [0, 19]) {
        roof.sheet(leaf(a, d), leaf(a, d + 19), leaf(b, d + 19), leaf(b, d), fabric, fabric);
        roof.beam(leaf(a, d, .12), leaf(b, d, .12), .25, .26, zinc);
        if (i % 2 === 0) roof.beam(leaf(a, d, .16), leaf(a, d + 19, .16), .16, .17, zinc);
      }
      roof.beam(leaf(a, 38), leaf(b, 38), .5, .69, porcelain);
      roof.beam(edge(a), leaf(a, 0), .36, .38, zinc);
      roof.beam(leaf(a, 38), foot(a), .38, .34, zinc);
    }
    for (const s of signs) {
      roof.beam(foot(s, -.33), edge(s), .64, .72, porcelain);
      // Eight columns begin on the apron. The upper forks are cut away
      // with the roof, while the lower supports stay in the stadium.
      const anchor = at(s * half, 31.34, outer);
      roof.beam(anchor, foot(s), 1.68, 1.62, zinc, true);
      roof.beam(anchor, foot(s * .72), .83, .76, porcelain);
      roof.beam(anchor, edge(s, -4.41), .66, .74, porcelain);
      if (side) {
        roof.beam(edge(s, 2.04), edge(s, 2.04, 38), .6, .72, zinc);
        // Separate tracks at the two ends carry both parked leaf edges.
        roof.beam(edge(s, 1.45), edge(s, 1.45, 38), .74, .24, iron);
        roof.beam(edge(s, 1.45, 38), foot(s, -.23), .61, .79, porcelain);
        for (let h = 0; h < 4; h++) {
          const start = 9.5 * h, mid = start + 4.75;
          roof.beam(edge(s, 1.39, start), edge(s, -.25, mid), .19, .19, zinc);
          roof.beam(edge(s, -.25, mid), edge(s, 1.39, start + 9.5), .19, .19, zinc);
          roof.beam(edge(s, -.25, start), edge(s, -.25, start + 9.5), .22, .38, porcelain);
        }
      }
      const d = clear - .91;
      const mount = (u: number, y: number, depth: number) => at(19 * s + (side ? k : -k) * u, y, d + depth);
      floodRack(roof, panel, mount, 41.3, 14.8, compact ? 7 : 11, 2);
      for (const v of [-6, 6]) {
        const r = mount(v, 41.3, 0), t = side ? r[2] : r[0];
        roof.beam(mount(v, 41.3, .33), edge(t / clear, -4.36), .24, .22, zinc);
      }
    }
  }
  for (const sx of signs) for (const sz of signs) {
    const a: Point = [sx * 69, 38.81, sz * 36], b: Point = [sx * 30, 38.81, sz * 75];
    const ridge: Point = [sx * clear, 45, sz * clear];
    roof.sheet(a, b, ridge, ridge, 0xe5e6df, 0xe5e6df);
    roof.beam(a, b, .94, .86, porcelain);
    for (let i = 1; i < 8; i++) {
      const p: Point = [sx * (69 - 39 * i / 8), 38.81, sz * (36 + 39 * i / 8)];
      roof.beam(p, ridge, .265, .32, zinc);
    }
  }
}
