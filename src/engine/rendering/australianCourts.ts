import { floodRack } from './galleryDetails';
import type { Band } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const white = 0xe7e9e6, steel = 0x86939e, silver = 0xb1bdc5, graphite = 0x404d59;
const turquoise = 0x125450, green = 0x184635, blue = 0x173a6e, glass = 0x294258;
const bays = 24;
function spoke(i: number, y: number, offset = 0): Point {
  const t = i * 2 * Math.PI / bays;
  return [(55.8 + offset) * Math.cos(t), y, (64.8 + offset) * Math.sin(t)];
}

export const sydneyBank = (sx: number, sz: number): Point => {
  const [x, y, z] = spoke(2, 29.79, -21.03);
  return [sx * x, y, sz * z];
};

// The original open stadium: a continuous walk over the upper bowl and
// an exposed polygon of structural bays. The later all-weather version
// has its own enclosed clerestory and inward cable net in harbourArena.
export function sydneyGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.69, 0, 538, .78, 538, 0x517554);
  trim.block(0, -.41, 0, 132, .41, 149, 0xb5b1a5);
  band(trim, 19.14, 13.66, .18, .88, green);
  band(trim, 19.1, 14.16, .28, .12, white);
  band(trim, -.29, 2.4, .11, .17, turquoise);
  for (let i = 0; i < bays; i++) {
    const a = (h: number, d = 0) => spoke(i, h, d);
    const b = (h: number, d = 0) => spoke(i + 1, h, d);
    trim.sheet(a(25.27, -6.9), b(25.27, -6.9), b(25.31), a(25.31), silver, steel);
    trim.sheet(a(22.91), b(22.91), b(.13), a(.13), 0x8c9693, 0x6a7984);
    trim.beam(a(24.17), b(24.17), 1.16, 2.19, silver);
    trim.beam(a(25.62), b(25.62), .25, 1.03, turquoise);
    trim.beam(a(26.19), b(26.19), .29, .12, white);
    trim.beam(a(-.12, .58), a(26.16, .58), .76, .94, steel);
    trim.beam(a(21.19, .58), a(25.42, 2.9), .36, .42, steel);
    for (const y of [6.48, 14.06, 22.74]) trim.beam(a(y, .42), b(y, .42), .89, .53, silver);
    if (!compact) for (const y of [4.38, 11.81, 20.91]) trim.beam(a(y, .13), b(y, .13), .39, 1.71, glass);
  }
  for (const s of sides) {
    // Screens sit on the concourse rather than the removable shade.
    trim.block(0, 27.64, s * 59.93, 9.34, 4.25, .75, graphite);
    for (const k of sides) trim.block(k * 3.76, 25.21, s * 59.95, .35, 2.13, .52, steel);
    clubCourts(trim, 91 * s, 11, 2, 0x347b66, green);
    treeRow(trim, compact, -87, s * 83, 11.61, .27, 16, 2.88);
  }
}

// Corresponding ends of each cantilever are supported by the same
// radial frame. The trailing edge remains low over the concourse.
export function sydneyRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (let i = 0; i < bays; i++) {
    const chord = (t: number, j = i, dy = 0) => spoke(j, 28.85 + 2.69 * t + dy, 2.9 - 23.54 * t);
    roof.beam(spoke(i, 25.29, 2.9), chord(0), .59, .68, steel);
    roof.beam(spoke(i, 25.17, .58), chord(.41), .34, .43, silver);
    roof.beam(chord(0), chord(1), .54, .57, white, true);
    roof.beam(chord(0, i, 3.24), chord(1), .43, .49, white, true);
    for (let k = 0; k < 6; k++) {
      const a = k / 6, b = (k + 1) / 6;
      roof.beam(chord(a), chord(a, i, 3.24 * (1 - a)), .24, .25, silver);
      roof.beam(chord(a, i, 3.24 * (1 - a)), chord(b), .19, .22, silver);
      if (!compact || k % 2 === 0) roof.beam(chord(a), chord(a, i + 1), .16, .22, steel);
    }
    roof.sheet(chord(0), chord(0, i + 1), chord(1, i + 1), chord(1), 0xdbe2e4, 0xb5c1c9);
    roof.beam(chord(1), chord(1, i + 1), .55, .7, white);
    roof.beam(chord(1, i, -.51), chord(1, i + 1, -.51), .41, .29, graphite);
  }
  for (const sx of sides) for (const sz of sides) {
    const [x, h, z] = sydneyBank(sx, sz);
    const at = (u: number, y: number, d: number): Point =>
      [x + .866 * sx * d - .5 * sz * u, y, z + .5 * sz * d + .866 * sx * u];
    for (const k of sides) roof.beam(at(k * 2.4, h, .36), at(k * 2.4, 31.66, .12), .16, .19, graphite);
    floodRack(roof, panel, at, h, 7.24, 8, 2);
  }
}

