import { radialPoint } from './bowlDetails';
import { palm, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';

type Band = (trim: VenueTrim, depth: number, y: number, w: number, h: number, color: number) => void;
const bowl = bowls['hard-open-arena']!;
const signs = [-1, 1];
const mid = bowl.tiers[1].start;
const rim = mid + bowl.tiers[1].rows * bowl.depth;
const white = 0xe9ebe5, sand = 0xc9bda4, pine = 0x1d513c, violet = 0x503666;
const teal = 0x057985, coral = 0xde7649, navy = 0x123b5c, steel = 0x83949f, charcoal = 0x253546;

export function islandBank(sx: number, sz: number): Point {
  return [37.55 * sx, 34.25, 46.55 * sz];
}

export function canopyBank(sx: number, sz: number): Point {
  return [25.58 * sx, 33.68, 23.6 * sz];
}

/** Low galleries match the existing 32 sectors. The pairs of light wells
 * stay on either side of the section numbers, never in front of a stair. */
export function tropicalGallery(trim: VenueTrim, style: 'island-arena' | 'canopy-arena', compact: boolean, band: Band) {
  const island = style === 'island-arena';
  const paint = island ? pine : navy;
  band(trim, -.29, 2.45, .13, .24, paint);
  band(trim, -.33, 2.65, .16, .09, island ? sand : teal);
  band(trim, mid - .36, 13.92, .25, .73, paint);
  band(trim, mid - .53, 14.18, .17, .11, island ? white : coral);
  band(trim, mid - .41, 11.94, .32, .32, island ? sand : white);
  band(trim, rim - .31, 25.92, .18, 1.19, paint);
  band(trim, rim - .43, 26.49, .23, .11, island ? white : coral);
  for (let i = 0; i < 32; i++) {
    const p = (u: number, y: number, d = mid - .54): Point => {
      const [x, z] = radialPoint(bowl, d, (i + u) / 32);
      return [x, y, z];
    };
    trim.beam(p(0, 12.03), p(0, 13.94), .16, .18, white);
    trim.beam(p(.04, 13.88), p(.96, 13.88), .16, .39, island ? violet : teal);
    if (island) {
      // Sloped awnings over alternate loges. The valance stops short
      // of the stair landing and the back of the last occupied tread.
      if (i % 4 === 1 || i % 4 === 2) continue;
      const strips = compact ? 5 : 9;
      for (let j = 0; j < strips; j++) {
        const u = .04 + .92 * j / strips, v = u + .92 / strips;
        const color = j % 2 ? 0xb5d0b8 : white;
        const a = p(u, 13.84, mid - 2.21), b = p(v, 13.84, mid - 2.21);
        trim.sheet(a, b, p(v, 14.23), p(u, 14.23), color, color);
        trim.beam(a, b, .065, .31, pine);
      }
      for (const u of [.04, .96]) trim.beam(p(u, 12.73), p(u, 13.79, mid - 2.17), .073, .079, steel);
    } else {
      for (const u of [.16, .69]) {
        trim.beam(p(u, 12.83, mid - .28), p(u + .15, 12.83, mid - .28), .21, 1.29, 0x25475d);
        trim.beam(p(u, 13.39, mid - .4), p(u + .15, 13.39, mid - .4), .08, .089, 0x86d1d6);
      }
      // Vertical fins frame each entrance to the upper seating deck.
      if (i % 8 === 3) {
        for (const u of [.045, .955]) trim.beam(p(u, 14), p(u, 16.25), .21, .23, teal);
        trim.beam(p(.04, 16.2), p(.96, 16.2), .22, .28, white);
      }
    }
  }
  trim.block(0, -.5, 0, 450, .47, 470, 0x537e52);
  trim.block(0, -.29, 0, 135, .22, 150, island ? sand : 0x808b93);
  for (const s of signs) {
    trim.block(0, -.16, 80 * s, 220, .08, 9.56, 0xc2b8a9);
    trim.block(74 * s, -.12, 0, 9.4, .07, 223, 0xc2b8a9);
    for (const k of signs) {
      const n = compact ? 3 : 6;
      for (let i = 0; i < n; i++) {
        const offset = 10 + i * 52 / n;
        palm(trim, compact, s * 62, k * offset, -.21, 12.8 + 1.95 * Math.sin(i + k * 7));
        palm(trim, compact, k * offset, s * 71, -.21, 9.9 + 1.85 * Math.cos(i * 8.8 + s));
      }
      if (island) {
        treeRow(trim, compact, 83 * s, 30 * k, 0, 5.29 * k, 9);
        treeRow(trim, compact, 21 * k, 88 * s, 5.33 * k, 0, 10);
      } else {
        // Paired concrete cores carry each steel mast independently of
        // the temporary tennis stands. They remain visible in cutaway.
        for (const v of signs) {
          const x = (43.8 + v * 2.9) * s, z = (53.5 - v * 2.9) * k;
          trim.block(x, 12.68, z, 2.67, 25.78, 2.67, 0xadb3b2);
          trim.block(x, 1.21, z, 3.34, 2.8, 3.34, charcoal);
          trim.block(x, 24.94, z, 2.91, 1.51, 2.91, teal);
        }
      }
    }
  }
}

/** Eight straight parapets around a rounded bowl. Radial soffit panels
 * follow the upper tread to the chamfered perimeter of the open stadium. */
export function islandRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const edgeX = 50.8, edgeZ = 59.8, bevel = 25.44;
  for (const s of signs) for (const end of [false, true]) {
    const along = (u: number, y: number, inset = 0): Point => end
      ? [u, y, s * (edgeZ - inset)] : [s * (edgeX - inset), y, u];
    const w = (end ? edgeX : edgeZ) - bevel;
    const frame = (y: number, inset: number, width: number, height: number, paint: number) =>
      roof.beam(along(-w, y, inset), along(w, y, inset), width, height, paint, true);
    frame(25.53, -1.03, 7.02, .47, sand);
    frame(26.15, 1.59, .26, 1.01, pine);
    frame(26.71, 1.69, .39, .12, white);
    frame(26.32, -2.84, .13, 1.36, white);
    if (end) {
      // The elevated scoreboard rests on two posts over the end portal.
      for (const k of signs) {
        roof.block(k * 2.36, 25.89, s * 57.48, .29, 1.52, .41, steel);
        roof.block(k * 4.28, 27.77, s * 57.38, .27, 3.92, .73, white);
      }
      roof.block(0, 29.75, s * 57.25, 8.85, .26, 1.12, pine);
    }
    const count = end ? 8 : 12;
    const bay = 2 * w / count;
    for (let i = 0; i < count; i++) {
      if (end && Math.abs(i + .5 - count / 2) < 1) continue;
      const x = -w + (i + .5) * bay;
      // Open-air arcade with pale square columns and canvas sun shades.
      roof.beam(along(x, 25.61), along(x, 28.96), .32, .34, white, true);
      roof.beam(along(x, 25.61, -2.94), along(x, 29.68, -2.94), .32, .34, sand, true);
      roof.beam(along(x, 27.87), along(x, 28.47, 3.44), .13, .14, white);
      roof.beam(along(x, 29.64, -3.19), along(x, 28.41, 3.73), bay * .98, .23, i % 3 ? white : 0xd8e1d5, true);
      // Centre the valance and fascia on each bay.
      roof.beam(along(x - bay * .49, 28.24, 3.73), along(x + bay * .49, 28.24, 3.73), .17, .39, pine);
      if (!compact) {
        for (const u of [-.45, .45]) {
          roof.beam(along(x, 28.43, .28), along(x + u * bay, 28.91, .28), .14, .12, white);
        }
      }
    }
  }
  for (const sx of signs) for (const sz of signs) {
    const [x, h, z] = islandBank(sx, sz);
    const p = (t: number, y: number, d = 0): Point =>
      [x - (sz * t + sx * d) * Math.SQRT1_2, y, z + (sx * t - sz * d) * Math.SQRT1_2];
    roof.beam(p(-18.5, 25.53, -2), p(18.5, 25.53, -2), 7.24, .49, sand, true);
    roof.beam(p(-18, 26.18, .42), p(18, 26.18, .42), .28, 1.13, pine);
    roof.beam(p(-18, 26.79, .42), p(18, 26.79, .42), .36, .14, white);
    for (const v of signs) {
      const u = v * 3.47;
      const brace = p(u, h + 1.47, -.73);
      roof.beam(p(u, 25.52, -.73), brace, .37, .37, white, true);
      roof.beam(p(u, 25.52, -3.56), p(u, 31.72, -.73), .24, .24, steel);
      roof.beam(p(u, 25.52, -.73), p(-u, 31.72, -.73), .15, .15, steel);
      roof.beam(p(v * 5.41, 31.55, .16), p(v * 5.41, 31.55, -1.49), .15, .15, steel);
      roof.beam(p(v * 5.41, 31.54, .16), p(v * 5.41, 32.49, .16), .12, .12, white);
      // Raised corner planters punctuate the open sky between light
      // towers. Their bases rest in the perimeter walkway.
      const [u0, y, v0] = p(v * 12.7, 25.97, -1.6);
      roof.block(u0, y, v0, 1.97, .79, 1.97, white);
      palm(roof, compact, u0, v0, y + .37, 6.48 + .6 * sx * sz * v);
    }
    roof.beam(p(-5.48, 31.5, -.71), p(5.48, 31.5, -.71), 1.94, .2, steel, true);
    roof.beam(p(-5.51, 32.5, .16), p(5.51, 32.5, .16), .13, .12, white);
    for (let j = -1; j <= 1; j++) {
      const y = h + 1.04 * j;
      roof.beam(p(-5.32, y, -.49), p(5.32, y, -.49), .81, .98, charcoal, true);
      for (let i = -2; i <= 2; i++) {
        const t = i * 2.07;
        panel(p(t - .95, y - .37), p(t + .95, y + .37), 2.71, 1.52);
        if (!compact) for (const a of [-.64, 0, .64]) {
          roof.beam(p(t + a, y - .36, -.064), p(t + a, y + .36, -.064), .55, .05, 0xdce2d8);
        }
      }
    }
  }
}

