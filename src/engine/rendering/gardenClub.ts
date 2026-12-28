import type { Group } from 'three';
import { cornerFrame, galleryFrames, type Band } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const sides = [-1, 1];
const navy = 0x1c365a, grey = 0x88949d, charcoal = 0x414c58, ivory = 0xd9d9d2, glass = 0x365568;
const mast = (sx: number, sz: number) => cornerFrame(sx, sz, 28.45, 37.18);
export const gardenBank = (sx: number, sz: number) => mast(sx, sz)(0, 24.44, -.86);

/** Wind-shaped pine crowns on the hillside behind the low end stands. */
function parasol(trim: VenueTrim, x: number, z: number, base: number, h: number, compact: boolean) {
  const count = compact ? 6 : 9;
  const arc = x * .57 + z * .82;
  const shade = [0x395d37, 0x4a6935, 0x5a703e, 0x627d41];
  const bend = Math.sin(arc) * h * .08;
  const trunk: Point = [x + bend, base + h * .71, z];
  trim.beam([x, base, z], trunk, .63, .68, 0x594234);
  for (let j = 0; j < (compact ? 2 : 3); j++) {
    const a = arc + j * 2.1;
    const [u, v] = [x + bend + Math.cos(a) * h * .13, z + Math.sin(a) * h * .13];
    const y = base + h * (.83 + .11 * Math.sin(arc * 2 + j));
    const crown = (i: number, r: number, lift: number): Point => {
      const w = a + i * 2 * Math.PI / count;
      const width = h * r * (1 + .13 * Math.sin(3 * w + j));
      return [u + Math.cos(w) * width, y + h * lift, v + Math.sin(w) * width];
    };
    trim.beam(trunk, [u, y, v], .27, .26, 0x705841);
    for (let i = 0; i < count; i++) {
      const tint = shade[(i + j) % 4];
      const middle = (n: number) => crown(n, .235, .025);
      trim.sheet(crown(i, .06, -.09), middle(i), middle(i + 1), crown(i + 1, .06, -.09), 0x2c5034, tint);
      trim.sheet(middle(i), crown(i, .02, .13), crown(i + 1, .02, .13), middle(i + 1), tint, 0x3c5c35);
    }
  }
}

