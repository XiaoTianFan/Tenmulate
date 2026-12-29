import type { Group } from 'three';
import { ring } from './bowlDetails';
import { cornerSteps, galleryBand } from './galleryDetails';
import { sideLamps } from './indoorCourts';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1], steel = 0x797f8a, pale = 0xb3bdca, iron = 0x414650, liner = 0x1b202d;
const black = 0x0c1319, red = 0x9e232d, warm = 0xf9d5a8, blue = 0x223f8f, concrete = 0xbab4ab;
const green = 0x10432d, glass = 0x313640;
const longRibs = [-26, 0, 26], crossRibs = [-44, -15, 15, 44];

// The column grid is set out from the 102 × 132 m roof. There are
// four transverse and three longitudinal spans, each on two uprights.
export function belgradeGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const glow = new VenueTrim();
  const { rows, base, inset, tread, rise } = standsProfile['belgrade-indoor'];
  const back = inset + rows * tread, top = base + (rows - 1) * rise;
  trim.block(0, -.41, 0, 104, .47, 133, iron);
  band(trim, -.28, 2.42, .17, .22, green);
  band(trim, 17.2, 12.13, .32, 1.43, red);
  band(trim, 17.03, 12.84, .27, .13, pale);
  for (const frame of galleryFrames('belgrade-indoor')) {
    const { at, span, side, end } = frame;
    const run = galleryBand(trim, frame), light = galleryBand(glow, frame);
    cornerSteps(trim, frame, 'belgrade-indoor');
    run(15.13, back + 1.18, .38, 30.84, liner);
    run(top + 2.2, back + 1.12, .92, 1.73, red);
    run(top + 3.38, back + 1.12, 1.11, .61, concrete);
    run(base - 1.12, .39, 3, .71, iron);
    run(13.39, 1.56, .55, 2.92, black);
    run(13.36, .69, .19, 2.62, glass);
    run(14.86, -.28, 1.85, .74, red);
    run(12.12, .06, 1.86, .45, red);
    light(14.55, -1.23, .09, .13, warm);
    const n = side ? 11 : end ? 7 : 6;
    for (let j = 0; j < n; j++) {
      const u = span * (j / n - .5), v = u + span / n;
      trim.beam(at(u, 11.91, .32), at(u, 14.72, .32), .29, .26, concrete);
      trim.beam(at(u, 13.76, .49), at(v, 13.76, .49), .22, .17, steel);
      if (j % 2 || end) glow.beam(at(u + .18, 14.18, .54), at(v - .16, 14.18, .54), .097, .13, warm);
      const q = 2 * galleryEdge(span, back + .82) * (j / n - .5);
      trim.beam(at(q, top + 2.92, back + .68), at(q, 30.31, back + .68), .32, .36, steel);
      if (!compact) {
        const m = (u + v) / 2;
        trim.beam(at(m, 11.95, .46), at(m, 14.42, .46), .13, .13, steel);
        trim.beam(at(q, 2, back + 1.4), at(q, 23, back + 1.4), .44, .4, iron);
      }
    }
  }
  for (const k of signs) {
    trim.block(k * 51, 15, 0, .57, 30.51, 132, glass);
    trim.block(0, 15, k * 66, 102, 30.51, .57, glass);
    for (const z of crossRibs) trim.block(51 * k, 13, z, 2.18, 26.4, 1.81, concrete);
    for (const x of longRibs) trim.block(x, 13, k * 66, 1.81, 26.4, 2.18, concrete);
    for (const y of [3.14, 9.61, 16.08, 22.55]) {
      trim.block(51.22 * k, y, 0, .71, .66, 132.7, steel);
      trim.block(0, y, k * 66.22, 102.6, .66, .71, steel);
    }
  }
  glow.install(root, false, 'Belgrade gallery lights');
}

export function belgradeBank(sx: number, sz: number): Point {
  return [sx * 16.25, 22.86, sz * 12.78];
}

