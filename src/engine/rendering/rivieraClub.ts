import { floodRack } from './galleryDetails';
import { clubCourts, palm, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const white = 0xf2eadb, sand = 0xd8b37d, cream = 0xf0d398, red = 0xac5536;
const shutter = 0x304453, brass = 0x987749, grey = 0x89909a, rail = 0x3c4a58;

export function rivieraBank(sx: number, sz: number): Point {
  return [sx * 32.48, 21.56, sz * 23.73];
}

// Pale hilltop school with a projecting centre, arched window heads
// and an attic storey. Recesses, lintels and pilasters use flat geometry.
function belvedere(trim: VenueTrim, compact: boolean) {
  trim.block(-7, 6.33, 83, 143, 13.36, 52, 0x6c814e);
  trim.block(-7, 12.41, 57.12, 143, 1.34, .45, 0xa99b85);
  for (let wing = -2; wing <= 2; wing++) {
    const x = wing * 18 - 10.7;
    const high = wing % 2 === 0;
    const z = high ? 64 : 65.3, floors = high ? 5 : 4;
    const y = 13 + floors * 4.22;
    trim.block(x, (y + 13) / 2, z + 7, 18, y - 13, 14, high ? cream : sand);
    trim.block(x, y + .18, z + 7, 18.27, .43, 14.54, white);
    trim.block(x, y + .57, z + 7, 17.96, .36, 13.86, 0x817065);
    const bays = compact ? 5 : 7;
    for (let level = 0; level < floors; level++) {
      const h = 15.13 + level * 4.22;
      trim.block(x, h - 1.89, z - .16, 18.01, .26, .61, white);
      for (let j = 0; j < bays; j++) {
        const u = x + 17.36 * ((j + .5) / bays - .5);
        const arch = level === floors - 1 || level === 1;
        trim.block(u, h - .16, z - .045, 1.36, 2.17, .16, shutter);
        if (!compact) trim.block(u, h - .16, z - .16, .11, 2.23, .1, brass);
        if (!arch) continue;
        // Faceted arch, sharing a single glass colour with the opening.
        for (const sign of sides) {
          const point = (v: number, offset: number): Point => [u + sign * v, h + offset, z - .131];
          trim.sheet(point(.68, .89), point(.45, 1.46), point(0, 1.64), point(0, .89), shutter, shutter);
          trim.beam(point(.68, .89), point(.45, 1.46), .18, .16, white);
          trim.beam(point(.45, 1.46), point(0, 1.64), .18, .16, white);
        }
      }
    }
    for (const s of sides) trim.block(x + s * 8.71, (y + 13) / 2, z - .21, .57, y - 13, .59, white);
  }
}

function villas(trim: VenueTrim) {
  for (const s of sides) for (let j = -3; j <= 3; j++) {
    const x = s * (67 + 9 * Math.cos(j * 3.87 + s)), z = j * 22.4;
    const levels = 4 + (j + s + 4) % 5, y = levels * 3.54;
    const color = [0xdcb596, 0xeccfad, 0xe4ddd1][(j + s + 4) % 3];
    trim.block(x, (y - .52) / 2, z, 13, y + .52, 16.55, color);
    for (let i = 0; i < levels; i++) {
      const h = 3.54 * i;
      trim.block(x - s * 6.55, h + 1.52, z, .22, 1.85, 14.51, shutter);
      trim.block(x - s * 6.92, h + .51, z, 1.49, .3, 15.84, white);
      trim.block(x - s * 7.61, h + 1.03, z, .14, .71, 15.71, 0x979a97);
    }
    for (const k of sides) {
      trim.block(x - s * 6.77, y / 2, z + k * 3.7, .81, y, .87, color);
      const u = x + 6.96 * k;
      trim.sheet([u, y, z - 8.54], [u, y, z + 8.54],
        [x, y + 2.27, z + 8.54], [x, y + 2.27, z - 8.54], red, red);
      trim.sheet([x - 6.58, y, z + 8.31 * k], [x + 6.58, y, z + 8.31 * k],
        [x, y + 2.27, z + 8.31 * k], [x, y + 2.27, z + 8.31 * k], color, color);
    }
  }
}

export function rivieraClub(trim: VenueTrim, compact: boolean) {
  trim.block(0, -.77, 0, 670, .63, 610, 0x748657);
  trim.block(0, -.36, 0, 102, .35, 109, 0xbbafa0);
  belvedere(trim, compact);
  villas(trim);
  clubCourts(trim, 0, -70.5, 4, 0xb87048, 0x254968);
  treeRow(trim, compact, -44, -94, 8.2, .4, 12, 3.14);
  for (let i = -3; i <= 3; i++)
    palm(trim, compact, i * 10.78, 52 + 1.6 * Math.sin(i * 8), -.39, 20.86 + 2.74 * Math.sin(i * 4));
  for (const s of sides) {
    treeRow(trim, compact, s * 47.46, -42, .17, 8.18, 12, 2.72);
    palm(trim, compact, s * 26.8, -42.44, -.42, 18.71);
    for (let i = -1; i <= 1; i++) {
      // Striped canvas above the press windows at the club end.
      const x = s * 12.8 + i * 5.93;
      trim.block(x, 6.3, -45.61, 5.91, 13.33, 4.91, white);
      trim.block(x, 13.89, -45.61, 5.68, 2.42, 4.86, shutter);
      for (let j = 0; j < 6; j++) {
        const u = x - 2.96 + j * .986, color = j % 2 ? 0xbb453d : white;
        trim.sheet([u, 15.15, -48.05], [u, 14.69, -42.74],
          [u + .986, 14.69, -42.74], [u + .986, 15.15, -48.05], color, color);
        trim.block(u + .49, 14.56, -42.77, .99, .32, .08, color);
      }
      trim.block(x + 2.86, 13.84, -43.17, .25, 2.44, .24, white);
    }
    for (const k of sides) {
      const [x, , z] = rivieraBank(s, k);
      trim.block(x + s * .39, 7.63, z, .29, 16.01, .31, grey);
      trim.block(x + s * .39, .36, z, .89, 1.46, .87, rail);
    }
  }
}

// Slim individual poles down the sidelines, below the school cornice.
export function rivieraMasts(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of sides) for (const k of sides) {
    const [x, y, z] = rivieraBank(s, k);
    const at = (u: number, h: number, d = 0): Point => [x + s * d, h, z + s * u];
    roof.beam(at(0, 15.44, .39), at(0, y + .05, .39), .23, .24, grey);
    roof.beam(at(-1.96, y - .8, .32), at(1.96, y - .8, .32), .22, .24, grey);
    for (const edge of sides)
      roof.beam(at(0, y - 2.46, .39), at(edge * 1.43, y - .47, .32), .17, .19, grey);
    floodRack(roof, panel, at, y, 4.22, compact ? 4 : 6, 2, rail);
  }
}
