import { clubCourts, treeRow } from './venueGrounds';
import type { Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import type { VenueTrim, Point } from './venueTrim';

const steel = 0x59636b, pale = 0xd9dbd2, wire = 0x4d565a;
const spruce = 0x244738, navy = 0x182942;
const bays = 32;
const angle = (i: number) => (i + .5) * Math.PI * 2 / bays;
const inner = (i: number, h: number, d = 0): Point => [
  (29.8 + d) * Math.cos(angle(i)), h, (37.35 + d) * Math.sin(angle(i)),
];

// Project the tips onto the chamfered outer wall. The inner catwalk is
// oval, with a varying depth of fabric between the two rings.
function rim(i: number, h: number): Point {
  const x = 49 * Math.cos(angle(i)), z = 60 * Math.sin(angle(i));
  const clip = Math.max(Math.abs(x) / 49, Math.abs(z) / 60, (Math.abs(x) + Math.abs(z)) / 91.7);
  return [x / clip, h, z / clip];
}
const interpolate = (a: Point, b: Point, t: number, lift = 0): Point =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + lift, a[2] + (b[2] - a[2]) * t];

export function cableBank(sx: number, sz: number): Point {
  const [x, y, z] = inner(2, 26.26, -.53);
  return [sx * x, y, sz * z];
}

export function cableGallery(trim: VenueTrim, compact: boolean, band: Band) {
  const red = 0xa32628;
  band(trim, 18.97, 12.61, .23, 1.74, spruce);
  band(trim, 18.89, 13.54, .24, .19, 0x92a492);
  band(trim, 21.84, 14.15, .14, .61, navy);
  band(trim, 35.24, 24.26, .53, 1.57, 0x345140);
  band(trim, 34.87, 25.03, .36, .09, pale);
  // Keep the red court cap continuous above the tunnel openings.
  for (const s of [-1, 1]) {
    trim.block(0, 2.43, s * 22.86, 18.28, .116, .13, red);
    trim.block(s * 11.88, 2.43, 0, .13, .116, 40.11, red);
    for (const k of [-1, 1]) {
      const z = k * 16;
      trim.block(s * 12.21, 2.34, z, .84, .53, 3.31, spruce);
      trim.block(s * 11.75, 2.26, z, .17, .35, 3.33, red);
    }
  }
  trim.block(0, -.5, 0, 770, .52, 768, 0x476242);
  trim.block(0, -.3, 0, 111, .18, 135, 0x9b9385);
  for (const s of [-1, 1]) {
    treeRow(trim, compact, s * 60, -69, 0, 5.26, 27);
    treeRow(trim, compact, -57, s * 74, 5.33, 0, 22);
    trim.block(0, -.23, 69.4 * s, 139, .26, 4.63, 0xb2a295);
    trim.block(64.3 * s, -.23, 0, 4.8, .26, 175, 0xaea28f);
    for (const k of [-1, 1]) {
      treeRow(trim, compact, s * 76, k * 9, 0, k * 10.71, 8, 2.57);
      treeRow(trim, compact, s * 7, k * 87, s * 11.26, 0, 6, 2.72);
      clubCourts(trim, s * 104, k * 28, 2, 0xb35e44, spruce);
    }
  }
}

/** Concertina fabric gathered to the side of the opening. The taut
 * guide cables continue from the catwalk back to the parking crown. */
