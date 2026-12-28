import { floodRack, galleryBand } from './galleryDetails';
import { galleryFrames, standsProfile, type Band } from './upperDeck';
import { clubCourts, palm } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import { lagoonShade } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';

const steel = 0x899399, white = 0xecf0ee, concrete = 0xb5b8b0, whiteMetal = 0xcfd5d6;
const shadow = 0x4a5960, green = 0x158247, lime = 0xabce46;
const deck = standsProfile['lagoon-arena'];
const back = deck.inset + deck.rows * deck.tread;
const rim = 58.5;
const { sections, sideSections, lip } = lagoonShade;
const colours = [0xb03a31, 0xc24727, 0xf5842b, 0xf2b435, 0x94af34, 0x277855];
const sides = [-1, 1];

function radial(i: number, y: number, r = rim): Point {
  const t = Math.PI * 2 * i / sections;
  return [r * Math.sin(t), y, r * Math.cos(t)];
}

// Start the upper ring just behind the raking seats. A constant inner
// radius would cut through the last rows at both baseline corners.
function rearRadius(i: number) {
  const [x, , z] = radial(i, 0, 1);
  return 1 / Math.max(
    Math.abs(x) / (deck.x + back), Math.abs(z) / (deck.z + back),
    (Math.abs(x) + Math.abs(z)) / (deck.x + deck.z - deck.cut + Math.SQRT2 * back),
  );
}

export function lagoonBank(sx: number, sz: number): Point {
  const [x, y, z] = radial(8, 29.63, rim - .48);
  return [sx * x, y, sz * z];
}

// The circular perimeter floats outside the clipped seating bowl.
// Deep radial brackets and two levels of screening wrap the concrete
// concourse. Leave the entries under the raised drum open on all sides.
export function lagoonGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.78, 0, 428, .59, 428, 0x89a1a1);
  trim.block(0, -.36, -4, 221, .25, 238, 0xc5b9a7);
  band(trim, -.28, 2.46, .19, .25, green);
  band(trim, -.29, 2.61, .2, .09, lime);
  for (const frame of galleryFrames('lagoon-arena')) {
    const strip = galleryBand(trim, frame);
    strip(12.75, 1.15, .27, 1.98, shadow);
    strip(13.74, .56, 2.19, .66, concrete);
    strip(14.28, -.38, .16, .56, whiteMetal);
    strip(14.61, -.42, .17, .11, steel);
    strip(16.46, back + .72, .27, 9.58, shadow);
    const bays = frame.side ? 8 : 5;
    for (let i = 0; i < bays; i++) {
      const t = frame.span * ((i + .5) / bays - .5);
      trim.beam(frame.at(t, 11.81, .19), frame.at(t, 13.88, .19), .48, .62, concrete);
      trim.beam(frame.at(t, 13.9, -.42), frame.at(t, 14.65, -.42), .105, .12, steel);
    }
  }

  const fins = compact ? 4 : 9;
  for (let i = 0; i < sections; i++) {
    const p = (y: number, r?: number) => radial(i, y, r);
    const q = (y: number, r?: number) => radial(i + 1, y, r);
    trim.beam(p(-.31), p(21.65), .58, .58, white);
    trim.beam(p(12, rearRadius(i) + .35), p(21.34), .92, .85, concrete);
    trim.beam(p(.12, 46), p(12, rim - .38), .67, .65, steel);
    for (const y of [5.94, 11.52, 20.84]) {
      const a = y > 20 ? rearRadius(i) + .44 : 42;
      const b = y > 20 ? rearRadius(i + 1) + .44 : 42;
      trim.sheet(p(y, a), q(y, b), q(y, 61.23), p(y, 61.23), concrete, shadow);
      trim.beam(p(y - .22, 61.2), q(y - .22, 61.2), .6, .58, whiteMetal, true);
      trim.beam(p(y + .61, 61.18), q(y + .61, 61.18), .24, .94, steel);
    }
    // Open-to-air tube screen. The colour drifts over the perimeter
    // independently of the radial bay divisions and the seat bands.
    for (let j = 0; j < fins; j++) {
      const u = i + (j + .5) / fins;
      const n = Math.round(2.5 + 2.08 * Math.cos(u * Math.PI / 8) + .37 * Math.sin(j * 6.96));
      const w = compact ? .91 : .33;
      trim.beam(radial(u, 6.46, 60.22), radial(u, 20.86, 60.22), w, w, colours[n]);
    }
    // Upper rim ties are fixed to the deck, below the detachable truss.
    trim.beam(p(21.78), q(21.78), .23, .28, white);
  }
  for (const s of sides) {
    trim.block(0, 24.37, s * 57.24, 9.45, 4.36, 3.27, shadow);
    trim.block(0, 26.56, s * 57.16, 9.92, .25, 3.92, whiteMetal);
    for (const k of sides) {
      trim.block(4.52 * k, 23.63, 56.24 * s, .31, 5.83, .34, white);
      // Raised glazed booths sit diagonally opposite one another.
      const i = 6 * s + 12 * (1 - k);
      const booth = (y: number, depth: number, w: number, h: number, color: number) =>
        trim.beam(radial(i - .47, y, depth), radial(i + .47, y, depth), w, h, color, true);
      booth(21.91, 56.1, 5.91, .51, white);
      booth(21.21, 56.23, 3.61, .98, steel);
      booth(23.44, 56.7, 3.67, 2.76, 0x345263);
      booth(24.89, 56.41, 4.88, .34, whiteMetal);
      for (const t of [-.43, 0, .43])
        trim.beam(radial(i + t, 22.17, 54.72), radial(i + t, 24.86, 54.72), .15, .23, white);
    }
    for (let j = -3; j <= 3; j++) {
      palm(trim, compact, 11.34 * j, 68 * s, -.24, 10.25 + 2.1 * Math.sin(j * 3.52));
      palm(trim, compact, 69 * s, 10.83 * j, -.24, 11.26 + 1.78 * Math.cos(j * 2.26));
    }
    clubCourts(trim, 0, s * 93, 7, 0x31814d, 0x116944);
    clubCourts(trim, s * 87, 0, 2, 0x29794a, 0x13724a);
  }
}

