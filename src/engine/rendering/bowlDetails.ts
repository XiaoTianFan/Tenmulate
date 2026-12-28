import type { VenueId } from '../../domain/environment';
import type { Bowl } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';

type Plan = readonly [number, number];
const steel = 0xa6b1b5;
const graphite = 0x3c4549;
const ash = 0xe1daca;
const bronze = 0x886a49;
const green = 0x264638;
const signs = [-1, 1];

function cornerPoint(b: Bowl, depth: number, corner: number, t: number): Plan {
  const r = b.corner + b.growth * depth;
  const a = (corner + t) * Math.PI / 2;
  const cx = (corner === 0 || corner === 3 ? 1 : -1) * (b.x + depth - r);
  const cz = (corner < 2 ? -1 : 1) * (b.z + depth - r);
  return [cx + r * Math.cos(a), cz - r * Math.sin(a)];
}

// Use the same rounded or chamfered plan as the authored seating. Split
// only the two exposed runs above the grass court's access pockets.
export function ring(b: Bowl, venue: VenueId, depth: number, draw: (a: Plan, c: Plan) => void) {
  const grass = venue === 'grass-center-court';
  const count = venue === 'clay-sunset-arena' ? 1 : grass ? 8 : 16;
  for (let i = 0; i < 4; i++) {
    let a = cornerPoint(b, depth, i, 0);
    for (let j = 1; j <= count; j++) {
      const p = cornerPoint(b, depth, i, j / count);
      draw(a, p);
      a = p;
    }
    const c = cornerPoint(b, depth, (i + 1) % 4, 0);
    if (grass && depth < .2) {
      if (i % 2 === 0) {
        // The two baseline pavilions rise above the first terrace.
        draw(a, [Math.sign(a[0]) * 6.39, a[1]]);
        draw([Math.sign(c[0]) * 6.39, c[1]], c);
      } else {
        const z = Math.sign(a[1]) * b.access.z;
        const half = Math.sign(z) * 1.42;
        draw(a, [a[0], z + half]);
        draw([a[0], z - half], [c[0], -z + half]);
        draw([c[0], -z - half], c);
      }
    } else draw(a, c);
  }
}

function at(p: Plan, y: number): Point { return [p[0], y, p[1]]; }
function mix(a: Plan, b: Plan, t: number): Plan {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function frontRail(trim: VenueTrim, a: Plan, b: Plan, base: number, colour: number) {
  const h = base + .61;
  trim.beam(at(a, h), at(b, h), .058, .051, colour);
  trim.beam(at(a, base + .23), at(b, base + .23), .033, .032, graphite);
  const posts = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 1.83);
  for (let i = 0; i < posts; i++) {
    const p = mix(a, b, i / posts);
    trim.beam(at(p, base), at(p, h), .045, .045, colour);
  }
}

function access(trim: VenueTrim, b: Bowl, venue: VenueId) {
  const { z, width, height, depth } = b.access;
  const colour = venue === 'clay-sunset-arena' ? ash : venue === 'grass-center-court' ? 0x416351 : 0x74899d;
  for (const side of signs) for (const end of signs) {
    const x = side * (b.x - b.thickness * .5 - .045);
    const back = side * (b.x + depth - .025);
    // Jambs sit outside each clear access lane. The lintel and soffit
    // reveal establish the depth of the formerly flat black rectangle.
    for (const edge of signs) {
      const jamb = end * z + edge * (width / 2 + .058);
      const wall = end * z + edge * (width / 2 - .054);
      trim.block(x + side * .135, height / 2, jamb, .42, height, .116, colour);
      trim.block(side * (b.x + .10), height / 2, end * z + edge * (width / 2 - .015), .47, height, .03, graphite);
      trim.block(x - side * .08, .17, jamb, .046, .34, .14, graphite);
      trim.block(side * (b.x + depth * .5), .89, wall, depth - .24, .065, .062, steel);
      for (const t of [.22, depth - .22]) {
        trim.block(side * (b.x + t), .865, wall + edge * .052, .048, .055, .14, steel);
      }
      trim.block(back, .98, end * z + edge * .18, .042, .46, .046, steel);
    }
    trim.block(x + side * .13, height + .054, end * z, .42, .108, width + .23, colour);
    trim.block(x - side * .086, height + .077, end * z, .045, .046, width + .28, steel);
    trim.block(x + side * .63, height - .015, end * z, .16, .028, width * .58, ash);
  }
}