function hillside(root: Group, compact: boolean) {
  const land = new VenueTrim();
  // Receding, uneven ridgelines with a slim communications tower.
  for (let n = 0; n < 2; n++) {
    const ridge = (i: number, floor = false): Point => {
      const x = i * 5.5;
      const h = 34 + n * 14 + 6.3 * Math.sin(x * .08 + n) + 1.37 * Math.sin(x * .544) - x * .047;
      return [x, floor ? -.63 : h, (floor ? 93 + n * 21 : 128 + n * 39) + Math.cos(i) * 3];
    };
    for (let i = -62; i < 62; i++) {
      const color = n ? 0x536b79 : i % 4 ? 0x45573d : 0x455d48;
      land.sheet(ridge(i, true), ridge(i), ridge(i + 1), ridge(i + 1, true), color, color);
    }
  }
  land.block(35.55, 30.7, 116, 1.31, 62, 1.38, 0xb1b1a5);
  land.block(35.55, 65.8, 116, .29, 9.62, .28, 0x738191);
  for (let j = 0; j < 4; j++) land.block(35.55, 52.1 + j, 116, 4.28, .77, 4.4, charcoal);
  for (const s of sides) {
    // Terraced retaining walls, upper townhouses and planted walkways.
    land.block(0, 3.77, s * 86.85, 212, 8.6, 41.2, 0x9c8269);
    land.block(0, 8.21, s * 86.62, 212, .44, 40.78, 0x567146);
    for (let j = -3; j <= 3; j++) {
      const x = j * 20.1 + s * 3.2;
      const z = s * (79.4 + 3.3 * Math.sin(j));
      const floors = 4 + (j * 7 + 21 + (s > 0 ? 2 : 0)) % 4;
      const h = 3 * floors;
      const tint = [0xccb6a1, 0xe2dace, 0xb78a6c, 0xadaea9][(j + 5) % 4];
      land.block(x, 8 + h * .5, z, 16.86, h, 11, tint);
      land.block(x, h + 8, z, 17.2, .51, 11.45, ivory);
      land.block(x + 2.1, h + 8.76, z, 7.13, 1.38, 7.1, grey);
      for (let k = 0; k < floors; k++) {
        const y = 8 + k * 3;
        land.block(x, y + 1.63, z - s * 5.53, 14.53, 1.62, .25, glass);
        land.block(x, y + .63, z - s * 6.18, 15.48, .26, 1.62, ivory);
        for (const edge of compact ? [-3.4, 3.4] : [-4.4, -2.2, 0, 2.2, 4.4]) {
          land.block(x + edge, y + 1.41, z - s * 5.79, .47, 2.42, .26, tint);
        }
      }
    }
    for (let i = -5; i <= 5; i++) {
      const x = 10.18 * i + 4.5 * Math.sin(i * 5 + s), z = s * (67.3 + Math.cos(i * 3.39));
      parasol(land, x, z, 7.16, 17.3 + 6.34 * Math.cos(i * 1.6 + s), compact);
    }
    treeRow(land, compact, s * 58, -57, 0, 5.9, 20);
    land.block(60.8 * s, -.26, 0, 4.67, .25, 132.44, 0xa29380);
    land.block(85.4 * s, -.26, 0, 44.61, .25, 6, 0xb0a08c);
    for (const k of sides) {
      treeRow(land, compact, 103 * s, k * 6.5, 0, k * 8.7, 7, 1.65);
      clubCourts(land, 82 * s, k * 23.44, 2, 0xbd6a43, 0x2a5449);
    }
    for (let i = -3; i <= 3; i++)
      land.block(i * 16, 1.07, s * 65.27, 15.54, 2.78, 1.92, 0x456237);
  }
  const mesh = land.install(root)!;
  mesh.name = 'Garden hillside';
}