/** Long-span, cable-stayed rectangular ring. The scalloped inner panels
 * read as inflated skylights without a transparent pass or a second map. */
export function canopyRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of signs) for (const end of [false, true]) {
    const inner = end ? 36 : 26, outer = end ? 73 : 63;
    const length = end ? 26 : 36;
    const p = (u: number, y: number, d: number): Point => end ? [u, y, d * s] : [d * s, y, u];
    const span = (r: number) => length + r - inner;
    const point = (f: number, y: number, d: number) => p(span(d) * f, y, d);
    for (const r of [inner, inner + 7.4, (inner + outer) * .5, outer]) {
      const width = span(r);
      const header = (y: number, w: number, h: number, paint: number) =>
        roof.beam(p(-width, y, r), p(width, y, r), w, h, paint, true);
      header(35.68, .56, .42, steel);
      header(38.74, .47, .49, white);
      const bays = compact ? 10 : 18;
      for (let i = 0; i < bays; i++) {
        const u = width * (2 * i / bays - 1), v = u + 2 * width / bays;
        roof.beam(p(u, i % 2 ? 35.69 : 38.71, r), p(v, i % 2 ? 38.71 : 35.69, r), .25, .24, steel);
        if (i % 2 === 0) roof.beam(p(u, 35.71, r), p(u, 38.71, r), .26, .22, white);
      }
    }
    const count = compact ? 12 : 22;
    for (let i = 0; i < count; i++) {
      const a = 2 * i / count - 1, b = a + 2 / count;
      const pointA = point(a, 36.16, inner + 7.4), pointB = point(b, 36.16, inner + 7.4);
      const outerA = point(a, 36.16, outer), outerB = point(b, 36.16, outer);
      roof.sheet(pointA, pointB, outerB, outerA, 0xc5cfd1, 0xc5cfd1);
      const top = point((a + b) / 2, 36.59, inner), rear = point((a + b) / 2, 36.59, inner + 7.4);
      roof.sheet(point(a, 36.16, inner), top, rear, pointA, 0xe5f1f1, 0xe5f1f1);
      roof.sheet(top, point(b, 36.16, inner), pointB, rear, 0xdbe7e9, 0xdbe7e9);
      roof.beam(point(a, 35.93, inner), point(a, 35.93, outer), .23, .49, white);
      if (!compact) roof.beam(point(a, 35.53, inner + 7.4), point(b, 35.53, outer), .114, .14, steel);
    }
    // Suspended lighting banks and their shared raceway at the skylight.
    const rail = (y: number, d: number, width: number, height: number, paint: number) =>
      roof.beam(p(-length, y, d), p(length, y, d), width, height, paint, true);
    rail(34.8, inner, .88, 1.56, white);
    rail(34.13, inner - .46, .13, .27, teal);
    const n = end ? 4 : 5;
    const step = end ? 5.6 : 5.9;
    for (let i = -n; i <= n; i++) {
      const t = step * i, direction = end ? -s : s;
      const x = inner - .42;
      roof.beam(p(t - 2.25, 33.68, inner), p(t + 2.25, 33.68, inner), .78, .93, charcoal, true);
      panel(p(t - direction * 2.13, 33.35, x), p(t + direction * 2.13, 34.01, x), 5.2, 2.3);
    }
  }
  for (const s of signs) for (const k of signs) {
    const p = (u: number, y: number, d = 0): Point => [(43.8 + u + d) * s, y, (53.5 - u + d) * k];
    for (const j of signs) {
      const t = j * 2.9;
      roof.beam(p(t, 25.53), p(t, 35.87), 2.67, 2.67, 0xadb3b2);
      roof.beam(p(t, 25.6), p(0, 35.85), 1.13, 1.35, steel);
      roof.beam(p(t, 36.22), p(0, 61.26), .89, .82, white, true);
      const n = compact ? 5 : 9;
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n;
        roof.beam(p(t * (1 - a), 36.28 + 25 * a), p(0, 36.28 + 25 * b, -.32 * (1 - b)), .16, .16, steel);
      }
    }
    roof.beam(p(0, 35.92, -.32), p(0, 62.14), 1.21, 1.11, white, true);
    roof.beam(p(-4.15, 35.3), p(4.15, 35.3), 3.61, 1.18, steel, true);
    const crown = p(0, 60.51);
    for (const [x, z] of [[63, 73], [26, 36], [63, 20], [7, 73], [26, 11], [5, 36], [63, 49], [31, 73]]) {
      roof.beam(crown, [x * s, 38.86, z * k], .155, .155, white);
      if (!compact) roof.beam(p(0, 59.65), [x * s, 38.8, z * k], .081, .081, steel);
    }
    // The diagonal crosshead catches both suspension rods of the board.
    roof.beam([29 * s, 35.54, 44.7 * k], [40.2 * s, 35.54, 36.3 * k], .73, .48, steel, true);
  }
}
