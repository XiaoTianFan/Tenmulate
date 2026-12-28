import { floodRack } from './galleryDetails';
import { cornerFrame, type Band } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const navy = 0x162b57, blue = 0x15529a, azure = 0x3180bd, ivory = 0xeee9db;
const glass = 0x35536a, iron = 0x505e67, aluminium = 0xbcc3c6, white = 0xe7e9e4;
const leaf = 0x527348, terrace = 0xb6aaa0, clay = 0xb6643f;
const mastX = 27.5, mastZ = 36.5;

export function adriaticBank(sx: number, sz: number): Point {
  return [mastX * sx, 23.34, mastZ * sz];
}

export function bavarianBank(sx: number, sz: number): Point {
  return [32.12 * sx, 22.67, 23.74 * sz];
}

// Scaffolding follows the rakes on all four sides. Open bays below the
// temporary stands frame the walk from the park into the central court.
export function clubBleachers(trim: VenueTrim, compact: boolean, band: Band, edge: number, setting: 'marina' | 'pavilion' | 'club' = 'club') {
  const sea = setting === 'marina';
  band(trim, -.26, 2.3, .14, .36, edge);
  band(trim, 19.32, 11.24, 1.66, .42, aluminium);
  band(trim, 19.92, 12.12, .15, 1.39, edge);
  band(trim, 19.86, 12.86, .17, .11, white);
  for (const k of sides) {
    trim.block(0, 14.55, k * 42.45, 6.84, 3.12, .63, 0x15253c);
    for (const s of sides) trim.block(2.69 * s, 12.34, k * 42.47, .23, 2.26, .27, iron);
    for (const end of [false, true]) {
      const at = (u: number, h: number, d: number): Point =>
        end ? [u, h, (42.1 + d) * k] : [(31.1 + d) * k, h, u];
      const width = end ? 20.38 : 31.38, count = end ? 8 : 12;
      for (const h of [4.24, 7.71, 10.96]) trim.beam(at(-width, h, 0), at(width, h, 0), .29, .24, iron);
      for (let i = 0; i <= count; i++) {
        const a = (i * 2 / count - 1) * width, b = a + 2 * width / count;
        trim.beam(at(a, -.43, 0), at(a, 12.87, 0), .32, .27, aluminium);
        trim.beam(at(a, 4.21, 0), at(a, 8.86, -4.67), .24, .25, iron);
        if (i === count) continue;
        trim.beam(at(a, .51, .04), at(b, 7.68, .04), .19, .19, aluminium);
        if (!compact) trim.beam(at(b, .51, .08), at(a, 7.68, .08), .17, .18, aluminium);
        if (setting === 'pavilion' && !end && k < 0 && Math.abs(a) < 17) continue;
        trim.beam(at(a, 10.16, .18), at(b, 10.16, .18), .13, 1.51, edge);
        if (sea || (i % 2 === 0 && setting !== 'club')) {
          trim.beam(at(a, 12.82, 0), at(a, 15.18, 0), .082, .088, white);
          trim.beam(at(a, 14.46, 0), at(a + .72, 14.46, .29), .08, 1.21, i % 3 ? edge : white, true);
        }
      }
    }
    for (const s of sides) {
      const at = cornerFrame(k, s, 26.46, 35.46);
      for (const y of [2.26, 6.42, 10.92]) trim.beam(at(-7.91, y), at(7.91, y), .24, .27, iron);
      for (const t of [-7.7, -3.86, 0, 3.86, 7.7]) trim.beam(at(t, -.26), at(t, 11.49), .31, .35, aluminium);
      if (sea) {
        trim.block(k * mastX, 11.06, s * mastZ, 1.58, .52, 1.58, white);
        trim.block(k * mastX, 7.56, s * mastZ, .43, 15.84, .43, white);
      }
    }
  }
}

