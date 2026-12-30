import { cornerSteps, floodRack, galleryBand } from './galleryDetails';
import { galleryFrames, standsProfile, type Band } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import { queensShade } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';

const steel = 0x939fab, rail = 0xe0e5ea, blue = 0x182d50, glass = 0x384e63;
const sides = [-1, 1];
const facet = Math.PI / 8;
// The western racks hang below the shade. Across the court the two
// eastern racks stand on masts in the open corners of the plaza.
export const queensBank = (sx: number, sz: number): Point => [36 * sx, sx < 0 ? 21.45 : 28.8, 32 * sz];
function lightFrame(sx: number, sz: number) {
  const [x, , z] = queensBank(sx, sz), r = Math.hypot(x, z);
  return (u: number, h: number, d: number): Point => [x + (d * x - u * z) / r, h, z + (u * x + d * z) / r];
}

// Each face of the sixteen-sided screen is straight in plan. Tilt its
// top edge up over the higher bank on the west side of the court.
function rim(i: number, level = 1, outward = 0): Point {
  const t = facet * i, u = Math.cos(t), v = Math.sin(t);
  return [queensShade.centre + (46.7 + 2.3 * level + outward) * u,
    3 + (18.25 - 4.5 * u) * level, (56.7 + 2.3 * level + outward) * v];
}

function skin(trim: VenueTrim, compact: boolean) {
  for (let i = 0; i < 16; i++) {
    const [x, , z] = rim(i, 0);
    trim.block(x, 1.38, z, .7, 3.34, .7, 0xb6bec5);
    trim.beam(rim(i, 0), rim(i), .43, .49, steel, true);
    trim.beam(rim(i), rim(i + 1), .48, .43, rail);
    trim.beam(rim(i, .26), rim(i + 1, .26), .27, .29, blue);
    trim.beam(rim(i, .67), rim(i + 1, .67), .21, .2, steel);
    if (!compact) trim.beam(rim(i, .15), rim(i + 1, .76), .17, .17, steel);
    // Narrow open seams between the offset leaves let the steelwork
    // show through. Keep the membrane in the existing opaque draw.
    const cols = compact ? 5 : 10;
    for (let j = 0; j < cols; j++) {
      const at = (x: number, h: number, d = 0): Point => {
        const a = rim(i, h, d), b = rim(i + 1, h, d), u = (j + x) / cols;
        return [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1]), a[2] + u * (b[2] - a[2])];
      };
      const h = .24 + .071 * Math.sin(i * 2.7 + j * .56);
      const colour = (i + j) % 3 ? 0xd0d9de : 0xb6c4d2;
      trim.sheet(at(.02, h), at(.99, h + .18), at(.88, .69, .55), at(.04, .59, .55), colour, steel);
      trim.sheet(at(.08, .58, .23), at(.97, .68, .23), at(.92, .997), at(.012, .997), rail, 0xb5bfc7);
    }
  }
}

export function queensGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.81, 0, 550, .84, 550, 0x55754b);
  trim.block(0, -.44, 0, 128, .43, 132, 0xbab8af);
  const { base, fascia } = standsProfile['queens-grandstand'];
  band(trim, 16.5, 11.48, 1.36, .67, 0x9ca5af);
  band(trim, 16.6, 12.06, .21, .82, blue);
  band(trim, 16.6, 12.54, .23, .11, rail);
  for (const frame of galleryFrames('queens-grandstand')) {
    const { at, span } = frame;
    const edge = galleryBand(trim, frame);
    if (at(0, 0)[0] < 0) {
      edge(base - .78, .26, .53, 1.7, fascia);
      edge(base + .12, .21, .56, .17, rail);
      cornerSteps(trim, frame, 'queens-grandstand');
    } else {
      edge(12.1, 2.51, .37, .62, blue);
      edge(12.93, 2.51, .12, .13, rail);
      const count = Math.ceil(span / 2.4);
      for (let i = 0; i <= count; i++) {
        const t = span * (i / count - .5);
        trim.beam(at(t, 12.32, 2.51), at(t, 12.98, 2.51), .086, .086, rail);
      }
    }
  }
  // The lower east side carries a glazed booth instead of upper seating.
  trim.block(36.36, 13.15, 0, 4.33, 2.75, 21.62, blue);
  trim.block(34.14, 13.5, 0, .13, 1.76, 21.5, glass);
  trim.block(35.94, 14.72, 0, 5.87, .37, 22.5, rail);
  for (let i = -5; i <= 5; i++) trim.block(34, 13.61, i * 2.15, .15, 1.96, .13, rail);
  for (const s of sides) {
    // Behind each baseline the digital face sits just ahead of the case.
    trim.block(0, 15.4, s * 44.18, 8.92, 4.05, .74, blue);
    for (const k of sides) {
      trim.block(k * 3.74, 12.69, s * 44.42, .37, 2.11, .44, steel);
      trim.block(k * 9.81, 12.64, s * 44.44, 9.18, 1.63, .52, blue);
    }
    treeRow(trim, compact, -52, s * 68, 10.4, 0, 11, 3.01);
    clubCourts(trim, 77, s * 20, 2, 0x40659c, blue);
  }
  treeRow(trim, compact, -61, -51, 0, 10.2, 11, 3.28);
  skin(trim, compact);
  for (const s of sides) {
    const at = lightFrame(1, s);
    trim.beam(at(0, -.26, 1.18), at(0, 16, 1.18), .53, .53, steel, true);
    trim.beam(at(0, -.24, 1.18), at(0, 1.07, 1.18), .86, .86, rail, true);
  }
}

