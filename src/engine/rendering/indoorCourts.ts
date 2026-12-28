import type { Group } from 'three';
import { ring } from './bowlDetails';
import { floodRack } from './galleryDetails';
import type { Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1];
const black = 0x121722, steel = 0x647383, iron = 0x394451, cool = 0x9ba8be;
const azure = 0x174994, violet = 0x393771, navy = 0x17264c, blue = 0x417ad9;
const scarlet = 0x963038, spruce = 0x163c2e, ash = 0x9d938a, linen = 0xded9cc;
const halfX = 36, halfZ = 47;

// Join the circular hard-court or chamfered clay stands to the same
// rectangular hall. Keep the walk flush with the top step of each tier.
export function rearWalk(trim: VenueTrim, band: Band, clay: boolean, colour: number) {
  const model = clay ? 'clay-sunset-arena' : 'hard-open-arena';
  const bowl = bowls[model]!;
  const tier = bowl.tiers[0], depth = tier.rows * bowl.depth;
  const y = tier.base + (tier.rows - 1) * tier.rise;
  trim.block(0, -.37, 0, 2 * halfX, .39, 2 * halfZ, iron);
  band(trim, -.28, bowl.wall + .09, .14, .21, colour);
  band(trim, depth + 1.57, y + .56, .24, 1.19, colour);
  band(trim, depth + 1.57, y + 1.16, .31, .13, steel);
  const project = (x: number, z: number, y: number): Point => {
    const k = Math.max(Math.abs(x) / halfX, Math.abs(z) / halfZ);
    return [x / k, y, z / k];
  };
  ring(bowl, model, depth, ([x, z], [u, v]) => {
    const a = project(x, z, y), b = project(u, v, y);
    trim.sheet([x, y, z], a, b, [u, y, v], iron, iron);
    // Close the four wedges where an oblique edge crosses a right angle.
    if (Math.abs(a[0]) < halfX - 1e-4 && Math.abs(b[2]) < halfZ - 1e-4
      || Math.abs(b[0]) < halfX - 1e-4 && Math.abs(a[2]) < halfZ - 1e-4) {
      const corner: Point = [Math.sign(x) * halfX, y, Math.sign(z) * halfZ];
      const mid: Point = [(corner[0] + b[0]) / 2, y, (corner[2] + b[2]) / 2];
      trim.sheet(a, corner, mid, b, iron, iron);
    }
  });
  return y;
}

// Rectangular back walls outside the round telescopic stands. The walk
// stays open all the way around the rear rail, behind the last seat.
export function hallWall(k: number, end: boolean) {
  const at = (u: number, y: number, d = 0): Point => end ? [-k * u, y, k * (halfZ + d)] : [k * (halfX + d), y, k * u];
  return { at, half: end ? halfX : halfZ };
}

export function perimeter(trim: VenueTrim, bottom: number, top: number, colour: number) {
  for (const k of signs) {
    const h = top - bottom, y = (top + bottom) / 2;
    trim.block(k * halfX, y, 0, .53, h, 2 * halfZ, colour);
    trim.block(0, y, k * halfZ, 2 * halfX + .52, h, .53, colour);
  }
}

export function sideLamps(roof: VenueTrim, panel: LampPanel, bank: (sx: number, sz: number) => Point,
  span: number, lamps: number, rows: number, colour: number) {
  for (const sx of signs) for (const sz of signs) {
    const [x, h, z] = bank(sx, sz);
    const at = (u: number, y: number, d: number): Point => [x + sx * d, y, z + sx * u];
    floodRack(roof, panel, at, h, span, lamps, rows, colour);
  }
}

// The short ends carry stepped press cabins and narrow video walls.
// Faceted lining reflects the blue stands, with red carpet on the aisles.
export function nevaBank(sx: number, sz: number): Point {
  return [13.45 * sx, 19.14, 11.73 * sz];
}