// White pavilion, with a run of unbranded awnings over the rail. A
// clerestory separates it from the domed practice hall across the path.
function parkGallery(trim: VenueTrim, compact: boolean) {
  trim.block(0, -.73, 0, 860, .58, 840, 0x677d4d);
  trim.block(0, -.39, 0, 82, .38, 111, terrace);
  trim.block(-39.05, 6.45, 0, 13.48, 13.51, 37.86, white);
  trim.block(-38.52, 14.48, 0, 13.11, 3.3, 37.69, glass);
  trim.block(-38.56, 12.81, 0, 14.94, 1.29, 38.46, navy);
  trim.block(-38.32, 16.06, 0, 15.57, .34, 38.56, white);
  for (let j = -6; j <= 6; j++) {
    const z = j * 3.12;
    trim.block(-31.47, 14.21, z, .28, 4.15, .22, ivory);
    trim.block(-45.17, 14.41, z, .18, 3.25, .24, ivory);
    if (j === 6) continue;
    trim.beam([-31.11, 15.62, z], [-30.31, 15.21, z], .18, .13, white);
    trim.sheet([-31.97, 16, z], [-31.97, 16, z + 3.01], [-30.18, 15.21, z + 3.01],
      [-30.18, 15.21, z], ivory, white);
    trim.block(-30.21, 15.05, z + 1.5, .12, .36, 3.04, j % 3 ? 0x27395a : white);
  }
  for (const k of sides) {
    trim.block(32.44 * k, 7.45, -23.74, .33, 15.96, .39, iron);
    trim.block(32.44 * k, 7.45, 23.74, .33, 15.96, .39, iron);
    for (const s of sides) {
      const x = k * 24.32;
      trim.block(x, 1.84, s * 50.25, 21.8, 4.24, 7.72, 0xd7d2c5);
      for (let i = -1; i <= 1; i++) {
        const t = x + i * 7.32;
        trim.block(t, 2.27, s * 46.27, 6.72, 2.72, .12, glass);
        trim.beam([t - 3.83, 4.73, s * 50.26], [t + 3.83, 4.73, s * 50.26], 7.95, 1.59, ivory, true);
      }
    }
    clubCourts(trim, 64.32, k * 24.41, 2, clay, 0x34584c);
    treeRow(trim, compact, -87.1, 49.11 * k, 7.91, .12, 14, 1.93);
    treeRow(trim, compact, -30.71, 61.41 * k, 8.23, -.35, 9, 3.81);
    treeRow(trim, compact, -43.7, 69.91 * k, 9.21, .53, 10, 3.07);
    treeRow(trim, compact, k * 91.6, -31.61, -.36, 9.43, 8, 2.41);
    // Distant office buildings emerge between the deciduous crowns.
    for (let j = 0; j < 3; j++) {
      const x = (21 + j * 32) * k, z = (84 + 6.3 * Math.sin(j + k)) * k;
      const floors = 4 + 3 * j;
      trim.block(x, floors * 1.32 - .41, z, 25.76, floors * 2.64, 10.1, 0xd2d0c8);
      for (let i = 0; i < floors; i++) trim.block(x, i * 2.64 + .93, z - 5.14 * k, 24.85, 1.29, .17, glass);
    }
  }
  clubCourts(trim, -65.06, -23, 1, clay, leaf);
  trim.block(0, -.38, 0, 171, .24, 4.65, terrace);
  trim.block(86, -.39, 0, 3.9, .22, 151, terrace);
  trim.block(-48.7, -.39, 0, 3.82, .22, 151, terrace);
  for (const k of sides) {
    // Canvas sideboards sit below the rail and stop before the tunnel.
    trim.block(12.03 * k, 1.97, 0, .097, .33, 28.86, ivory);
    trim.block(12.03 * k, .34, 0, .097, .36, 28.86, 0xc7962e);
    trim.block(12.03 * k, 1.14, 0, .097, 1.54, 2.21, ivory);
    trim.block(k * 18.91, -.39, k * 72.48, 131.1, .22, 3.78, terrace);
  }
  const dome = (j: number, z: number): Point =>
    [-65.7 + Math.cos(j * Math.PI / 16) * 14.62, Math.sin(j * Math.PI / 16) * 10.39 - .3, z];
  for (let i = 0; i < 16; i++) {
    const skin = i % 2 ? 0xe8e5db : 0xe2e2d4;
    trim.sheet(dome(i, 3.86), dome(i, 41), dome(i + 1, 41), dome(i + 1, 3.86), skin, skin);
    for (const z of [3.86, 41]) {
      const a = dome(i, z), b = dome(i + 1, z);
      trim.sheet(a, b, [b[0], -.46, z], [a[0], -.46, z], ivory, ivory);
    }
  }
}

