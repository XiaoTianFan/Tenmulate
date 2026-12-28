import type { Group } from 'three';
import { floodRack, galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const sides = [-1, 1];
const black = 0x101419, steel = 0x515f69, pearl = 0xb3bec1, slate = 0x253341;
const amber = 0xb56224, bronze = 0x67432e, teal = 0x19616c, brass = 0xba9142;
const ice = 0xd7ecf6, iron = 0x36444b, silverBlue = 0x96b0c7;

export function pavilionBank(sx: number, sz: number): Point {
  return [14.8 * sx, 23.83, 13 * sz];
}

export function valleyBank(sx: number, sz: number): Point {
  return [18.62 * sx, 26.7, 14.58 * sz];
}

// The sliding wall replaces an entire long side. Side returns follow
// the adjoining rakes so no daylight shows between the upper galleries.
function foldingWall(trim: VenueTrim, glow: VenueTrim, compact: boolean) {
  trim.block(36.2, 13.6, 0, .72, 4.05, 52.4, bronze);
  trim.block(36.3, 23.7, 0, .58, 16.7, 52.69, black);
  trim.block(35.89, 16.41, 0, .49, 2.82, 52.59, 0x17171c);
  trim.block(35.65, 28.18, 0, .69, .49, 52.28, bronze);
  for (let i = -11; i <= 11; i++) {
    const z = i * 2.26;
    trim.block(35.79, 22.99, z, .45, 10.06, 2.21, i % 2 ? 0xbd6b2e : 0x96451e);
    trim.block(35.56, 23, z - 1.11, .27, 10.04, .099, amber);
    if (i % 2 === 0) {
      trim.block(35.43, 22.99, z, .45, 10.24, .19, pearl);
      glow.block(35.09, 23.1, z, .24, 9.53, .088, 0xe8b479);
    } else {
      // Unmarked fabric pennants, hung clear of the folding dividers.
      const y = (i + 11) % 4 ? 20.84 : 20.03;
      const fabric = 0xe2dfcc;
      trim.block(34.69, 26.32, z, .17, .1, 2.37, pearl);
      trim.sheet([34.69, 26.3, z - .98], [34.69, 26.3, z + .98],
        [34.81, y, z + .98], [34.81, y, z - .98], fabric, fabric);
      trim.sheet([34.81, y, z - .98], [34.81, y, z + .98],
        [34.52, y - 1.14, z + .02], [34.52, y - 1.14, z - .02], fabric, fabric);
      trim.block(34.63, y + .57, z, .056, .18, 1.96, i % 3 ? amber : 0x4268a4);
      if (!compact) for (const k of sides) trim.block(34.69, 27.32, z + k * .81, .059, 2.02, .075, steel);
    }
    trim.block(35.82, 29.83, z, .81, 2.81, 1.94, 0x282226);
  }
  for (const k of sides) {
    const at = (t: number, y: number): Point => [35 + t, y, k * (26 + t * .414214)];
    trim.sheet(at(0, 11.61), at(0, 31.78), at(16.72, 31.78), at(16.72, 11.61), black, black);
    for (const y of [16.29, 25.33, 31.61]) trim.beam(at(0, y), at(16.7, y), .47, .4, bronze);
    for (let j = 0; j < 6; j++) trim.beam(at(j * 3, 11.71), at(j * 3, 31.68), .68, .41, 0x291e1b);
  }
}

export function exhibitionGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band,
  style: 'valley-indoor' | 'pavilion-indoor') {
  const valley = style === 'valley-indoor';
  const glow = new VenueTrim();
  const { inset, rows, tread, rise, base } = standsProfile[style];
  const back = inset + rows * tread, top = base + (rows - 1) * rise;
  const metal = valley ? steel : bronze, lip = valley ? teal : 0x864320;
  trim.block(0, -.45, 0, 136, .54, 155, 0x4e555a);
  band(trim, -.28, 2.43, .13, .2, valley ? slate : 0x233d70);
  band(trim, 17.48, 12.33, .29, .96, lip);
  band(trim, 17.42, 12.87, .24, .11, pearl);
  for (const frame of galleryFrames(style)) {
    const { at, span, side, end } = frame;
    if (!valley && side && at(0, 0)[0] > 0) continue;
    const run = galleryBand(trim, frame), light = galleryBand(glow, frame);
    const levels = valley ? 2 : 1;
    for (let i = 0; i < levels; i++) {
      const y = 12.23 + i * 3.02, d = valley ? .43 + i * .88 : .54;
      run(y + 1.14, d, .52, 3.11, valley ? 0x273847 : 0x362e32);
      run(y + .15, d - .38, .41, .73, lip);
      run(y + 2.67, d - .26, 1.4, .38, metal);
      const half = galleryEdge(span, d), bays = Math.round(half / 2.19), step = half / bays;
      for (let j = -bays; j < bays; j++) {
        const t = j * step;
        trim.beam(at(t, y + .3, d - .43), at(t, y + 2.57, d - .43), .23, .2, metal);
        const occupied = (j * j + i) % 7 !== 1;
        const tint = occupied ? valley ? 0x42616d : 0x493e39 : black;
        trim.beam(at(t + .12, y + 1.5, d - .31), at(t + step - .08, y + 1.5, d - .31), .076, 1.84, tint);
        if (occupied) glow.beam(at(t + .38, y + 2.23, d - .38), at(t + step - .38, y + 2.23, d - .38),
          .067, .09, valley ? 0xefbe8c : 0xf6d8b0);
      }
    }
    run(base - .55, inset - .46, 1.44, 1.21, metal);
    run(base - .07, inset - 1.12, .21, .32, black);
    light(base - .41, inset - 1.22, .083, valley ? .094 : .19, valley ? 0x34b1b4 : ice);
    run(top - .28, back + 1.08, 2.83, .51, metal);
    run(top + 2.28, back + 1.85, .54, 6.11, black);
    run(top + 1.19, back + 1.48, .54, .44, metal);
    run(top + 4.91, back + .96, 2.19, .55, metal);
    const count = Math.ceil(galleryEdge(span, back) / 4.42), delta = galleryEdge(span, back) / count;
    for (let i = -count; i < count; i++) {
      const t = delta * i;
      trim.beam(at(t, top - .35, back + 1.31), at(t, top + 4.99, back + 1.31), .43, .39, metal);
      if (valley) {
        trim.beam(at(t, top + 1.43, back + 1.21), at(t + delta, top + 4.68, back + 1.21), .16, .17, steel);
        glow.beam(at(t + .52, top + 4.17, back + .87), at(t + delta - .51, top + 4.17, back + .87), .13, .14, 0x799ca8);
      }
    }
    if (!valley && end) {
      const k = Math.sign(at(0, 0)[2]);
      trim.block(0, 27.6, 59.78 * k, 10.11, 4.71, .67, black);
      for (const s of sides) trim.block(4.46 * s, 25.13, 59.84 * k, .24, 1.99, .31, bronze);
    }
  }
  if (!valley) foldingWall(trim, glow, compact);
  glow.install(root, false, valley ? 'Valley suite lighting' : 'Pavilion light channels');
}

