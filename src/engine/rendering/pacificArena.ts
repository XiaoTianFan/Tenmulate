import { galleryFrames, type Band } from './upperDeck';
import { palm } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const blue = 0x1a489e, cobalt = 0x235fc5, iron = 0x45536a, paint = 0xd2d6d1;
const warm = 0xffbc6b, glass = 0x16334d;

export function pacificBank(sx: number, sz: number): Point {
  return [38.81 * sx, 25.75, 14.1 * sz];
}

function resort(trim: VenueTrim, lamps: VenueTrim, compact: boolean) {
  trim.block(0, -.47, 0, 750, .54, 750, 0x24493c);
  trim.block(0, -.24, 0, 133, .19, 158, 0x80776b);
  for (const s of sides) {
    // Lanterns along the approaches, with palms clear of the stands.
    const count = compact ? 5 : 9;
    for (let i = 0; i < count; i++) {
      const t = -1 + 2 * i / (count - 1);
      palm(trim, compact, 56.7 * s, t * 61, -.17, 16 + 6 * Math.sin(i * 6.7 + s));
      if (i % 2 === 0) palm(trim, compact, t * 51, 69.5 * s, -.17, 19.5 + 4 * Math.cos(i + s));
      trim.block(58 * s, 2.74, t * 61, .16, 5.74, .16, iron);
      lamps.block(58 * s, 5.72, t * 61, .64, .45, .52, warm);
    }
    trim.block(s * 61, -.12, 0, 4.5, .093, 156, 0xd1c7a8);
    trim.block(0, -.12, s * 74, 121, .093, 4.5, 0xd1c7a8);
    for (const k of sides) {
      lamps.block(60.93 * s, -.035, 36.52 * k, .17, .061, 68.6, 0x876b4a);
      lamps.block(32.25 * s, -.035, 74 * k, 55, .061, .18, 0xc59058);
    }
  }
  // The distant wings step back from the promenade. A few lit rooms
  // and balcony slabs hold a readable silhouette against a dark sky.
  for (const s of sides) {
    const x = s * 75, z = s * 35;
    const levels = s < 0 ? 10 : 13;
    trim.block(x, levels * 1.59 - .15, z, 14.3, 3.18 * levels, 54, 0xc3baad);
    trim.block(x, 3.18 * levels, z, 15.8, .67, 56, paint);
    for (const k of sides) {
      const w = z + 27.04 * k;
      trim.block(x, 1.59 * levels, w, 7.43, 3.18 * levels, .18, glass);
      for (let j = 1; j < levels; j++) {
        trim.block(x, 3.18 * j, w + k * .11, 7.52, .34, .26, paint);
        if (!(j % 3)) lamps.block(x + s * 1.42, 3.18 * j + 1.41, w + k * .17, 2.57, 1.12, .092, warm);
      }
      lamps.block(x + k * 7.53, 3.18 * levels, z, .15, .071, 54.31, 0xbc9364);
    }
    for (let j = 1; j < levels; j++) {
      const y = j * 3.18;
      trim.block(x - s * 7.14, y, z, 2.3, .42, 54, 0xd5ceb9);
      trim.block(x - s * 7.16, y + 1.43, z, .22, 2.05, 51.4, glass);
      trim.block(x - s * 8.17, y + .89, z, .17, .94, 54, 0x8d9394);
      for (let k = -5; k <= 5; k++) {
        if ((j * 7 + k * 11) % 5 !== 0) continue;
        lamps.block(x - s * 7.31, y + 1.66, z + k * 4.63, .13, 1.52, 2.6, (k + j) % 2 ? warm : 0x9eafba);
      }
    }
  }
  // A low, open marquee beyond the baseline with a single ring of bulbs.
  const n = compact ? 12 : 20;
  const ring = (i: number, r: number, h: number): Point =>
    [Math.cos(i * Math.PI * 2 / n) * r, h, 91 + Math.sin(i * Math.PI * 2 / n) * r];
  for (let i = 0; i < n; i++) {
    trim.beam(ring(i, 13.4, -.16), ring(i, 13.4, 8.4), .29, .28, blue);
    trim.sheet(ring(i, .21, 15.1), ring(i + 1, .21, 15.1), ring(i + 1, 13.6, 8.41),
      ring(i, 13.6, 8.41), 0x604b3f, 0x594740);
    lamps.beam(ring(i, .2, 15.24), ring(i, 13.56, 8.6), .127, .12, warm);
    lamps.beam(ring(i, 13.56, 8.36), ring(i + 1, 13.56, 8.36), .12, .13, warm);
  }
}

