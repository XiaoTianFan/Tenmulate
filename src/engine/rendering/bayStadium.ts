import { floodRack, galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import { bayVault } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1], chalk = 0xdbdcd9, aluminium = 0xb2b9be, steel = 0x7f8c99;
const concrete = 0x969da3, black = 0x2d3540, glass = 0x344b60;
const deck = standsProfile['bay-stadium'];
const back = deck.inset + deck.rows * deck.tread, rig = back - 2.08;
const { halfDepth: span, edge: inner, eave, rise, truss } = bayVault;
const carriage = eave - 4.65, outer = 98.4;

export function bayBank(sx: number, sz: number): Point {
  return [sx * (deck.x + rig), 24.69, sz * 14.8];
}

export function bayGallery(trim: VenueTrim, compact: boolean, band: Band, blue: boolean) {
  const accent = blue ? 0x154f96 : 0xb12331;
  band(trim, -.31, 2.49, .16, .29, accent);
  trim.block(0, -.62, 0, 460, .53, 440, 0x8a928a);
  trim.block(0, -.28, 0, 227, .21, 151, 0xbcb7aa);
  for (const frame of galleryFrames('bay-stadium')) {
    const strip = galleryBand(trim, frame), { at, span: width } = frame;
    strip(12.8, .58, .43, 2.05, black);
    strip(13.9, .72, 2.29, .46, concrete);
    strip(14.42, -.28, .24, .7, accent);
    strip(14.88, -.32, .18, .095, aluminium);
    // Narrow pier spacing and inset openings along the outer concourse.
    strip(10.58, back + .53, .62, 22.02, 0x384754);
    for (const h of [2.41, 8.64, 14.71, 20.36]) strip(h, back + 1.16, 1.2, 1.95, chalk);
    strip(21.54, back + 1.36, 2.72, .62, concrete);
    strip(22.33, back + .3, .42, 1.27, aluminium);
    const w = galleryEdge(width, back + 1.74);
    const n = Math.ceil(2 * w / 4.63);
    for (let j = 0; j < n; j++) {
      const u = (2 * j / n - 1) * w;
      trim.beam(at(u, -.21, back + 1.41), at(u, 21.8, back + 1.41), 1.09, .91, chalk);
      trim.beam(at(u, 21.71, back + .39), at(u, 24.29, back + .39), .28, .34, steel);
      trim.beam(at(u, 22.86, back + .39), at(u, 25.24, rig), .26, .29, steel);
      const t = u * width / (2 * w);
      trim.beam(at(t, 11.79, .16), at(t, 13.86, .16), .48, .56, concrete);
      if (!compact) {
        trim.beam(at(t, 14.46, -.32), at(t, 14.88, -.32), .092, .095, steel);
        for (const h of [5.56, 11.63, 17.72])
          trim.beam(at(u, h, back + 1.21), at(u + 2 * w / n, h, back + 1.21), .33, .35, aluminium);
      }
    }
  }
  for (const s of sides) {
    // A twin-column press balcony behind each baseline, on the outside
    // of the seating rim. Put the readout immediately below the catwalk.
    trim.block(0, 25.36, s * 56.74, 10.74, 4.72, 1.17, black);
    trim.block(0, 27.77, s * 56.71, 11.04, .28, 2.23, aluminium);
    for (const k of sides) trim.block(k * 4.97, 23.67, s * 56.94, .48, 7.89, 1.56, steel);
    treeRow(trim, compact, -61, 79 * s, 8.1, 0, 15, 2.35);
    clubCourts(trim, 0, 105 * s, 8, 0x3574b0, 0x235d78);
    // Four-footed inverted space frames under the two roof runways.
    trim.block(0, 27.85, s * span, outer * 2 + 4, 1.39, 4.75, aluminium);
    trim.block(0, 27.14, s * span, outer * 2 + 4, .58, 5.28, steel);
    for (let j = -6; j <= 6; j++) {
      const x = 15.48 * j, z = s * span;
      trim.block(x, .35, z, 3.11, 1.22, 5.29, 0xb9b5ae);
      trim.block(x, 1.27, z, 2.18, .77, 2.77, steel);
      for (const k of sides) for (const d of sides)
        trim.beam([x + k * .58, 1.49, z + d * .72], [x + k * 7.67, 27.15, z + 2.12 * d], .72, .78, chalk);
    }
    // Distant towers bracket the approach to the main gate.
    for (let j = -4; j <= 4; j++) {
      const x = s * (138 + 22 * Math.cos(j * 4.9 + s)), z = j * 26.4;
      const height = 39 + 26 * Math.sin(j * 1.59 + s);
      trim.block(x, height / 2 - .5, z, 22, height, 19.36, j % 2 ? 0xaca9a2 : 0xa3b1b8);
      trim.block(x, height + .53, z, 11.2, 2.35, 12, steel);
      const gap = compact ? 6.4 : 3.2;
      for (let y = 3.96; y < height - 1; y += gap) {
        trim.block(x - s * 11.04, y, z, .27, gap * .53, 17.72, glass);
        if (!compact) trim.block(x, y, z + s * 9.7, 20.6, 1.76, .24, glass);
      }
    }
  }
}