function galleryShell(roof: VenueTrim, valley: boolean) {
  const ceiling = valley ? 40.94 : 33.36;
  roof.block(0, ceiling, 0, 114, .81, 132, valley ? 0x1b2227 : 0x111019);
  for (const s of sides) {
    roof.block(56.64 * s, ceiling - 6.7, 0, .68, 13.81, 132, black);
    roof.block(0, ceiling - 6.7, 65.64 * s, 113.2, 13.81, .68, black);
  }
}

// Exposed lattice girders above a four-sided video cube. The four anchor
// positions sit on the lower, parallel lighting bridges beside the cube.
export function valleyRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  galleryShell(roof, true);
  for (let i = -5; i <= 5; i++) {
    const z = i * 11.33;
    for (const y of [35.76, 40.31]) roof.block(0, y, z, 113.3, .51, .61, steel);
    const n = compact ? 8 : 12;
    for (let j = -n; j < n; j++) {
      const a = j % 2 ? 35.71 : 40.29;
      roof.beam([j * 56.5 / n, a, z], [(j + 1) * 56.5 / n, 76 - a, z], .3, .29, 0x778487);
      if (j % 2 === 0) roof.block(j * 56.5 / n, 37.99, z, .32, 4.61, .21, iron);
    }
  }
  for (const s of sides) {
    for (const x of [8.33, 18.94, 29.67, 45.08]) {
      roof.block(x * s, 35.32, 0, .5, .5, 123, steel);
      for (let i = -4; i < 4; i++) {
        const z = i * 11.33;
        roof.beam([s * x, 35.56, z], [s * (x - 8.3), 35.56, z + 11.33], .17, .19, iron);
      }
    }
    for (const y of [27.4, 28.75]) roof.block(18.94 * s, y, 0, .43, .34, 89.37, steel);
    for (let j = -17; j < 17; j++) {
      const z = j * 2.61;
      roof.beam([18.94 * s, 27.4, z], [18.94 * s, 28.75, z + 2.61], .16, .16, iron);
      if (j % 4 === 0) roof.block(18.94 * s, 32, z, .16, 6.7, .18, pearl);
    }
    for (const k of sides) {
      const [x, h, z] = valleyBank(s, k);
      const at = (u: number, y: number, d: number): Point => [x + s * d, y, z + s * u];
      floodRack(roof, panel, at, h, 21.93, compact ? 18 : 24, 2, iron);
      roof.beam([4.46 * s, 27.8, 4.48 * k], [8.33 * s, 35.52, 11.33 * k], .2, .21, steel);
    }
  }
  roof.block(0, 24.72, 0, 9.98, 4.77, 9.98, black);
  for (const y of [22.29, 27.09]) roof.block(0, y, 0, 10.28, .35, 10.28, teal);
  for (const y of [21.66, 27.65]) roof.block(0, y, 0, 9.11, .94, 9.11, slate);
  for (const y of [21.35, 27.99]) roof.block(0, y, 0, 9.31, .2, 9.31, brass);
  for (const k of sides) for (const s of sides) {
    roof.block(4.81 * k, 24.79, 4.81 * s, .49, 5.39, .49, steel);
    for (let j = 0; j < 5; j++) roof.block(j * k, 28.32, 4.49 * s, .59, .57, .19, brass);
  }
}