function pavilion(trim: VenueTrim) {
  for (const k of signs) {
    const z = k * 21.94;
    trim.block(0, 3.08, z, 12.85, .17, .34, 0x355747);
    trim.block(0, 3.18, z, 12.85, .075, .36, 0xa78653);
    frontRail(trim, [-6.3, z], [6.3, z], 3.18, 0xb3966d);
    trim.block(0, 2.56, z, 11.58, .64, .12, 0x142e26);
    for (let i = 0; i < 4; i++) trim.block(0, 2.34 + i * .146, z - k * .08, 11.57, .057, .08, 0x496955);
    for (let i = -5; i <= 5; i++) {
      trim.block(i * 1.15, 2.55, z - k * .108, .06, .69, .052, 0x50705a);
    }
    for (const side of signs) {
      trim.block(side * 6.05, 1.55, z, .17, 3.1, .21, 0x36593f);
      trim.block(side * 6.05, 2.84, z - k * .13, .23, .09, .085, bronze);
    }
  }
  // The south gallery replaces the omitted final tier of seating.
  // Keep the parapet and opening under the existing concertina roof.
  trim.block(0, 17.55, 55.14, 31.10, .27, 4.61, green);
  trim.block(0, 20.23, 55.14, 31.42, .24, 4.86, 0x435642);
  trim.block(0, 20.09, 52.71, 31.42, .064, .12, bronze);
  trim.block(0, 18.16, 53.8, 30.22, .11, .24, 0x405542);
  for (let i = -6; i <= 6; i++) {
    trim.block(i * 2.5, 18.9, 53.84, .10, 2.56, .15, 0x495b4e);
    if (i % 3 === 0) trim.block(i * 2.5, 18.9, 52.99, .18, 2.56, .18, 0x7f8773);
  }
  for (const k of signs) trim.block(k * 15.15, 18.9, 55.14, .30, 2.54, 4.12, green);
}

const gardenColumns = 36.11;

/** The last six rows stop at the south corners, leaving the upper
 * landing over empty space. Return the press gallery into these bays.
 * The same chords define the mullion centres and the glazed infill. */
export function gardenWings(b: Bowl, draw: (a: Plan, c: Plan) => void) {
  for (const corner of [2, 3]) {
    let a = cornerPoint(b, 31.96, corner, 0);
    for (let j = 1; j <= 16; j++) {
      const c = cornerPoint(b, 31.96, corner, j / 16);
      draw(a, c);
      a = c;
    }
  }
}

function gardenDecks(trim: VenueTrim, b: Bowl) {
  // Pressed metal caps wrap the three stepped parapets. Keep the bright
  // ochre edge confined to the upper balcony above the press gallery.
  for (const [d, y] of [[8.92, 5.96], [29.76, 17.71], [34.95, 21.24]]) {
    ring(b, 'grass-center-court', d, (a, c) => {
      trim.beam(at(a, y), at(c, y), .14, .083, y > 20 ? 0x978565 : 0x496955);
    });
  }
  // Inset the uprights inside the rear enclosure. The terrace ends at
  // 20.4 m and the sloping canopy lining meets the back wall at 23.8 m.
  ring(b, 'grass-center-court', gardenColumns, (a, c) => {
    trim.beam(at(a, 23.49), at(c, 23.49), .42, .29, 0x254637);
    const count = Math.ceil(Math.hypot(a[0] - c[0], a[1] - c[1]) / 6.45);
    for (let i = 0; i < count; i++) {
      const p = mix(a, c, i / count);
      trim.beam(at(p, 20.39), at(p, 23.82), .25, .25, 0x547260);
    }
  });
  for (const k of signs) trim.block(k * 15.49, 18.91, 53.95, .72, 2.56, .30, green);
  gardenWings(b, (a, c) => {
    // The floor begins at the existing landing. A projecting header
    // meets the rear parapet and casts a dark reveal over the windows.
    const dx = c[0] - a[0], dz = c[1] - a[1];
    const length = Math.hypot(dx, dz);
    const lip = (t: number, d: number, y: number): Point =>
      [a[0] + dx * t - dz / length * d, y, a[1] + dz * t + dx / length * d];
    trim.beam(lip(-.03, 0, 17.53), lip(1.03, 0, 17.53), 3.18, .33, 0x304938);
    trim.beam(lip(-.06, 1.05, 20.23), lip(1.06, 1.05, 20.23), 4.6, .24, 0x435642, true);
    trim.beam(lip(0, -1.25, 20.09), lip(1, -1.25, 20.09), .12, .064, bronze);
    trim.beam(at(a, 17.66), at(a, 20.19), .21, .20, 0x697361);
  });
}

