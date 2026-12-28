import type { Group } from 'three';
import { FixtureBatch } from './fixtureBatch';
import { cornerSteps, floodRack, galleryBand } from './galleryDetails';
import { cornerFrame, galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const indigo = 0x223855, slate = 0x2a333c, silver = 0xb7c0c0;
const green = 0x183929, ivory = 0xe3e1cf, glass = 0x364b51, steel = 0x69767c, zincBlue = 0x77848b;

const { x, z, cut, inset, rows, tread } = standsProfile['houston-hard'];
const depth = inset + rows * tread;
const setback = depth + .85;
const mast = (sx: number, sz: number) =>
  cornerFrame(sx, sz, x - cut / 2 + setback * Math.SQRT1_2, z - cut / 2 + setback * Math.SQRT1_2);
export const houstonBank = (sx: number, sz: number) => mast(sx, sz)(0, 27.18, -1.37);

// Narrow yellow border in front of dark evergreens, well away from
// the player entrances and floor displays. One draw for all the leaves.
function planting(root: Group, trim: VenueTrim, compact: boolean) {
  const batch = new FixtureBatch();
  for (const k of sides) for (const s of sides) {
    const n = compact ? 20 : 32;
    for (const side of [false, true]) {
      const at = (t: number, h: number, d: number): Point =>
        side ? [k * (13.73 + d), h, s * (12.68 + 2.65 * t)] : [s * (1.03 + 5.32 * t), h, k * (22.74 + d)];
      trim.beam(at(0, .084, 0), at(1, .084, 0), .68, .17, green, true);
      trim.beam(at(0, .185, .04), at(1, .185, .04), .53, .14, 0x324021);
      for (let j = 0; j < n; j++) {
        const t = (j + .5) / n;
        const [a, y, b] = at(t, .43 + .061 * Math.sin(j * 14.8), .10 * Math.sin(j * 29));
        batch.panel([a - .17, y - .25, b - .1], [a - .12, y - .11, b + .19],
          [a + .19, y, b + .03], [a + .09, y - .064, b - .23], j % 3 ? 0x426c27 : 0x58803c, .42);
        const [u, h, v] = at(t, .249 + .025 * Math.cos(j), -.26);
        batch.panel([u - .11, h, v], [u, h - .052, v + .071],
          [u + .081, h, v], [u, h + .064, v - .077], j % 4 ? 0xedc23b : 0xffdf72, .72);
      }
    }
  }
  batch.addTo(root, 'Club border beds');
}

// The short upper bleachers use an exposed frame. Leave daylight between
// the verticals, with two flights of steel stairs at each corner.
export function houstonGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  planting(root, trim, compact);
  trim.block(0, -.53, 0, 764, .48, 764, 0x45613f);
  trim.block(0, -.29, 0, 103, .27, 122, 0x9f9584);
  clubCourts(trim, 75, -29, 2, 0x986048, green);
  clubCourts(trim, 75, 12, 2, 0x986048, green);
  clubCourts(trim, -83, 8, 2, 0x547e68, green);
  clubCourts(trim, -83, -33, 2, 0x547e68, green);
  for (const k of sides) {
    trim.block(k * 59, -.22, 0, 3.74, .17, 233, 0xb6b3a1);
    trim.block(0, -.23, k * 61.5, 276, .14, 3.94, 0xc4c0af);
    treeRow(trim, compact, k * 107, -52, 0, 10.81, 12, 2.6);
    // A row of square, white-peaked hospitality tents along both walks.
    for (let j = -4; j <= 4; j++) {
      const u = 8.94 * j, v = k * 76;
      trim.block(u, 1.24, v, 7.55, 2.92, 7.55, ivory);
      trim.block(u, 1.09, v - k * 3.8, 5.68, 2.45, .12, glass);
      for (let i = 0; i < 4; i++) {
        const corner = (angle: number, r: number, y: number): Point =>
          [u + Math.cos(angle * Math.PI / 2 + Math.PI / 4) * r, y, v + Math.sin(angle * Math.PI / 2 + Math.PI / 4) * r];
        trim.sheet(corner(i, 5.73, 2.64), corner(i + 1, 5.73, 2.64),
          corner(i + 1, .063, 5.42), corner(i, .063, 5.42), ivory, 0xf1ebdc);
      }
    }
    treeRow(trim, compact, k * 53, -50, 0, 8.2, 14, 2.44);
    treeRow(trim, compact, -40, k * 65, 8.25, 0, 11, 2.17);
    // White handrails and separate dark green returns at the edges
    // of the long blue padding.
    for (const s of sides) {
      const v = k * (10.7 + s * 1.61);
      trim.block(k * 13.99, 1.12, v, .25, 2.26, .37, green);
      trim.block(k * 13.99, 2.29, v, .28, .063, .37, ivory);
      trim.block(s * 14, 2.38, k * 10.7, .39, .32, 3.54, green);
    }
    const end = k * (z + depth);
    trim.block(0, 21.93, end - k * .15, 9, 4.06, .58, indigo);
    trim.block(0, 23.99, end - k * .14, 9.31, .19, .77, ivory);
    trim.block(0, 19.86, end - k * .14, 9.14, .12, .78, silver);
    for (const u of [-3.48, -1.16, 1.16, 3.48]) {
      trim.block(u, 20.93, end + k * .29, .27, 6.05, .4, steel);
      trim.beam([u, 22.28, end + k * .32], [u, 13.15, end + k * 2.3], .19, .17, steel);
      trim.block(u, 6.59, end + k * 2.3, .23, 13.39, .29, steel);
    }
  }
  band(trim, -.32, 2.382, .22, .39, green);
  band(trim, -.28, 2.61, .16, .092, ivory);
  band(trim, 16.67, 12.03, .14, .56, green);
  band(trim, 16.67, 12.49, .098, .073, ivory);
  for (const frame of galleryFrames('houston-hard')) {
    cornerSteps(trim, frame, 'houston-hard');
    const { at, span, side, end } = frame;
    const strip = galleryBand(trim, frame);
    strip(12.63, .69, .38, 2.08, side ? glass : green);
    strip(13.74, -.11, 2.61, .21, silver);
    strip(13.84, -1.45, .18, .44, green);
    strip(14.41, .35, .23, .97, indigo);
    strip(14.97, .35, .16, .11, ivory);
    strip(18.11, depth + .33, .88, .26, steel);
    strip(19.47, depth + .26, .73, .13, ivory);
    const w = galleryEdge(span, depth);
    const n = side ? 10 : end ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const t = span * (i / n - .5);
      trim.beam(at(t, 11.69, .22), at(t, 13.74, .22), .21, .29, ivory);
      trim.beam(at(t, 12.47, .28), at(t, 13.71, -1.26), .13, .15, silver);
      const a = -w + 2 * w * i / n, b = a + 2 * w / n;
      trim.beam(at(a, -.29, depth + .21), at(a, 18.17, depth + .21), .25, .27, steel);
      for (const y of [6, 11.5, 16.82]) {
        const h = y - 5.52;
        trim.beam(at(a, y, depth + .42), at(b, y, depth + .42), .26, .27, steel);
        trim.beam(at(a, h, depth + .43), at(b, y, depth + .43), .16, .15, silver);
        if (!compact) trim.beam(at(a, y, depth + .57), at(b, h, depth + .57), .13, .14, silver);
      }
      if (end || side) continue;
      // The front edge of the scaffold is guarded above the walkway.
      trim.beam(at(a, 12.44, depth + .58), at(b, 12.44, depth + .58), .083, .087, ivory);
    }
    if (side || end) continue;
    for (const k of sides) {
      trim.beam(at(k * 1.21, -.24, setback), at(k * 1.21, 16.73, setback), .46, .38, zincBlue);
      trim.beam(at(k * 1.21, 16.02, setback), at(k * 4.31, 6.17, depth), .25, .26, steel);
      const run = (p: number, h: number) => at(k * (1.67 + 8.18 * p), h, depth + 2.16);
      const count = compact ? 14 : 21;
      for (let i = 0; i < count; i++) {
        const y = 11.61 + 6.71 * (i + 1) / count;
        trim.beam(run(i / count, y), run((i + 1) / count, y), 1.82, .11, silver);
      }
      trim.beam(run(0, 11.45), run(1, 18.15), .31, .29, steel);
      trim.beam(run(1, -.22), run(1, 18.35), .29, .29, steel);
      trim.beam(run(.01, -.22), run(.01, 11.71), .29, .29, steel);
      for (const [u, h] of [[1.94, 11.64], [9.94, 18.34]]) {
        trim.beam(at(u * k, h, depth + 2.98), at(u * k, h, depth - .34), 1.77, .18, silver);
      }
      const rail = (p: number, h: number) => at(k * (1.67 + 8.18 * p), h, depth + 3.03);
      trim.beam(rail(0, 12.64), rail(1, 19.36), .085, .072, ivory);
      for (let i = 0; i <= 5; i++) trim.beam(rail(i / 5, 11.58 + i * 1.344), rail(i / 5, 12.65 + i * 1.344), .086, .077, silver);
    }
  }
}

