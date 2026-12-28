import { radialPoint } from './bowlDetails';
import { bowls } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';
import type { LampPanel } from './venueLuminaires';
import { treeRow } from './venueGrounds';

const bowl = bowls['hard-open-arena']!;
const signs = [-1, 1];
const navy = 0x163963, blue = 0x2274b7, enamel = 0xe0e5e2, steel = 0x84949f;
const shadow = 0x253948, glass = 0x285363, zinc = 0xa3b2b4;
const rim = bowl.tiers[1].start + bowl.tiers[1].rows * bowl.depth;
type Band = (trim: VenueTrim, depth: number, y: number, w: number, h: number, color: number) => void;

/** Blue enameled guardrails follow the rounded aisles, including the four
 * cutouts in the first rows of the upper deck. */
export function riverTrim(trim: VenueTrim, compact: boolean, band: Band) {
  const mid = bowl.tiers[1].start;
  band(trim, -.29, 2.45, .1, .30, navy);
  band(trim, -.28, 2.68, .16, .11, blue);
  band(trim, mid - .48, 13.84, .30, .53, navy);
  band(trim, mid - .56, 14.15, .25, .087, blue);
  band(trim, mid - .37, 11.99, .22, .28, enamel);
  band(trim, rim + .34, 25.23, 1.55, .42, zinc);
  band(trim, rim - .45, 25.96, .15, 1.33, navy);
  band(trim, rim - .52, 26.64, .18, .13, blue);
  for (let i = 0; i < 32; i++) {
    const point = (d: number, t: number, y: number): Point => {
      const [x, z] = radialPoint(bowl, d, (i + t) / 32);
      return [x, y, z];
    };
    trim.beam(point(mid - .37, 0, 12), point(mid - .37, 0, 13.93), .19, .24, enamel);
    for (const t of [.06, .94]) {
      trim.beam(point(-.36, t, 2.38), point(-.36, t, 3.34), .075, .066, blue);
      if (i % 8 !== 3) continue;
      trim.beam(point(mid - .09, t, 13.96), point(mid - .09, t, 16.19), .26, .26, blue);
    }
    if (i % 8 === 3) trim.beam(point(mid - .09, .055, 16.15), point(mid - .09, .945, 16.15), .26, .21, enamel);
    trim.beam(point(-.36, .06, 3.32), point(-.36, .94, 3.32), .089, .088, blue, true);
    if (!compact) trim.beam(point(-.36, .06, 2.97), point(-.36, .94, 2.97), .047, .047, blue);
  }
  for (const s of signs) for (const k of signs) {
    const z = k * bowl.access.z;
    trim.block(14.08 * s, 2.28, z, .55, .16, 3.19, navy);
    trim.block(13.78 * s, 2.26, z, .09, .17, 3.21, blue);
  }
  trim.block(0, -.46, 0, 575, .52, 575, 0x52734d);
  trim.block(0, -.21, 0, 123, .24, 138, 0x969e99);
  for (const s of signs) {
    trim.block(0, -.06, 60.55 * s, 25, .11, 16.71, 0xbbbcb1);
    trim.block(0, -.13, 179 * s, 11, .08, 220, 0xb6b5ac);
    trim.block(175 * s, -.13, 0, 228, .08, 12, 0xb6b5ac);
    for (const k of signs) {
      treeRow(trim, compact, 58 * s, 10 * k, 0, 7 * k, 8);
      treeRow(trim, compact, 10 * k, 65 * s, 6.4 * k, 0, 8);
    }
    for (let j = -4; j < 5; j++) {
      if (j === 0) continue;
      trim.block(s * 58, .36, 14 * j, 4.7, .82, 12.9, 0x527345);
      trim.block(13 * j, .36, 65 * s, 11.93, .82, 4.6, 0x547548);
    }
  }
}