// The sloping fixed canopy crosses the last pair of carriage wheels by
// 49 cm. Raise the entire moving assembly and its rail as a single unit.
export const gardenCarriageRise = .58;

/** Each of the ten parked trusses has two chords on either side of a
 * carriage. Join the open ends into a boxed frame with a bearing below.
 * All truss hardware is part of the same cutaway batch as the lights. */
function gardenRoof(roof: VenueTrim, b: Bowl, compact: boolean) {
  const enamel = 0xafbeb5;
  const low = 22.6 + gardenCarriageRise, high = 27 + gardenCarriageRise;
  for (const side of signs) roof.block(side * 38.5, low - .28, 0, .27, .38, 68, 0x607569);
  for (const side of signs) for (const end of signs) {
    const x = 38.5 * side;
    for (let i = 0; i < 5; i++) {
      const z = end * (34.7 + 1.55 * i);
      if (compact) roof.block(x, low + .045, z, .92, .27, .98, 0x71837b);
      for (const dz of [-.27, .27]) {
        roof.beam([x, low, z + dz], [x, high, z + dz], .205, .215, enamel);
      }
      roof.block(x, high - .01, z, .26, .22, .76, enamel);
    }
    // Return the outside frame laterally to the runway and brace the
    // exposed end of each bank. The aperture starts at |z| = 34 m.
    for (const i of [0, 2]) {
      const dz = end * (34.7 + 1.55 * i);
      roof.beam([x, i ? high : low, dz], [x, i ? low : high, dz + end * 3.1], .13, .15, enamel);
    }
    roof.beam([x, high, end * 34.7], [side * 32.08, low + .5, end * 34.7], .17, .15, enamel);
    roof.beam([x, low - .39, end * 33.85], [x, low - .39, end * 41.75], 1.02, .60, 0x45594e, true);
    // Suspend each end of the runway from the rear columns. The original
    // eight vertical stubs stopped at y=18, in midair above the audience.
    for (const t of [1 / 8, 3 / 8]) {
      const [px, pz] = cornerPoint(b, gardenColumns, 0, t);
      const z = -end * pz;
      roof.beam([side * px, 21.54, z], [x, 21.54, z], .30, .33, 0x3d5648);
      roof.beam([side * px, 23.42, z], [x, 21.55, z], .19, .18, 0x607569);
      roof.block(x, 21.44, z, .89, .25, .61, 0x52685d);
    }
  }
}

function clayGallery(trim: VenueTrim, b: Bowl, paddedWalk: boolean) {
  // Project the pale slab edges beyond the curtain wall. The last occupied
  // row ends at 22.4 m, so the cantilever starts above seated head height.
  for (const k of signs) {
    trim.block(0, 24.03, k * 57.13, 52.9, .23, 2.30, ash);
    trim.block(0, 26.26, k * 57.02, 53.4, .28, 2.56, 0xd2cec2);
    trim.block(0, 26.07, k * 55.93, 53.25, .13, .42, 0x4e5859);
    trim.block(0, 24.83, k * 56.4, 52.67, .072, .10, steel);
    for (let j = -11; j <= 11; j++) {
      const x = j * 2.38;
      trim.block(x, 25.11, k * 57.98, .085, 2.08, .11, graphite);
      if (!(j % 3) || Math.abs(j) === 11) trim.block(x, 25.11, k * 56.4, .215, 2.08, .32, 0xc4c0b0);
      if (j % 2 === 0) trim.block(x, 25.89, k * 57.13, 1.7, .064, .23, 0xf6e3b1);
    }
  }
  const start = b.tiers[0].rows * b.depth;
  // Support both existing glass balustrades and their stainless cap rails.
  for (const [d, h] of [[start - .25, 11.48], [b.tiers[1].start - .10, 14.16]]) {
    // Solid gallery edging replaces the lower posts on clad balconies.
    if (paddedWalk && h < 13) continue;
    ring(b, 'clay-sunset-arena', d, (a, c) => {
      const n = Math.ceil(Math.hypot(a[0] - c[0], a[1] - c[1]) / 2.92);
      for (let i = 0; i < n; i++) {
        const p = mix(a, c, i / n);
        trim.beam(at(p, h - .04), at(p, h + 1.1), .046, .052, 0x828885);
      }
    });
  }
  ring(b, 'clay-sunset-arena', start + (paddedWalk ? .25 : -.15), (a, c) => {
    trim.beam(at(a, 13.66), at(c, 13.66), .20, .11, 0x5b625d);
    trim.beam(at(a, 14.09), at(c, 14.09), .30, .065, 0xebe7d9);
    const n = Math.ceil(Math.hypot(a[0] - c[0], a[1] - c[1]) / 5.1);
    for (let i = 0; i < n; i++) {
      const p = mix(a, c, i / n);
      trim.beam(at(p, 11.45), at(p, 13.65), .14, .14, 0x9c9f96);
    }
  });
}

