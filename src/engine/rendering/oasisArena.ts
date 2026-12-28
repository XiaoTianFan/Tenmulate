import { radialPoint } from './bowlDetails';
import { palm } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';

const bowl = bowls['hard-open-arena']!;
const rim = bowl.tiers[1].start;
const signs = [-1, 1];
const stone = 0xd4bea2, canvas = 0xfff4db, ivory = 0xe9e7d7;
const blue = 0x193965, sky = 0x527fa2, glass = 0x345362, steel = 0x819290;
type Band = (trim: VenueTrim, depth: number, y: number, w: number, h: number, color: number) => void;

export function oasisBank(sx: number, sz: number): Point {
  return [25.1 * sx, 23.44, 34.1 * sz];
}

/** Local coordinate along a mast crossarm, height and setback towards
 * the court. The actual spot source is centred on the middle lens. */
function floodlight(sx: number, sz: number) {
  const [x, , z] = oasisBank(sx, sz);
  return (u: number, h: number, d = 0): Point =>
    [x - (sz * u + sx * d) * Math.SQRT1_2, h, z + (sx * u - sz * d) * Math.SQRT1_2];
}

export function oasisGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.46, 0, 420, .52, 420, 0xa99b77);
  trim.block(0, -.25, 0, 115, .21, 128, 0xc6b299);
  band(trim, -.31, 2.47, .14, .27, blue);
  band(trim, -.32, 2.64, .16, .09, ivory);
  band(trim, rim + .21, 5.69, .89, 11.94, stone);
  band(trim, rim - .43, 8.85, .18, 3.33, glass);
  band(trim, rim - .05, 11.57, 2.81, .46, ivory);
  band(trim, rim - .17, 12.18, .16, .86, blue);
  band(trim, rim - .18, 12.66, .21, .11, ivory);
  for (let j = 0; j < 44; j++) {
    const [x, z] = radialPoint(bowl, rim + .86, j / 44);
    trim.block(x, 5.78, z, .48, 11.81, .48, ivory);
  }
  for (const s of signs) {
    trim.block(0, -.13, s * 49, 110, .09, 4.68, ivory);
    trim.block(s * 42, -.12, 0, 4.55, .11, 112, ivory);
    // End boxes sit behind the two fixed scoreboards. Their bracing
    // remains when the user removes the tent for an overhead replay.
    trim.block(0, 11.91, s * 43.69, 22.91, .48, 4.68, ivory);
    trim.block(0, 13.18, s * 44.81, 21.96, 2.47, 2.04, glass);
    trim.block(0, 14.58, s * 43.64, 22.91, .31, 5.17, ivory);
    trim.block(0, 14.43, s * 41.08, 22.96, .35, .17, blue);
    for (let j = -5; j <= 5; j++) {
      trim.block(j * 2.13, 13.13, s * 43.69, .12, 2.81, .14, steel);
      if (Math.abs(j) > 1) trim.block(j * 2.13, 13.09, s * 41.47, .14, 2.79, .16, ivory);
    }
    for (const k of signs) {
      trim.block(k * 2.64, 13.04, s * 42.58, .23, 2.46, .26, blue);
      trim.block(k * 9.61, 5.95, s * 44.2, .34, 11.92, .34, stone);
      const p = floodlight(s, k);
      trim.beam(p(-1.15, 11.86, -.56), p(1.15, 11.86, -.56), 2.24, .61, stone, true);
      for (const u of [-.71, .71]) trim.beam(p(u, 11.86, -.56), p(u, 15.68, -.56), .32, .36, ivory, true);
      trim.beam(p(-.71, 12.09, -.56), p(.71, 15.67, -.56), .13, .14, steel);
      const n = compact ? 4 : 7;
      for (let i = 0; i < n; i++) {
        const t = 7 + i * 34 / n;
        palm(trim, compact, s * (37 + .92 * Math.sin(i)), k * t, -.28, 14.8 + Math.cos(t) * 2.97);
        palm(trim, compact, k * (t + 4), s * (46.1 + .68 * Math.cos(t)), -.28, 14.2 + Math.sin(t) * 2.87);
      }
      // Distant, stepped apartment blocks behind the palm grove.
      for (let i = 0; i < 6; i++) {
        const x = (13 + i * 14) * s, z = (92 + 9 * Math.sin(i * 5.1)) * k;
        const h = 18.7 + 7.64 * Math.sin(i * 7.95 + s * k);
        trim.block(x, h / 2 - .41, z, 12.76, h, 15.6, i % 2 ? 0xbcad99 : 0xbac5c3);
        trim.block(x, h + .35, z, 6.5, 2.1, 5.31, 0xaba08d);
        for (let y = 4; y < h - 1; y += 3.61) {
          trim.block(x, y, z - k * 7.87, 10.7, 1.47, .18, 0x66848e);
          if (!compact) trim.block(x, y - .83, z - k * 7.86, 11.3, .24, 1.28, ivory);
        }
      }
    }
    // Paired towers and club galleries finish just below the removable
    // roof so their silhouettes survive a cutaway.
    trim.block(s * 34.59, 13.32, 0, 3.72, 3.22, 32.06, glass);
    trim.block(s * 34.59, 11.88, 0, 5.45, .28, 32.38, stone);
    trim.block(s * 34.59, 15, 0, 5.45, .29, 32.42, ivory);
    trim.block(s * 31.81, 14.96, 0, .17, .32, 32.37, blue);
    for (let j = -6; j <= 6; j++) {
      const z = j * 2.59;
      trim.block(s * 32.61, 13.39, z, .21, 3.02, .16, ivory);
      trim.block(s * 34.93, 5.81, z, .29, 11.8, .31, stone);
    }
    for (const z of [-14, 0, 14]) trim.block(s * 34.4, 15.44, z, .54, .84, .59, ivory);
  }
}