export function nevaGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const glow = new VenueTrim();
  rearWalk(trim, band, false, navy);
  perimeter(trim, -.1, 21.24, 0x212b41);
  band(trim, 17.4, 12.18, .33, .76, violet);
  for (const k of signs) {
    const at = (u: number, y: number, d = 0): Point => [u, y, k * (44.47 + d)];
    trim.block(0, 14.18, k * 44.71, 42.8, 4.79, 3.7, 0x2d3764);
    trim.block(0, 15.87, k * 44.71, 43.57, .36, 4.27, cool);
    trim.block(0, 17.58, k * 44.05, 11.38, 5.19, .67, black);
    trim.block(0, 20.14, k * 44.15, 11.56, .26, 1.13, steel);
    for (const s of signs) {
      trim.block(s * 4.3, 17.68, k * 44.73, .53, 5.35, .56, iron);
      trim.block(s * 5.64, 17.63, k * 43.71, .23, 5.25, .37, azure);
      glow.block(s * 5.69, 17.72, k * 43.48, .079, 5.09, .064, 0x83b2ef);
    }
    for (let i = -8; i < 8; i++) {
      const x = i * 2.66;
      trim.beam(at(x, 14.67, -1.93), at(x + 2.62, 14.67, -1.93), .24, 1.79, i % 3 ? 0x1a2836 : iron);
      trim.block(x, 14.61, 42.43 * k, .123, 2.22, .61, steel);
      glow.beam(at(x + .34, 15.37, -2.07), at(x + 2.24, 15.37, -2.07), .087, .105, 0xc8d7eb);
      if (!compact) trim.beam(at(x + .53, 12.56, -1.96), at(x + 1.94, 13.48, -1.96), .14, .41, blue);
    }
    for (let j = -6; j < 6; j++) {
      const z = 7.62 * j;
      trim.block(35.24 * k, 16.5, z, .95, 9.45, .49, cool);
      trim.block(35.41 * k, 15.28, z + 3.81, .68, 6.46, 7.02, j % 2 ? navy : 0x364879);
      trim.block(35.02 * k, 14.84, z + 3.81, .68, 4.89, 6.06, black);
      trim.block(34.68 * k, 17.68, z + 3.81, .93, .57, 6.81, violet);
      glow.block(34.35 * k, 17.37, z + 3.81, .22, .12, 5.86, 0x97bbf5);
      if (j % 2) {
        trim.block(34.68 * k, 13.16, z + 3.81, .41, 2.58, 2.82, 0x653d24);
        for (const s of signs) glow.block(34.43 * k, 13.34, z + 3.81 + .68 * s, .17, 1.83, .99, 0xe1aa73);
      }
    }
    for (const y of [18.82, 19.52]) trim.block(k * 34.82, y, 0, .88, .45, 93.28, steel);
    for (let i = -8; i <= 8; i++) {
      const z = i * 5.22;
      trim.block(k * 34.23, 19.21, z, .99, 1.74, 3.85, black);
      glow.block(k * 33.71, 19.25, z, .23, 1.09, 2.35, 0x355a9f);
    }
  }
  glow.install(root, false, 'Neva press cabins');
}

export function nevaRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const at = (i: number, z: number, drop = 0): Point =>
    [i * 3, 26.82 - .034 * i * i + (i % 2 ? .57 : 0) - drop, z];
  for (let j = -12; j < 12; j++) {
    roof.sheet(at(j, -47.19), at(j, 47.19), at(j + 1, 47.19), at(j + 1, -47.19),
      steel, j % 2 ? 0x8993a3 : 0x5c6b83);
    roof.beam(at(j, -47), at(j, 47), .28, .31, iron);
    for (const s of signs) {
      const z = 47 * s;
      roof.sheet(at(j, z), at(j + 1, z), [3 * (j + 1), 21.16, z], [3 * j, 21.16, z], iron, iron);
    }
    for (let i = -5; i <= 5; i++) {
      const z = 9.17 * i;
      roof.beam(at(j, z, 1.83), at(j + 1, z, 1.83), .44, .44, cool);
      roof.beam(at(j, z, j % 2 ? 1.8 : 0), at(j + 1, z, j % 2 ? 0 : 1.8), .18, .16, steel);
    }
  }
  for (const s of signs) {
    roof.block(s * 36, 21.09, 0, .47, 2.06, 94, 0x283853);
    for (const x of [8, 13.74, 23.52]) {
      for (const y of [19.94, 21.42]) roof.block(x * s, y, 0, .31, .31, 77.13, iron);
      for (let i = -12; i < 12; i++) {
        const z = 3.18 * i;
        roof.beam([x * s, 19.94, z], [x * s, 21.42, z + 3.18], .13, .13, steel);
        if (i % 3 === 0) roof.block(x * s, 22.84, z, .15, 3.04, .16, steel);
        if (x !== 13.74) {
          roof.block(x * s, 19.59, z, .76, .48, 2.51, iron);
          roof.block(x * s, 19.32, z, .66, .13, 2.28, 0xe6f1ff);
        }
      }
    }
    for (let j = -5; j <= 5; j++) {
      roof.block(j * 5.7, 20.27, 39.47 * s, 5.57, .46, .71, steel);
      roof.block(j * 5.7, 19.87, 39.47 * s, 3.78, .49, .92, black);
      roof.block(j * 5.7, 19.67, 39.03 * s, 3.08, .18, .24, cool);
    }
  }
  sideLamps(roof, panel, nevaBank, 17.7, compact ? 14 : 20, 2, 0x485573);
}

