import { floodRack, galleryBand } from './galleryDetails';
import { cornerFrame, galleryEdge, galleryFrames, type Band } from './upperDeck';
import { palm, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const concrete = 0xbdbbb6, pearl = 0xe2e3e3, iron = 0x565e69, charcoal = 0x2a3441;
const navy = 0x142f72, marine = 0x213d7c, glass = 0x364958, tangerine = 0xedb474;

export function pacificBowlBank(sx: number, sz: number): Point {
  return [47.33 * sx, 31.34, 16.5 * sz];
}

// The narrow diagonal stands carry two score screens on opposite corners.
// They have their own columns, independent of the sideline light trusses.
export function pacificSign(s: number) {
  return cornerFrame(s, s, 39.14, 48.14);
}

export function pacificBowlGallery(trim: VenueTrim, lamps: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -1.29, 0, 842, .6, 842, 0x515e4e);
  trim.block(0, -.73, 0, 193, .65, 183, 0x555e51);
  for (const k of sides) {
    trim.block(0, -.73, k * 97, 390, .32, 8.49, 0x868987);
    trim.block(k * 98, -.82, 0, 7.2, .25, 340, 0x868987);
    trim.block(k * 78.6, -.45, 0, 9.3, .27, 185.65, 0xb4ada0);
    for (let j = -2; j <= 2; j++) {
      const z = j * 26.64;
      trim.block(k * 84.4, 1.42, z, 12.6, 4.57, 17.32, 0xb6b1a0);
      trim.block(k * 84.4, 3.74, z, 12.87, .29, 17.75, pearl);
    }
  }
  trim.block(0, -.41, 0, 124, .4, 146, 0xa5a19b);
  band(trim, -.29, 2.45, .09, .17, marine);
  band(trim, 17.61, 12.36, .19, .98, concrete);
  band(trim, 17.54, 12.91, .21, .16, navy);
  for (const frame of galleryFrames('pacific-bowl')) {
    const { at, span, side, end } = frame;
    const strip = galleryBand(trim, frame), light = galleryBand(lamps, frame);
    // An open concourse looks through to the support piers. Recess the
    // club glazing behind the public handrail and blue parapet.
    strip(13.62, 1.86, .38, 3.64, glass);
    strip(12.4, .24, .23, 1.03, navy);
    strip(12.99, .22, .22, .15, pearl);
    strip(15.83, 1.64, 4.16, .73, concrete);
    strip(15.83, -.54, .31, .47, marine);
    light(15.46, -.21, .099, .093, 0x7eadee);
    const modules = side ? 12 : end ? 8 : 4;
    for (let j = 0; j < modules; j++) {
      const start = (j / modules - .5) * span;
      const finish = start + span / modules;
      trim.beam(at(start, 11.84, .65), at(start, 15.63, .65), .52, .38, pearl);
      trim.beam(at(start, 13.35, 1.57), at(finish, 13.35, 1.57), .15, .09, iron);
      lamps.beam(at(start + .61, 15.37, 1.35), at(finish - .63, 15.37, 1.35), .19, .15,
        j % 3 ? 0xffe7b4 : 0x94acd2);
      if (j % 3 === 2) trim.beam(at(start, 13.65, 1.52), at(finish, 13.65, 1.52), .11, 2.92, charcoal);
    }
    strip(25.14, 15.61, 2.92, .64, concrete);
    strip(26.26, 16.58, .24, 1.79, pearl);
    strip(27.21, 16.58, .39, .14, marine);
    strip(16.12, 15.71, .51, .71, pearl);
    strip(8.23, 15.71, .52, .56, concrete);
    // Cross-braced perimeter bents underpin the outboard walk. Keep the
    // diagonal soffits visible through the open outer frame from above.
    const w = galleryEdge(span, 15.73);
    for (let j = 0; j < modules; j++) {
      const a = w * (2 * j / modules - 1), b = a + 2 * w / modules;
      trim.beam(at(a, -.32, 15.73), at(a, 25.3, 15.73), .82, .65, pearl);
      trim.beam(at(a, 8.16, 15.78), at(b, 16.15, 15.78), .37, .39, concrete);
      if (!compact || j % 2 === 0) trim.beam(at(a, 16.15, 15.64), at(b, 8.16, 15.64), .37, .39, concrete);
      trim.beam(at(a, 16, 15.6), at(a * .91, 22.35, 10.21), .37, .44, iron);
      if (end && !(j % 2)) lamps.beam(at(a, 24.72, 15.97), at(b, 24.72, 15.97), .13, .11, tangerine);
    }
  }
  for (const s of sides) {
    // A high pavilion above each baseline, with a band of glass between
    // corner posts, a balcony and a suspended interior light valance.
    trim.block(0, 25.27, s * 62.49, 33.7, .75, 7.3, concrete);
    trim.block(0, 27.91, s * 63.51, 32.94, 4.7, 4.87, charcoal);
    trim.block(0, 27.96, s * 61.06, 32.58, 3.37, .42, glass);
    trim.block(0, 26.33, s * 58.89, 33.21, 1.51, .37, navy);
    trim.block(0, 27.17, s * 58.88, 33.46, .16, .48, pearl);
    for (let j = -4; j <= 4; j++) {
      trim.block(j * 4.05, 27.77, s * 60.68, .28, 5.62, .39, iron);
      if (j < 4) lamps.block((j + .5) * 4.05, 29.43, s * 60.63, 3.53, .12, .09, tangerine);
      if (j % 2 === 0) {
        trim.block(j * 4.05, 12.32, s * 65.58, .71, 25.27, .74, pearl);
        trim.beam([j * 4.05, 17.63, s * 59.69], [j * 4.05, 25.1, s * 65.58], .47, .39, concrete);
      }
    }
    const at = pacificSign(s);
    trim.beam(at(-5.18, 28.76, .57), at(5.18, 28.76, .57), 1.02, 4.79, charcoal, true);
    for (const k of sides) {
      trim.beam(at(4.31 * k, 25.21, .43), at(4.31 * k, 26.88, .43), .27, .39, iron);
      trim.beam(at(4.31 * k, 28.7, .64), at(4.31 * k, 25.35, 1.63), .17, .27, pearl);
      for (const z of [40.3, 47.5, 54.7]) {
        const x = 54 + 1.48 * Math.sin(z);
        palm(trim, compact, x * s, z * k, -.28, 11.53 + Math.sin(z) * 1.67);
        trim.block(x * s, .18, z * k, 3.66, .72, 3.66, concrete);
      }
    }
    for (const z of [-24, 0, 24]) {
      // Raised landings and open stair flights meet the suite levels.
      trim.block(53.58 * s, 8.06, z, 5.03, 16.7, 5.72, 0x8c949b);
      for (let i = 0; i < 6; i++) {
        const y = i * 4.19;
        trim.block(53.42 * s, y, z, 5.35, .42, 6.08, concrete);
        trim.beam([53.41 * s, y, z + 2.9], [51 * s, y + 4.15, z + 9.11], 3.04, .46, pearl, true);
        lamps.block(56.11 * s, y - .17, z, .14, .22, 4.43, 0xffddab);
      }
      for (const k of sides) trim.block(55.84 * s, 12.33, z + 2.75 * k, .46, 25.35, .51, pearl);
    }
    treeRow(trim, compact, s * 69, -49, 0, 10.9, 10, 1.51);
    for (let i = -3; i <= 3; i++) trim.block(i * 13.6, 2.52, s * 80, 11.2, 6.09, 12, 0xc4bda9);
  }
}