/** A peaked, tensioned canopy on the main stand and a lower scalloped
 * sail opposite. All four diagonal lamp towers remain in the open air. */
export function oasisRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of signs) {
    const main = s < 0;
    const projection = main ? 13.45 : 8.22;
    const bays = compact ? 8 : 14;
    const strips = compact ? 4 : 7;
    // Each fabric panel is a ruled surface with a high ridge at the
    // central spar and a lower catenary at the middle of the span.
    for (const k of signs) {
      const p = (u: number, t: number): Point => {
        const crown = Math.pow(Math.abs(2 * u - 1), 1.6);
        const ridge = main ? 6.25 : 3.21;
        const rise = ridge * crown * (1 - .64 * t);
        const edge = Math.sin(Math.PI * u) * t;
        return [s * (35.43 - t * (projection - 2.46 * edge)),
          16.33 + t * 1.65 + rise - .92 * Math.sin(t * Math.PI) + .68 * edge,
          k * (14 * u + (2.24 * u - 1.31 * Math.sin(Math.PI * u)) * t)];
      };
      for (let i = 0; i < bays; i++) {
        const u = i / bays, v = u + 1 / bays;
        for (let j = 0; j < strips; j++) {
          const a = j / strips, b = a + 1 / strips;
          const color = i % 2 ? canvas : 0xf6efdc;
          roof.sheet(p(u, a), p(v, a), p(v, b), p(u, b), color, ivory);
          if (i % 2 === 0) roof.beam(p(u, a), p(u, b), .071, .079, stone);
          if (i === bays - 1) roof.beam(p(1, a), p(1, b), .16, .16, steel);
          if (j % 2 === 0 && !compact) roof.beam(p(u, a), p(v, a), .057, .06, stone);
        }
        roof.beam(p(u, 0), p(v, 0), .15, .19, steel);
        roof.beam(p(u, 1), p(v, 1), .19, .21, ivory);
      }
      for (const u of k > 0 ? [0, 1] : [1]) {
        const a: Point = [34.4 * s, 15.77, 14 * u * k];
        const b: Point = [35.52 * s, p(u, 0)[1] + 1.16, 14 * u * k];
        roof.beam(a, b, .39, .41, ivory, true);
        roof.beam(b, p(u, 1), .11, .11, steel);
        roof.beam(a, p(u, .51), .23, .26, ivory);
        roof.beam(p(u, .51), p(u, 1), .19, .22, ivory);
      }
      const point = floodlight(s, k);
      const [, y] = oasisBank(s, k);
      for (const u of [-.71, .71]) {
        roof.beam(point(u, 15.55, -.56), point(u, y + 1.54, -.56), .32, .36, ivory, true);
        roof.beam(point(u, 20.4, -.56), point(u * 5.1, 21.48, -.56), .17, .21, steel);
      }
      for (let i = 0; i < 5; i++) {
        const u = i % 2 ? .71 : -.71;
        roof.beam(point(u, 15.67 + i * 1.16, -.56), point(-u, 16.83 + i * 1.16, -.56), .11, .12, steel);
      }
      roof.beam(point(-4.15, 21.53, -.54), point(4.15, 21.53, -.54), 1.47, .25, steel, true);
      for (let j = -1; j <= 1; j++) {
        const v = y + j * 1.08;
        roof.beam(point(-3.95, v, -.38), point(3.95, v, -.38), .68, 1.03, 0x304559, true);
        for (let i = -2; i <= 2; i++) {
          const t = i * 1.54;
          panel(point(t - .69, v - .41), point(t + .69, v + .41), 2.35, 1.57);
          if (!compact) for (const dx of [-.43, .43]) {
            roof.beam(point(t + dx, v - .39, -.08), point(t + dx, v + .39, -.08), .24, .16, sky);
          }
        }
      }
    }
  }
}