function marina(trim: VenueTrim, compact: boolean) {
  // The cove wraps behind the north stand. Low stone quays and a
  // breakwater frame the water instead of a floating background plane.
  trim.block(0, -1.49, 0, 850, .75, 850, 0x337991);
  trim.block(0, -.82, 153.1, 413, 1.03, 412, 0x708459);
  trim.block(0, -.49, .76, 94, .57, 104.76, terrace);
  for (const k of sides) {
    trim.block(k * 86, -.91, -48, 52.2, .87, 141, 0x67794a);
    trim.block(k * 59.13, -.59, -78.6, 2.27, 1.09, 78.97, terrace);
    trim.block(31 * k, .06, -52.44, 56.5, .49, .91, ivory);
    treeRow(trim, compact, 72.54 * k, -108.88, .16, 7.1, 16, 1.95);
    treeRow(trim, compact, 39.1 * k, -37.11, -.11, 9.28, 9, 2.69);
    clubCourts(trim, k * 58.61, 4.16, 1, 0xa85135, 0x1c4f77);
    clubCourts(trim, k * 25.74, 75.4, 2, clay, blue);
    // Light timber piers and moored, mast-bearing sailboats.
    trim.block(25.64 * k, -.74, -61.85, 2.08, .87, 19.31, 0xcdb287);
    for (let i = 0; i < 3; i++) {
      const x = (30.73 + 1.19 * Math.sin(i)) * k, z = -56.14 - i * 5.46;
      trim.block(x, -.62, z, 7.82, .88, 2.69, white);
      trim.block(x, .37, z, 2.7, 1.27, 1.96, glass);
      trim.block(x, 4.62, z, .11, 9.69, .12, aluminium);
      trim.beam([x - k * 3.81, -.17, z], [x, 9.44, z], .058, .062, white);
      trim.beam([x + k * 3.81, -.17, z], [x, 9.44, z], .058, .062, white);
    }
    treeRow(trim, compact, -50.77, k * 49.78, 7.53, .1, 14, 2.23);
  }
  // A raised bank of seat-coloured windscreens curves above the end
  // gallery. The gaps leave a glimpse of the harbour beyond the railing.
  for (let i = -6; i < 6; i++) {
    const x = i * 3.39, t = x + 3.26;
    if (i === 0 || i === -1) continue;
    const y = (u: number) => 15.36 - u * u * .0046;
    trim.sheet([x, 12.47, -42.73], [t, 12.47, -42.73], [t, y(t), -42.73], [x, y(x), -42.73], blue, azure);
    trim.block(x, y(x) / 2 + 6, -42.68, .15, y(x) - 11.9, .12, white);
  }
  // Open-sided festival tents and the hospitality marquee.
  for (let i = -2; i <= 2; i++) {
    const z = i * 10.17;
    trim.block(81.26, 1.98, z, 10.76, 4.8, 8.89, i % 2 ? blue : azure);
    for (const k of sides) trim.sheet([75.5, 4.28, z + 4.74 * k], [86.9, 4.28, z + 4.74 * k],
      [86.9, 6.5, z], [75.5, 6.5, z], ivory, ivory);
  }
  for (const k of sides) {
    trim.block(k * 20.4, 13.3, 44.82, 23.74, 3.83, 4.39, white);
    treeRow(trim, compact, k * 46.93, 51.41, k * 7.34, -2.23, 5, 3.08);
    trim.block(k * 20.4, 13.52, 42.5, 23.52, 2.43, .29, glass);
    for (let j = 0; j <= 6; j++) {
      const x = k * (8.72 + j * 3.88);
      trim.block(x, 13.44, 42.35, .13, 3.14, .23, white);
      if (!(j % 2)) trim.block(x, 5.38, 45.81, .42, 12.84, .4, iron);
    }
  }
}

export function summerClayGallery(trim: VenueTrim, compact: boolean, band: Band, sea: boolean) {
  clubBleachers(trim, compact, band, sea ? blue : navy, sea ? 'marina' : 'pavilion');
  if (sea) marina(trim, compact);
  else parkGallery(trim, compact);
}

export function bavarianRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of sides) {
    roof.sheet([-38.47, 18.31, -19.33], [-38.47, 18.31, 19.33],
      [-38.47 + s * 7.95, 16.14, 19.33], [-38.47 + s * 7.95, 16.14, -19.33], ivory, ivory);
    for (const k of sides) {
      const [x, y, z] = bavarianBank(s, k);
      const at = (u: number, h: number, d: number): Point => [x + d * s, h, z + u * s];
      roof.block(32.44 * s, 19.1, z, .33, 7.47, .39, iron);
      roof.beam(at(-3.25, 22, .33), at(3.25, 22, .33), .17, .34, iron);
      for (const t of [-2.42, 2.42]) roof.beam(at(0, 19.42, .32), at(t, 22.12, .32), .17, .2, iron);
      const zEnd = 19.24 * k;
      roof.sheet([-38.47, 16.11, zEnd], [-38.47 + 7.9 * s, 16.11, zEnd],
        [-38.47 + 7.9 * s, 16.15, zEnd], [-38.47, 18.28, zEnd], ivory, ivory);
      floodRack(roof, panel, at, y, 6.25, compact ? 6 : 8, 2);
    }
  }
  for (let j = -6; j <= 6; j++) {
    const z = j * 3.12;
    for (const s of sides) roof.beam([-38.47, 18.31, z], [-38.47 + s * 7.93, 16.14, z], .14, .17, aluminium);
  }
}

export function adriaticRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of sides) {
    roof.block(s * 20.4, 15.54, 44.57, 24.4, .36, 5.37, ivory);
    for (const k of sides) {
      const at = cornerFrame(s, k, mastX, mastZ);
      roof.beam(at(0, 15.32), at(0, 24.17), .43, .43, white);
      for (const u of sides) {
        roof.beam(at(0, 19.26), at(2.14 * u, 22.03), .19, .24, white);
        roof.beam(at(u * 2.11, 21.7, .31), at(u * 2.11, 25.49, .31), .21, .23, white);
      }
      roof.beam(at(-2.63, 21.68, .29), at(2.63, 21.68, .29), .28, .26, aluminium);
      roof.beam(at(-2.63, 25.37, .29), at(2.63, 25.37, .29), .28, .25, aluminium);
      floodRack(roof, panel, at, adriaticBank(s, k)[1], 5.36, compact ? 6 : 8, 5, iron);
    }
  }
}
