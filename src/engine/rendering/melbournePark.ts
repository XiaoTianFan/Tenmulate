import type { Group } from 'three';
import { ring } from './bowlDetails';
import { FixtureBatch } from './fixtureBatch';
import { floodRack } from './galleryDetails';
import type { Band } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const ecru = 0xd8d6c9, zinc = 0x879698, steel = 0x596265, graphite = 0x252e30;
const forest = 0x123921, bumper = 0x10191c, sand = 0xc9b779;
const x = 19.7, z = 24.9;

export const melbourneBank = (sx: number, sz: number): Point => [sx * x, 26.79, sz * 15.25];

export function melbourneGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.51, 0, 764, .46, 764, 0x4b704e);
  trim.block(0, -.29, 0, 132, .19, 145, 0xb6aa9b);
  for (const s of sides) {
    clubCourts(trim, s * 90, -18, 2, 0x64884d, forest);
    clubCourts(trim, s * 90, 25, 2, 0x64884d, forest);
    trim.block(s * 66.8, -.23, 0, 4.41, .15, 260, 0xb6afa3);
    trim.block(0, -.22, s * 73.5, 281, .18, 4.85, 0xb6afa3);
    treeRow(trim, compact, -66, s * 78, 8.12, 0, 17, 2.04);
    // Radial stair entries on opposite sides of the glazed outer bowl.
    for (let j = -1; j <= 1; j++) {
      const v = 10 * j;
      trim.block(s * 54.3, 1.42, v, 4.58, 3.35, 8.75, graphite);
      trim.block(s * 55.26, 3.39, v, 7.62, .63, 9.12, ecru);
      for (const sign of sides) trim.block(s * 58.37, 1.47, v + sign * 3.76, .29, 3.35, .31, steel);
      for (let i = 0; i < 7; i++) trim.block(s * 56.61, 1.4, v - 4 + 1.33 * i, .18, 3.41, .12, zinc);
    }
    treeRow(trim, compact, s * 63, -54, 0, 9, 13, 1.55);
    treeRow(trim, compact, -55, s * 69, 10, 0, 12, 1.38);
  }
  // Dark skirting at the base of the padded end walls, and a second
  // narrow fascia below the seats. Keep the centre panel plain.
  band(trim, 19.13, 13.3, .28, .76, forest);
  band(trim, 19.11, 13.79, .32, .092, sand);
  band(trim, 34.99, 25.61, 1.17, .64, graphite);
  band(trim, 35.02, 25.96, 1.3, .12, ecru);
  for (const s of sides) {
    trim.block(0, .248, s * 23.055, 12.68, .499, .23, bumper);
    trim.block(0, .523, s * 23.03, 12.68, .043, .26, sand);
    trim.block(s * 14.03, .26, 0, .23, .512, 17.86, bumper);
    for (const k of sides) {
      trim.block(s * 14.03, .26, k * 13.86, .23, .512, 2.79, bumper);
      trim.block(s * 14.04, 2.37, k * 10.7, .32, .34, 3.09, forest);
    }
  }
  band(trim, -.32, 2.205, .18, .59, bumper);
  band(trim, -.34, 2.544, .24, .064, sand);

  // Tiers of planted troughs fan around each end of the green runoff,
  // just outside the freestanding speed indicators. Both shoulder beds
  // and the upper blooms are part of a single static plant batch.
  const bed = new FixtureBatch();
  for (const s of sides) for (const k of sides) for (let layer = 0; layer < 2; layer++) {
    const h = .67 + layer * .69;
    const arc = (t: number, y: number, d = 0): Point => {
      const r = 7.02 + layer * .44 + d;
      const a = .064 + .792 * t;
      return [s * (6.3 + r * Math.cos(a)), y, k * (15.3 + r * Math.sin(a))];
    };
    for (let i = 0; i < 8; i++) {
      const a = i / 8, b = (i + 1) / 8;
      trim.beam(arc(a, h * .5), arc(b, h * .5), .452, h, forest, true);
      trim.beam(arc(a, h), arc(b, h), .48, .087, 0x372f22);
      trim.beam(arc(a, h + .11), arc(b, h + .11), .37, .13, 0x435b23);
    }
    const n = compact ? 37 : 68;
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n;
      const [u, y, v] = arc(t, h + .24 + .036 * Math.sin(i * 8.17), .136 * Math.sin(i * 17));
      const gold = layer ? (i % 3 ? 0xf6b332 : 0xffdc53) : (i % 3 ? 0xbf251a : 0xf04d29);
      bed.panel([u - .14, y - .16, v], [u, y - .14, v + .12], [u + .14, y, v], [u, y + .03, v - .14], 0x549533, .55);
      bed.panel([u - .103, y, v - .049], [u - .04, y - .06, v + .098], [u + .122, y, v], [u, y + .061, v - .062], gold, .73);
    }
  }
  bed.addTo(root, 'Terraced corner beds');
}

