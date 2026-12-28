import { cornerSteps, floodRack, galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const chalk = 0xe1e0d4, mint = 0x6aa69c, pine = 0x1a4943, dark = 0x233837;
const stone = 0xb7ada1, brass = 0xb49b6e, zinc = 0x838a89, pane = 0x374d55;
const sides = [-1, 1];
const { x, z, rows, inset, tread, base, rise } = standsProfile['classic-clay'];
const back = inset + rows * tread;
const crest = base + rise * (rows - 1) + 1.24;

export const classicFlags = { z: z + back, base: crest + .09, spacing: 3.92 };
export const classicBank = (sx: number, sz: number): Point => [sx * (x + back + .08), 26.17, sz * 21.6];

// The first two loges sit inside the shared lower rake. Align the upright
// partitions to actual voids between the rows, leaving stairs and gates free.
function loges(trim: VenueTrim, band: Band) {
  band(trim, -.26, 2.3, .13, .39, mint);
  band(trim, -.28, 2.52, .16, .076, pine);
  for (const side of sides) for (const end of sides) {
    for (const [first, last] of [[.83, 7.01], [8.69, 15.39]]) {
      for (const row of [3, 6]) {
        const u = (12.2 + row * .78) * side;
        const v = (first + last) * .5 * end, h = 2.47 + .39 * row;
        trim.block(u, h + .22, v, .073, 1.02, last - first, pine);
        trim.block(u, h + .74, v, .087, .05, last - first, brass);
        trim.block(u - .046 * side, h + .55, v, .035, .16, last - first, dark);
      }
      for (const v of [first, last]) {
        for (let i = 0; i < 6; i++) {
          const h = 2.47 + .39 * i;
          trim.block(side * (12.59 + .78 * i), h + .36, end * v, .79, .72, .064, pine);
        }
        trim.beam([side * 12.2, 3.22, end * v], [side * 16.88, 5.56, end * v], .071, .088, brass);
      }
    }
    // Camera recesses beneath the end boxes are deliberately low and dark.
    trim.block(side * 5.45, .31, end * 23.024, 2.51, .51, .08, dark);
    trim.block(side * 5.45, .58, end * 23.01, 2.62, .079, .18, pine);
  }
}

// A deep cantilever separates the original concrete terraces from the
// rebuilt upper rake. The shadow line and visible soffit ribs run all
// the way round the bowl, turning at the splayed stair landings.
export function classicGallery(trim: VenueTrim, compact: boolean, band: Band) {
  loges(trim, band);
  trim.block(0, -.53, 0, 764, .45, 764, 0x527054);
  trim.block(0, -.29, 0, 117, .18, 136, 0xc1b2a1);
  clubCourts(trim, -85.4, 12, 2, 0xb05433, pine);
  clubCourts(trim, 79, -14, 1, 0xb05433, pine);
  clubCourts(trim, 2, 94, 5, 0xb05433, pine);
  clubCourts(trim, -86, -33, 2, 0xaf5637, pine);
  clubCourts(trim, 80, 30, 1, 0xaf5637, pine);
  for (const k of sides) {
    trim.block(k * 63, -.2, 0, 3.4, .17, 274, 0xada79c);
    trim.block(0, -.18, k * 72, 271, .15, 3.23, 0xc2ae92);
    treeRow(trim, compact, -49, k * 122, 9.13, 0, 12, 1.82);
    treeRow(trim, compact, k * 111, -55, 0, 8.71, 13, 2.16);
    treeRow(trim, compact, k * 58, -59, 0, 8.5, 15, 1.97);
    treeRow(trim, compact, -51, k * 68, 8.5, 0, 13, 1.74);
    trim.block(0, -.19, k * 64.9, 115, .079, 3.42, stone);
    // Glazed commentary boxes straddle the two sidelines. Keep the
    // shoulders lower than the central clock, with a view to open sky.
    const line = x + back;
    trim.block(k * (line + 2.17), 25.59, 0, 4.16, .32, 29.25, stone);
    trim.block(k * (line + 3.97), 27.12, 0, .21, 3.15, 28.36, zinc);
    trim.block(k * (line + .27), 27.83, 0, .58, 4.47, 10.12, dark);
    trim.block(k * (line + 1.85), 30.13, 0, 4.68, .24, 10.37, chalk);
    for (const s of sides) {
      trim.block(k * (line + .22), 26.94, s * 9.68, .22, 2.74, 9.22, pane);
      trim.block(k * (line + .06), 26.12, s * 9.68, .24, .71, 9.25, mint);
      trim.block(k * (line + 1.77), 28.4, s * 9.7, 5.06, .16, 9.61, chalk);
      for (let j = 0; j <= 5; j++) {
        const u = s * (5.07 + j * 1.84);
        trim.block(k * (line + .07), 27.36, u, .147, 2.11, .15, chalk);
        if (j % 2) trim.beam([k * line, 23.46, u], [k * (line + 3.63), 25.49, u], .23, .23, zinc);
      }
      for (const d of [5, 14.23]) trim.block(k * (line + 2.07), 27.03, s * d, 4, 2.75, .15, zinc);
      trim.block(k * (line + 2), 29.12, s * 5.05, 4, 1.87, .16, zinc);
    }
  }
  band(trim, 19.08, 12.02, .12, 1.04, pine);
  band(trim, 19.08, 12.59, .16, .083, brass);
  for (const frame of galleryFrames('classic-clay')) {
    cornerSteps(trim, frame, 'classic-clay');
    const { at, span, side, end } = frame;
    const strip = galleryBand(trim, frame);
    strip(12.56, .44, .41, 2.16, pane);
    strip(11.96, .12, .35, .95, pine);
    strip(14.09, -.9, 4.05, .39, stone);
    strip(14.09, -2.94, .19, .64, mint);
    strip(14.47, -2.96, .26, .12, chalk);
    strip(13.72, -2.91, .16, .11, pine);
    strip(14.85, .82, .16, .74, pine);
    strip(15.26, .84, .17, .078, brass);
    const n = side ? 14 : end ? 10 : 4;
    for (let i = 0; i < n; i++) {
      const t = span * ((i + .5) / n - .5);
      trim.beam(at(t, 11.43), at(t, 13.97), .26, .23, chalk);
      trim.beam(at(t, 13.44), at(t, 13.83, -2.91), .24, .25, zinc);
      trim.beam(at(t, 14.23, -.38), at(t, 14.26, -3.3), .19, .16, dark);
    }
    // The corner landings have no press boxes. Intermittent metal stairs
    // mount the outer walls below them, clear of the field of play.
    const outer = galleryEdge(span, back);
    strip(22.99, back + .22, .44, 4.76, stone);
    strip(21.23, back + .5, .24, 1.04, pane);
    strip(25.4, back + .37, .94, .22, chalk);
    for (let j = 0; j <= n; j++) {
      const t = outer * (2 * j / n - 1);
      trim.beam(at(t, -.24, back + .4), at(t, 25.43, back + .4), .39, .61, chalk);
      if (j < n && !compact) trim.beam(at(t, 12.21, back + .35), at(t + 2 * outer / n, 20.69, back + .35), .24, .24, stone);
    }
    if (side || end) continue;
    for (let i = 0; i < 4; i++) {
      const dir = i % 2 ? 1 : -1, h = i * 2.93;
      const u = (t: number, y: number, d: number) => at(3.22 * (t * 2 - 1) * dir, h + y, back + d);
      const steps = compact ? 10 : 16;
      for (let j = 0; j < steps; j++) {
        const a = j / steps, b = (j + 1) / steps;
        trim.beam(u(a, b * 2.93, 1.83), u(b, b * 2.93, 1.83), 1.59, .14, zinc);
      }
      trim.beam(u(.95, 2.93, 1.7), u(1.24, 2.93, 1.7), 2.04, .23, stone, true);
      for (const d of [1.08, 2.58]) {
        trim.beam(u(0, -.11, d), u(1, 2.82, d), .16, .31, zinc);
        trim.beam(u(0, 1.11, d), u(1, 4.04, d), .077, .074, chalk);
        for (let j = 0; j <= 4; j++) trim.beam(u(j / 4, j * .7325, d), u(j / 4, j * .7325 + 1.13, d), .064, .061, zinc);
      }
    }
    for (const k of sides) {
      const t = 4.35 * k;
      trim.beam(at(t, -.24, back + 2.53), at(t, 11.84, back + 2.53), .3, .33, chalk);
      trim.beam(at(t, 11.65, back + 2.17), at(t, 11.65, 3.46), 1.38, .31, stone);
    }
  }
}

// An open skyline with pennants. Short lamp banks sit on the side
// parapets for optional night play, away from the unobstructed ends.
export function classicRim(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const sx of sides) for (const sz of sides) {
    const [u, h, v] = classicBank(sx, sz);
    const at = (t: number, y: number, d: number): Point => [u + sx * d, y, v + sx * t];
    roof.beam(at(-3.72, 26.61, .27), at(3.72, 26.61, .27), .86, .13, chalk, true);
    for (const t of [-3, 0, 3]) roof.beam(at(t, 25.4, .54), at(t, 26.57, .54), .16, .21, zinc);
    floodRack(roof, panel, at, h, 7.22, compact ? 10 : 14, 1, pine);
  }
}
