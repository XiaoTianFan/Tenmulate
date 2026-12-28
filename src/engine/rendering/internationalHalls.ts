import type { Group } from 'three';
import { cornerSteps, galleryBand } from './galleryDetails';
import { sideLamps } from './indoorCourts';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1];
const ink = 0x0c1118, iron = 0x3f4c5c, steel = 0x637389, silver = 0xa6b5c1, ash = 0x787e89;
const green = 0x0b4c3f, mint = 0x48d8a1, jade = 0x1a8269, smoke = 0x1c2a36;
const navy = 0x1b2641, blue = 0x213d79, ice = 0x8cafeb;

// Both arenas have two complete rakes, with hospitality boxes dividing
// them. The walls follow the octagonal stands right up to the roof line.
export function internationalGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band,
  style: 'sofia-indoor' | 'malaga-indoor') {
  const coast = style === 'malaga-indoor', glow = new VenueTrim();
  const { base, rows, inset, tread, rise } = standsProfile[style];
  const top = base + rise * (rows - 1), back = inset + tread * rows;
  const accent = coast ? green : navy, edge = coast ? jade : silver;
  const eave = coast ? 32.1 : 30.46;
  trim.block(0, -.41, 0, 102, .46, 122, 0x252d39);
  band(trim, -.26, 2.4, .11, .19, coast ? ink : navy);
  band(trim, 17.64, 12.06, .34, 1.24, accent);
  band(trim, 17.58, 12.76, .24, .16, edge);
  if (coast) band(glow, 17.43, 12.23, .146, .11, mint);
  for (const frame of galleryFrames(style)) {
    const { at, span, side, end } = frame;
    const run = galleryBand(trim, frame), light = galleryBand(glow, frame);
    const count = side ? 8 : 5;
    cornerSteps(trim, frame, style);
    // Close the service level below the upper tier. This outer skin
    // remains visible from the overhead view when the roof is hidden.
    run(eave * .5 - .08, back + 1.92, .55, eave + .39, coast ? ink : navy);
    run(1.04, back + 2.16, .24, 2.58, ink);
    run(base - .86, back + 2.16, .21, .59, coast ? jade : steel);
    // Recessed glazing and narrow metal fins. Set back the vertical
    // posts so the first row retains an unobstructed view of the net.
    run(11.8, .48, 2.96, .39, iron);
    run((base + 11) / 2, 1.68, .43, base - 11.02, ink);
    const cabin = coast ? 13.9 : 13.31, width = span / count;
    const h = coast ? 3.4 : 2.04;
    for (let j = 0; j < count; j++) {
      const a = width * j - span / 2, b = a + width;
      trim.beam(at(a, cabin, .97), at(b, cabin, .97), .24, h, j % 2 ? smoke : 0x263749);
      trim.beam(at(a, 11.81, .78), at(a, base - .4, .78), .58, .32, coast ? green : ash);
      if (!compact) {
        for (let i = 1; i < 4; i++) {
          const u = a + width * i / 4;
          trim.beam(at(u, cabin - h * .5, .84), at(u, cabin + h * .5, .84), .14, .12, steel);
        }
      }
      glow.beam(at(a + .19, cabin + h * .45, .76), at(b - .19, cabin + h * .45, .76),
        .1, .084, j % 3 ? 0x9dafb8 : 0xe0c290);
      if (!coast && j % 3 === 1) {
        trim.beam(at(a + .87, 13.11, -.08), at(b - .87, 13.11, -.08), .71, 2.48, navy, true);
        trim.beam(at(a + 1.18, 13.03, -.46), at(b - 1.18, 13.03, -.46), .09, 2.06, ink);
        glow.beam(at(a + 1.48, 14.11, -.49), at(b - 1.48, 14.11, -.49), .13, .086, 0x6ab9a1);
      }
    }
    run(cabin - h * .47, -.13, .8, .57, accent);
    run(base - .91, .19, 2.08, coast ? 1.78 : 1.08, accent);
    run(base - .11, .06, 1.76, .28, edge);
    light(base - .95, -.89, .106, coast ? .27 : .15, coast ? mint : ice);
    if (coast) {
      light(base - .55, -.89, .107, .081, mint);
      // Green silk over the parapets. The middle band is interrupted
      // at each stair landing, so its corners do not overlap the rails.
      for (let i = 0; i < count; i++) {
        const a = i * width - span / 2;
        for (let j = 0; j < 3; j++) {
          const u = a + width * .5 + (j - 1) * .38;
          trim.beam(at(u, 12.21, -.59), at(u + .35, 12.77, -.59), .11, .14, jade);
        }
      }
    }
    run(top - .25, back + 1.1, 2.43, .55, iron);
    run(top + 1.59, back + 1.24, 1.01, .74, accent);
    run(eave - .32, back + 1.31, 1.6, .64, coast ? green : iron);
    light(top + 1.74, back + .68, .13, .095, coast ? mint : ice);
    const n = side ? 10 : 6, spacing = 2 * galleryEdge(span, back + .83) / n;
    for (let j = 0; j < n; j++) {
      const t = (j - n / 2) * spacing;
      if (j > 0) {
        const u = t + (coast ? 1.27 : 0);
        trim.beam(at(t, 2.31, back + 2.33), at(u, top + 1.47, back + 2.33), .26, .44, coast ? green : steel);
        if (j % 2) {
          const gap = spacing * .27;
          trim.beam(at(t - gap, 2.36, back + 2.29), at(t + gap, 2.36, back + 2.29), .17, 5.02, ink);
          trim.beam(at(t - gap, 4.89, back + 2.73), at(t + gap, 4.89, back + 2.73), 1.23, .22, edge);
        }
      }
      trim.beam(at(t, top + 1.88, back + 1.01), at(t, eave, back + 1.01), .44, .28, coast ? smoke : steel);
      if (!coast) {
        trim.beam(at(t, top + 1.88, back + .93), at(t + spacing, eave - .36, back + .93), .19, .22, steel);
        glow.beam(at(t + .43, top + 2.11, back + .8), at(t + .43, eave - .79, back + .8), .13, .23, 0x515ec3);
        continue;
      }
      // Abstract three-piece pennants at the top gallery. Their
      // folded hems use different colours on the inside and outside.
      const u = t + spacing * .5, d = back + .38;
      trim.beam(at(u - 2.18, eave - .74, d), at(u + 2.18, eave - .74, d), .11, .13, silver, true);
      for (const offset of signs) {
        trim.beam(at(u + offset * 1.68, eave - .75, d), at(u + offset * 1.68, eave - .41, back + .85), .09, .09, steel);
      }
      for (let m = -1; m <= 1; m++) {
        const c = u + 1.33 * m, low = top + (m ? 3.06 : 2.58);
        const tint = m === 0 ? j % 2 ? 0xd5daca : jade : end ? 0x2e7d70 : 0x316495;
        trim.sheet(at(c - .56, eave - .75, d), at(c + .56, eave - .75, d),
          at(c + .56, low, d - .13), at(c - .56, low, d - .13), tint, tint);
        trim.sheet(at(c - .56, low, d - .13), at(c + .56, low, d - .13),
          at(c + .04, low - .55, d + .06), at(c - .04, low - .55, d + .06), tint, tint);
      }
    }
  }
  glow.install(root, false, coast ? 'Málaga gallery ribbons' : 'Sofia box lighting');
}