export function gardenGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  hillside(root, compact);
  trim.block(0, -.57, 0, 764, .49, 764, 0x435d41);
  trim.block(0, -.37, 0, 112, .37, 124, 0xbab4a4);
  band(trim, 19.04, 11.94, .16, .82, navy);
  band(trim, 19.03, 12.42, .16, .083, ivory);
  // Dark low box partitions at the sideline, white flowers near the court.
  for (const s of sides) for (const end of sides) {
    for (const row of [3, 6]) {
      const h = 2.47 + .39 * row;
      const x = s * (12.2 + row * .78 - .025);
      for (const z of [3, 9]) {
        trim.block(x, h + .15, z * end, .053, .75, 5.72, navy);
        trim.block(x, h + .55, z * end, .071, .06, 5.78, 0x315786);
      }
    }
  }
  for (const { at, span, side, end } of galleryFrames('garden-clay')) {
    const w = span / 2 + .22;
    trim.beam(at(-w, 11.7), at(w, 11.7), .72, .62, navy, true);
    trim.beam(at(-w, 12.04), at(w, 12.04), .28, .14, ivory);
    if (side) {
      trim.beam(at(-w, 13.54, .45), at(w, 13.54, .45), .94, 1.1, navy, true);
      trim.beam(at(-w, 12.37, .4), at(w, 12.37, .4), .52, 1.43, glass, true);
      for (let i = -6; i <= 6; i++) {
        trim.beam(at(i * 5, 11.51), at(i * 5, 14.18), .16, .18, grey);
        trim.beam(at(i * 5, 12.09), at(i * 5, 13.92, -1.37), .14, .139, grey);
      }
      trim.beam(at(-w, 14, -.93), at(w, 14, -.93), 2.34, .18, ivory, true);
      trim.beam(at(-w, 13.86, -2.12), at(w, 13.86, -2.12), .16, .39, navy, true);
    } else if (end) {
      trim.beam(at(-w, 13.23, .73), at(w, 13.23, .73), .92, 2.81, glass, true);
      trim.beam(at(-w, 14.76, .58), at(w, 14.76, .58), 2.52, .29, ivory, true);
      for (let j = -6; j <= 6; j++) {
        const u = j * 3.04;
        trim.beam(at(u, 11.76), at(u, 14.79), .12, .12, ivory);
      }
      trim.beam(at(-3.51, 16.68, -.12), at(3.51, 16.68, -.12), .62, 3.46, navy, true);
    } else {
      for (const s of sides) {
        const u = 6.22 * s;
        // Four hip panels sit on a common ring at the top of each tent.
        const rim = (k: number, d: number, y: number) => at(u + k * 2.43, y, 1.89 + d * 2.21);
        for (const k of sides) {
          for (const d of sides) trim.beam(rim(k, d, 11.4), rim(k, d, 14.53), .101, .11, grey);
          trim.sheet(rim(k, -1, 14.53), at(u + .09 * k, 16.13, 1.8),
            at(u + .09 * k, 16.13, 1.98), rim(k, 1, 14.53), ivory, ivory);
          trim.sheet(rim(-1, k, 14.53), rim(1, k, 14.53),
            at(u + .09, 16.13, 1.89 + .09 * k), at(u - .09, 16.13, 1.89 + .09 * k), 0xf2f4e6, ivory);
          trim.beam(rim(-1, k, 14.41), rim(1, k, 14.41), .13, .26, ivory);
          trim.beam(rim(k, -1, 14.41), rim(k, 1, 14.41), .13, .26, ivory);
        }
        trim.beam(at(u - .11, 16.13, 1.89), at(u + .11, 16.13, 1.89), .22, .12, ivory, true);
      }
    }
  }
  for (const sx of sides) for (const sz of sides) {
    const at = mast(sx, sz);
    trim.beam(at(-1.61, 11.66), at(1.61, 11.66), 2.81, .4, navy, true);
    for (const k of sides) {
      for (const d of [0, 1.04]) {
        trim.beam(at(k, 11.74, d), at(k, 15.43, d), .21, .21, grey);
        trim.beam(at(k, 11.74, d), at(-k, 15.43, d), .104, .103, grey);
      }
    }
  }
}

export function gardenRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const sx of sides) for (const sz of sides) {
    const at = mast(sx, sz);
    // Temporary square lattice towers with a maintenance deck.
    for (let i = 0; i < 4; i++) {
      const a = 15.41 + i * 1.87, b = a + 1.87;
      for (const k of sides) {
        roof.beam(at(k, a), at(k, b), .21, .21, grey);
        roof.beam(at(k, a), at(-k, b), .104, .103, grey);
        roof.beam(at(k, a, 1.04), at(k, b, 1.04), .17, .18, charcoal);
        roof.beam(at(k, a, i % 2 ? 0 : 1.04), at(k, b, i % 2 ? 1.04 : 0), .08, .08, charcoal);
      }
      roof.beam(at(-1, a), at(1, a), .19, .16, grey);
    }
    roof.beam(at(-3.45, 22.91), at(3.45, 22.91), 2.57, .34, charcoal, true);
    for (const k of sides) {
      roof.beam(at(k, 19.95), at(3.21 * k, 22.88), .18, .17, grey);
      roof.beam(at(2.87 * k, 22.86), at(2.87 * k, 25.82), .17, .17, grey);
    }
    for (const y of [23.93, 24.95]) {
      roof.beam(at(-3.17, y, -.45), at(3.17, y, -.45), .76, 1.03, charcoal, true);
      const count = compact ? 6 : 10;
      for (let j = 0; j < count; j++) {
        const u = (j + .5) * 6 / count - 3, half = 2.8 / count;
        roof.beam(at(u - half, y, -.83), at(u + half, y, -.83), .04, .82, ivory);
      }
      panel(at(-2.97, y - .38, -.86), at(2.97, y + .38, -.86), 4.2, 2.1);
    }
  }
}