export function lagoonRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (let i = 0; i < sections; i++) {
    const p = (y: number, r?: number) => radial(i, y, r);
    const q = (y: number, r?: number) => radial(i + 1, y, r);
    roof.beam(p(21.5), p(26.77), .35, .37, white);
    roof.beam(p(26.62), q(26.62), .29, .29, white);
    roof.beam(p(22), q(26.48), .078, .073, steel);
    roof.beam(q(22), p(26.48), .078, .073, steel);
    // Only the end hospitality block is shaded. The rest of the white
    // truss and the four narrow light towers stand against the sky.
    if (i < sideSections || i >= sections - sideSections) {
      for (const sign of [1, -1]) {
        const y = 26.47 + sign * .22;
        roof.sheet(p(y, 61.66), q(y, 61.66), q(y + .75, lip), p(y + .75, lip), white, whiteMetal);
      }
      roof.beam(p(27.21, lip), q(27.21, lip), .36, .64, white);
      roof.beam(p(26.5, 61.6), q(26.5, 61.6), .37, .58, white);
      if (i !== 0) roof.beam(p(21.92), p(27.04, lip), .27, .39, whiteMetal);
      roof.beam(p(26.85), p(27.47, lip), .24, .24, white);
      if (!compact) roof.beam(p(26.11), p(27, lip), .16, .17, steel);
    }
  }
  for (const sx of sides) for (const sz of sides) {
    const [x, y, z] = lagoonBank(sx, sz);
    const at = (u: number, h: number, d = 0): Point =>
      [x - sz * .5 * u + sx * .8660254 * d, h, z + sx * .8660254 * u + sz * .5 * d];
    for (const s of sides) {
      roof.beam(at(.76 * s, 21.67, .49), at(.76 * s, 33.51, .49), .23, .24, white, true);
      roof.beam(at(.76 * s, 27.98, .49), at(6.36 * s, 29.32, .49), .21, .18, white);
      for (let j = 0; j < 6; j++)
        roof.beam(at(.76 * s, 22.07 + j * 1.89, .49), at(-.76 * s, 23.96 + j * 1.89, .49), .086, .087, whiteMetal);
    }
    for (const h of [27.97, 30.82, 33.41]) roof.beam(at(-.83, h, .48), at(.83, h, .48), .19, .23, white);
    floodRack(roof, panel, at, y, 14.76, 14, 2, whiteMetal);
  }
}
