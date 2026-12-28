import type { Group } from 'three';
import { radialPoint } from './bowlDetails';
import { bowls } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';
import type { LampPanel } from './venueLuminaires';

type Style = 'london-indoor' | 'petal-stadium';
type Band = (trim: VenueTrim, depth: number, y: number, w: number, h: number, color: number) => void;
const bowl = bowls['hard-open-arena']!;
const tau = Math.PI * 2;
const signs = [-1, 1];
const steel = 0x96a5ad;
const slate = 0x374458;
const black = 0x141d31;
const pearl = 0xc8d0ce;
const lamps = {
  'london-indoor': { x: 23.2, z: 34.4, y: 23.1 },
  'petal-stadium': { x: 33.5, z: 41.2, y: 28.15 },
};

/** The four key lights lie on the diagonal banks of each ellipse. */
export function bankCentre(style: Style, sx: number, sz: number): Point {
  const { x, z, y } = lamps[style];
  return [x * Math.SQRT1_2 * sx, y, z * Math.SQRT1_2 * sz];
}

function arc(t: number, x: number, z: number, h: number): Point {
  return [Math.cos(t) * x, h, Math.sin(t) * z];
}

function oval(batch: VenueTrim, rx: number, rz: number, y: number, w: number, h: number, paint: number) {
  for (let i = 0; i < 64; i++) {
    batch.beam(arc(tau * i / 64, rx, rz, y), arc(tau * (i + 1) / 64, rx, rz, y), w, h, paint);
  }
}

/** Coloured gallery details share a single draw. Cutaway removes the
 * ceiling halos while retaining the independently illuminated galleries. */
export function tourLighting(root: Group, trim: VenueTrim, style: Style, compact: boolean, band: Band) {
  const lights = new VenueTrim();
  const london = style === 'london-indoor';
  const mid = bowl.tiers[1].start;
  band(trim, mid - .33, 13.78, .30, .72, london ? 0x10182b : 0x172537);
  band(lights, mid - .51, 14.07, .05, .061, london ? 0x43befd : 0xe6bd82);
  band(lights, mid - .51, 13.56, .05, .082, london ? 0x1974bd : 0xb25637);
  band(trim, -.29, 2.4, .08, .16, london ? 0x173151 : 0x162537);
  for (let i = 0; i < 32; i++) {
    const at = (u: number, h: number): Point => {
      const [x, z] = radialPoint(bowl, mid - .53, (i + u) / 32);
      return [x, h, z];
    };
    // The bright strip is above the section numbers and below the seat pans.
    lights.beam(at(.06, 13.82), at(.94, 13.82), .04, .39, london ? 0x0a254d : 0x81351d);
    for (const s of signs) {
      const u = .5 + s * .38;
      lights.beam(at(u, 13.82), at(u + s * .05, 13.82), .089, .29, london ? 0x1898d2 : 0xf7b457);
    }
    for (const { start, rows, rise, base } of bowl.tiers) {
      for (let j = 1; j < rows; j += compact ? 4 : 2) {
        if (j < 4 && start && (i % 8 === 3 || i % 8 === 4)) continue;
        const [x, z] = radialPoint(bowl, start + j * bowl.depth, i / 32);
        lights.block(x, base + j * rise + .24, z, .1, .064, .086, london ? 0x4897cd : 0xe4c381);
      }
    }
  }
  lights.install(root, false, london ? 'Azure gallery lights' : 'Amber gallery lights');
  const edge = new VenueTrim();
  if (london) {
    oval(edge, 22.97, 34.17, 24, .15, .13, 0x75d7ff);
    oval(edge, 23.25, 34.45, 25.08, .15, .17, 0x1675ce);
    oval(edge, 39.13, 49.13, 29.37, .24, .16, 0x1787ea);
  } else {
    oval(edge, 33.24, 40.94, 29.23, .17, .1, 0xe4c17b);
  }
  edge.install(root, true, london ? 'Suspended blue halos' : 'Gallery perimeter light');
}

/** A single oval truss carries the light housings, optical strips and
 * the two display suspensions. The four court keys share its diagonals. */
function gallery(roof: VenueTrim, style: Style, compact: boolean, panel: LampPanel) {
  const { x, z, y } = lamps[style];
  const inside = style === 'london-indoor';
  const tint = inside ? 0x41567b : steel;
  oval(roof, x, z, y + .85, .81, .28, slate);
  oval(roof, x, z, y + 1.94, .31, .25, tint);
  for (let i = 0; i < 64; i++) {
    const t = tau * i / 64, next = t + tau / 64;
    roof.beam(arc(t, x, z, y + (i % 2 ? .85 : 1.94)), arc(next, x, z, y + (i % 2 ? 1.94 : .85)), .087, .12, tint);
    if (i % 4) continue;
    const centre = arc(t, x, z, y);
    const n = Math.atan2(x * Math.sin(t), z * Math.cos(t));
    const p = (u: number, h: number, d = 0): Point => [
      centre[0] + Math.sin(n) * u - Math.cos(n) * d, h, centre[2] - Math.cos(n) * u - Math.sin(n) * d,
    ];
    for (const s of signs) roof.beam(p(s * 2.21, y), p(s * 2.21, y + .92), .11, .11, slate);
    roof.beam(p(-2.81, y), p(2.81, y), .85, .93, black, true);
    if (!compact) for (let j = 0; j < 8; j++) {
      const u = (j - 3.5) * .67;
      roof.beam(p(u - .266, y, .43), p(u + .266, y, .43), .047, .64, pearl);
    }
    panel(p(2.68, y - .33, .47), p(-2.68, y + .33, .47));
    roof.beam(arc(t, x, z, y + 1.97), arc(t, x, z, inside ? 34.4 : 36.1), .098, .092, tint);
  }
  for (const s of signs) {
    roof.block(0, 27.57, s * 38.3, 8.67, .36, .61, slate);
    for (const k of signs) {
      roof.beam([2.65 * k, 27.42, s * 38.3], [2.65 * k, 34, s * 38.3], .136, .136, tint);
      roof.beam([2.65 * k, 27.42, s * 38.3], [2.65 * k, y + 1.93, s * (z - .17)], .2, .16, slate);
    }
  }
}

