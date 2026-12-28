import type { Group } from 'three';
import { radialPoint, ring } from './bowlDetails';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';

type Band = (trim: VenueTrim, depth: number, y: number, w: number, h: number, color: number) => void;
const bowl = bowls['hard-open-arena']!;
const mid = bowl.tiers[1].start;
const rim = mid + bowl.tiers[1].rows * bowl.depth;
const signs = [-1, 1];
const dark = 0x101421, zinc = 0x647183, steel = 0x3a4654, ivory = 0xdedfdc;

// One darkened concert hall with a low cable roof and one high, angular
// space frame. Their key lights sit in the actual first rows of the banks.
export function baselBank(sx: number, sz: number): Point {
  return [13.4 * sx, 17.62, 14.4 * sz];
}

export function parisBank(sx: number, sz: number): Point {
  return [17.6 * sx, 22.45, 21.8 * sz];
}

/** The low window strips are recessed behind deep baffles. Keep the
 * concourse numbers and player tunnels legible from the opposite end. */
export function indoorGallery(root: Group, trim: VenueTrim, style: 'basel-indoor' | 'paris-indoor',
  compact: boolean, band: Band) {
  const basel = style === 'basel-indoor';
  const glow = new VenueTrim();
  const paint = basel ? 0x191953 : 0x10181b;
  band(trim, -.31, 2.45, .12, .22, paint);
  band(trim, -.30, 2.66, .16, .12, basel ? 0x222550 : 0x265849);
  band(trim, mid - .36, 13.87, .24, .58, dark);
  band(trim, mid - .47, 12.11, .55, .38, paint);
  band(glow, mid - .49, 13.69, .056, .065, basel ? 0x414779 : 0x2aa788);
  band(trim, rim - .35, 25.95, .32, 1.13, dark);
  for (const sx of signs) for (const sz of signs) {
    const z = bowl.access.z * sz;
    trim.block(sx * 13.92, 2.42, z, .52, .34, 3.35, paint);
    glow.block(sx * 13.64, 2.38, z, .045, .12, .38, basel ? 0x44b87b : 0xf9be72);
    if (basel) {
      // White storage trunks beside the indigo courtside barriers.
      const x = 13.34 * sx, v = 8.14 * sz;
      trim.block(x, .43, v, .67, .83, 1.31, ivory);
      trim.block(x, .88, v, .71, .105, 1.34, 0x242837);
      trim.block(x - sx * .34, .71, v, .03, .06, .26, steel);
    }
  }
  for (let i = 0; i < 32; i++) {
    const at = (u: number, y: number, d: number): Point => {
      const [x, z] = radialPoint(bowl, d, (i + u) / 32);
      return [x, y, z];
    };
    if (basel) {
      // Short wayfinding tabs rather than a bright ribbon over the crowd.
      trim.beam(at(.1, 13.95, mid - .5), at(.9, 13.95, mid - .5), .14, .32, paint);
      glow.beam(at(.39, 13.96, mid - .59), at(.61, 13.96, mid - .59), .055, .059, 0x8b8896);
    } else {
      // Warm lit viewing boxes below a gold edge, with alternating light
      // levels behind their mullions and a dark interruption at each exit.
      if (i % 8 !== 3) {
        for (const side of signs) {
          const u = side < 0 ? .05 : .635;
          glow.beam(at(u, 12.93, mid - .23), at(u + .31, 12.93, mid - .23), .064, 1.06,
            (i + side) % 3 ? 0x584338 : 0x322d31);
          glow.beam(at(u, 13.37, mid - .31), at(u + .31, 13.37, mid - .31), .055, .046, 0xd3a56a);
          for (let j = 0; j <= 3; j++) {
            trim.beam(at(u + j * .104, 12.29, mid - .34), at(u + j * .104, 13.61, mid - .34), .11, .11, dark);
          }
        }
      }
      glow.beam(at(.08, 14, mid - .53), at(.89, 14, mid - .53), .06, .15, 0x0e5146);
      glow.beam(at(.09, 14.13, mid - .55), at(.24, 14.13, mid - .55), .052, .05, 0xdab87b);
    }
    for (const { base, rise, start, rows } of bowl.tiers) {
      for (let row = 1; row < rows; row += compact ? 5 : 3) {
        if (start && row < 4 && (i % 8 === 3 || i % 8 === 4)) continue;
        const [x, y, z] = at(0, base + row * rise + .12, start + row * bowl.depth);
        glow.block(x, y, z, .095, .055, .086, basel ? 0x627187 : 0x8cafaa);
      }
    }
  }
  glow.install(root, false, basel ? 'Indigo concourse' : 'Warm loges');
  const crown = new VenueTrim();
  if (basel) {
    // Two-storey commentary boxes sit above the sideline stands.
    for (const sx of signs) for (const y of [26.66, 28.44]) {
      for (let j = -5; j <= 5; j++) {
        crown.block(sx * 48.08, y, j * 3.3, .09, 1.27, 3.09, (j + sx) % 3 ? 0x262635 : 0x453a37);
        crown.block(sx * 48, y + .47, j * 3.3, .05, .045, 1.55, j % 2 ? 0x716556 : 0x43404c);
      }
    }
  } else {
    // The suspended diamonds trace the black lighting bridge above the
    // playing floor. Their angled ends echo the sloped walls of the hall.
    for (const k of signs) for (const s of signs) {
      for (const [y, tint] of [[23.26, 0x259c81], [24.13, 0x5f5898]]) {
        crown.beam([0, y, k * 30.62], [s * 10, y, k * 30.62], .116, .105, tint);
        crown.beam([s * 10, y, k * 30.62], [s * 17.87, y, k * 22.75], .116, .105, tint);
        crown.beam([s * 17.87, y, k * 22.75], [s * 17.87, y, 0], .116, .105, tint);
      }
    }
  }
  crown.install(root, true, basel ? 'Press box windows' : 'Octagonal catwalk lights');
}