export function pacificGallery(trim: VenueTrim, lamps: VenueTrim, compact: boolean, band: Band) {
  resort(trim, lamps, compact);
  band(trim, -.35, 2.43, .13, .218, cobalt);
  band(trim, 16.36, 12.23, .16, .91, blue);
  for (const { at, span } of galleryFrames('pacific-arena')) {
    const w = span / 2 + .17;
    trim.beam(at(-w, 12.86, .28), at(w, 12.86, .28), .51, 2.26, blue, true);
    trim.beam(at(-w, 13.81), at(w, 13.81), 1.12, .3, cobalt, true);
    trim.beam(at(-w, 13.97), at(w, 13.97), .14, .071, paint);
    const count = Math.round(span / 4.69);
    for (let j = 0; j < count; j++) {
      const u = (j + .5) * span / count - span / 2;
      if (!(j % 3)) trim.beam(at(u - .86, 12.82, -.04), at(u + .86, 12.82, -.04), .094, 1.94, glass);
      else trim.beam(at(u - 1.41, 13.03, -.05), at(u + 1.41, 13.03, -.05), .14, .11, 0x7596dc);
      lamps.beam(at(u - .51, 13.65, -.49), at(u + .51, 13.65, -.49), .081, .12, 0x7791dc);
    }
    // Indirect blue lighting on the edge of each hospitality terrace.
    lamps.beam(at(-w, 13.87, -.58), at(w, 13.87, -.58), .06, .072, 0x7c9ecb);
  }
  for (const s of sides) {
    // A glazed hospitality pavilion caps each baseline. The score faces
    // are part of the fixed cabin so they remain in the cutaway view.
    trim.block(0, 24.22, s * 58.87, 32.44, 4.44, 4.3, blue);
    trim.block(0, 25.14, s * 56.55, 32.33, 1.83, .37, glass);
    trim.block(0, 26.52, s * 58.47, 32.92, .34, 5.4, paint);
    lamps.block(0, 26.56, s * 61.19, 31.91, .13, .08, 0x89add7);
    trim.block(0, 25, s * 56.43, 8.09, 3.65, 1.06, 0x173265);
    trim.block(0, 21.94, s * 58.52, 32.64, .39, 5.12, paint);
    for (const x of [-15.8, -5.4, 5.4, 15.8]) {
      trim.block(x, 10.76, s * 60.59, .31, 22.04, .34, paint);
      trim.beam([x, 14.63, s * 56.08], [x, 21.84, s * 60.59], .16, .18, iron);
      trim.beam([x, 21.84, s * 56.08], [x, 14.63, s * 60.59], .16, .18, iron);
    }
    for (let i = -8; i <= 8; i++) {
      const x = i * 1.98;
      if (Math.abs(i) < 3) continue;
      trim.block(x, 25.2, 56.35 * s, .145, 2.4, .14, paint);
      if (Math.abs(i) !== 8)
        lamps.block(x + .94, 25.91, 56.32 * s, 1.51, .096, .064, warm);
    }
    for (const k of sides) for (const x of [5.32, 9.91, 15]) {
      trim.block(k * x, 28.07, s * 58.73, .073, 2.82, .074, paint);
      trim.block(k * x, 26.76, s * 58.73, .48, .26, .42, iron);
    }
  }
}

/** Two long floodlight bridges run parallel to the sidelines. The rear
 * masts and cantilevers leave the first rows unobstructed. */
export function pacificRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of sides) {
    for (const x of [39.36, 47.31]) {
      for (const h of [26.59, 27.84]) roof.block(x * s, h, 0, .173, .18, 51.39, paint);
      for (let j = -12; j < 12; j++) {
        const z = j * 2.14;
        roof.beam([x * s, j % 2 ? 26.59 : 27.84, z], [x * s, j % 2 ? 27.84 : 26.59, z + 2.14], .132, .129, iron);
      }
    }
    for (let n = -2; n <= 2; n++) {
      const z = n * 12.76;
      roof.block(47.31 * s, 24.84, z, .49, 6.35, .53, paint);
      roof.block(47.31 * s, 27.13, z, .79, .63, .76, iron);
      roof.beam([47.31 * s, 23.22, z], [39.36 * s, 26.59, z], .269, .24, iron);
      for (const y of [26.59, 27.84]) roof.beam([47.31 * s, y, z], [39.36 * s, y, z], .23, .19, paint);
      if (!compact) for (let j = 0; j < 4; j++) {
        const x = 39.36 + 1.99 * j;
        roof.beam([x * s, j % 2 ? 26.59 : 27.84, z], [(x + 1.99) * s, j % 2 ? 27.84 : 26.59, z], .17, .13, iron);
      }
    }
    for (let j = -9; j <= 9; j++) {
      const z = j * 2.82;
      roof.block(39.32 * s, 26.32, z, .27, .56, .22, iron);
      roof.block(39.32 * s, 25.75, z, .92, 1.02, 2.22, 0x334054);
      for (const k of sides) roof.block(38.86 * s, 25.75, z + .54 * k, .077, .86, .87, paint);
      panel([38.81 * s, 25.33, z - .966 * s], [38.81 * s, 26.17, z + .966 * s], 2.47, 1.98);
    }
  }
}
