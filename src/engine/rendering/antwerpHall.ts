import type { Group } from 'three';
import { floodRack, galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const sides = [-1, 1];
const iron = 0x303846, steel = 0x8292a3, rail = 0x9fa9b2, black = 0x131723;
const ink = 0x1c2535, navy = 0x152e5d, glass = 0x24334b;

export function antwerpBank(sx: number, sz: number): Point {
  return [14.12 * sx, 17.72, sz * 9.85];
}

// The hall has a short return balcony down either sideline. The blue
// fascias stop at the corner portals. Both score clocks sit on the
// recessed end walls, so removing the overhead rig leaves them visible.
export function antwerpGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const lights = new VenueTrim();
  trim.block(0, -.4, 0, 91, .44, 102, iron);
  band(trim, -.28, 2.56, .11, .43, navy);
  for (const frame of galleryFrames('antwerp-indoor')) {
    const { at, side, end, span } = frame;
    const strip = galleryBand(trim, frame);
    strip(12.49, -1.43, .17, 1.32, glass);
    strip(13.19, -1.51, .16, .092, rail);
    const posts = Math.ceil(span / (compact ? 3.88 : 2.26));
    const w = galleryEdge(span, -1.48);
    for (let j = 0; j < posts; j++) {
      const t = w * (2 * j / posts - 1);
      trim.beam(at(t, 11.81, -1.48), at(t, 13.19, -1.48), .081, .09, rail);
    }
    if (side) {
      strip(13.42, -.53, 2.46, .34, iron);
      strip(13.6, -.78, .45, .84, navy);
      const segments = compact ? 10 : 16;
      for (let i = 0; i < segments; i++) {
        const u = w * (2 * i / segments - 1), v = u + 2 * w / segments - .085;
        lights.beam(at(u, 13.55, -1.05), at(v, 13.55, -1.05), .062, .49, i % 4 ? 0x326b9a : 0x368ac7);
        lights.beam(at(u, 13.82, -1.05), at(v, 13.82, -1.05), .069, .08, 0x74c7eb);
      }
      continue;
    }
    if (end) {
      trim.beam(at(-4.85, 17.87, .53), at(4.85, 17.87, .53), .73, 4.37, black, true);
      for (const s of sides) {
        const t = s * 3.85;
        trim.beam(at(t, 12.01, .66), at(t, 22.26, .66), .34, .32, iron);
        trim.beam(at(t, 13.43, 3.01), at(t, 16.43, .67), .25, .26, steel);
        const x = s * 9.48;
        trim.beam(at(x - 3, 14.02), at(x + 3, 14.02), 1.86, 4.61, ink, true);
        trim.beam(at(x - 2.8, 14.5, -.94), at(x + 2.8, 14.5, -.94), .08, 1.94, glass);
        lights.beam(at(x - 2.7, 15.68, -.94), at(x + 2.7, 15.68, -.94), .12, .17, 0xb9ad93);
        for (let i = -2; i <= 2; i++)
          trim.beam(at(x + 1.35 * i, 13.43, -1), at(x + 1.35 * i, 15.78, -1), .11, .12, steel);
      }
    }
    // Deep curtains and a lit entrance above the cross-aisle.
    strip(18.08, 2.48, .28, 12.69, ink);
    const width = galleryEdge(span, 2.29);
    for (let j = 0; j < posts; j++) {
      const t = width * (2 * j / posts - 1);
      trim.beam(at(t, 11.86, 2.22), at(t, 24.15, 2.22), .51, .31, iron);
    }
    if (!end) {
      trim.beam(at(-2.2, 13.32, .46), at(2.2, 13.32, .46), .72, 3.21, black, true);
      lights.beam(at(-.51, 14.63, .06), at(.51, 14.63, .06), .13, .26, 0x519c88);
    }
  }
  for (const s of sides) {
    trim.block(42.36 * s, 11.61, 0, .48, 24.05, 98.38, black);
    trim.block(0, 11.61, 49 * s, 84.68, 24.06, .51, ink);
    for (let j = -6; j <= 6; j++)
      trim.block(42.08 * s, 11.75, 7.82 * j, .62, 24.04, .81, iron);
  }
  lights.install(root, false, 'Antwerp gallery ribbons');
}

export function antwerpRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // Profiled decking with alternating transverse lattice beams. Leave
  // the middle open below the rafters except for the paired PA arrays.
  const frames = compact ? 8 : 12;
  for (let i = 0; i < frames; i++) {
    const z = 98.76 * (i / frames - .5), span = 98.76 / frames;
    roof.block(0, 24.45, z + span / 2, 85.2, 1.77, span, i % 2 ? 0x252932 : ink);
    for (const h of [21.28, 23.24]) roof.block(0, h, z, 84.67, .29, .36, iron);
    const n = compact ? 14 : 24;
    for (let j = 0; j < n; j++) {
      const a = 84 * (j / n - .5), b = a + 84 / n;
      roof.beam([a, j % 2 ? 21.28 : 23.24, z], [b, j % 2 ? 23.24 : 21.28, z], .18, .19, steel);
    }
  }
  for (const s of sides) {
    for (const x of [5.3, 14.36, 24.1, 36.5])
      roof.block(x * s, 21.05, 0, .31, .27, 98, iron);
    for (let j = -4; j <= 4; j++) {
      const z = 4.88 * j;
      roof.block(s * 14.36, 19.51, z, .13, 3.02, .16, steel);
      roof.block(s * 14.36, 19.29, z, .78, .19, .67, iron);
    }
    for (const k of sides) {
      const [x, y, z] = antwerpBank(s, k);
      const at = (u: number, h: number, d = 0): Point => [x + s * d, h, z + s * u];
      floodRack(roof, panel, at, y, 19.66, compact ? 16 : 28, 1, black);
      // Segmented dark line arrays point at the lower galleries.
      for (let j = 0; j < 7; j++) {
        const u = s * (2.51 + .47 * (j / 6) ** 2), h = 20.73 - j * .51;
        roof.block(u, h, k * 3.6, .94, .47, 1.19, black);
        roof.block(u + .46 * s, h, k * 3.6, .062, .39, 1.08, iron);
      }
      roof.beam([2.51 * s, 20.95, k * 3.6], [5.3 * s, 21.05, k * 3.6], .32, .29, steel);
    }
  }
}
