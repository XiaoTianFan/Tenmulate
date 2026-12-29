import { floodRack } from './galleryDetails';
import type { SeatPlacement } from './seatedSpectators';
import type { Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';

export type RingStyle = 'madrid-ring' | 'valencia-ring';

const limestone = 0xdad0b8, ochre = 0xb67852, copper = 0x7b4434, iron = 0x413d39;
const cream = 0xefe6cf, brick = 0x864236, sand = 0xc3b197, plaster = 0xd7cbb7;
const wine = 0x8f222a, shade = 0x47352d, gold = 0xdca852, leaf = 0x16473a;
const signs = [-1, 1];
const ring = {
  'madrid-ring': { bays: 52, radius: 48.3, depth: .78, rows: 7, seats: 8, rise: .47,
    boxes: [14.58, 21.18], outside: 58.85, eave: 27.99, edge: 45.81, beam: 26.81 },
  'valencia-ring': { bays: 48, radius: 47.27, depth: .76, rows: 4, seats: 9, rise: .43,
    boxes: [14.02, 18.39], outside: 54, eave: 23.71, edge: 45.62, beam: 22.49 },
};

// Line up the axes of the arcades with the aisles. At each of the
// eight corners a short landing joins the circular gallery to the
// temporary rectangular seating without covering the rear walkway.
function point(a: number, y: number, r: number): Point {
  return [Math.sin(a) * r, y, Math.cos(a) * r];
}

function landing(trim: VenueTrim, radius: number, bays: number) {
  const bowl = bowls['clay-sunset-arena']!, tier = bowl.tiers[0];
  const run = tier.rows * bowl.depth, y = tier.base + (tier.rows - 1) * tier.rise;
  const x = bowl.x + run, z = bowl.z + run, cut = bowl.corner + bowl.growth * run;
  const edge = (a: number): Point => {
    const dx = Math.abs(Math.sin(a)), dz = Math.abs(Math.cos(a));
    return point(a, y, 1 / Math.max(dx / x, dz / z, (dx + dz) / (x + z - cut)));
  };
  const angles = Array.from({ length: bays }, (_, i) => Math.PI * 2 * i / bays);
  for (const i of signs) for (const j of signs) {
    for (const a of [Math.atan2(i * x, j * (z - cut)), Math.atan2(i * (x - cut), j * z)]) {
      angles.push(a < 0 ? a + Math.PI * 2 : a);
    }
  }
  angles.push(Math.PI * 2);
  angles.sort((a, b) => a - b);
  for (let i = 1; i < angles.length; i++) {
    const a = angles[i - 1], b = angles[i];
    trim.sheet(edge(a), edge(b), point(b, y, radius), point(a, y, radius), sand, ochre);
  }
}

export function ringTerraces(trim: VenueTrim, style: RingStyle, seats: SeatPlacement[]) {
  const { bays, radius, depth, rows, rise, seats: count, boxes, outside } = ring[style];
  const step = 2 * Math.PI / bays, treads = style === 'madrid-ring' ? limestone : 0x9d886d;
  landing(trim, radius, bays);
  for (let i = 0; i < bays; i++) {
    const a = i * step, b = (i + 1) * step;
    const join = (r: number, h: number, w: number, d: number, color: number) =>
      trim.beam(point(a, h, r), point(b, h, r), w, d, color);
    join(outside, 6.4, .5, 13.2, i % 2 === 0 ? ochre : 0xb2754e);
    join(radius + .15, 6.95, .4, 14.1, brick);
    join(radius - .26, 12.48, .31, 2.08, copper);
    join(radius - .39, 13.34, .24, .57, plaster);
    if (i % 4 === 1) {
      const t = a + step * .5;
      trim.beam(point(t - .024, 12.58, radius - .56), point(t + .024, 12.58, radius - .56), .34, 2.24, shade);
    }
    for (const base of boxes) {
      for (let j = 0; j < rows; j++) {
        const r = radius + depth * j, h = base + rise * j;
        const p = point(a, h, r), q = point(b, h, r);
        trim.sheet(p, point(a, h, r + depth), point(b, h, r + depth), q, treads, limestone);
        trim.sheet(p, q, point(b, h - rise, r), point(a, h - rise, r), sand, ochre);
        // The seat centres follow the chord of the tread, rather
        // than the tangent, including in the back row of each box.
        const pan = (r + .4) * Math.cos(step / 2);
        join(r + .42, h + .17, .17, .41, shade);
        for (let k = 0; k < count; k++) {
          const theta = a + step * (.095 + .81 * (k + .5) / count);
          const [x, , z] = point(theta, h, pan / Math.cos(theta - a - step / 2));
          seats.push([x, h, z, Math.atan2(-x, -z)]);
        }
        if (j && i % 2 === 0) {
          const q = r - .19;
          trim.beam(point(a - .009, h - rise * .74, q), point(a + .009, h - rise * .74, q),
            .41, rise * .5, limestone);
        }
      }
      const rear = radius + rows * depth;
      join(radius - .14, base - .41, .85, .62, copper);
      join(rear + .26, base + rows * rise - .73, .57, 1.68, copper);
      trim.sheet(point(a, base - .5, radius), point(b, base - .5, radius),
        point(b, base + rows * rise - 1, rear), point(a, base + rows * rise - 1, rear), shade, ochre);
    }
  }
}

// Upper gallery, including the two different generations of columns.
// The deep masonry spandrels in Madrid frame a second, smaller arch.
// Valencia has light cast-iron posts and open timber balcony rails.
export function plazaGallery(trim: VenueTrim, compact: boolean, band: Band, style: RingStyle) {
  const madrid = style === 'madrid-ring';
  const { bays, radius, boxes, outside, eave } = ring[style];
  const step = Math.PI * 2 / bays;
  band(trim, -.22, 2.16, .12, .19, leaf);
  band(trim, 19.15, 11.91, .36, 1.21, madrid ? 0x722131 : wine);
  band(trim, 18.96, 12.38, .13, .11, gold);
  for (let i = 0; i < bays; i++) {
    const a = i * step, b = a + step;
    const join = (r: number, y: number, w: number, h: number, c: number) =>
      trim.beam(point(a, y, r), point(b, y, r), w, h, c);
    join(outside, (12.91 + eave) / 2, .63, eave - 12.84, i % 2 ? ochre : 0xb57850);
    join(outside - .44, (13.46 + eave) / 2, .33, eave - 13.42, shade);
    for (let level = 0; level < boxes.length; level++) {
      const y = boxes[level], ceiling = level ? eave : boxes[1] - .52;
      const r = radius - (level ? .52 : .62), opening = ceiling - y;
      const pillar = madrid ? .32 : .21;
      trim.beam(point(a, y - .4, r), point(a, ceiling, r), pillar, pillar, madrid ? plaster : iron);
      trim.beam(point(a, y - .54, outside - .79), point(a, ceiling, outside - .79), .41, .53, ochre);
      join(r, y - .37, 1.42, .81, madrid ? wine : 0x725341);
      join(r - .76, y - .25, .13, .25, madrid ? gold : sand);
      join(r - .26, y + .73, .11, .13, madrid ? wine : iron);
      join(r - .26, y + .22, .085, .078, iron);
      join(r, ceiling - .17, 1.43, .41, madrid ? limestone : copper);
      trim.beam(point(a, ceiling - .19, r), point(a, ceiling - .06, outside - .13), .36, .5, madrid ? plaster : copper);
      for (let p = 1; p < (compact ? 4 : 7); p++) {
        const t = a + p * step / (compact ? 4 : 7);
        trim.beam(point(t, y, r - .26), point(t, y + .73, r - .26), .055, .057, iron);
      }
      if (madrid) {
        const profile = level ? 2.17 : .84;
        const arch = (t: number, top = false) => point(a + t * step, top ? ceiling - .13
          : y + opening - .49 - profile * (1 - Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2))), r - .32);
        const parts = compact ? 6 : 10;
        for (let j = 0; j < parts; j++) {
          const left = j / parts, right = (j + 1) / parts;
          trim.sheet(arch(left), arch(right), arch(right, true), arch(left, true), cream, limestone);
        }
        trim.beam(point(a, y + .23, r), point(a, y + .84, r), .52, .51, limestone);
      } else {
        for (const dir of signs) {
          trim.beam(point(a, ceiling - 1.24, r), point(a + dir * .026, ceiling - .34, r), .11, .12, iron);
        }
        join(r - .11, ceiling - .52, .91, .17, iron);
        if (!compact) join(r + 2.38, ceiling - .14, .56, .31, ochre);
      }
    }
  }
  // The permanent boxes stand behind the temporary readouts.
  for (const k of signs) {
    const z = madrid ? 46.21 : 45.24, y = madrid ? 17.42 : 16.18;
    trim.block(0, y, z * k, 8.86, 4.17, .54, 0x272526);
    trim.block(0, y - 2.08, z * k, 9.18, .23, .97, madrid ? wine : copper);
    for (const s of signs) trim.block(s * 3.68, y, k * (z + .62), .19, 5.84, .91, iron);
    if (madrid) {
      // Paired stair pavilions and a stepped box on the long axis.
      trim.block(k * 60, 15.5, 0, 8.43, 31.4, 14.87, copper);
      trim.block(k * 60, 31.14, 0, 9, .56, 15.54, sand);
      for (let j = -2; j <= 2; j++) trim.block(k * 55.75, 29.14, j * 2.49, .77, 2.85, 1.38, shade);
    } else {
      // A close street wall rises just beyond the rim in Valencia.
      for (let j = -2; j <= 2; j++) {
        const x = 17.16 * j, h = 29 + (j * k + 4) % 3 * 3.2;
        trim.block(x, h / 2, k * 81, 16.68, h, 11, j % 2 ? plaster : sand);
        trim.block(x, h + .4, k * 81, 17, .91, 12, cream);
        for (let floor = 0; floor < 3; floor++) {
          for (let v = -2; v <= 2; v++) trim.block(x + v * 2.95, h - 2 - 3 * floor, 75.46 * k, 1.62, 1.86, .28, shade);
        }
        trim.block(x + 3.64, h + 1.46, k * 81, 6.5, 3.68, 7.25, copper);
      }
    }
  }
}