// From the round exterior to a rectangular opening, subdividing the
// inner corners at their real tangents to avoid diagonal slivers of sky.
function annulus(roof: VenueTrim, compact: boolean) {
  const bowl = bowls['hard-open-arena']!;
  const edge = (a: number, b: number) => Math.max(Math.abs(a) / (x + .57), Math.abs(b) / (z + .69));
  for (const sign of sides) {
    roof.block(sign * (x + .55), 28.07, 0, .96, 2.09, 2 * z + 1.34, ecru);
    roof.block(0, 28.07, sign * (z + .72), 2 * x + 2, 2.09, .99, ecru);
    roof.block(sign * (x + .51), 27.31, 0, 1, .48, 2 * z, steel);
    roof.block(0, 27.31, sign * (z + .69), 2 * x, .48, 1.09, steel);
  }
  ring(bowl, 'hard-open-arena', 38.96, ([u, v], [a, b]) => {
    const p = (t: number, inside: boolean, down = 0): Point => {
      const m = u + t * (a - u), n = v + t * (b - v), scale = inside ? edge(m, n) : 1;
      return [m / scale, (inside ? 28.83 : 26.52) - down, n / scale];
    };
    const tangent = (m: number, n: number) => Math.abs(m) / (x + .57) - Math.abs(n) / (z + .69);
    const l = tangent(u, v), r = tangent(a, b);
    const cuts = [0, ...(l * r < 0 ? [l / (l - r)] : []), 1];
    for (let i = 1; i < cuts.length; i++) {
      const lo = cuts[i - 1], hi = cuts[i];
      roof.sheet(p(lo, false), p(hi, false), p(hi, true), p(lo, true), 0xb7bcbd, 0x454950);
    }
    roof.beam(p(0, false, .26), p(1, false, .26), .5, .59, zinc);
    roof.beam(p(0, false, .27), p(0, true, .39), .27, .53, steel);
    roof.beam(p(0, false, -.031), p(0, true, -.04), .073, .086, ecru);
    // Bear on the external columns just behind the last row.
    const bearing = (t: number): Point => {
      const [m, h, n] = p(t, false, .33), [r, y, s] = p(t, true, .33);
      return [m + .153 * (r - m), h + .153 * (y - h), n + .153 * (s - n)];
    };
    roof.beam(bearing(0), bearing(1), .46, .55, graphite);
    if (!compact) roof.beam(p(.5, false, .19), p(.5, true, .29), .131, .38, steel);
  });
}

