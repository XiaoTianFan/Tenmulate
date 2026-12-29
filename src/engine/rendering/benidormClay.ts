import { cornerSteps, galleryBand } from './galleryDetails';
import { sideLamps } from './indoorCourts';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const signs = [-1, 1], green = 0x144c37, pine = 0x123829, iron = 0x41484d, zinc = 0x8e979b;
const ash = 0xdedacf, gold = 0xe7a842, russet = 0x9e3528, fabric = 0xe8e8df, dark = 0x293741;
const { rows, rise, base, x, z, inset, tread } = standsProfile['benidorm-clay'];
const back = inset + rows * tread, top = base + rise * (rows - 1);

// The seating and temporary stairs are scaffold-supported on all four
// sides. The press platform sits above the short south stand at 25 m.
export function benidormGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.53, 0, 688, .61, 688, 0x8e9566);
  trim.block(0, -.26, 0, 133, .23, 142, 0x8a8986);
  band(trim, -.27, 2.31, .12, .36, pine);
  band(trim, 19.14, 12.03, .38, 1, green);
  band(trim, 18.89, 12.41, .14, .18, ash);
  for (const frame of galleryFrames('benidorm-clay')) {
    const { at, span, side, end } = frame, run = galleryBand(trim, frame);
    const w = galleryEdge(span, back + .54);
    run(base - .81, .38, 2.39, 1.6, green);
    run(base - .34, -.87, .16, .16, gold);
    run(base - 1.12, -.84, .17, .71, pine);
    run(top + 1.88, back + .61, .18, 1.45, side ? pine : green);
    run(top + 1.56, back + .43, .19, .26, russet);
    run(top + 2.66, back + .61, .33, .14, ash);
    cornerSteps(trim, frame, 'benidorm-clay');
    const panels = side ? 16 : end ? 12 : 7, pitch = w * 2 / panels;
    for (let j = 0; j < panels; j++) {
      const u = -w + pitch * j;
      trim.beam(at(u, -.2, back + .48), at(u, top + 2.71, back + .48), .19, .19, zinc);
      trim.beam(at(u, top - 2.2, back + .51), at(u + pitch, top, back + .51), .13, .13, zinc);
      for (let level = 0; level < 4; level++) {
        const y = level * 5.45;
        trim.beam(at(u, y, back + .51), at(u + pitch, y + 5.45, back + .51), .13, .13, iron);
        if (!compact) trim.beam(at(u, y + 5.45, back + .51), at(u + pitch, y, back + .51), .13, .13, zinc);
      }
      if (!(side || end) || j % 3 === 0) continue;
      // Slit wind screens reveal the open cross-braces in the corners.
      const front = back + .69, lo = 6.45, hi = top - 1.62;
      trim.sheet(at(u + .48, lo, front), at(u + pitch - .46, lo, front), at(u + pitch - .46, hi, front),
        at(u + .48, hi, front), green, pine);
    }
    for (let j = 0; j <= 4; j++) run(j * 5.45, back + .52, .19, .24, iron);
  }
  for (const k of signs) {
    const press = k > 0, width = press ? 32 : 15;
    // Set the projecting floor slab behind the last spectator row.
    const q = (back + z + 3.42) * k;
    const h = top + 3.75;
    trim.block(0, 24.79, q, width + .67, .42, 5.69, iron);
    trim.block(0, h, q, width, 5.38, 4.94, ash);
    trim.block(0, h, k * 59.74, 9.47, 4.33, .81, dark);
    trim.block(0, h + 2.69, q, width + 1, .35, 5.9, fabric);
    for (const s of signs) {
      for (const d of [1.04, 4.93]) {
        trim.block(s * (width / 2 - .56), 12.45, k * (back + z + d), .36, 24.77, .38, zinc);
        trim.block(s * 4.2, 12.45, k * (back + z + d), .36, 24.77, .38, zinc);
      }
    }
    if (!press) continue;
    for (const s of signs) for (let n = 0; n < 4; n++) {
      const u = (6.34 + n * 2.63) * s;
      trim.block(u, h, k * 61.81, 2.39, 2.14, .29, dark);
      trim.block(u, h + 1.36, k * 61.63, 2.53, .17, 1.06, whiteAluminium);
    }
  }
  // Staggered apartment towers and ridges, outside the temporary rig.
  for (const k of signs) {
    for (let j = 0; j < 8; j++) {
      const u = (j - 4) * 24, y = 40 + (j * 7 + 5) % 4 * 9;
      const a: Point = [u, -.2, k * 143], b: Point = [u + 24, -.2, k * 143];
      trim.sheet(a, b, [u + 24, 40 + ((j + 1) * 7 + 5) % 4 * 9, b[2]], [u, y, a[2]], 0x747864, 0x777e67);
    }
  }
  for (let j = -3; j <= 3; j++) {
    const z = j * 15.4, u = 106 + (j % 2) * 7.4, h = 32 + ((j + 4) * 7 % 5) * 8;
    trim.block(u, h * .5, z, 13, h, 12, ash);
    trim.block(u + 2, h, z, 7, 4, 7, zinc);
    trim.block(u - 6.51, h * .51, z, .21, h * .93, 9.44, 0x586d75);
    for (let y = h; y > 14; y -= compact ? 5 : 3.68) trim.block(u - 6.9, y, z, 1.52, .69, 10.31, fabric);
  }
}

const whiteAluminium = 0xcfd1cb;
export function benidormBank(sx: number, sz: number): Point {
  return [(x + back + .29) * sx, 30.16, sz * 24.6];
}

export function benidormRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const sx of signs) for (const sz of signs) {
    const [x, h, z] = benidormBank(sx, sz);
    for (const k of signs) {
      const a = x + .54 * sx, b = a + 1.5 * sx, q = z + 3.51 * k;
      for (const u of [a, b]) roof.block(u, 27.42, q, .26, 7.15, .26, zinc);
      roof.beam([a, h, q], [b, 24, q], .17, .17, iron);
      roof.beam([a, 24, q], [b, h, q], .17, .17, iron);
      roof.beam([a, h, q], [b, h, q], .33, .33, zinc);
      if (!compact) roof.beam([b, h - 2.23, q], [b, h - 2.23, z], .13, .15, iron);
    }
    roof.block(x + .55 * sx, h + 1.1, z, 2.02, .19, 9.67, fabric);
    roof.block(x + 2.02 * sx, 24.12, z, .42, .53, 7.83, zinc);
  }
  sideLamps(roof, panel, benidormBank, 9.3, 12, 3, iron);
}