// The two parked barrel vaults slide across the court on parallel
// runways. The inverse parabolas share their end carriages at z = ±68.
function vault(s: number, t: number, u: number, dh = 0): Point {
  return [s * (inner + (outer - inner) * u), eave + rise * (1 - t * t) + dh, span * t];
}

function leaf(roof: VenueTrim, compact: boolean, s: number) {
  const ribs = compact ? 4 : 6, steps = compact ? 10 : 16;
  const point = (t: number, u: number, dh = 0) => vault(s, t, u, dh);
  for (let j = 0; j <= ribs; j++) {
    const u = j / ribs;
    for (const sign of sides) {
      for (const r of [-.019, .019]) {
        roof.beam(point(sign, u + r, -4.6), point(sign, u, -.4), .57, .5, steel);
        roof.block(s * (inner + (outer - inner) * (u + r)), carriage + .39, sign * span, 1.57, .83, 2.34, black);
      }
      if (j === 0) roof.beam(point(sign, 0, -.29), point(sign, 1, -.29), .47, .49, aluminium);
    }
    for (let i = 0; i < steps; i++) {
      const a = 2 * i / steps - 1, b = a + 2 / steps;
      roof.beam(point(a, u, -.21), point(b, u, -.21), .37, .41, chalk);
      roof.beam(point(a, u, -truss), point(b, u, -truss), .28, .35, aluminium);
      roof.beam(point(a, u, i % 2 ? -.29 : -3.55), point(b, u, i % 2 ? -3.55 : -.29), .21, .21, aluminium);
      if (j < ribs) {
        const v = (j + 1) / ribs;
        roof.sheet(point(a, u), point(b, u), point(b, v), point(a, v), i % 2 ? 0xbebdb9 : 0xb9b9b5, 0xb3b6b8);
        roof.beam(point(a, u, -truss), point(a, v, -truss), .19, .24, steel);
        if (!compact) roof.beam(point(a, u, -truss), point(a, v), .19, .21, steel);
      }
    }
  }
  // Raised ridge ventilator, glazed sides and tapered ends over both leaves.
  const at = (u: number, z: number, h: number): Point => [s * (inner + u), eave + rise - .02 + h, z];
  const top = (u: number, z: number): Point => at(4.1 + u * 44.1, z * 3.55, 4.4);
  const toe = (u: number, z: number): Point => at(u * 53.3, z * 5.15, -.16);
  roof.sheet(top(0, 1), top(0, -1), top(1, -1), top(1, 1), chalk, aluminium);
  for (const side of sides) {
    roof.sheet(toe(0, side), top(0, side), top(1, side), toe(1, side), glass, glass);
    for (let i = 0; i <= 8; i++) roof.beam(toe(i / 8, side), top(i / 8, side), .15, .18, aluminium);
    const edge = side > 0 ? 1 : 0;
    roof.sheet(toe(edge, -1), toe(edge, 1), top(edge, 1), top(edge, -1), aluminium, chalk);
  }
}

export function bayRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of sides) leaf(roof, compact, s);
  for (const { at, span: width, side, end } of galleryFrames('bay-stadium')) {
    const w = galleryEdge(width, rig);
    for (const k of sides) {
      const gap = end ? k * 5.72 : 0;
      roof.beam(at(gap, 25.37, rig), at(k * w, 25.37, rig), 3.14, .45, steel, true);
      roof.beam(at(gap, 25.48, rig - 1.51), at(k * w, 25.48, rig - 1.51), .24, .46, chalk);
    }
    if (side) {
      for (const k of sides) floodRack(roof, panel, (u, y, d) => at(k * 14.8 - u, y, rig + d), 24.69, 26.04, 20);
    } else if (!end) {
      floodRack(roof, panel, (u, y, d) => at(-u, y, rig + d), 24.69, 17.44, 12);
    }
  }
}