function terraceEntries(trim: VenueTrim, b: Bowl, venue: VenueId) {
  const grass = venue === 'grass-center-court';
  const colour = grass ? 0x526d58 : 0xd9d7cb;
  b.tiers.forEach((tier, i) => {
    if (grass && i !== 1) return;
    const start = grass ? 3 : i === 0 ? 8 : 2;
    const count = !grass && !i ? 5 : 4;
    const depth = tier.start + start * b.depth;
    const floor = tier.base + (start - 1) * tier.rise;
    const top = tier.base + (start + count) * tier.rise - .08;
    for (const k of signs) for (const side of [true, false]) {
      for (const centre of side ? [-16, 0, 16] : [-6, 6]) {
        const d = k * ((side ? b.x : b.z) + depth);
        const pos = (offset: number, h: number, z: number): Point => side
          ? [d + offset * k, h, centre + z] : [centre + z, h, d + offset * k];
        const far = count * b.depth;
        const edge = top - tier.rise * 1.2;
        // Projecting side returns gather around the mouth of the aisle.
        for (const s of signs) {
          const z = 1.37 * s;
          trim.beam(pos(0, floor, z), pos(0, edge, z), .16, .16, colour, true);
          trim.beam(pos(0, edge, z), pos(far, top + .27, z), .165, .115, colour, true);
          trim.beam(pos(.08, floor + .11, z * .91), pos(far - .15, floor + .11, z * .91), .038, .038, steel);
        }
        trim.beam(pos(far - .15, top, -1.45), pos(far - .15, top, 1.45), .32, .22, colour, true);
        trim.beam(pos(far - .32, top - .08, -1.23), pos(far - .32, top - .08, 1.23), .04, .12, green);
      }
    }
  });
}

// The hard arena distributes its 32 aisles by equal perimeter distance.
// The other bowls keep straight aisles aligned with the court axes.
export function radialPoint(b: Bowl, depth: number, t: number): Plan {
  const arc = (b.corner + depth) * Math.PI / 2;
  const end = 2 * (b.x - b.corner), side = 2 * (b.z - b.corner);
  let d = t * (4 * arc + 2 * end + 2 * side);
  for (let i = 0; i < 4; i++) {
    if (d <= arc) return cornerPoint(b, depth, i, d / arc);
    d -= arc;
    const run = i % 2 ? side : end;
    if (d <= run) return mix(cornerPoint(b, depth, i, 1), cornerPoint(b, depth, (i + 1) % 4, 0), d / run);
    d -= run;
  }
  return cornerPoint(b, depth, 0, 0);
}

function mezzanine(trim: VenueTrim, b: Bowl) {
  const start = b.tiers[1].start;
  // The first four rows of the upper tier are cut away at the four
  // access galleries. Follow the actual tangents around the opening.
  for (const section of [3, 11, 19, 27]) {
    const opening = (d: number, t: number, h: number) => {
      const a = radialPoint(b, start + d, section / 32);
      const c = radialPoint(b, start + d, (section + 1) / 32);
      return at(mix(a, c, t), h);
    };
    for (const t of [.06, .94]) {
      trim.beam(opening(.3, t, 14.89), opening(3.5, t, 14.89), .14, 2.27, 0x35464d, true);
      trim.beam(opening(.26, t, 13.76), opening(.26, t, 16.07), .17, .17, steel);
    }
    trim.beam(opening(.23, .06, 16.01), opening(.23, .94, 16.01), .44, .20, 0x7c8990, true);
    trim.beam(opening(.35, .06, 14.11), opening(.35, .94, 14.11), .32, .56, 0x2d434e, true);
    trim.beam(opening(.34, .06, 14.44), opening(.34, .94, 14.44), .41, .09, steel);
    for (let j = 1; j < 5; j++) {
      const t = .06 + j * .176;
      trim.beam(opening(.38, t, 14.38), opening(.38, t, 15.98), .074, .074, graphite);
      trim.beam(opening(1.45, t, 15.87), opening(1.45, t + .11, 15.87), .21, .046, ash);
    }
  }
  ring(b, 'hard-open-arena', start - .02, (a, c) => {
    trim.beam(at(a, 13.79), at(c, 13.79), .33, .145, 0x778792);
    trim.beam(at(a, 13.67), at(c, 13.67), .26, .068, 0x377a9c);
  });
}