/** Ribbed elliptical acoustic vault, blackout skirt and concentric
 * suspended bridges. The luminous rings are independent of exposure. */
export function londonRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const position = (t: number, r: number, low = 0) => arc(t, 54 * r, 64 * r, 41.2 - 10.27 * r * r - low);
  const tiers = compact ? 4 : 6;
  for (let i = 0; i < 64; i++) {
    const a = tau * i / 64, b = tau * (i + 1) / 64;
    const lining = i % 2 ? 0x10192d : 0x151f32;
    roof.sheet(arc(a, 54, 64, 22.2), arc(b, 54, 64, 22.2),
      position(b, 1), position(a, 1), 0x142039, 0x17203c);
    for (let j = 0; j < tiers; j++) {
      const u = j / tiers, v = (j + 1) / tiers;
      roof.sheet(position(a, u), position(b, u), position(b, v), position(a, v), 0x334869, lining);
      if (i % 2) continue;
      roof.beam(position(a, u, .27), position(a, v, .27), .38, .54, 0x334566);
      if (v >= .4 && i % 4 === 0) {
        roof.beam(position(a, u, 1.95), position(a, v, 1.95), .21, .24, slate);
        roof.beam(position(a, u, .27), position(a, (u + v) / 2, 1.95), .132, .121, steel);
        roof.beam(position(a, v, .27), position(a, (u + v) / 2, 1.95), .132, .121, steel);
      }
    }
  }
  oval(roof, 39.15, 49.15, 29.64, .73, .48, black);
  oval(roof, 49.5, 58.5, 26.37, 2.17, .64, 0x0c172f);
  for (let i = 0; i < 16; i++) {
    const t = tau * i / 16;
    roof.beam(arc(t, 39.15, 49.15, 29.64), position(t, .75, .31), .15, .15, slate);
    roof.beam(position(t, .52, .43), arc(t, 23.2, 34.4, 34.31), .27, .27, slate);
  }
  gallery(roof, 'london-indoor', compact, panel);
}

/** Eight cantilevered, overlapping blades. Swept radial seams and an
 * asymmetric twist produce a pinwheel silhouette around an open oculus.
 * Both surfaces are opaque so there is no additional transmission pass. */
export function petalRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const segments = compact ? 6 : 9, ribs = compact ? 3 : 5;
  for (let leaf = 0; leaf < 8; leaf++) {
    const point = (u: number, v: number, inset = 0): Point => {
      const r = .35 + .65 * v + .028 * Math.sin(Math.PI * u) * (1 - v);
      const a = (leaf + u * 1.034) * tau / 8 + .39 * (1 - v * v);
      const y = 32.34 + 6.48 * (1 - v * v) + 1.37 * u + .73 * Math.sin(Math.PI * u);
      return arc(a, 54 * r, 64 * r, y - inset);
    };
    for (let j = 0; j < segments; j++) {
      const a = j / segments, b = (j + 1) / segments;
      for (let k = 0; k < ribs; k++) {
        const u = k / ribs, v = (k + 1) / ribs;
        roof.sheet(point(a, u), point(b, u), point(b, v), point(a, v),
          j % 2 ? 0xe3e5de : 0xe9ece8, j % 2 ? 0xabb5b3 : 0xbcc4c2);
        if (!j) {
          roof.sheet(point(a, u), point(a, v), point(a, v, 1.03), point(a, u, 1.03), steel, slate);
          roof.beam(point(a, u, .99), point(a, v, .99), .47, .32, pearl);
        }
        if (j % 3 === 0) roof.beam(point(a, u, .26), point(a, v, .26), .24, .48, steel);
      }
      roof.beam(point(a, 0, .41), point(b, 0, .41), .42, .81, pearl);
      roof.beam(point(a, 1, .4), point(b, 1, .4), .42, .82, pearl);
      if (!j || j === Math.floor(segments / 2)) {
        const t = (leaf + a * 1.034) * tau / 8;
        const base = arc(t, 50.6, 59.6, 25.36);
        roof.beam(base, point(a, 1), .67, .74, slate);
        roof.beam(base, point(a, .74, .24), .43, .44, steel);
      }
    }
  }
  oval(roof, 50.4, 59.5, 25.82, 2.72, .68, slate);
  oval(roof, 50.4, 59.5, 26.45, .42, .57, pearl);
  gallery(roof, 'petal-stadium', compact, panel);
}