export function plazaBank(sx: number, sz: number, style: RingStyle): Point {
  const { edge, beam } = ring[style], r = (edge - .53) * Math.SQRT1_2;
  return [sx * r, beam, sz * r];
}

export function plazaRoof(style: RingStyle) {
  return (roof: VenueTrim, compact: boolean, panel: LampPanel) => {
    const { bays, eave, edge, outside, beam } = ring[style], madrid = style === 'madrid-ring';
    const step = Math.PI * 2 / bays, span = outside - edge;
    for (let i = 0; i < bays; i++) {
      const a = step * i, b = a + step;
      const p = (t: number, phase: number, offset = 0) => point(t, eave + phase * 1.74 + offset, edge + phase * span);
      roof.sheet(p(a, 0), p(a, 1), p(b, 1), p(b, 0), i % 2 ? 0xab5936 : 0xb66142, madrid ? cream : 0x674434);
      roof.beam(p(a, 0), p(a, 1), .26, .41, copper);
      roof.beam(p(a, 0), p(b, 0), .31, .39, madrid ? plaster : copper);
      roof.beam(p(a, 1), p(b, 1), .61, .59, sand);
      roof.beam(point(a, eave, outside), p(a, 1), .59, .57, ochre);
      roof.sheet(point(a, eave - .09, outside), point(b, eave - .09, outside), p(b, 1), p(a, 1), brick, sand);
      if (!compact) {
        for (const mid of [.28, .59, .84]) roof.beam(p(a, mid, -.11), p(b, mid, -.11), .21, .21, copper);
      }
      if (madrid && i % 13 === 0) {
        roof.beam(p(a, .88), p(a, .88, 3.19), .82, .81, brick);
        roof.beam(p(a, .88, 3.15), p(a, .88, 3.62), 1.07, 1.14, cream);
      }
    }
    for (const sx of signs) for (const sz of signs) {
      const [x, , z] = plazaBank(sx, sz, style);
      const at = (u: number, h: number, d = 0): Point =>
        [x + (sx * d - sz * u) * Math.SQRT1_2, h, z + (sz * d + sx * u) * Math.SQRT1_2];
      floodRack(roof, panel, at, beam, 9.62, 12, 2, iron);
      for (const u of [-3.48, 0, 3.48]) roof.beam(at(u, beam, .43), at(u, eave, .88), .18, .21, iron);
    }
  };
}