// The shade extends around two thirds of the bowl. Leave the eastern
// walkway open to the sky and hang the fabric from tapered radial arms.
export function queensRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const start = queensShade.opening / facet, end = 16 - start;
  const cuts = [start, ...Array.from({ length: 11 }, (_, i) => i + 3), end];
  const arm = (i: number, d: number, drop = 0): Point => {
    // Both end arms land part-way along a straight outer chord.
    const j = Math.floor(i), a = rim(j), b = rim(j + 1), t = facet * i;
    const x = a[0] + (i - j) * (b[0] - a[0]), z = a[2] + (i - j) * (b[2] - a[2]);
    const h = a[1] + (i - j) * (b[1] - a[1]);
    return [x + d * (queensShade.centre + queensShade.x * Math.cos(t) - x),
      h + 1.41 * d - drop, z + d * (queensShade.z * Math.sin(t) - z)];
  };
  for (const [j, i] of cuts.entries()) {
    if (!Number.isInteger(i)) {
      roof.beam(arm(i, 0, 1.95), arm(Math.floor(i), 0), .22, .25, steel);
      roof.beam(arm(i, 0, 1.95), arm(Math.ceil(i), 0), .22, .25, steel);
    }
    roof.beam(arm(i, 0), arm(i, 1), .28, .34, rail, true);
    roof.beam(arm(i, 0, 1.95), arm(i, 1), .22, .21, steel);
    if (!compact) for (let n = 1; n < 7; n++) {
      roof.beam(arm(i, n / 7), arm(i, (n - 1) / 7, 1.95 * (8 - n) / 7), .087, .096, steel);
    }
    if (!j) continue;
    const prev = cuts[j - 1];
    roof.beam(arm(prev, 1), arm(i, 1), .24, .32, rail);
    roof.beam(arm(prev, .51, .24), arm(i, .51, .24), .14, .17, steel);
    for (const d of [0, .5]) {
      const a = d === 0 ? 0 : .18, b = d === 0 ? .18 : 0;
      roof.sheet(arm(prev, d, a), arm(i, d, a), arm(i, d + .5, b), arm(prev, d + .5, b),
        0xb6c0cb, 0xe1e7eb);
    }
  }
  for (const sx of sides) for (const sz of sides) {
    const at = lightFrame(sx, sz), h = queensBank(sx, sz)[1];
    if (sx < 0) {
      // Tie each hanging rack to a chord on the underside of the roof.
      const i = sz > 0 ? 6 : 10;
      roof.beam(arm(i, .42, .25), arm(i, .42, 2.04), .24, .24, steel);
      for (const s of sides) {
        roof.beam(arm(i, .42, .25), at(s * 2.92, h + .8, .39), .19, .19, steel);
        roof.beam(arm(i, .42, 2.04), at(s * 2.92, h + .8, .39), .16, .16, steel);
      }
    } else {
      roof.beam(at(0, 15.96, 1.18), at(0, h + .89, 1.18), .38, .38, steel, true);
      for (const s of sides) roof.beam(at(0, h - 3.1, 1.18), at(s * 2.92, h + .8, .39), .19, .21, steel);
    }
    roof.beam(at(-3.42, h + .8, .39), at(3.42, h + .8, .39), .55, .25, steel, true);
    floodRack(roof, panel, at, h, 6.8, 8, 2);
  }
}
