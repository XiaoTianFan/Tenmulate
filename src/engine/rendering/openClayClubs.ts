import { clubLights } from './clubLights';
import { clubBleachers } from './summerClay';
import type { Band } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const white = 0xe2e2db, iron = 0x5a6973, glass = 0x263b4b, paving = 0xb1a894;
const stone = 0xb5aea1, blue = 0x163568, cypress = 0x114539;

export const vilasLights = clubLights(31.65, 37.3, 25.4, 8, 0x84949d);
export const jamorLights = clubLights(32.3, 21.2, 22.24, 6, 0xd8d9d5);

// The permanent clay stadium in Palermo. Deep concrete portal frames
// below the rim, a long press room on one side and open boxes opposite.
export function vilasGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.79, 0, 538, .86, 538, 0x587352);
  trim.block(0, -.53, 0, 94, .61, 112, paving);
  band(trim, -.25, 2.29, .12, .37, blue);
  band(trim, 19.01, 11.82, 1.54, .53, stone);
  band(trim, 19.7, 12.41, .25, .97, blue);
  band(trim, 19.64, 12.98, .24, .15, white);
  for (const s of sides) {
    const front = s * 31.84;
    // The stands are open to a ring of mature trees and club courts.
    clubCourts(trim, 66 * s, -5, 2, 0xb25837, cypress);
    treeRow(trim, compact, -49, s * 61, 8.4, 0, 13, 3.95);
    treeRow(trim, compact, s * 43.5, -47, 0, 8.5, 12, 3.2);
    for (const end of [true, false]) {
      const at = (t: number, y: number, offset = 0): Point =>
        end ? [t, y, s * (42.52 + offset)] : [s * (31.52 + offset), y, t];
      const n = end ? 4 : 6, span = end ? 20.4 : 31.4;
      for (const y of [4.4, 8.1, 11.35]) trim.beam(at(-span, y), at(span, y), .91, .45, stone);
      for (let j = -n; j <= n; j++) {
        const t = span * j / n;
        trim.beam(at(t, -.26), at(t, 11.91), .71, .89, 0xa69e91);
        trim.beam(at(t, 3.9), at(t, 8.19, -5.5), .69, .67, stone);
        if (j < n && !compact) for (const u of [-1, 1]) {
          trim.beam(at(t + 2.55, 7.87), at(t + 2.55 + u * 2.42, 6.4), .6, .42, stone);
        }
      }
    }
    trim.block(0, 14.55, 42.45 * s, 6.84, 3.12, .63, 0x1a2331);
    for (const k of sides) {
      trim.block(k * 2.6, 12.52, 42.47 * s, .28, 2.29, .36, iron);
      const edge = (t: number, h: number): Point => [s * (20.4 + t), h, k * (42.52 - t)];
      for (const y of [4.4, 8.1, 11.35]) trim.beam(edge(0, y), edge(11.12, y), .92, .45, stone);
      for (const t of [2.8, 5.6, 8.4]) trim.beam(edge(t, -.26), edge(t, 11.65), .65, .87, stone);
      for (let j = 0; j < 5; j++) {
        const x = k * (7.5 + 2.64 * j);
        trim.block(x, 14.25, s * 42.7, .065, 3.1, .065, white);
        trim.beam([x, 15.25, s * 42.7], [x + 1.59, 15.14, s * 43.05], .058, .91, j % 2 ? 0x628eb7 : white, true);
      }
    }
    trim.block(s * 34.29, 6.78, 0, 4.34, 14.15, 43.9, 0x968e81);
    trim.block(front, 13.02, 0, .82, 1.21, 44, blue);
    trim.block(front, 13.72, 0, .85, .2, 44, white);
    if (s < 0) trim.block(-32.02, 14.98, 0, .62, 2.53, 42.64, glass);
    for (let j = -7; j <= 7; j++) {
      const z = j * 2.93;
      trim.block(front, 14.86, z, .32, 2.72, .14, white);
      if (j === 7) continue;
      trim.block(33.9 * s, 16.15, z + 1.465, 7.81, .29, 2.92, s < 0 ? 0xc8c7be : white);
      trim.beam([s * 31.6, 15.7, z], [s * 30.12, 16.09, z], .095, .11, iron);
      if (s > 0 && !compact) trim.block(35.97, 14.97, z + 1.465, .12, 2.74, 2.88, 0x262c40);
    }
  }
  vilasLights.masts(trim);
}

// The earlier Portuguese tournament at Jamor. The green banked boxes
// and canvas shade tents predate the move to the Cascais club.
export function jamorGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.73, 0, 538, .8, 538, 0x59714c);
  trim.block(0, -.44, 0, 99, .48, 110, 0xc2afa1);
  clubBleachers(trim, compact, band, cypress);
  for (const s of sides) {
    clubCourts(trim, s * 68, s * 7, 2, 0xc57649, cypress);
    treeRow(trim, compact, -59, s * 56, 7.96, .19, 16, 3.64);
    treeRow(trim, compact, 47 * s, -42, .2, 7.4, 12, 3.45);
    // Running boxes divide the side bleachers, with white handrails
    // rising in shallow steps alongside the aisles.
    for (let j = -5; j <= 5; j++) {
      const z = j * 3.92;
      for (let b = 0; b < 3; b++) {
        const x = (16.92 + b * 3.12) * s, y = 5.29 + b * 1.56;
        trim.block(x, y, z, .12, .94, 3.91, cypress);
        trim.block(x, y + .49, z, .122, .065, 3.91, white);
        trim.beam([x, y + .49, z + 1.96], [x + s * 3.12, y + 2.05, z + 1.96], .081, .085, white);
      }
    }
    // A low TV bridge backs one end. The other looks over the valley.
    if (s < 0) {
      trim.block(0, 9.1, -46.37, 19.1, 19, 4.34, cypress);
      trim.block(0, 15.2, -44.09, 18.85, 3.3, .27, glass);
      trim.block(0, 17.19, -45.84, 20.15, .43, 6.49, white);
      for (let i = -4; i <= 4; i++) trim.block(i * 2.29, 15.31, -43.89, .16, 3.44, .17, white);
    }
    for (let j = -3; j <= 3; j++) {
      const z = j * 7.74;
      const corner = (k: number, l: number, f = 1, y = 15.85): Point => [s * (36 + k * 4.89 * f), y, z + l * 3.86 * f];
      trim.block(s * 36.21, 6.2, z, 9.8, 12.91, 7.73, cypress);
      trim.block(s * 31.19, 12.59, z, .34, .43, 7.72, white);
      for (const a of sides) for (const b of sides) {
        trim.beam(corner(a, b, 1, 12.5), corner(a, b), .16, .16, white);
        const p = (f: number, y: number) => corner(a, b, f, y);
        const q = (f: number, y: number) => corner(b, -a, f, y);
        trim.sheet(p(1, 15.85), q(1, 15.85), q(.08, 17.95), p(.08, 17.95), white, white);
        if (!compact) trim.beam(p(1, 15.85), p(.08, 17.95), .1, .12, iron);
      }
      trim.block(s * 36, 17.96, z, .86, .17, .65, white);
    }
  }
  jamorLights.masts(trim);
}