// Amber concourses run through the blue bowl. Short radial luminaires
// fan out from the control deck toward the two baseline portals.
export function milanBank(sx: number, sz: number): Point {
  return [12.11 * sx, 19.65, 13.31 * sz];
}

export function milanGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const glow = new VenueTrim();
  rearWalk(trim, band, false, black);
  perimeter(trim, -.1, 16.78, 0x151931);
  band(trim, 18.73, 14.62, .63, 5.91, navy);
  band(trim, 18.32, 15.92, 2.39, .59, iron);
  band(glow, 17.21, 15.89, .26, .17, 0x2c71ce);
  for (const s of signs) {
    trim.block(33.83 * s, 13.68, 0, 2.82, 3.7, 29.44, black);
    trim.block(33.29 * s, 15.63, 0, 4.01, .28, 29.6, steel);
    for (let i = -6; i < 6; i++) {
      const z = (i + .5) * 2.38;
      trim.block(32.27 * s, 14.24, z, .45, 2.13, 2.03, i % 4 ? 0x683f27 : iron);
      if (i % 4) glow.block(32.01 * s, 14.47, z, .12, 1.41, 1.89, i % 3 ? 0xd39b5a : 0xb07947);
      trim.block(31.88 * s, 14.29, z - 1.11, .53, 2.32, .18, black);
      if (!compact) trim.block(31.84 * s, 14.89, z, .11, .083, 2.23, iron);
    }
    trim.block(0, 14.36, s * 41.87, 15.83, 4.89, .86, black);
    for (const k of signs) {
      const t = (i: number, y: number, d = 0): Point => {
        const a = Math.PI * i / 20;
        return [s * (6.3 + Math.sin(a) * (25.95 + d)), y, k * (15.3 + Math.cos(a) * (25.95 + d))];
      };
      for (let i = 0; i < 10; i++) {
        const h = 13.43 + Math.sin(i * .61) ** 2 * 1.79;
        trim.beam(t(i, 14.97), t(i, 17.39), .49, .29, black);
        glow.beam(t(i, 13.11, -.36), t(i, h, -.36), .19, .18, i % 4 ? 0x4381ed : 0xae5ddf);
        if (!compact) glow.beam(t(i + .29, 13.11, -.36), t(i + .29, h - .21, -.36), .14, .14, 0x204ea9);
      }
      for (let j = 0; j < 9; j++) {
        const x = s * (j + .5) * .85;
        const h = 1.92 + 1.48 * Math.cos(.28 * j);
        trim.block(x, 14.55, k * 41.27, .76, 4.29, .53, navy);
        glow.block(x, 14.61, k * 40.96, .26, h, .18, j % 3 ? 0x2053bb : 0x359ede);
      }
    }
  }
  glow.install(root, false, 'Milan portal lighting');
}

