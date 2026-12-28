import { floodRack, galleryBand } from './galleryDetails';
import { galleryFrames, standsProfile, type Band } from './upperDeck';
import { treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const steel = 0x737f8a, shell = 0xd6dad9, white = 0xeeece5, spar = 0x444f58;
const glass = 0x425e73, sapphire = 0x16639f, navy = 0x203276, amber = 0xf0af37;
const deck = standsProfile['lotus-stadium'];
const back = deck.inset + deck.rows * deck.tread;
const sides = [-1, 1], bays = 12;

function corner(i: number, y: number, setback = 0): Point {
  const angle = (i - .5) * 2 * Math.PI / bays;
  return [(59 + setback) * Math.sin(angle), y, (66 + setback) * Math.cos(angle)];
}

// Each of the twelve radial bays has a folded centre and four primary
// rakers. Work in the bay plane so the cut-out diamonds meet at the tips.
function face(i: number, t: number, y: number, setback = 0, fold = 0): Point {
  const push = setback + fold * (1 - Math.abs(t));
  const a = corner(i, y, push), b = corner(i + 1, y, push);
  return [(a[0] * (1 - t) + b[0] * (1 + t)) * .5, y, (a[2] * (1 - t) + b[2] * (1 + t)) * .5];
}

export function lotusGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.74, 0, 461, .81, 424, 0x698460);
  trim.block(0, -.24, 0, 131, .19, 147, 0xc1b8a8);
  band(trim, -.31, 2.46, .09, .21, sapphire);
  for (const frame of galleryFrames('lotus-stadium')) {
    const strip = galleryBand(trim, frame), { at, span, side } = frame;
    strip(13.04, .64, .27, 2.43, glass);
    strip(14.36, .35, 1.89, .45, shell);
    strip(14.84, -.41, .35, .67, sapphire);
    strip(15.24, -.44, .37, .08, white);
    strip(16.96, back + .42, .52, 10.68, 0x777d83);
    strip(22.26, back + .51, 2.06, .34, shell);
    const n = side ? 10 : 6;
    for (let j = 0; j < n; j++) {
      const u = span * ((j + .5) / n - .5);
      trim.beam(at(u, 11.76), at(u, 14.49), .72, .48, shell);
      trim.beam(at(u, 14.42, -.44), at(u, 15.31, -.44), .16, .17, steel);
      if (j % 2) {
        trim.beam(at(u - 1.38, 13.36, -.37), at(u + 1.38, 13.36, -.37), .18, .88, navy, true);
        trim.beam(at(u - .77, 13.31, -.48), at(u + .77, 13.31, -.48), .08, .11, white);
      }
    }
  }
  for (let i = 0; i < bays; i++) {
    const foot = (t: number, y: number) => face(i, t, y, -6);
    const top = (t: number) => face(i, t, 22.57, .15, 1.04);
    const course = (a: number, b: number, y: number) =>
      trim.beam(foot(a, y), foot(b, y), 1.37, .55, white, true);
    for (const s of sides) {
      trim.sheet(foot(0, 10.44), foot(s, 10.44), top(s), top(0), shell, steel);
      trim.beam(top(0), top(s), .42, .49, shell, true);
      trim.beam(face(i, 0, 22.7, .12, 1), face(i, s, 22.7), .56, .17, amber);
      const j = i % 3 ? 6 : 8;
      for (let u = 0; u < j; u += compact ? 2 : 1) {
        const t = s * u / j;
        trim.beam(foot(t, -.19), foot(t, 11.07), .68, .37, steel);
      }
    }
    for (const t of [-.84, -.31, .31, .84]) {
      trim.beam(face(i, t, -.3, -10.35), top(t), .85, .93, shell, true);
      trim.beam(face(i, t, 10.28, -5.22), top(t), .89, .98, white);
      trim.beam(face(i, t, 9.63, -6), face(i, t, 12.18, .54), .56, .58, steel);
    }
    course(-1, 1, 4.31);
    course(-1, 1, 10.61);
    trim.beam(foot(-1, 6.53), foot(1, 6.53), .38, 2.72, glass);
  }
  for (const s of sides) {
    // The screens attach to two opposing petals, above the last aisle.
    trim.block(0, 27.31, 59.5 * s, 9.83, 4.44, .73, navy);
    trim.block(0, 29.56, 59.48 * s, 10.31, .2, 1.25, shell);
    for (const k of sides) {
      trim.block(4.58 * k, 25.16, s * 59.68, .39, 8.36, .62, spar);
      trim.block(4.58 * k, 22.05, s * 58.1, .38, .33, 4.87, steel);
    }
    treeRow(trim, compact, 70 * s, -64, 0, 6.4, 21, 2.22);
    treeRow(trim, compact, -73, s * 80, 7.3, 0, 21, 3.14);
  }
}

function rig(i: number) {
  const origin = face(i, 0, 28.51, -24.15);
  const edge = face(i, 1, 28.51, -24.15);
  const len = Math.hypot(edge[0] - origin[0], edge[2] - origin[2]);
  const x = (edge[0] - origin[0]) / len, z = (edge[2] - origin[2]) / len;
  return (u: number, y: number, d = 0): Point => [origin[0] - u * x - d * z, y, origin[2] - u * z + d * x];
}

export function lotusBank(sx: number, sz: number): Point {
  const [x, y, z] = rig(2)(0, 28.51);
  return [sx * x, y, sz * z];
}

export function lotusRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (let i = 0; i < bays; i++) {
    const bottom = (t: number) => face(i, t, 22.57, .15, 1.04);
    const waist = (t: number) => face(i, t * .65, 27.73, 2.7, 1.39);
    const edge = (t: number) => face(i, t, 32.81, 4.7, 1.5);
    const lip = (t: number) => face(i, t, 29.34, -24.15);
    for (const s of sides) {
      // Open corners vent the gallery on either side of each petal.
      roof.sheet(bottom(0), bottom(s), waist(s), waist(0), shell, steel);
      roof.sheet(waist(0), waist(s), edge(s), edge(0), white, shell);
      roof.beam(bottom(s), waist(s), .42, .57, white);
      roof.beam(waist(s), edge(s), .42, .57, white);
      roof.beam(edge(0), edge(s), .72, .58, steel);
      roof.beam(lip(0), lip(s), .69, .68, spar);
      for (const t of [.31, .84]) {
        roof.beam(bottom(s * t), waist(s * t), .41, .46, steel);
        roof.beam(waist(s * t), edge(s * t), .41, .46, steel);
        roof.beam(waist(s * t), lip(s * t), .36, .49, spar);
        roof.beam(lip(s * t), edge(s * t), .74, .81, steel);
      }
      const count = compact ? 2 : 5;
      for (let j = 0; j < count; j++) {
        const a = j * s / count, b = (j + 1) * s / count;
        roof.sheet(edge(a), edge(b), lip(b), lip(a), white, 0xd3d0c7);
        roof.beam(edge(a), lip(a), .17, .21, 0x949999);
      }
    }
    const at = rig(i);
    for (const s of sides) roof.beam(at(4.3 * s, 28.77, .29), at(4.3 * s, 29.51, .29), .21, .26, steel);
    floodRack(roof, panel, at, 28.51, 11.26, 10, 1, spar);
  }
}
