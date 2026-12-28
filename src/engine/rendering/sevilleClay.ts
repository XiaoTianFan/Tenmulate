import { floodRack, galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import { clubCourts } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import { stadiumCovers } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';

const signs = [-1, 1];
const ink = 0x233635, spruce = 0x164534, pine = 0x196048, glass = 0x33484f;
const iron = 0x657274, zinc = 0xa3aca9, steel = 0xc2c6c4, linen = 0xe1dbca;
const clay = 0xb6774f, ochre = 0xc19b7a, sand = 0xccb095;

type Setting = keyof typeof stadiumCovers;
const towerX = 32.82, towerZ = 33.16;
const awning = { x: 29.6, height: 30.14, z: 59.36 };

export function sevilleBank(sx: number, sz: number, style: Setting): Point {
  const { low } = stadiumCovers[style];
  return [sx * 14.32, low - 1.72, sz * 10.41];
}

// Share the actual eave vertices between the stadium and its canvas
// infill so that removing the temporary roof never removes the oval.
function oval(compact: boolean) {
  const n = compact ? 16 : 24;
  const curve = (i: number, r: number, y: number): Point => {
    const far = i > n;
    const theta = (far ? i - n - 1 : i) * Math.PI / n;
    const k = far ? 1 : -1;
    return [k * Math.cos(theta) * r, y, (far ? 73 : 0) + k * Math.sin(theta) * r];
  };
  const rim = (i: number) => curve(i, 65, 36.7 + Math.cos(i * 2.78) * 1.6);
  return { n, curve, rim };
}

// One uncovered pair in the early conversion, one practice marquee
// in the later version. Leave the access lane to the cabins clear.
function warmupArea(trim: VenueTrim, early: boolean) {
  if (early) return clubCourts(trim, -19.9, 96, 2, clay, spruce);
  const x = -12.7;
  clubCourts(trim, x, 96, 1, clay, spruce);
  for (const s of signs) {
    const edge = x + 11.37 * s;
    trim.sheet([edge, 6.71, 75], [x, 12.14, 75], [x, 12.14, 117], [edge, 6.71, 117], linen, linen);
    trim.block(edge, 2.23, 96, .21, 5.54, 42, linen);
    trim.block(edge, 5.92, 96, .14, 1.89, 42, glass);
    for (let i = 0; i <= 7; i++) {
      const z = 75 + i * 6;
      trim.block(edge, 3.19, z, .36, 7.26, .35, steel);
      trim.beam([edge, 6.77, z], [x, 12.18, z], .24, .25, zinc);
    }
  }
}

// Two straight runs meet the curves at their tangents. Each terrace
// band includes the aisle at its foot. Keep the empty far stands coarse
// and in the same opaque draw as the converted galleries.
function athleticsBowl(trim: VenueTrim, compact: boolean, early: boolean) {
  trim.block(0, -.96, 0, 850, .65, 880, 0x979486);
  trim.block(0, -.56, 43, 148, .26, 220, 0x628258);
  trim.block(0, -.38, 0, 78, .24, 96, 0x878379);
  const { n, curve, rim } = oval(compact);
  for (let i = 0; i < 2 * n + 2; i++) {
    const next = (i + 1) % (2 * n + 2);
    const strip = (r0: number, h0: number, r1: number, h1: number, color: number) =>
      trim.sheet(curve(i, r0, h0), curve(next, r0, h0), curve(next, r1, h1), curve(i, r1, h1), color, color);
    const edge = (r: number, y: number, w: number, h: number, color: number) =>
      trim.beam(curve(i, r, y), curve(next, r, y), w, h, color);
    strip(62, -.36, 72, -.36, 0xa55f4a);
    for (let k = 0; k <= 8; k += compact ? 2 : 1) edge(62.2 + k * 1.2, -.337, .081, .049, linen);
    strip(72, -.38, 74, .44, iron);
    strip(74, .44, 91, 13.24, i % 5 ? sand : ochre);
    strip(91, 13.24, 91, 17.5, glass);
    edge(91, 14.07, .48, .43, 0x8f4335);
    edge(91, 17.38, 1.48, .69, linen);
    strip(91, 17.53, 109, 34.13, i % 4 ? ochre : sand);
    for (let j = 1; j < 9; j += compact ? 2 : 1) {
      edge(74 + j * 1.89, .39 + j * 1.42, .46, .23, 0xab906f);
      edge(91 + j * 2, 17.43 + j * 1.84, .38, .23, 0xb49b85);
    }
    trim.beam(curve(i, 74, .57), curve(i, 91, 13.38), 1.34, .35, linen);
    trim.beam(curve(i, 91, 17.61), curve(i, 109, 34.38), 1.44, .35, linen);
    strip(109, 34.13, 109, -.67, 0x7a7d80);
    trim.beam(curve(i, 109, 34.13), curve(i, 109, 40.83), .86, .81, zinc);
    const a = rim(i), b = rim(next);
    trim.sheet(a, b, curve(next, 111, 41), curve(i, 111, 41), steel, zinc);
    trim.beam(a, b, .62, 1.91, linen);
    trim.beam(a, curve(i, 110, 40.51), .59, .78, iron);
    trim.beam(curve(i, 109, 31.77), curve(i, 94, 39), .39, .49, zinc);
  }
  warmupArea(trim, early);
  trim.block(14, -.32, 95, 7, .24, 64, 0x90918b);
  for (let i = 0; i < 6; i++) {
    trim.block(22.24, 1.78, 68.5 + 9 * i, 9.3, 4.41, 8.35, linen);
    trim.block(17.4, 1.86, 68.5 + 9 * i, .44, 3.25, 7.57, glass);
  }
}

function tower(trim: VenueTrim, x: number, z: number, level: number, compact: boolean) {
  const w = 1.36, n = compact ? 5 : 7;
  trim.block(x, .53, z, 3.67, 1.71, 3.67, 0x858c83);
  trim.block(x, level - .16, z, 3.76, .46, 3.76, zinc);
  for (const s of signs) {
    for (const k of signs)
      trim.beam([x + s * w, 1, z + k * w], [x + s * w, level, z + k * w], .24, .24, steel);
    for (let i = 0; i < n; i++) {
      const u = 1 + (level - 1) * i / n, v = 1 + (level - 1) * (i + 1) / n;
      const t = i % 2 ? -w : w;
      trim.beam([x + w * s, u, z - t], [x + w * s, v, z + t], .18, .18, zinc);
      trim.beam([x - t, u, z + w * s], [x + t, v, z + w * s], .18, .18, steel);
      trim.beam([x + s * w, u, z - w], [x + s * w, u, z + w], .13, .15, steel);
      trim.beam([x - w, u, z + s * w], [x + w, u, z + s * w], .13, .15, zinc);
    }
  }
}

export function sevilleGallery(trim: VenueTrim, compact: boolean, band: Band, style: Setting) {
  const early = style === 'seville-04';
  const { z, rows, base, rise, tread, inset } = standsProfile[style];
  const rear = inset + rows * tread, last = base + (rows - 1) * rise;
  const { low } = stadiumCovers[style];
  athleticsBowl(trim, compact, early);
  band(trim, -.26, 2.31, .13, .37, spruce);
  band(trim, -.19, 2.56, .14, .07, linen);
  // The main end uses an existing stadium stand. The opposite end is
  // a temporary scaffold. The front rows are uninterrupted at court level.
  for (const frame of galleryFrames(style)) {
    const { at, side, end, span } = frame;
    const strip = galleryBand(trim, frame);
    strip(12.15, -1.06, .28, 1.49, spruce);
    strip(12.98, -1.06, .32, .14, steel);
    if (side) {
      strip(13.85, -.14, 1.3, .29, ink);
      strip(14.98, .39, .21, 2.62, glass);
      strip(16.44, .37, 2.37, .23, spruce);
      // Flag-colour bands on the hospitality rail, no match signage.
      strip(13.61, -.74, .17, .52, 0x923327);
      strip(13.61, -.87, .14, .23, 0xd19a35);
      for (let j = -6; j <= 6; j++) {
        const t = j * span / 12;
        trim.beam(at(t, 11.29, -.39), at(t, 16.42, -.39), .19, .18, zinc);
        trim.beam(at(t, 13.32, 1.1), at(t, 15.67, -.37), .19, .19, steel);
      }
    }
    if (!end) continue;
    const temporary = at(0, 0)[2] > 0;
    strip(13.4, .21, 1.63, .67, ink);
    strip(13.94, -.48, .16, .42, pine);
    if (temporary) {
      const w = galleryEdge(span, rear);
      const n = compact ? 7 : 12;
      for (let j = 0; j < n; j++) {
        const u = w * (2 * j / n - 1), v = u + 2 * w / n;
        trim.beam(at(u, -.29, rear + .18), at(u, last, rear + .18), .23, .23, zinc);
        trim.beam(at(u, .12, rear + .19), at(v, 10.5, rear + .19), .16, .16, steel);
        trim.beam(at(v, 10.5, rear + .19), at(u, last, rear + .19), .16, .16, steel);
      }
      strip(6.26, rear + .47, .15, 13.18, pine);
      strip(13.16, rear + .47, .15, .59, spruce);
    } else {
      strip(last / 2, rear + .79, .54, last + .74, 0x666f70);
      strip(last + .59, rear + 1.09, 1.53, .72, linen);
    }
    const h = last + 3.55;
    const s = temporary ? 1 : -1;
    trim.block(0, h, s * (z + rear + .58), 8.86, 4.04, .73, ink);
    for (const sign of signs)
      trim.block(3.31 * sign, last + 1.24, s * (z + rear + .48), .26, 3.93, .29, steel);
  }
  for (const s of signs) {
    tower(trim, s * towerX, towerZ, low, compact);
    if (early) tower(trim, s * towerX, -towerZ, low, compact);
    else {
      // The later frame bears on the sides behind the existing end.
      // Keep the back corners clear of the two old free-standing towers.
      trim.block(34.14 * s, 10.64, -44.18, 2.15, 22.12, 17.38, pine);
      trim.block(34.14 * s, low, -40.02, 2.98, .62, 9.01, steel);
      const { x, height, z } = awning;
      trim.block(s * x, height / 2 - .17, z, .54, height + .47, .54, iron);
      trim.beam([s * x, height - .07, z], [s * (x + 8.3), -.34, z + 9.6], .19, .19, steel);
    }
    // A separate press bank faces across the court above each tunnel.
    for (const k of signs) {
      trim.block(28.22 * s, 13.39, k * 38.82, 4.67, 4.11, 3.91, spruce);
      trim.block(28.22 * s, 14.07, k * 36.8, 4.14, 1.89, .17, glass);
      trim.block(28.22 * s, 15.57, k * 38.76, 5.26, .31, 4.64, linen);
      for (let j = -1; j <= 1; j++)
        trim.block(28.22 * s + j * 1.67, 14.04, k * 36.7, .12, 2.22, .22, steel);
    }
  }
}

// The later canopy ties into the host stadium over the permanent end.
// Resolve each radial seam at the square frame, then fan out to the
// curved lip. A shorter apron over the scaffold end has two stays of
// its own. The gaps between these sections admit lateral daylight.
function stadiumAwning(roof: VenueTrim, compact: boolean) {
  const { n, rim } = oval(compact);
  const { x, z, low, depth } = stadiumCovers['seville-11'];
  const top = low + depth;
  const inner = (i: number): Point => {
    const t = i * 4 / n;
    if (t < 1) return [-x, top, -z * t];
    if (t > 3) return [x, top, z * (t - 4)];
    return [x * (t - 2), top, -z];
  };
  for (let i = 0; i < n; i++) {
    roof.sheet(inner(i), inner(i + 1), rim(i + 1), rim(i), linen, i % 2 ? 0xbdbcb4 : 0xb5b4ad);
    roof.beam(inner(i), rim(i), .23, .24, zinc);
  }
  for (const s of signs) {
    const a = rim(s < 0 ? 0 : n), b = rim(s < 0 ? 2 * n + 1 : n + 1);
    const end: Point = [a[0], (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const corner: Point = [s * x, top, z];
    roof.sheet([s * x, top, 0], a, end, corner, 0xbabbb6, 0xbabbb6);
    roof.beam([s * x, top, 0], a, .23, .24, zinc);
    roof.beam(corner, end, .28, .3, iron);
  }
  const ridge = (u: number): Point => [u * awning.x, awning.height, awning.z];
  const lip = (u: number): Point => [x * u, top, z];
  const panels = n / 2;
  for (let i = 0; i < panels; i++) {
    const a = 2 * i / panels - 1, b = a + 2 / panels;
    roof.sheet(lip(a), ridge(a), ridge(b), lip(b), linen, i % 2 ? 0xb1b8b3 : 0xadb0aa);
    roof.beam(lip(a), ridge(a), .22, .28, zinc);
  }
  roof.beam(lip(1), ridge(1), .22, .28, zinc);
  roof.beam(ridge(-1), ridge(1), .42, .65, iron);
  roof.block(0, awning.height - .87, awning.z, awning.x * 2, 1.13, .18, spruce);
}

export function sevilleRig(style: Setting) {
  return (roof: VenueTrim, compact: boolean, panel: LampPanel) => {
    const early = style === 'seville-04';
    const { x, z, low, depth, extension } = stadiumCovers[style];
    const top = low + depth;
    if (extension) stadiumAwning(roof, compact);
    const nx = compact ? 10 : early ? 14 : 12, nz = compact ? 10 : 14;
    const grid = (i: number, j: number, h: number): Point => [x * (2 * i / nx - 1), h, z * (2 * j / nz - 1)];
    // Offset the two chord grids by half a module. Each inverted pyramid
    // has four diagonal members and shares its upper edges with its neighbours.
    for (let j = 0; j < nz; j++) {
      roof.sheet(grid(0, j, top), grid(0, j + 1, top), grid(nx, j + 1, top),
        grid(nx, j, top), j % 2 ? 0xdad9ce : linen, early ? 0xa99e85 : 0xc4c2b9);
      roof.beam(grid(.5, j + .5, low), grid(nx - .5, j + .5, low), .16, .16, steel);
      for (let i = 0; i < nx; i++) {
        const p = grid(i + .5, j + .5, low);
        for (const a of [0, 1]) for (const b of [0, 1])
          roof.beam(p, grid(i + a, j + b, top - .07), .13, .13, steel);
      }
    }
    for (let i = 0; i < nx; i++)
      roof.beam(grid(i + .5, .5, low), grid(i + .5, nz - .5, low), .16, .16, steel);
    for (let j = 0; j <= nz; j++) roof.beam(grid(0, j, top - .11), grid(nx, j, top - .11), .21, .21, zinc);
    for (let i = 0; i <= nx; i++) roof.beam(grid(i, 0, top - .11), grid(i, nz, top - .11), .21, .21, zinc);
    for (const s of signs) {
      // Side valances stop above the boxes. The gap below the fabric
      // admits daylight from the much larger stadium around the stands.
      const h = early ? low - .56 : low - 1.63;
      roof.block(x * s, h, 0, .17, early ? 1.11 : 3.27, z * 2, early ? linen : pine);
      roof.block(s * x, top - .69, 0, .24, 1.39, 2 * z, early ? zinc : spruce);
      roof.block(0, low + 1.14, z * s, x * 2, 2.47, .21, early ? iron : spruce);
      for (const k of signs) {
        const landing: Point = [s * (early || k > 0 ? towerX : 34.14), low, k * (early || k > 0 ? towerZ : 36.19)];
        roof.beam(landing, [s * x, top, k * z], .37, .39, zinc);
        for (const u of [0, 1]) {
          const i = u ? .5 : 1.5, j = u ? 1.5 : .5;
          roof.beam(landing, grid(s > 0 ? nx - i : i, k > 0 ? nz - j : j, low), .46, .43, steel);
        }
        const [a, b, c] = sevilleBank(s, k, style);
        const at = (u: number, h: number, d = 0): Point => [a + s * d, h, c + u * s];
        floodRack(roof, panel, at, b, 11.91, compact ? 8 : 12, 2, iron);
        for (const u of [-4.96, 0, 4.96]) {
          roof.beam(at(u, b + .48, .29), at(u, low + .03, .29), .13, .14, iron);
          roof.beam(at(u, low, .29), at(u, top, 2.39), .11, .13, steel);
        }
      }
    }
  };
}