export function sofiaBank(sx: number, sz: number): Point {
  return [sx * 15.76, 25.7, sz * 12.54];
}

export function sofiaRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // The long arched steel trusses span the hall. Stop the crown at a
  // dark acoustic lining and keep the back of each screen opaque.
  const line = (j: number, x: number, drop = 0): Point => [x, 39.28 - 8.96 * (j / 12) ** 2 - drop, j * 5.05];
  for (let j = -12; j < 12; j++) {
    roof.sheet(line(j, -51.1), line(j + 1, -51.1), line(j + 1, 51.1), line(j, 51.1),
      steel, j % 2 ? 0x243045 : 0x303c52);
    roof.beam(line(j, -51.1, .26), line(j, 51.1, .26), .41, .46, iron);
    for (const s of signs) {
      const x = s * 50.86;
      roof.sheet(line(j, x), line(j + 1, x), [x, 30.21, (j + 1) * 5.05], [x, 30.21, j * 5.05], iron, blue);
    }
    for (let i = -5; i <= 5; i++) {
      const x = i * 10.16;
      roof.beam(line(j, x, 2.85), line(j + 1, x, 2.85), .41, .49, steel);
      roof.beam(line(j, x, j % 2 ? .08 : 2.84), line(j + 1, x, j % 2 ? 2.84 : .08), .28, .24, silver);
      if (!compact && i % 2 === 0) roof.beam(line(j, x, .21), line(j, x, 2.81), .17, .18, steel);
    }
  }
  for (const k of signs) {
    roof.block(50.9 * k, 27.57, 0, .55, 5.86, 121.17, navy);
    roof.block(0, 27.57, 60.38 * k, 101.67, 5.86, .55, navy);
    // Suspended end boards clear the first rows and the beam of the
    // outermost lamp. The whole assembly goes away in cutaway mode.
    roof.block(0, 24.32, k * 43.34, 12.24, 5.6, .84, ink);
    roof.block(0, 24.32, k * 43.89, 12.59, 5.87, .37, steel);
    for (const s of signs) {
      roof.beam([5.53 * s, 27, k * 43.5], line(8.61 * k, 5.53 * s), .18, .18, steel);
      roof.beam([5.53 * s, 27, k * 43.5], line(8 * k, 10.16 * s, 2.84), .18, .18, silver);
    }
    const x = k * 16.05;
    for (const y of [26.2, 27.54]) roof.block(x, y, 0, .46, .29, 50.86, steel);
    for (let j = -10; j < 10; j++) {
      const z = 2.525 * j;
      roof.beam([x, j % 2 ? 26.2 : 27.54, z], [x, j % 2 ? 27.54 : 26.2, z + 2.525], .18, .18, silver);
      if (j % 4 === 0) roof.beam([x, 27.53, z], line(j / 2, x, .23), .13, .13, iron);
    }
    roof.block(0, 27.35, k * 25.22, 32.16, .53, .51, iron);
  }
  sideLamps(roof, panel, sofiaBank, 24.56, 22, 1, iron);
}