// Memorial Drive: an open-sided ground under a high, light membrane.
// There are no posts within the seating rake. Four forked columns take
// the diagonal trusses clear of the old low stands on each side.
const width = 36, length = 45, eave = 22;
export const adelaideBank = (sx: number, sz: number): Point => [18 * sx, 21.41, 13.5 * sz];

export function adelaideGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.58, 0, 538, .53, 538, 0x567556);
  trim.block(0, -.4, 0, 101, .41, 116, 0xbdb4a4);
  band(trim, -.29, 2.44, .11, .2, blue);
  band(trim, 16.98, 11.8, .86, .63, silver);
  band(trim, 17.33, 12.46, .22, .99, blue);
  band(trim, 17.3, 12.99, .29, .13, white);
  for (const s of sides) {
    treeRow(trim, compact, -46, s * 54, 8.72, 0, 12, 3.77);
    treeRow(trim, compact, s * 46, -41, 0, 7.89, 12, 3.22);
    clubCourts(trim, 73 * s, 9, 2, 0x2a6a9b, 0x1e4366);
    // Stepped hospitality suites under the long edges.
    trim.block(33.33 * s, 7.6, 0, 4.65, 15.83, 44.17, 0x8d9ca3);
    trim.block(30.98 * s, 14.14, 0, .13, 2.31, 43.99, glass);
    trim.block(32.85 * s, 15.62, 0, 7.19, .33, 45.34, white);
    for (let j = -8; j <= 8; j++) {
      trim.block(30.81 * s, 14.26, j * 2.72, .18, 2.87, .14, silver);
      if (!compact) trim.block(35.71 * s, 7.31, j * 2.72, .87, 14.99, .43, white);
    }
    trim.block(0, 6.06, s * 42.57, 29.51, 12.91, 5.21, 0xa48064);
    trim.block(0, 12.25, s * 42.57, 29.9, .6, 5.82, white);
    trim.block(0, 14.72, s * 41.26, 7.48, 3.4, .51, graphite);
    for (const k of sides) {
      trim.block(k * 2.72, 12.83, s * 41.31, .25, 1.48, .23, graphite);
      trim.block(k * width, 7.84, s * length, 1.01, 16.44, 1.01, white);
      for (const [x, z] of [[0, 3.21], [3.21, 0]]) {
        trim.beam([width * k, 6.24, length * s], [(width - x) * k, 16, (length - z) * s], .48, .5, silver);
      }
      // External galleries between the clubhouse and the forked posts.
      trim.beam([k * 11.2, 11.52, s * 42.86], [k * 35.9, 11.52, s * 28.17], 2.71, .6, silver, true);
      for (let i = 0; i <= 5; i++) trim.block(k * (11.2 + 4.94 * i), 5.47, s * (42.86 - 2.938 * i), .61, 11.56, .61, silver);
    }
  }
}

export function adelaideRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // Each diamond is a real span with a raised translucent crown. A tie
  // chord lies below it so diagonal members read against the membrane.
  const joint = (a: number, b: number, dy = 0): Point =>
    [width * a, eave + 4.92 * (1 - a * a) + 1.25 * (1 - b * b) + dy, length * b];
  for (let i = -4; i < 4; i++) for (let j = -5; j < 5; j++) {
    const corners = [joint(i / 4, j / 5), joint(i / 4, (j + 1) / 5),
      joint((i + 1) / 4, (j + 1) / 5), joint((i + 1) / 4, j / 5)];
    const [a, b, c, d] = corners;
    roof.sheet(a, b, c, d, 0xe9ebea, 0xe5e8e6);
    for (const [p, q] of [[a, c], [b, d]]) {
      const lower = (v: Point): Point => [v[0], v[1] - 1.87, v[2]];
      roof.beam(p, q, .23, .31, silver);
      roof.beam(lower(p), lower(q), .19, .24, steel);
      const mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      roof.beam(lower(p), mid, .11, .14, silver);
      roof.beam(mid, lower(q), .11, .14, silver);
      if (!compact) roof.beam(p, lower(p), .14, .16, silver);
    }
    if (i === -4) roof.beam(a, b, .63, 1.72, silver);
    if (i === 3) roof.beam(c, d, .63, 1.72, silver);
    if (j === -5) roof.beam(a, d, .53, 1.37, white);
    if (j === 4) roof.beam(b, c, .53, 1.37, white);
  }
  for (const sx of sides) for (const sz of sides) {
    roof.beam([sx * width, 15.93, sz * length], joint(sx, sz), .99, .99, white);
    for (const [x, z] of [[0, 1], [1, 0]]) {
      roof.beam([sx * (width - 3.21 * x), 15.93, sz * (length - 3.21 * z)],
        joint(sx * (1 - .25 * x), sz * (1 - .2 * z)), .5, .51, silver);
    }
    const [x, h, z] = adelaideBank(sx, sz);
    const at = (u: number, y: number, d: number): Point => [x + sx * d, y, z + sx * u];
    for (const k of sides) roof.beam(at(k * 3, h, .41), at(k * 3, 26.44, .41), .16, .17, graphite);
    floodRack(roof, panel, at, h, 8.01, 9);
  }
}