export function belgradeRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // The concrete shell rises over the crown. The lower tendons hang
  // in a shallower curve. Paired steel stools separate the chords.
  const skin = (x: number, z: number, drop = 0): Point =>
    [x, 36.19 - 3.1 * ((x / 51) ** 2 + (z / 66) ** 2) - drop, z];
  const n = compact ? 12 : 16;
  for (let i = 0; i < n; i++) {
    const x = -51 + 102 * i / n, nextX = x + 102 / n;
    for (let j = 0; j < n; j++) {
      const z = -66 + 132 * j / n, nextZ = z + 132 / n;
      roof.sheet(skin(x, z), skin(x, nextZ), skin(nextX, nextZ), skin(nextX, z), pale,
        (i + j) % 2 ? 0x46505b : 0x525a62);
      roof.beam(skin(x, z, .28), skin(nextX, z, .28), .29, .49, iron);
      if (!compact) roof.beam(skin(x, z, .32), skin(x, nextZ, .32), .32, .47, steel);
    }
    const z = -66 + 132 * i / n, nextZ = z + 132 / n;
    for (const k of signs) {
      roof.sheet(skin(x, k * 66), skin(nextX, k * 66), [nextX, 30, k * 66], [x, 30, k * 66], steel, iron);
      roof.sheet(skin(k * 51, z), skin(k * 51, nextZ), [k * 51, 30, nextZ], [k * 51, 30, z], steel, iron);
    }
  }
  const lens = (axis: number, cross: boolean) => {
    const span = cross ? 51 : 66;
    const upper = (v: number, offset = 0) => cross ? skin(v, axis + offset, .74) : skin(axis + offset, v, .74);
    const lower = (v: number): Point => {
      const y = 26.22 + 3.79 * (v / span) ** 2;
      return cross ? [v, y, axis] : [axis, y, v];
    };
    for (let j = -6; j < 6; j++) {
      const v = j * span / 6, end = v + span / 6;
      roof.beam(upper(v), upper(end), .69, .92, pale);
      roof.beam(lower(v), lower(end), .36, .42, steel);
      if (j % 2 !== 0) for (const k of signs) for (const s of signs) {
        roof.beam(upper(v + 4.82 * k, s * 2.57), lower(v), .29, .34, concrete);
      }
    }
    for (const k of signs) {
      const u = upper(span * k);
      roof.beam([u[0], 26, u[2]], u, 1.43, 1.53, concrete);
    }
  };
  for (const x of longRibs) lens(x, false);
  for (const z of crossRibs) lens(z, true);
  for (const k of signs) {
    const x = k * 16.51;
    roof.block(x, 23.67, 0, .64, .87, 52.55, iron);
    roof.block(0, 23.43, 25.94 * k, 33.4, .5, .41, iron);
    roof.block(0, 22.46, k * 43.14, 11.78, 5.29, .7, liner);
    roof.block(0, 19.81, k * 43.25, 11.95, .28, 1.05, red);
    for (const s of signs) {
      roof.block(4.72 * s, 28.61, k * 43.42, .23, 7.79, .24, steel);
      roof.beam([4.72 * s, 24, k * 43.42], skin(7.3 * s, k * 44), .13, .17, iron);
    }
    for (let j = -3; j <= 3; j++) {
      roof.beam([x, 23.14, 8.53 * j], skin(x, 8.53 * j), .16, .18, steel);
    }
  }
  sideLamps(roof, panel, belgradeBank, 25.14, 22, 1, iron);
}

// A smaller circular amphitheatre. The cable roof falls towards a central
// tension ring. Its diameter includes a little extra space for the corners
// of the shared tennis bleachers and their outer access walk.
const radius = 43.18, eave = 23.46, sectors = 48;
const at = (t: number, y: number, r = radius): Point => [r * Math.sin(t), y, r * Math.cos(t)];

