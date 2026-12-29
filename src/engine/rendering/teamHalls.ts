import type { Group } from 'three';
import { cornerSteps, galleryBand } from './galleryDetails';
import { sideLamps } from './indoorCourts';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1];
const cool = 0xa3b5ca, steel = 0x707f8d, iron = 0x394253, black = 0x0f141a;
const navy = 0x152539, blue = 0x173f75, gold = 0xcda54b, warm = 0xe4c992;
const tan = 0xb19472, umber = 0x443931, pine = 0x153928;
type TeamHall = 'glasgow-indoor' | 'birmingham-indoor';

// Glasgow has a low temporary blue and yellow bowl beneath the ductwork
// of the athletics hall. The older Alabama arena has a much taller rake,
// deep concourses, exposed concrete fins and an overhead clock.
export function teamGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band, style: TeamHall) {
  const glasgow = style === 'glasgow-indoor', glow = new VenueTrim();
  const { base, inset, rows, rise, tread } = standsProfile[style];
  const top = base + (rows - 1) * rise, back = inset + rows * tread;
  const eave = glasgow ? 25.6 : 32.28;
  const accent = glasgow ? navy : umber, beam = glasgow ? iron : tan, edge = glasgow ? steel : gold;
  trim.block(0, -.44, 0, 105, .49, 127, black);
  band(trim, -.25, 2.39, .13, .23, pine);
  band(trim, 17.46, 12.03, .38, 1.31, glasgow ? navy : black);
  band(trim, 17.37, 12.76, .28, .21, edge);
  for (const frame of galleryFrames(style)) {
    const { at, span, side, end } = frame;
    const run = galleryBand(trim, frame), light = galleryBand(glow, frame);
    cornerSteps(trim, frame, style);
    run(eave / 2 - .09, back + 1.68, .68, eave + .46, accent);
    run(base - .92, .63, 2.42, 1.55, accent);
    run(base - .26, -.58, .21, .18, beam);
    run(11.7, .71, 2.67, .88, iron);
    run((base + 11.63) / 2, 1.86, .33, base - 11.32, black);
    const count = side ? 10 : 6, width = span / count;
    for (let i = 0; i < count; i++) {
      const u = i * width - span / 2;
      trim.beam(at(u, 11.58, .62), at(u, base - .24, .62), .36, .35, beam);
      trim.beam(at(u, 12.41, .17), at(u + width, 12.41, .17), .17, .68, glasgow ? blue : pine);
      if (glasgow) continue;
      trim.beam(at(u, 13.49, 1.04), at(u + width, 13.49, 1.04), .22, 2.06, 0x292b32);
      trim.beam(at(u, 13.31, .52), at(u + width, 13.31, .52), .15, .16, edge);
      const bright = i % 3 ? 0xe3b876 : 0xa9b0bc;
      glow.beam(at(u + .19, 14.24, .95), at(u + width - .19, 14.24, .95), .12, .14, bright);
    }
    run(top + 1.57, back + .86, 1.89, .72, accent);
    run(eave - .46, back + .88, 1.91, .65, beam);
    light(top + 1.56, back - .13, .084, .14, glasgow ? 0x537aae : 0x99785d);
    const n = side ? 14 : 9, w = galleryEdge(span, back + .85), spacing = 2 * w / n;
    for (let j = 0; j < n; j++) {
      const t = -w + j * spacing;
      trim.beam(at(t, 1, back + 2.08), at(t, eave, back + 2.08), .39, .46, beam);
      if (glasgow) {
        // Curtains screen the rest of the hall and part of each
        // entrance. Alternate narrow fabric facets to catch side light.
        const folds = compact ? 4 : 8;
        const p = (u: number, y: number) => at(t + u * spacing / folds, y, back + (u % 2 ? .92 : .57));
        for (let f = 0; f < folds; f++) {
          trim.sheet(p(f, top + 1.86), p(f + 1, top + 1.86), p(f + 1, eave), p(f, eave),
            f % 2 ? black : 0x172338, f % 2 ? 0x111a2b : 0x19243c);
        }
        if (end || j % 4) continue;
        const a = t + .36, b = t + spacing - .36;
        trim.beam(at(a, eave - .37, back + .06), at(b, eave - .37, back + .06), .14, .18, cool, true);
        trim.sheet(at(a, top + 2.46), at(b, top + 2.46), at(b, eave - .39), at(a, eave - .39), blue, 0x255092);
        trim.beam(at(a, top + 2.57), at(b, top + 2.57), .16, .22, gold);
      } else {
        const c = j % 3 ? tan : 0x987f63;
        trim.beam(at(t, top + 1.64, back + .54), at(t, eave, back + .54), 1.79, .69, c);
        trim.beam(at(t + .4, top + 2.66, back + 1.19), at(t + spacing - .42, top + 2.66, back + 1.19), .45, 1.74, black);
        if (j % 2) glow.beam(at(t + .46, top + 3.64, back + .76), at(t + spacing - .47, top + 3.64, back + .76), .21, .19, warm);
        if (j % 3 === 0) {
          const q = t + spacing * .47;
          for (const s of [-1, 0, 1]) {
            const u = q + .61 * s;
            trim.beam(at(u, eave - .52, back + .11), at(u, top + 2.48, back + .05), .07, .61, s ? 0x9f3030 : 0xe5d5bf);
          }
        }
      }
    }
  }
  if (glasgow) for (const k of signs) {
    const z = 50.07 * k;
    trim.block(0, 22.71, z, 10.23, 4.62, .61, black);
    trim.block(0, 25.08, z, 10.6, .24, 1.24, iron);
    for (const s of signs) {
      trim.block(s * 4.28, 22.54, z + k * .65, .27, 5.22, .59, steel);
      trim.block(s * 12.09, 22.55, z + k * 1.63, 3.17, 4.13, .18, blue);
      trim.block(s * 12.09, 20.55, z + k * 1.51, 3.18, .22, .12, gold);
    }
  }
  glow.install(root, false, glasgow ? 'Glasgow aisle lights' : 'Birmingham box lighting');
}