// Park both barrel-trussed leaves along the sides of the open court. The
// transverse track girders are carried by the outer ring, independent
// of the interior lighting rails underneath the fixed inner fascia.
function leaf(roof: VenueTrim, compact: boolean, s: number) {
  const track = s * (z + 1.03);
  for (const d of [-.61, .61]) {
    roof.beam([-43, 29.26, track + d], [43, 29.26, track + d], .26, .36, steel);
    roof.beam([-43, 31.33, track + d], [43, 31.33, track + d], .32, .36, zinc);
    roof.beam([-43, 31.59, track + d], [43, 31.59, track + d], .15, .19, graphite);
    for (let j = -10; j < 10; j++) {
      roof.beam([4.3 * j, 29.26, track + d], [4.3 * (j + 1), 31.33, track + d], .17, .17, zinc);
      if (!compact) roof.beam([4.3 * j, 31.33, track + d], [4.3 * (j + 1), 29.26, track + d], .12, .12, zinc);
    }
  }
  for (let i = -4; i <= 4; i++) {
    const u = i * 10.53;
    roof.block(u, 28.25, track, .75, 2.11, 1.69, steel);
    roof.block(u, 31.24, track, .33, .34, 1.7, zinc);
  }
  const half = z + 1.03, start = x + .51;
  roof.block(s * (start + x / 2), 32.81, 0, x, .66, 2 * half + .62, ecru);
  roof.block(s * start, 32.58, 0, .16, 1.23, 2 * half + .62, 0xc7c4bc);
  for (const t of [-1, 1]) for (const u of [start + 1.12, start + x - 1.12]) {
    roof.block(s * u, 32.08, t * half, 2.22, .81, 1.72, steel);
    roof.block(s * u, 32.46, t * half, 3.49, .22, 1.86, zinc);
  }
  for (let i = -8; i <= 8; i++) {
    const v = i * half / 8;
    roof.block(s * (start + x * .5), 33.22, v, x, .19, .096, zinc);
    roof.block(s * (start + x * .5), 32.33, v, x, .34, .19, steel);
  }
  // Paired lower ties and an arched upper chord, with the truss depth
  // tapering to the bearings as each rib approaches its runway.
  for (const d of [1.08, x - 1.08]) {
    const u = start + d;
    const nodes = compact ? 12 : 16;
    const rib = (i: number, rise: boolean, offset = 0): Point => {
      const t = i * 2 / nodes - 1;
      return [s * (u + offset), rise ? 33.45 + 4.53 * (1 - t * t) : 33.33, half * t];
    };
    for (const offset of [-.67, .67]) {
      roof.beam(rib(0, false, offset), rib(nodes, false, offset), .17, .32, ecru, true);
      for (let j = 0; j < nodes; j++) {
        roof.beam(rib(j, false, offset), rib(j + 1, true), .19, .19, ecru);
        if (j % 2 === 0) roof.beam(rib(j, true), rib(j + 1, false, offset), .16, .17, zinc);
      }
    }
    for (let j = 0; j < nodes; j++) {
      roof.beam(rib(j, true), rib(j + 1, true), .35, .32, ecru);
      roof.beam(rib(j, false, -.67), rib(j, false, .67), .17, .2, ecru);
    }
  }
}

export function melbourneRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  annulus(roof, compact);
  for (const s of sides) {
    leaf(roof, compact, s);
    for (const m of [-15.25, -5.08, 5.08, 15.25]) {
      const at = (u: number, h: number, d: number): Point => [(x + d) * s, h, m + s * u];
      floodRack(roof, panel, at, 26.79, 6.4, compact ? 8 : 12, 1, graphite);
    }
    for (const m of [-7.6, 0, 7.6]) {
      const at = (u: number, h: number, d: number): Point => [m - s * u, h, (z + d) * s];
      floodRack(roof, panel, at, 26.79, 5.14, compact ? 8 : 10, 1, graphite);
    }
    // Staggered displays so neither end has a central overhead obstruction.
    roof.block(s * 13.4, 24.73, s * 25.4, 6.22, 2.84, .65, graphite);
    roof.block(s * 13.4, 23.31, s * 25.4, 6.31, .087, .7, zinc);
    for (const k of sides) roof.block(s * 13.4 + k * 1.95, 26.66, s * 25.4, .23, 1.58, .27, steel);
  }
}
