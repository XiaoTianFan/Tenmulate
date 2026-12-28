import type { Group } from 'three';
import { ring } from './bowlDetails';
import type { Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1];
const ivory = 0xebe7dc, silver = 0xa9b3b9, iron = 0x4e5861, dark = 0x142236;
const blue = 0x254b84, spruce = 0x164034, ash = 0xc79e61, oak = 0x785231;

export function nordicBank(sx: number, sz: number): Point {
  return [10.7 * sx, 20.7, 12 * sz];
}

export function bluffBank(sx: number, sz: number): Point {
  return [9.5 * sx, 19.65, 12 * sz];
}

// These two club halls have the same single tier. Take the rounded upper
// walk out to the (rectangular) column grid without covering the last row.
export function clubHallGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band, bluff: boolean) {
  const glow = new VenueTrim();
  const fascia = bluff ? blue : spruce, frame = bluff ? ivory : ash, rim = bluff ? silver : oak;
  trim.block(0, -.4, 0, 94, .43, 109, 0x5a625e);
  band(trim, -.3, 2.46, .122, .24, fascia);
  band(trim, 19.26, 5.7, .72, 12.14, rim);
  band(trim, 19.22, 11.75, 3.49, .39, frame);
  band(trim, 18.68, 12.39, .15, .9, fascia);
  band(trim, 18.64, 12.88, .22, .093, frame);
  const boundary = (x: number, z: number): Point => {
    const factor = Math.max(Math.abs(x) / 36, Math.abs(z) / 45);
    return [x / factor, 11.83, z / factor];
  };
  ring(bowls['hard-open-arena']!, 'hard-open-arena', 16.4, ([x, z], [u, v]) => {
    trim.sheet([x, 11.83, z], [u, 11.83, v], boundary(u, v), boundary(x, z), rim, rim);
  });
  for (const k of signs) {
    trim.block(0, 11.71, 43 * k, 72.6, .38, 4.2, rim);
    trim.block(34.15 * k, 11.71, 0, 3.95, .38, 81.9, rim);
    trim.block(36.15 * k, 8.2, 0, .54, 17.5, 90.6, bluff ? ivory : 0x746449);
    trim.block(0, 8.2, 45.15 * k, 72.8, 17.5, .54, bluff ? ivory : 0x88734d);
    // The narrow glazed press gallery occupies one sideline. Opposite
    // it the railing returns to the wall between the public aisles.
    const press = bluff ? k > 0 : k < 0;
    const length = press ? 49.2 : 34.5;
    trim.block(34.84 * k, 13.83, 0, 2.62, 3.87, length, press ? dark : rim);
    trim.block(34.4 * k, 12.75, 0, 2.77, 1.69, length + .85, fascia);
    trim.block(34.3 * k, 15.9, 0, 3.21, .31, length + .93, frame);
    for (const y of [12.19, 13.52]) trim.block(32.95 * k, y, 0, .17, .087, length + .67, frame);
    const bays = press ? 14 : 10;
    for (let j = 0; j < bays; j++) {
      const z = length * ((j + .5) / bays - .5);
      trim.block(33.44 * k, 14.59, z, .19, 2, length / bays - .2, press ? 0x395264 : 0x394238);
      trim.block(33.28 * k, 14.66, z - length / (2 * bays), .47, 2.12, .15, frame);
      if (press) glow.block(33.29 * k, 15.31, z, .15, .085, length / bays - .46, 0xffe7c2);
      if (!compact) trim.block(33.26 * k, 14.32, z, .14, .08, length / bays - .2, iron);
    }
    for (let j = -5; j <= 5; j++) {
      const z = j * 8.8;
      trim.block(35.76 * k, 14.08, z, .52, 5.38, .42, frame);
      if (Math.abs(z) < length / 2) continue;
      trim.block(35.43 * k, 13.42, z - 2.1 * Math.sign(z), .26, 3.15, 3.12, dark);
      glow.block(35.21 * k, 15.09, z - 2.1 * Math.sign(z), .2, .22, 1.45, 0x8ee7ba);
    }
    trim.block(0, 12.8, 43.77 * k, 55, 1.79, 1.73, fascia);
    trim.block(0, 13.68, 43.61 * k, 55.6, .15, 2.16, frame);
    for (const s of signs) {
      for (let i = 0; i < 3; i++) {
        const x = (8.38 + i * 7) * s;
        trim.block(x, 15.18, 44.5 * k, 6.59, 2.76, .93, dark);
        for (let j = -1; j <= 1; j++) {
          trim.block(x + j * 2.1, 15.31, 43.98 * k, 1.98, 2.27, .21, bluff ? 0x426076 : 0x594a32);
          if (i === 1 || !bluff) glow.block(x + j * 2.1, 16.04, 43.83 * k, 1.65, .094, .16, 0xe3d1b5);
        }
      }
      trim.block(s * 27.7, 14.24, k * 44.51, .46, 4.84, .54, frame);
    }
    if (bluff) {
      // The small centre cube frees both end galleries for booths.
      trim.block(0, 15.09, 44.53 * k, 8.21, 2.55, 1.05, blue);
      for (let j = -2; j <= 2; j++) trim.block(j * 1.52, 15.13, 43.93 * k, 1.39, 1.97, .21, 0x4a6b82);
    } else {
      trim.block(0, 16.15, 44.32 * k, 7.65, 3.51, .78, dark);
      for (const s of signs) trim.block(2.71 * s, 14.01, 44.4 * k, .21, 1.56, .26, iron);
      for (const s of signs) for (let j = 0; j < 5; j++) {
        const z = s * (1.63 + j * 3.18);
        glow.block(14.053 * k, 2.3, z, .065, .16, 2.98, 0x33bdab);
      }
      for (const s of signs) glow.block(s * 3.68, 2.25, 23.08 * k, 5.12, .19, .055, 0x52c8b7);
    }
  }
  glow.install(root, false, bluff ? 'Bluff press windows' : 'Nordic light boxes');
}