export function nisGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const glow = new VenueTrim(), bowl = bowls['hard-open-arena']!;
  const y = 11.39;
  const project = (x: number, z: number) => at(Math.atan2(x, z), y);
  band(trim, -.28, 2.41, .18, .23, green);
  band(trim, 17.58, 12.01, .23, 1.21, blue);
  band(trim, 17.37, 12.68, .24, .16, pale);
  ring(bowl, 'hard-open-arena', bowl.depth * bowl.tiers[0].rows, ([x, z], [u, v]) => {
    trim.sheet([x, y, z], project(x, z), project(u, v), [u, y, v], concrete, steel);
  });
  for (let i = 0; i < sectors; i++) {
    const a = Math.PI * 2 * i / sectors, b = a + Math.PI * 2 / sectors;
    const run = (h: number, r: number, w: number, height: number, color: number) =>
      trim.beam(at(a, h, r), at(b, h, r), w, height, color);
    run(5.53, radius, .49, 11.87, 0x5b6572);
    run(16.97, radius, .32, 11.09, 0x2c3757);
    run(22.13, radius, .92, 2.77, blue);
    run(12.03, radius - .27, .52, 1.48, iron);
    run(17.88, radius - .21, .43, .47, pale);
    trim.beam(at(a, -.17), at(a, eave), .53, .46, concrete);
    if (i % 3 === 0) {
      trim.beam(at(a + .024, 13.08, radius - .28), at(b - .024, 13.08, radius - .28), .45, 3.08, liner);
      glow.beam(at(a + .033, 14.91, radius - .52), at(b - .033, 14.91, radius - .52), .17, .23, 0x82ccdf);
    }
    if (!compact) {
      for (const s of [-1, 0, 1]) {
        const u = (a + b) / 2 + s * .033;
        trim.beam(at(u, 15.47, radius - .34), at(u, 20.74, radius - .34), .14, .18, steel);
      }
    }
  }
  for (const k of signs) {
    trim.block(0, 16.87, k * 41.03, 9.42, 4.34, .76, black);
    trim.block(0, 19.12, k * 41.12, 9.7, .23, 1.31, blue);
    for (const s of signs) trim.block(s * 3.49, 15.61, k * 41.53, .31, 8.61, .37, steel);
    // Pleated cloth immediately behind each end wall. Keep it forward
    // of the first seats and behind the fixed speed boards and graphics.
    const n = compact ? 36 : 72;
    const hem = (i: number, h: number): Point => [14.2 * (i / n - .5), h, k * (23.18 + .095 * (i % 2))];
    for (let j = 0; j < n; j++) {
      const tint = j % 2 ? 0x918596 : 0x776d7d;
      trim.sheet(hem(j, 2.39), hem(j + 1, 2.39), hem(j + 1, 10.61), hem(j, 10.61), tint, tint);
    }
    trim.block(0, 10.69, k * 23.19, 14.61, .18, .29, iron);
    for (const s of signs) trim.block(7.24 * s, 6.53, k * 23.23, .15, 8.38, .19, steel);
  }
  glow.install(root, false, 'Niš concourse lanterns');
}

export function nisBank(sx: number, sz: number): Point {
  return [sx * 13.21, 16.81, sz * 10.98];
}

export function nisRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const h = (r: number) => 19.15 + 4.31 * ((r - 4.1) / (radius - 4.1)) ** 2;
  const segments = compact ? 5 : 8;
  for (let i = 0; i < sectors; i++) {
    const a = Math.PI * 2 * i / sectors, b = a + Math.PI * 2 / sectors;
    for (let j = 0; j < segments; j++) {
      const r = 4.1 + j * (radius - 4.1) / segments, u = r + (radius - 4.1) / segments;
      const p = at(a, h(r), r), q = at(a, h(u), u);
      roof.sheet(p, q, at(b, h(u), u), at(b, h(r), r), steel, i % 2 ? 0x717788 : 0x636a7a);
      roof.beam(p, q, .2, .39, pale);
      if (j % 2) roof.beam(q, at(b, h(u), u), .22, .18, iron);
    }
    roof.beam(at(a, eave), at(b, eave), 1.18, 1.14, concrete);
    roof.beam(at(a, 18.88, 4.1), at(b, 18.88, 4.1), .81, 1.12, steel);
    if (i % 3 === 0) roof.beam(at(a, 18.89, 4.1), at(a, 18.9, .4), .35, .17, pale);
  }
  roof.block(0, 19.28, 0, 8.06, .26, 8.06, liner);
  for (const k of signs) {
    const x = 13.48 * k;
    roof.block(x, 17.94, 0, .56, .57, 44.85, iron);
    roof.block(x, 17.23, 0, .51, .28, 44.85, steel);
    roof.block(0, 17.95, 22.26 * k, 27.62, .43, .47, steel);
    for (let i = -8; i < 8; i++) {
      const z = i * 2.77;
      roof.beam([x, 17.2, z], [x, 17.94, z + 2.77], .12, .15, steel);
      if (i % 2 === 0) roof.beam([x, 17.91, z], [x, h(Math.hypot(x, z)), z], .13, .13, pale);
    }
  }
  sideLamps(roof, panel, nisBank, 21.55, 20, 1, liner);
}