export function milanRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // A continuous elliptical drum and concentric ribs above a smaller,
  // rectilinear lighting gantry and suspended four-face screen.
  const count = compact ? 36 : 48;
  const at = (i: number, r: number, d = 0): Point => {
    const theta = 2 * Math.PI * i / count;
    return [39 * r * Math.cos(theta), 31.75 - r * r * 8.72 - d, 50 * r * Math.sin(theta)];
  };
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 5; j++) {
      const a = 1 - j * .18, b = a - .18;
      roof.sheet(at(i, a), at(i + 1, a), at(i + 1, b), at(i, b), 0x1a2133, steel);
      roof.beam(at(i, a, .39), at(i + 1, a, .39), .27, .32, iron);
      if (i % 2 === 0) {
        roof.beam(at(i, a, 1.54), at(i, b, 1.54), .33, .36, steel);
        roof.beam(at(i, a, .18), at(i, b, 1.58), .18, .18, iron);
      }
    }
    roof.sheet(at(i, 1), at(i, 1, 7.62), at(i + 1, 1, 7.62), at(i + 1, 1), black, black);
    roof.beam(at(i, .997, 5.44), at(i + 1, .997, 5.44), .55, 3.39, navy);
    if (i % 2) roof.beam(at(i, 1, 1.77), at(i, .951, 7.16), .46, .46, blue);
  }
  roof.block(0, 31.69, 0, 8.06, .49, 10.18, black);
  roof.block(0, 19.71, 0, 7.24, 3.6, 7.24, black);
  for (const k of signs) {
    roof.block(0, 19.71 + k * 1.78, 0, 7.53, .22, 7.53, navy);
    roof.block(0, 19.71 + k * 1.98, 0, 6.58, .16, 6.58, blue);
    for (const s of signs) {
      roof.block(k * 2.85, 26.51, 2.85 * s, .19, 10.29, .18, steel);
      roof.beam([k * 12.4, 20.98, s * 22.8], [k * 9.1, 20.98, s * 27.6], .51, .88, cool);
      for (const t of [6.5, 15.36, 22.83]) {
        roof.block(k * 12.43, 24.53, s * t, .22, 6.99, .22, steel);
      }
    }
    for (const y of [20.52, 21.42]) {
      roof.block(k * 12.42, y, 0, .31, .26, 46.82, cool);
      roof.block(0, y, k * 27.6, 18.5, .26, .41, cool);
    }
    for (let i = -11; i < 11; i++) {
      const z = i * 2.11;
      roof.beam([k * 12.42, 20.52, z], [k * 12.42, 21.42, z + 2.11], .11, .11, steel);
      if (i % 3 === 0) {
        roof.block(k * 13.27, 20.6, z, 1.79, .19, .27, steel);
        roof.block(k * 13.99, 20.08, z, .67, .9, .68, black);
      }
    }
    for (let i = -3; i <= 3; i++) {
      roof.block(i * 2.37, 19.98, k * 27.57, 1.21, .87, .92, black);
      roof.block(i * 2.37, 19.94, k * 27.08, .82, .42, .08, cool);
    }
  }
  sideLamps(roof, panel, milanBank, 18.62, compact ? 16 : 22, 2, iron);
}

// Both team ties occupy one temporary exhibition hall. The two seat
// cassettes differ in depth and rake, so their back rails register to
// the lower terrace while the press windows stay on the hall grid.
export function lakeBank(sx: number, sz: number): Point {
  return [11.29 * sx, 18.81, 14.84 * sz];
}

export function lakeGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band, clay: boolean) {
  const glow = new VenueTrim(), floor = rearWalk(trim, band, clay, spruce);
  perimeter(trim, -.1, 21.33, 0x30292d);
  const h = 15.8;
  for (const s of signs) {
    // A double blade shades the press cabins. Their windows frame the
    // end displays instead of turning the whole wall into a screen.
    trim.block(0, h - .28, s * 45.61, 31.56, 6.42, 2.19, 0x594a44);
    trim.block(0, h + 2.36, s * 44.57, 32.44, .36, 3.93, ash);
    trim.block(0, h + 1.99, s * 43.71, 32.53, .18, 2.17, iron);
    trim.block(0, h, s * 44.24, 7.94, 3.63, .68, black);
    trim.block(0, h - 2.03, s * 44.31, 32.03, .45, 1.15, spruce);
    for (const k of signs) {
      trim.block(k * 3.47, h - 2.44, s * 44.23, .18, 3.08, .24, ash);
      for (let j = 0; j < 5; j++) {
        const x = k * (5.25 + j * 2.3);
        trim.block(x, h, s * 44.39, 2.18, 3, .53, j % 3 ? 0x29282a : 0x535054);
        trim.block(x - 1.12 * k, h, s * 44.04, .14, 3.87, .36, ash);
        trim.block(x, h - .42, s * 44.05, 2.32, .085, .22, steel);
        glow.block(x, h + 1.17, s * 44.04, 1.72, .073, .18, 0xefcd9d);
        if (!compact && j % 2) trim.block(x + .51, h - 1, s * 44.02, .66, .54, .24, 0x687a86);
      }
      trim.block(27.55 * k, 16.4, s * 46.46, 17.39, 9.51, .72, black);
      for (let j = 0; j < 8; j++) {
        const x = k * (20.21 + j * 1.94);
        trim.block(x, 16.38, 45.94 * s, 1.29, 9.41, .41, j % 2 ? 0x2e2328 : 0x382e30);
      }
    }
    for (let j = -6; j <= 6; j++) {
      const z = j * 7.18;
      trim.block(s * 35.07, 16.41, z, .82, 9.87, .74, ash);
      trim.block(s * 34.49, 18.29, z, .67, 5.78, .57, iron);
      trim.beam([34.52 * s, 17.41, z], [31.41 * s, 21.07, z], .39, .39, steel);
      if (j === 6) continue;
      trim.block(s * 35.61, 15.82, z + 3.59, .51, 8.63, 6.5, j % 2 ? 0x412b28 : 0x332728);
      trim.block(s * 35.09, 17.04, z + 3.59, .71, 2.43, 6.59, scarlet);
      trim.block(s * 34.68, 16.11, z + 3.59, .18, .13, 6.64, linen);
      trim.block(s * 34.68, 17.94, z + 3.59, .18, .09, 6.64, linen);
      if (j % 2) {
        trim.block(35.09 * s, floor + 1.63, z + 3.59, .53, 3.24, 3.1, black);
        glow.block(34.72 * s, floor + 2.85, z + 3.59, .13, .26, .87, 0x5dbe95);
        for (const k of signs) trim.block(34.75 * s, floor + 1.25, z + 3.59 + k * .73, .21, 2.5, 1.4, iron);
      }
    }
    for (const x of [32.61, 33.51]) trim.block(s * x, floor + 1.16, 0, .12, .11, 72.96, cool);
    for (let j = -12; j <= 12; j++) trim.block(32.62 * s, floor + .59, j * 3, .099, 1.19, .099, ash);
    trim.block(0, 19.85, s * 46.37, 72, 1.27, .81, iron);
    for (let j = -6; j <= 6; j++) {
      const x = j * 5.29;
      trim.block(x, 19.89, s * 45.83, 4.36, 1.13, .41, black);
      if (j % 2 === 0) glow.block(x, 19.9, s * 45.58, 3.55, .17, .14, 0xe0b182);
    }
  }
  glow.install(root, false, 'Lakeside press lights');
}