export function houstonRig(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const sx of sides) for (const sz of sides) {
    const at = mast(sx, sz);
    for (const k of sides) {
      roof.beam(at(k * 1.21, 16.69), at(k * .72, 27.59), .43, .37, zincBlue);
      roof.beam(at(k * .72, 25.83), at(k * 3.75, 26.32, -1.04), .27, .21, steel);
      roof.beam(at(k * .78, 23.42), at(k * .78, 26.38, -.94), .22, .22, steel);
    }
    for (let i = 0; i < 6; i++) {
      const h = 16.81 + i * 1.68, w = 1.2 - i * .075;
      roof.beam(at(-w, h), at(w, h), .16, .17, silver);
      roof.beam(at(-w, h), at(w - .075, h + 1.68), .17, .14, zincBlue);
      roof.beam(at(w, h), at(.075 - w, h + 1.68), .16, .13, steel);
    }
    roof.beam(at(-4.72, 26.36, -.98), at(4.72, 26.36, -.98), .91, .24, silver, true);
    roof.beam(at(-4.62, 27.98, -1.11), at(4.62, 27.98, -1.11), .71, .17, slate, true);
    floodRack(roof, panel, (u, y, d) => at(u, y, d - 1.37), 27.18, 9.11, compact ? 12 : 16, 2, slate);
  }
}