// Distances along and inward from each crossbar, tangent to the bowl.
// The taller side poles are offset from the lower pair at each end.
function mast(sx: number, sz: number, side: boolean) {
  const angle = side ? .76 : 1.11;
  const u = Math.cos(angle), v = Math.sin(angle);
  const radius = bowl.corner + rim + 1.21;
  const x = bowl.x - bowl.corner + u * radius;
  const z = bowl.z - bowl.corner + v * radius;
  const point = (t: number, y: number, inset = 0): Point =>
    [sx * (x + v * t - u * inset), y, sz * (z - u * t - v * inset)];
  return { point, h: side ? 39.22 : 37.14 };
}

export function riverBank(sx: number, sz: number): Point {
  const { point, h } = mast(sx, sz, false);
  return point(0, h, .44);
}

function floodlights(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const sx of signs) for (const sz of signs) for (const side of [false, true]) {
    const { point: p, h } = mast(sx, sz, side);
    roof.beam(p(-.55, 25.21, .52), p(.55, 25.21, .52), 2.11, .61, zinc, true);
    roof.beam(p(0, 24.65), p(0, h + 1.24), .38, .41, steel, true);
    roof.beam(p(0, 25.2), p(0, 28.6), .56, .57, zinc, true);
    roof.beam(p(-1.37, 30.3), p(1.37, 30.3), .21, .17, zinc, true);
    for (const s of signs) {
      roof.beam(p(0, h - 2.19), p(2.28 * s, h - .54), .11, .12, steel);
      roof.beam(p(2.78 * s, h - .92), p(2.78 * s, h + .88), .13, .11, steel);
      const y = h + s * .48;
      roof.beam(p(-3.61, y), p(3.61, y), .27, .24, shadow, true);
      for (let i = 0; i < 8; i++) {
        const t = (i - 3.5) * .91;
        // Individual reflector housings, with clipped upper/lower rims
        // in the detailed model. Eight diffusers register to one light UV.
        roof.beam(p(t - .37, y, .21), p(t + .37, y, .21), .39, .73, shadow, true);
        const edge = (a: number, b: number): Point => p(t + a, y + b, .414);
        const r = compact ? .28 : .16;
        roof.sheet(edge(-.309, -r), edge(.309, -r), edge(.309, r), edge(-.309, r), enamel, enamel);
        if (!compact) for (const k of signs) {
          roof.sheet(edge(-.309, k * r), edge(.309, k * r), edge(.16, k * .31), edge(-.16, k * .31), enamel, enamel);
        }
      }
      const front = sx * sz * 3.61;
      panel(p(front, y - .32, .44), p(-front, y + .32, .44), 4.7, 2.54);
    }
  }
}

/** A single cantilever over the south end. Its shallow blue underside
 * stays open to the court, with white steel webs across the leading edge. */