function aisleRails(trim: VenueTrim, b: Bowl, venue: VenueId) {
  const grass = venue === 'grass-center-court';
  const colour = grass ? 0x617a65 : 0xb9c1c6;
  b.tiers.forEach(({ base, rows, start, rise }, tier) => {
    const flight = (from: number, to: number, point: (depth: number) => Plan) => {
      if (from >= to) return;
      for (let row = from; row < to; row += 4) {
        const end = Math.min(row + 4, to);
        const a = point(start + row * b.depth);
        const c = point(start + end * b.depth);
        const h = base + row * rise;
        trim.beam(at(a, h), at(a, h + .83), .055, .055, colour);
        trim.beam(at(a, h + .83), at(c, base + end * rise + .83), .048, .05, colour);
      }
      const p = point(start + (to - .16) * b.depth);
      const h = base + (to - .16) * rise;
      trim.beam(at(p, h - .34 * rise), at(p, h + .83), .055, .055, colour);
    };
    if (venue === 'hard-open-arena') {
      for (let i = 0; i < 32; i++) flight(0, rows, d => radialPoint(b, d, i / 32));
      return;
    }
    for (const k of signs) for (const side of [true, false]) {
      if (tier === 2 && !side && k > 0) continue;
      const along = side ? b.z : b.x;
      const spacing = side ? 8 : 6;
      for (let n = -4; n <= 4; n++) {
        const c = n * spacing;
        if (grass && (Math.abs(n) > (side ? 2 : 1) || (!side && !n && k > 0))) continue;
        const position = (d: number): Plan => side ? [k * (b.x + d), c] : [c, k * (b.z + d)];
        const entry = side ? c === 0 || Math.abs(c) === 16 : Math.abs(c) === 6;
        let first = 0;
        while (first < rows && Math.abs(c) + .8 >= along - b.corner + (start + first * b.depth) * (1 - b.growth)) first++;
        if (grass && !tier && (side ? Math.abs(c) === 16 : true)) {
          first = side ? 6 : k > 0 ? 9 : 5;
        } else if (entry && (!grass || tier === 1)) {
          const gap = grass ? 3 : tier ? 2 : 8;
          flight(first, gap, position);
          first = gap + (tier ? 4 : 5);
        }
        flight(first, rows, position);
      }
    }
    for (let i = 0; i < 4; i++) {
      if (tier === 2 && i >= 2) continue;
      if (grass) {
        for (const t of [1 / 3, 2 / 3]) flight(0, rows, d => cornerPoint(b, d, i, t));
      } else {
        flight(0, rows, d => mix(cornerPoint(b, d, i, 0), cornerPoint(b, d, i, 1), .5));
      }
    }
  });
}

export function detailBowl(trim: VenueTrim, b: Bowl, venue: VenueId, performance: boolean, roof: VenueTrim, paddedWalk = false) {
  const hard = venue === 'hard-open-arena', grass = venue === 'grass-center-court';
  const lower = b.tiers[0];
  const colour = grass ? 0x5b735b : hard ? 0x66879d : ash;
  ring(b, venue, -b.thickness * .5 - .018, (a, c) => {
    trim.beam(at(a, (b.wall + lower.base) / 2), at(c, (b.wall + lower.base) / 2),
      .17, lower.base - b.wall, grass ? green : hard ? 0x1e4059 : 0x918c80);
    trim.beam(at(a, lower.base + .016), at(c, lower.base + .016), .25, .084, colour);
    frontRail(trim, a, c, lower.base + .04, grass ? 0x7f8978 : steel);
  });
  access(trim, b, venue);
  if (hard) {
    if (b.tiers.length > 1) mezzanine(trim, b);
    // Close the daylight gap between the rear tread (11.39 m) and the
    // continuous concourse (11.80 m), including the rounded corners.
    ring(b, venue, lower.rows * b.depth, (a, c) => {
      trim.beam(at(a, 11.61), at(c, 11.61), .18, .51, 0x406778);
      trim.beam(at(a, 11.84), at(c, 11.84), .28, .094, steel);
    });
  } else {
    terraceEntries(trim, b, venue);
    if (grass && b.tiers.length > 1) {
      pavilion(trim);
      gardenDecks(trim, b);
      gardenRoof(roof, b, performance);
    } else if (b.tiers.length > 1) clayGallery(trim, b, paddedWalk);
  }
  // The compact GLBs omit the round-tube rail meshes. Four-sided
  // continuous sections recover their silhouette at a fraction of the cost.
  if (performance) aisleRails(trim, b, venue);
}