export function glasgowBank(sx: number, sz: number): Point {
  return [sx * 14.73, 19.76, sz * 11.6];
}

// Large round supply ducts run across the rectangular lighting grid.
function duct(roof: VenueTrim, z: number, compact: boolean) {
  const end = 43.34, count = compact ? 8 : 12;
  const point = (t: number, u: number, r: number): Point =>
    [u, 23.74 + r * Math.sin(t), z + r * Math.cos(t)];
  for (let j = 0; j < count; j++) {
    const a = Math.PI * 2 * j / count, b = Math.PI * 2 * (j + 1) / count;
    roof.sheet(point(a, -end, .76), point(a, end, .76), point(b, end, .76), point(b, -end, .76), steel, iron);
    for (let i = -4; i <= 4; i++) {
      const u = 9.97 * i;
      roof.beam(point(a, u, .78), point(b, u, .78), .13, .14, cool);
    }
  }
}

export function glasgowRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  roof.block(0, 29.66, 0, 91, .39, 110, 0x1b2838);
  for (const k of signs) {
    roof.block(k * 45, 27.46, 0, .67, 4.47, 110, navy);
    roof.block(0, 27.46, k * 54.6, 91, 4.47, .67, navy);
    roof.block(k * 15.05, 20.48, 0, .61, .82, 47.23, steel);
    roof.block(0, 20.68, k * 23.52, 30.81, .54, .57, steel);
    for (const z of [10.41, 31.54]) duct(roof, k * z, compact);
    for (const x of [6.84, 15.05, 27.24, 40.3]) {
      for (const h of [24.9, 29.21]) roof.block(x * k, h, 0, .42, .39, 109.74, iron);
      for (let i = -9; i < 9; i++) {
        const z = i * 6.04;
        roof.beam([x * k, i % 2 ? 24.93 : 29.18, z], [x * k, i % 2 ? 29.18 : 24.93, z + 6.04], .27, .25, steel);
        if (x === 15.05 && Math.abs(i) < 4) roof.block(x * k, 22.58, z, .17, 4.48, .16, cool);
      }
    }
  }
  for (let j = -9; j <= 9; j++) {
    roof.block(0, 26.1, j * 6.04, 90.53, .71, .35, steel);
    if (j % 3 === 0) roof.block(0, 29.37, j * 6.04 + 2.4, 88.7, .16, 1.32, 0x536d81);
  }
  sideLamps(roof, panel, glasgowBank, 22.84, 18, 1, iron);
}

export function birminghamBank(sx: number, sz: number): Point {
  return [sx * 19.73, 25.94, sz * 14.61];
}

export function birminghamRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // Paired parallel brown girders take the load of the four-sided
  // video board. It leaves with its support cables in the cutaway.
  for (let j = -9; j < 9; j++) {
    const x = j * 5.89, h = 38.68 - .058 * j * j;
    const y = 38.68 - .058 * (j + 1) ** 2;
    roof.sheet([x, h, -63], [x, h, 63], [x + 5.89, y, 63], [x + 5.89, y, -63], iron, j % 2 ? umber : 0x453f3b);
    for (const k of signs) {
      const z = k * 62.87;
      roof.sheet([x, h, z], [x + 5.89, y, z], [x + 5.89, 32.1, z], [x, 32.1, z], iron, umber);
    }
    roof.block(x, h - .43, 0, .31, .63, 126, steel);
    for (let i = -6; i <= 6; i++) {
      const z = 9.76 * i;
      for (const k of signs) {
        roof.beam([x, h - 5.63, z + k * .72], [x + 5.89, y - 5.63, z + k * .72], .35, .68, steel);
        roof.beam([x, h - 5.68, z + k * .72], [x + 2.94, h - .12, z], .26, .24, iron);
        if (!compact) roof.beam([x + 2.94, h - .12, z], [x + 5.89, y - 5.68, z + k * .72], .19, .24, iron);
      }
    }
  }
  roof.block(0, 21.76, 0, 9.36, 4.68, 9.36, black);
  for (const side of signs) {
    roof.block(0, 21.76 + 2.39 * side, 0, 9.74, .31, 9.74, side > 0 ? umber : gold);
    roof.block(0, 21.76 + 2.64 * side, 0, 8.98, .23, 8.98, iron);
    roof.block(52.81 * side, 33.13, 0, .44, 2.16, 126, umber);
    for (const k of signs) {
      roof.block(4.5 * side, 21.76, 4.5 * k, .37, 4.58, .37, steel);
      roof.beam([3.73 * side, 24.28, 3.73 * k], [5.89 * side, 33.04, 9.76 * k], .23, .26, iron);
    }
    for (const h of [26.57, 27.97]) roof.block(side * 20.03, h, 0, .34, .38, 59, steel);
    for (let j = -9; j < 9; j++) {
      const z = j * 3.25;
      roof.beam([20.03 * side, j % 2 ? 26.54 : 27.96, z], [20.03 * side, j % 2 ? 27.96 : 26.54, z + 3.25], .15, .17, iron);
      if (j % 3 === 0) roof.block(side * 20.03, 30, z, .23, 4.36, .26, steel);
    }
  }
  sideLamps(roof, panel, birminghamBank, 28.74, 24, 1, black);
}