export function pavilionRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  galleryShell(roof, false);
  for (let j = -4; j <= 4; j++) {
    const z = j * 12.32;
    for (const y of [29.45, 32.79]) roof.block(0, y, z, 113.6, .48, .52, iron);
    for (let i = -10; i < 10; i++) {
      roof.beam([i * 5.65, i % 2 ? 32.8 : 29.45, z], [(i + 1) * 5.65, i % 2 ? 29.45 : 32.8, z], .21, .23, steel);
    }
  }
  for (const s of sides) {
    for (const x of [15.1, 29.5]) {
      for (const y of [24.78, 26.3]) roof.block(s * x, y, 0, .26, .25, 86.16, steel);
      for (let j = -16; j < 16; j++) {
        const z = j * 2.67;
        roof.beam([s * x, 24.78, z], [s * x, 26.3, z + 2.67], .18, .18, iron);
        if (j % 2 === 0) roof.block(s * x, 27.89, z, .13, 3.41, .14, steel);
        if (x > 21) {
          roof.block(s * x, 24.18, z, .68, 1.1, .63, black);
          roof.block(s * (x - .32), 24.09, z, .26, .63, .58, silverBlue);
        }
      }
    }
    for (const k of sides) {
      const [x, h, z] = pavilionBank(s, k);
      const at = (u: number, y: number, d: number): Point => [x + s * d, y, z + s * u];
      floodRack(roof, panel, at, h, 19.55, compact ? 16 : 22, 2, slate);
    }
    // Shorter baffles leave headroom over the last diagonal rows and
    // preserve a clear sightline to the two fixed end screens.
    for (let j = -5; j <= 5; j++) {
      const x = j * 5.91;
      roof.block(x, 27.89, s * 49.28, 5.48, 3.25, 1.04, j % 2 ? black : 0x211d29);
      roof.block(x, 26.26, s * 49.23, 5.53, .21, 1.32, bronze);
    }
  }
}