/** A draped roof whose low centre leaves a clear view between players.
 * Cross-cables follow the same height function as the acoustic panels. */
export function baselRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const high = (x: number, z: number) => 19.8 + 10.6 * ((x / 52) ** 2 + (z / 61) ** 2);
  const p = (x: number, z: number, offset = 0): Point => [x, high(x, z) + offset, z];
  const n = compact ? 10 : 16;
  for (let i = 0; i < n; i++) {
    const x0 = 104 * i / n - 52, x1 = x0 + 104 / n;
    for (let j = 0; j < n; j++) {
      const z0 = 122 * j / n - 61, z1 = z0 + 122 / n;
      roof.sheet(p(x0, z0), p(x0, z1), p(x1, z1), p(x1, z0), 0x646977, (i + j) % 2 ? 0x1b202d : 0x161a25);
      roof.beam(p(x0, z0, -.15), p(x1, z0, -.15), .21, .34, steel);
      roof.beam(p(x0, z0, -.12), p(x0, z1, -.12), .12, .25, zinc);
    }
  }
  // A closed vertical drum below the curved outer eaves. Chord endpoints
  // rise with the roof around the four rounded shoulders.
  ring(bowl, 'hard-open-arena', rim + 2.5, ([x, z], [u, v]) => {
    roof.sheet([x, 25.36, z], [u, 25.36, v], p(u, v, .39), p(x, z, .39), steel, dark);
    roof.beam(p(x, z, -.42), p(u, v, -.42), .78, .88, steel);
    roof.beam([x, 25.42, z], p(x, z), .24, .28, steel);
  });
  for (const s of signs) {
    // A short crosshead over the twin display rods.
    const z = 38.3 * s;
    roof.block(0, 23.43, z, 7.44, .39, .74, steel);
    for (const x of [-2.65, 2.65]) roof.beam([x, 23.4, z], p(x, z), .124, .124, zinc);
    const x = 48.36 * s;
    roof.block(x, 27.43, 0, .43, 3.92, 37.36, 0x454952);
    for (const y of [25.83, 27.51, 29.28]) roof.block(x, y, 0, 2.41, .24, 37.61, steel);
    // A rectangular lighting bridge hangs well below the roof at its
    // outer ends, with staggered banks and tie-downs on the two long runs.
    const [u, y, v] = baselBank(s, 1);
    for (const h of [18.13, 18.98]) {
      roof.block(u + s * .48, h, 0, .52, .23, 58.37, steel);
      roof.block(0, h, s * 29.1, 28.13, .25, .52, steel);
    }
    for (let j = -4; j <= 4; j++) {
      const t = j * v / 2;
      const a = u + s * .48;
      roof.beam([a, 18.92, t], p(a, t), .089, .089, zinc);
      if (j < 4) for (let r = 0; r < 4; r++) {
        roof.beam([a, r % 2 ? 18.13 : 18.98, t + r * 1.8],
          [a, r % 2 ? 18.98 : 18.13, t + (r + 1) * 1.8], .092, .095, zinc);
      }
      if (Math.abs(j) === 4) continue;
      roof.block(a, y, t, .89, .88, 4.61, dark);
      panel([u, y - .27, t - s * 2.14], [u, y + .27, t + s * 2.14], 4.3, 1.86);
      if (!compact) for (const edge of [-2.25, -1.1, 0, 1.1, 2.25]) {
        roof.block(a, y, t + edge, 1.05, .82, .08, steel);
      }
    }
    for (const x of [-9.5, -4.75, 0, 4.75, 9.5]) {
      roof.beam([x, 18.16, s * 29.1], p(x, s * 29.1), .074, .074, zinc);
      roof.block(x, 17.64, s * 29.1, 3.43, .82, .65, dark);
      panel([x + s * 1.56, 17.45, s * 28.74], [x - s * 1.56, 17.88, s * 28.74], 3.4, 1.5);
    }
  }
}