// Parabolic laminated ribs carry narrow slats, with two long bands of
// rooflights on the shoulders and smaller north lights over both ends.
const vault = (x: number) => 30.25 - x * x * .0103;
const gable = (x: number) => 26.24 - Math.abs(x) * .26;

function roofEnd(roof: VenueTrim, x: number, t: number, h: (u: number) => number, wood: boolean) {
  for (const k of signs) {
    const z = k * 45.08;
    roof.sheet([x, 16.82, z], [t, 16.82, z], [t, h(t), z], [x, h(x), z],
      wood ? 0x96845e : ivory, wood ? 0x96845e : ivory);
    roof.beam([x, 16.85, z - .22 * k], [x, h(x), z - .22 * k],
      .16, .18, wood ? oak : 0xb9c1bf);
  }
}

export function nordicRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (let x = -36; x < 36; x += 3) {
    const t = x + 3, shoulder = Math.abs(x + 1.5);
    const skin = (a: number, b: number, colour: number) => {
      roof.sheet([x, vault(x), a], [x, vault(x), b], [t, vault(t), b], [t, vault(t), a], 0x989c99, colour);
    };
    const wood = x % 6 === 0 ? 0xc0955c : 0xb99058;
    if (shoulder > 9 && shoulder < 21) {
      skin(-45.4, -24, wood);
      skin(-24, 24, 0xe5f2ec);
      skin(24, 45.4, wood);
    } else if (shoulder < 6) {
      skin(-45.4, -40, wood);
      skin(-40, -32, 0xc3d3db);
      skin(-32, 32, wood);
      skin(32, 40, 0xc3d3db);
      skin(40, 45.4, wood);
    } else skin(-45.4, 45.4, wood);
    roofEnd(roof, x, t, vault, true);
    const roofRib = (z: number, thickness: number, colour: number) =>
      roof.beam([x, vault(x) - thickness / 2, z], [t, vault(t) - thickness / 2, z], .36, thickness, colour);
    for (let j = -5; j <= 5; j++) roofRib(j * 8, .68, oak);
    if (shoulder > 9 && shoulder < 21) {
      for (let j = -11; j <= 11; j++) if (j % 4 && (!compact || j % 2 === 0)) roofRib(j * 2, .13, iron);
    }
    roof.block(x, vault(x) - .13, 0, .19, .26, 90.55, shoulder <= 21 ? 0x80603b : oak);
    if (!compact) {
      for (const dx of [1, 2]) {
        const y = vault(x + dx) - .12;
        const gap = shoulder > 9 && shoulder < 21;
        for (const s of signs) roof.block(x + dx, y, s * (gap ? 34.51 : 22.53), .053, .12, gap ? 21 : 45, 0x977244);
      }
    }
  }
  for (const s of signs) {
    // A linear carriage underneath each light well, with flared pendant
    // shades. A dark lower lip keeps the diffuser off the cable axis.
    roof.block(10.97 * s, 23.15, 0, .21, .23, 80.32, iron);
    for (let j = -9; j <= 9; j++) {
      const z = j * 4;
      roof.block(10.97 * s, 25.7, z, .072, 6.15, .074, iron);
      roof.block(10.97 * s, 22.05, z, .093, 2.13, .092, dark);
      roof.block(10.97 * s, 21.28, z, .4, .39, .46, silver);
      roof.block(10.97 * s, 20.83, z, .55, .62, .96, 0xd7e2e3);
      roof.block(10.97 * s, 20.49, z, .67, .11, 1.09, 0x667686);
      panel([10.67 * s, 20.55, z - .39 * s], [10.67 * s, 20.92, z + .39 * s], 3.94, 1.96);
    }
    for (const k of signs) {
      // Dark green and ivory hanging club banners flank the score.
      for (let i = 0; i < 5; i++) {
        const x = s * (6.5 + i * 3.85), top = 24.5 - .31 * i, z = k * 43.8;
        roof.block(x, top - 2.34, z, 2.56, 4.68, .09, i % 2 ? ivory : spruce);
        roof.block(x, top - 4.14, z - .068 * k, 2.56, .21, .07, i % 2 ? spruce : ash);
        roof.block(x, top, z, 2.99, .13, .19, ash);
        roof.block(x, (top + vault(x) - .03) / 2, z, .082, vault(x) - top, .082, iron);
      }
    }
  }
}