function pavilion(roof: VenueTrim, compact: boolean) {
  const nose = 42.1, back = 61.7, half = 19.6;
  const bays = compact ? 6 : 10;
  const p = (x: number, t: number, drop = 0): Point => [x, 33.85 - 1.42 * t - drop, nose + t * (back - nose)];
  for (let i = 0; i <= bays; i++) {
    const x = half * (2 * i / bays - 1);
    const u = x + 2 * half / bays;
    roof.beam(p(x, 0, .42), p(x, 1, .42), .31, .91, enamel, true);
    const foot = 58.8 - 3.1 * (x / half) ** 2;
    roof.block(x, 28.66, foot, .52, 7.1, .54, enamel);
    roof.beam([x, 28.65, foot], p(x, .31, .89), .23, .37, zinc);
    if (i === bays) break;
    roof.sheet(p(x, 0), p(x, 1), p(u, 1), p(u, 0), i % 2 ? 0x709796 : 0x79a29d, 0x477b83);
    for (let j = 0; j < 3; j++) {
      const left = x + (u - x) * j / 3, mid = left + (u - x) / 6;
      roof.beam(p(left, 0), p(mid, 0, .91), .085, .10, enamel);
      roof.beam(p(mid, 0, .91), p(2 * mid - left, 0), .085, .10, enamel);
    }
  }
  for (const t of [0, .37, .71, 1]) {
    roof.beam(p(-half, t, .96), p(half, t, .96), .22, .21, enamel, true);
    roof.beam(p(-half, t, .08), p(half, t, .08), .24, .2, zinc, true);
  }
  for (const k of signs) {
    // Frames for the two end displays, with a smaller uncovered press
    // deck behind the north one.
    roof.block(0, 25.92, 57.65 * k, 10.1, .44, 1.12, navy);
    for (const i of signs) roof.block(3.4 * i, 27.62, 57.82 * k, .27, 4.22, .45, steel);
  }
  roof.block(0, 27.47, -59.73, 18.4, 3.96, 3.47, glass);
  roof.block(0, 29.53, -59.54, 19.6, .41, 5.38, enamel);
  for (const i of [-1, 0, 1]) {
    const x = i * 8.55;
    roof.beam([x, 22.83, -57.39], [x, 25.7, -61.24], .24, .27, steel);
    roof.block(x, 25.45, -59.33, .34, .24, 4.09, steel);
  }
  for (let i = -4; i <= 4; i++) roof.block(i * 2.26, 27.42, -57.92, .11, 3.92, .14, steel);
}

/** At the west sideline two stacked, blue-glazed boxes turn the corner.
 * The opposite deck is lower and open on the court side. */
function suites(roof: VenueTrim, compact: boolean) {
  for (const k of signs) {
    const west = k < 0;
    const end = bowl.z - bowl.corner;
    const p = (t: number, y: number, d: number): Point => {
      const a = Math.max(0, Math.abs(t) - end) / (bowl.corner + rim);
      const r = bowl.corner + rim + d;
      return [k * (bowl.x - bowl.corner + r * Math.cos(a)), y, Math.sign(t) * (Math.min(end, Math.abs(t)) + r * Math.sin(a))];
    };
    const bays = west ? 14 : 8;
    for (let i = -bays; i < bays; i++) {
      const a = i * 2.86, b = a + 2.86;
      const span = (h: number, d: number, w: number, height: number, color: number) =>
        roof.beam(p(a, h, d), p(b, h, d), w, height, color, true);
      span(26.49, 1.5, 4.19, 1.96, navy);
      span(26.61, -.62, .15, .26, blue);
      const floors = west ? 2 : 1;
      for (let j = 0; j < floors; j++) {
        const base = 27.47 + j * 3.21;
        const dark = (i + j) % 3 === 0;
        // Set the glass behind the frames and add an upper reflector
        // band. The opposite suite is recessed behind a viewing rail.
        const front = west ? -.31 : .86;
        span(base + 1.48, (3.59 + front) / 2, 3.59 - front, 2.97, west ? (dark ? 0x31576a : glass) : shadow);
        span(base + 2.22, front - .045, .079, .86, dark ? 0x436678 : 0x527786);
        span(base + 3, 1.21, 5.53, .48, west ? 0x1e3546 : enamel);
        roof.beam(p(a, base, -.36), p(a, base + 2.99, -.36), .16, .13, west ? zinc : enamel);
        if (!compact) span(base + 1.78, front - .085, .12, .088, steel);
        if (west) {
          span(base + .12, -.48, .51, .26, blue);
          if (i % 3 === 0) roof.beam(p(a, base + .58, -.33), p(a, base + 2.72, -1.51), .18, .21, zinc);
        } else {
          span(base + .24, -.71, 1.01, .47, enamel);
          span(base + 1.07, -1.17, .088, .088, blue);
          roof.beam(p(a, base + .45, -1.17), p(a, base + 1.1, -1.17), .081, .081, blue);
          span(base + .04, 0, 1.94, .15, enamel);
        }
      }
    }
  }
}

export function riverRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  pavilion(roof, compact);
  suites(roof, compact);
  floodlights(roof, compact, panel);
}