export function lakeRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // Repeated deep trusses, overhead services and a suspended temporary
  // rig read as an exhibition shed from either baseline.
  roof.block(0, 25.48, 0, 72.44, .47, 94.48, 0x74695f);
  perimeter(roof, 21.12, 25.42, 0x403838);
  for (let j = -6; j <= 6; j++) {
    const z = j * 7.18;
    for (const y of [21.37, 25.06]) roof.block(0, y, z, 71.89, .42, .46, ash);
    const n = compact ? 8 : 12;
    for (let i = -n; i < n; i++) {
      const a = 35.76 * i / n, b = 35.76 * (i + 1) / n;
      roof.beam([a, i % 2 ? 21.41 : 25.02, z], [b, i % 2 ? 25.02 : 21.41, z], .21, .22, ash);
      if (i % 2 === 0) roof.block(a, 23.22, z, .23, 3.61, .23, 0x74695f);
    }
  }
  for (const s of signs) {
    for (const x of [3.09, 11.57, 18.19, 26.54, 34.86]) {
      roof.block(x * s, 21.03, 0, .31, .36, 93.85, iron);
      roof.block(x * s, 24.86, 0, .28, .52, 93.97, ash);
    }
    for (const x of [3.09, 26.54]) {
      roof.block(s * x, 20.31, 0, 1.45, 1.31, 93.96, 0x918d85);
      for (let i = -6; i <= 6; i++) {
        const z = i * 7.18;
        roof.block(s * x, 20.31, z, 1.55, 1.42, .19, iron);
        if (i === 6) continue;
        roof.block(s * x, 19.58, z + 3.59, 1.03, .21, 2.68, iron);
        if (!compact) for (let j = -2; j <= 2; j++) {
          roof.block(s * x, 19.44, z + 3.59 + j * .49, .91, .071, .095, cool);
        }
      }
    }
    for (const y of [19.58, 20.59]) roof.block(11.57 * s, y, 0, .37, .36, 65.05, steel);
    for (let i = -18; i < 18; i++) {
      const z = i * 1.79;
      roof.beam([11.57 * s, 19.58, z], [11.57 * s, 20.59, z + 1.79], .12, .12, steel);
      if (i % 3 === 0) roof.block(11.57 * s, 20.95, z, .15, .89, .14, iron);
    }
    roof.block(0, 19.73, s * 32.28, 23.56, .38, .48, steel);
    for (let i = -4; i <= 4; i++) {
      const x = i * 2.54;
      roof.block(x, 19.82, 32.28 * s, .68, 1.41, .81, black);
      roof.block(x, 19.28, 31.83 * s, .52, .28, .17, cool);
    }
  }
  sideLamps(roof, panel, lakeBank, 25.25, compact ? 20 : 28, 2, iron);
}