/** Black fly tower over a two-way space frame. Sloping, faceted infill
 * turns the four corners of the old oval into a smaller lighting octagon. */
export function parisRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  roof.block(0, 35.1, 0, 106, .48, 124, 0x151725);
  ring(bowl, 'hard-open-arena', rim + 2.3, ([x, z], [u, v]) => {
    const a: Point = [x, 25.39, z], b: Point = [u, 25.39, v];
    const c: Point = [u * .82, 35, v * .82], d: Point = [x * .82, 35, z * .82];
    roof.sheet(a, b, c, d, 0x283133, 0x1c2330);
    roof.beam(a, d, .43, .34, steel);
    roof.beam(c, d, 1.31, .86, steel);
  });
  const bays = compact ? 8 : 12;
  for (let i = 0; i <= bays; i++) {
    const x = 86 * (i / bays - .5), z = 102 * (i / bays - .5);
    roof.block(0, 34.74, z, 86, .36, .41, steel);
    roof.block(x, 34.62, 0, .41, .32, 102, steel);
    if (i === bays) break;
    const dx = 43 / bays, dz = 51 / bays;
    roof.block(x + dx, 31.44, 0, .28, .31, 102, zinc);
    roof.block(0, 31.44, z + dz, 86, .31, .28, zinc);
    for (let j = 0; j < bays; j++) {
      const v = 102 * (j / bays - .5);
      for (const s of signs) for (const k of signs) {
        roof.beam([x + dx, 31.44, v + dz], [x + dx + s * dx, 34.71, v + dz + k * dz], .154, .16, steel);
      }
    }
  }
  for (const s of signs) {
    const z = 38.3 * s;
    roof.block(0, 27.42, z, 9.32, .38, .52, steel);
    for (const x of [-2.65, 2.65]) roof.beam([x, 27.46, z], [x, 34.93, z], .14, .14, zinc);
    // Lower catwalk in three spans per quadrant. Bevels support the
    // diagonal banks and the underhung speaker arrays between them.
    for (const k of signs) {
      const a: Point = [0, 23.7, 30.95 * k], b: Point = [10.16 * s, 23.7, 30.95 * k];
      const c: Point = [18.17 * s, 23.7, 22.94 * k], d: Point = [18.17 * s, 23.7, 0];
      for (const [start, end, count] of [[a, b, 4], [b, c, 4], [c, d, 8]] as const) {
        const at = (t: number, y: number): Point =>
          [start[0] + (end[0] - start[0]) * t, y, start[2] + (end[2] - start[2]) * t];
        for (const y of [23.13, 24.25]) roof.beam(at(0, y), at(1, y), .61, .19, steel);
        for (let j = 0; j < count; j++) {
          roof.beam(at(j / count, j % 2 ? 23.13 : 24.25), at((j + 1) / count, j % 2 ? 24.25 : 23.13), .13, .13, zinc);
          if (j % 4 === 1) roof.beam(at(j / count, 24.25), at(j / count, 34.94), .084, .084, zinc);
        }
      }
      const [x, y, v] = parisBank(s, k);
      for (let j = 0; j < 4; j++) {
        const t = v - k * (j * 6.23);
        roof.block(x + .57 * s, y, t, 1.06, 1.26, 4.06, dark);
        for (let row = -1; row <= 1; row++) {
          const h = y + row * .352;
          panel([x, h - .117, t - s * 1.84], [x, h + .117, t + s * 1.84], 4, 1.22);
        }
      }
      for (let j = 0; j < 2; j++) {
        const u = s * (2.51 + j * 4.89);
        roof.block(u, 22.59, 30.98 * k, 3.71, 1.01, .95, dark);
        panel([u + k * 1.66, 22.26, k * 30.46], [u - k * 1.66, 22.9, k * 30.46]);
      }
      const boxes = compact ? 3 : 6;
      for (let j = 0; j < boxes; j++) {
        const h = j * 3 / boxes;
        roof.block((14.15 - .05 * h * h) * s, 23.1 - h, (26.97 - .05 * h * h) * k,
          1.13, 2.9 / boxes, .96, 0x10121c);
      }
    }
  }
}