export function malagaBank(sx: number, sz: number): Point {
  return [sx * 17.03, 24.3, sz * 12.34];
}

export function malagaRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // Orthogonal space frame. Offset the lower chord to give each
  // square of acoustic lining a four-sided support pyramid.
  const cell = (i: number, j: number, drop = 0): Point =>
    [10.3 * i, 36.18 - .074 * (i * i + j * j) - drop, 10.15 * j];
  for (let i = -5; i < 5; i++) for (let j = -6; j < 6; j++) {
    const a = cell(i, j), b = cell(i, j + 1), c = cell(i + 1, j + 1), d = cell(i + 1, j);
    const p = cell(i + .5, j + .5, 2.57);
    roof.sheet(a, b, c, d, steel, (i + j) % 2 ? smoke : 0x14202b);
    for (const v of [a, b, c, d]) roof.beam(v, p, .21, .22, iron);
    if (i < 4) roof.beam(p, cell(i + 1.5, j + .5, 2.57), .28, .26, steel);
    if (j < 5) roof.beam(p, cell(i + .5, j + 1.5, 2.57), .28, .26, steel);
    if (!compact) {
      roof.beam(a, b, .22, .32, iron);
      roof.beam(a, d, .22, .32, iron);
    }
  }
  for (const s of signs) {
    for (let i = -5; i < 5; i++) {
      const a = cell(i, s * 6), b = cell(i + 1, s * 6);
      roof.sheet(a, b, [b[0], 27.1, b[2]], [a[0], 27.1, a[2]], iron, ink);
    }
    for (let j = -6; j < 6; j++) {
      const a = cell(s * 5, j), b = cell(s * 5, j + 1);
      roof.sheet(a, b, [b[0], 27.1, b[2]], [a[0], 27.1, a[2]], iron, ink);
    }
    // A pair of green-edged catwalks surround the suspended screen.
    for (const h of [25.08, 26.31]) {
      roof.block(s * 17.31, h, 0, .39, .27, 49.91, green);
      roof.block(0, h, s * 24.7, 34.48, .27, .39, green);
    }
    for (let i = -8; i < 8; i++) {
      const z = i * 3.09, x = i * 2.16, y = i % 2 ? 25.08 : 26.31;
      roof.beam([s * 17.31, y, z], [s * 17.31, 51.39 - y, z + 3.09], .17, .17, jade);
      roof.beam([x, y, s * 24.7], [x + 2.16, 51.39 - y, s * 24.7], .17, .17, jade);
      if (i % 3 === 0) roof.beam([s * 17.31, 26.3, z], cell(s * 1.5, i > 0 ? 1.5 : -1.5, 2.57), .12, .12, steel);
    }
    for (const k of signs) {
      roof.beam([s * 4.77, 24.8, k * 4.77], cell(s * .5, k * .5, 2.57), .19, .17, steel);
      roof.beam([s * 4.77, 24.8, k * 4.77], cell(s * 1.5, k * .5, 2.57), .13, .13, steel);
    }
  }
  roof.block(0, 22.5, 0, 10.79, 4.87, 10.79, ink);
  roof.block(0, 25.16, 0, 11.05, .49, 11.05, green);
  roof.block(0, 19.97, 0, 10.96, .21, 10.96, jade);
  roof.block(0, 19.78, 0, 9.69, .26, 9.69, ink);
  roof.block(0, 19.57, 0, 7.94, .29, 7.94, smoke);
  sideLamps(roof, panel, malagaBank, 24.24, 18, 2, iron);
}