function airDuct(roof: VenueTrim, x: number, y: number, compact: boolean) {
  const edge = (j: number, z: number, r: number): Point => [x + r * Math.cos(j * Math.PI / 4), y + r * Math.sin(j * Math.PI / 4), z];
  for (let j = 0; j < 8; j++) {
    roof.sheet(edge(j, -44.9, .57), edge(j, 44.9, .57), edge(j + 1, 44.9, .57), edge(j + 1, -44.9, .57),
      0x255446, 0x255446);
    if (!compact) for (let i = -5; i <= 5; i++) {
      roof.beam(edge(j, i * 8, .605), edge(j + 1, i * 8, .605), .145, .08, 0x708c85);
    }
  }
  for (let i = -5; i <= 5; i++) {
    roof.block(x, y + 1.04, i * 8, .082, 1.12, .082, iron);
    roof.block(x, y - .56, i * 8 + 2, .36, .16, 1.14, 0x163834);
  }
}

// A white pitched shed with exposed green air ducts, a miniature suspended
// scoreboard and two parallel rows of fluorescent housings.
export function bluffRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (let x = -36; x < 36; x += 3) {
    const t = x + 3;
    roof.sheet([x, gable(x), -45.3], [x, gable(x), 45.3], [t, gable(t), 45.3], [t, gable(t), -45.3],
      silver, x % 6 === 0 ? 0xd8d7cc : 0xe6e5de);
    roofEnd(roof, x, t, gable, false);
    roof.block(x, gable(x) - .14, 0, .18, .24, 90, 0x9ea8ac);
  }
  for (const s of signs) {
    for (let j = -5; j <= 5; j++) {
      const z = j * 8;
      roof.beam([36 * s, gable(36) - .36, z], [0, gable(0) - .36, z], .36, .78, 0xb6bdbf);
      roof.beam([36 * s, gable(36) - 1.52, z], [0, gable(0) - 1.52, z], .2, .21, ivory);
      for (let x = 0; x < 36; x += compact ? 6 : 3) {
        const t = x + (compact ? 6 : 3), d = (x % (compact ? 12 : 6)) ? .4 : 1.5;
        roof.beam([x * s, gable(x) - d, z], [t * s, gable(t) - 1.9 + d, z], .16, .15, silver);
      }
    }
    for (const x of [15.32, 26.78]) airDuct(roof, x * s, gable(x) - 2.24, compact);
    roof.block(9.73 * s, 20.57, 0, .14, .22, 84, silver);
    for (let j = -10; j <= 10; j++) {
      const z = j * 4;
      roof.block(9.73 * s, 22.01, z, .094, 3.04, .1, iron);
      roof.block(9.73 * s, 20.19, z, .51, .64, 3.3, ivory);
      roof.block(9.73 * s, 19.66, z, .47, .44, 3.24, silver);
      panel([s * 9.46, 19.48, z - 1.55 * s], [s * 9.46, 19.82, z + 1.55 * s], 3.6, 1.56);
    }
    roof.block(0, 18.18, s * 44.67, 45.2, 1.42, .32, blue);
    roof.block(0, 18.61, s * 44.41, 44.89, .12, .23, ivory);
    for (const k of signs) roof.beam([s * 2.68, 19.43, k * 2.68], [s * 2.68, 25.38, k * 3.98], .085, .092, iron);
  }
  roof.block(0, 17.9, 0, 6.04, 2.88, 6.04, dark);
  roof.block(0, 19.29, 0, 6.36, .24, 6.36, blue);
  roof.block(0, 16.5, 0, 6.26, .13, 6.26, silver);
  roof.block(0, 16.28, 0, 5.47, .41, 5.47, blue);
}