export function pacificBowlRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of sides) {
    roof.block(0, 30.61, 61.95 * s, 35.28, .49, 9.76, pearl);
    roof.block(0, 30.41, 56.97 * s, 35.4, .47, .31, marine);
    for (let j = -3; j <= 3; j++) roof.block(j * 5.63, 30.28, 61.87 * s, .24, .44, 9.38, iron);
    // The long light bridges run the full length of the east and west
    // terraces. Tall silver backing panels and exposed stays sit between.
    roof.block(51.42 * s, 29.32, 0, .57, 4.56, 66.02, 0xb9bdc0);
    for (const y of [27.31, 31.46]) roof.block(51 * s, y, 0, .44, .35, 66.18, charcoal);
    for (let i = -4; i <= 4; i++) {
      const z = 8.25 * i;
      roof.block(50.94 * s, 29.06, z, .42, 5.4, .39, iron);
      roof.beam([50.94 * s, 31.5, z], [47.52 * s, 31.5, z], .39, .39, iron);
      roof.beam([50.94 * s, 27.28, z], [47.52 * s, 31.5, z], .28, .31, iron);
      if (i === 4) continue;
      for (const k of sides) roof.beam([50.83 * s, 29.33 + 2 * k, z], [50.83 * s, 29.33 - 2 * k, z + 8.25], .23, .24, charcoal);
    }
    for (const k of sides) {
      const [x, y, z] = pacificBowlBank(s, k);
      const at = (u: number, h: number, d: number): Point => [x + s * d, h, z + s * u];
      floodRack(roof, panel, at, y, 32.71, compact ? 22 : 32, 2, iron);
    }
  }
}