function foldedRoof(roof: VenueTrim, compact: boolean) {
  const centre: Point = [-3.2, 36.22, 23.55];
  const around = (i: number, r: number, y: number): Point =>
    [centre[0] + r * Math.cos(angle(i)), y, centre[2] + r * Math.sin(angle(i))];
  const edge = (i: number, height: number): Point => {
    const fold = (i % 1) * 2;
    const r = 3.15 + fold * .74 + .24 * Math.cos(angle(i) * 7) - .28 * height;
    return around(i, r, 35.96 - height * (4.58 + .58 * Math.sin(angle(i) * 5) + .38 * fold));
  };
  roof.block(centre[0], 36.18, centre[2], 2.17, .48, 2.17, steel);
  for (let i = 0; i < bays; i++) {
    const start = inner(i, 28.68), end = around(i, 4.29, 36.4);
    roof.beam(start, end, .057, .057, wire);
    const rollers = compact ? 2 : 4;
    for (let j = 0; j < rollers; j++) {
      const p = interpolate(start, end, (j + 1) / (rollers + 1));
      roof.block(p[0], p[1], p[2], .24, .13, .16, pale);
    }
    roof.beam(end, around(i + 1, 4.29, 36.4), .28, .31, steel);
    roof.sheet(around(i, .87, 36.4), around(i + 1, .87, 36.4), around(i + 1, 4.3, 36.4), end, pale, steel);
    for (const half of [0, .5]) {
      const j = i + half;
      const shade = half ? 0xe8e2cf : 0xc5bfaf;
      roof.sheet(edge(j, 0), edge(j + .5, 0), edge(j + .5, 1), edge(j, 1), shade, shade);
      roof.sheet(edge(j, 1), edge(j + .5, 1), around(j + .5, .36, 33.78), around(j, .36, 33.78), 0xc4beab, pale);
      roof.beam(edge(j, 0), around(j, 3.59, 36.41), .057, .052, steel);
    }
  }
}

/** Exposed masts support the saddle-shaped perimeter sails. Keep the
 * opening centred on the court on both display paths, including rain. */
export function cableRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  foldedRoof(roof, compact);
  const pleats = compact ? 2 : 4;
  for (let i = 0; i < bays; i++) {
    const p = (t: number, u: number) => {
      const lift = Math.sin(u * Math.PI) * (1 - t) * (3.1 - t * 2);
      return interpolate(interpolate(rim(i, 29.12), rim(i + 1, 29.12), u),
        inner(i + u, 28.66, 1.46), t, lift - Math.sin(Math.PI * t) * 1.11);
    };
    const post = rim(i, 35.85);
    roof.beam(rim(i, 24.74), post, .24, .24, pale, true);
    roof.beam(post, rim(i + 1, 35.85), .091, .092, wire);
    roof.beam(post, inner(i, 28.66, 1.46), .115, .097, wire);
    roof.beam(rim(i, 29.15), rim(i + 1, 29.15), .39, .39, steel);
    for (let row = 0; row < 3; row++) {
      const t = row / 3, next = (row + 1) / 3;
      roof.beam(p(t, 0), p(next, 0), .18, .19, steel);
      for (let j = 0; j < pleats; j++) {
        const u = j / pleats, v = (j + 1) / pleats;
        const underside = j % 2 ? 0xede7d4 : 0xdad1b9;
        roof.sheet(p(t, u), p(t, v), p(next, v), p(next, u), 0xede9df, underside);
        if (!row) roof.beam(p(t, u), p(t, v), .134, .15, wire);
      }
      roof.beam(p(t, .5), p(next, .5), .094, .091, 0xb8b297);
    }
    const rail = (h: number, d: number, width: number, height: number, color: number) =>
      roof.beam(inner(i, h, d), inner(i + 1, h, d), width, height, color);
    rail(28.65, .32, 2.74, .22, steel);
    rail(28.48, -.91, .16, .46, wire);
    rail(28.48, 1.42, .16, .47, wire);
    rail(29.58, -.89, .091, .091, wire);
    rail(29.58, 1.39, .091, .091, wire);
    for (const d of [-.89, 1.39]) {
      roof.beam(inner(i, 28.43, d), inner(i, 29.58, d), .12, .11, wire);
    }
    const sector = i % 16;
    if (Math.min(sector, 15 - sector) % 2 || Math.abs(Math.cos(angle(i))) < .52) continue;
    const lens = (u: number, h: number, d: number): Point => {
      const [x, , z] = inner(i, h, d);
      return [x - u * Math.sin(angle(i)), h, z + u * Math.cos(angle(i))];
    };
    for (const k of [-1, 1]) roof.beam(lens(1.53 * k, 26.64, 0), lens(1.53 * k, 28.47, 0), .16, .14, steel);
    roof.beam(lens(-2.39, 26.26, 0), lens(2.39, 26.26, 0), .98, 1.07, navy, true);
    for (let n = -3; n <= 3; n++) roof.beam(lens(n * .64 - .28, 26.26, -.49),
      lens(n * .64 + .28, 26.26, -.49), .051, .84, pale);
    panel(lens(-2.19, 25.86, -.53), lens(2.19, 26.66, -.53));
  }
}
