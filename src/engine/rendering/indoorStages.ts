import type { Group } from 'three';
import { floodRack, galleryBand } from './galleryDetails';
import { galleryFrames, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const sides = [-1, 1];
const shadow = 0x1d2230, charcoal = 0x151722, iron = 0x484d55, silver = 0xa3acb3;
const ivory = 0xddddd6, glass = 0x2f4163, navy = 0x122355, sapphire = 0x254fc1;
const black = 0x070b14, blue = 0x112052, truss = 0x344672;

export function steppeBank(sx: number, sz: number): Point {
  return [8.81 * sx, 18.47, 12.86 * sz];
}

export function archBank(sx: number, sz: number): Point {
  return [18.43 * sx, 25.92, 14.1 * sz];
}

// A plain rectangular exhibition hall, with a single press suite and
// a raised presentation platform on the opposite wall. Alternating
// pleats run up to the removable steel roof.
export function steppeGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const booth = new VenueTrim();
  trim.block(0, -.38, 0, 129, .41, 141, 0x595e61);
  band(trim, -.31, 2.44, .13, .19, navy);
  band(trim, 19.51, 5.66, .8, 12.06, iron);
  band(trim, 19.25, 11.72, 3.54, .35, silver);
  band(trim, 18.91, 12.41, .17, .94, navy);
  band(trim, 18.9, 12.89, .21, .13, silver);
  for (const s of sides) {
    trim.block(37.86 * s, 10.94, 0, .84, 22.56, 96.43, shadow);
    trim.block(0, 10.94, 47.76 * s, 75.33, 22.56, .86, charcoal);
    trim.block(0, 11.66, 43.18 * s, 74.98, .64, 8.81, iron);
    trim.block(34.49 * s, 11.69, 0, 6.3, .55, 79.04, iron);
    for (let j = -4; j <= 4; j++) {
      const t = j * 8.12;
      trim.block(t, 10.97, 47.23 * s, 1.41, 22.54, .58, silver);
      trim.block(t, 16.84, 46.96 * s, .42, 9.71, .57, ivory);
      if (Math.abs(j) > 2) trim.block(37.39 * s, 11.08, t, 1.22, 22.32, .72, silver);
    }
    if (!compact) for (let j = -39; j <= 39; j++) {
      trim.block(j * .92, 17.1, 47.22 * s, .38, 10.18, .39, j % 2 ? iron : shadow);
    }
    trim.block(0, 15.47, 43.63 * s, 9.42, 4.37, .64, charcoal);
    for (const k of sides) {
      trim.block(k * 4.23, 13.39, s * 43.76, .4, 3.22, .48, iron);
      trim.block(k * 4.22, 15.48, s * 45.73, .43, .56, 3.79, iron);
      booth.block(14.01 * s, 2.34, 10.7 * k, .03, .067, 2.71, sapphire);
    }
  }
  trim.block(35.43, 16.83, 0, 3.77, 9.97, 37.14, 0xbab6ad);
  trim.block(33.34, 16.64, 0, .89, 3.36, 34.03, glass);
  trim.block(32.88, 14.43, 0, 2.98, 1.12, 36.41, ivory);
  trim.block(32.37, 18.52, 0, 2.91, .47, 36.38, ivory);
  for (let j = -9; j <= 9; j++) {
    const z = j * 1.86;
    trim.block(32.79, 16.69, z, .24, 3.56, .14, iron);
    if (j % 3) booth.block(32.78, 18.08, z - .81, .06, .11, 1.16, 0xffe0b0);
    trim.block(-36.87, 16.73, z, .87, 9.47, .73, j % 3 ? 0x262732 : 0x3f4248);
  }
  trim.block(-34.86, 12.78, 0, 4.62, 1.84, 25.45, navy);
  trim.block(-35.78, 16.16, 0, .48, 5.5, 23.11, 0x8591a6);
  for (let j = -6; j <= 6; j++) {
    trim.block(-33.4, 13.74, 1.8 * j, .88, .56, 1.54, 0x17203f);
    booth.block(-35.49, 15.7, 1.8 * j, .08, 1.02 + 1.56 * Math.cos(j * .5) ** 2, .29, 0x4168a8);
  }
  booth.install(root, false, 'Steppe press lighting');
}

// Fold the central acoustic banner gently between its attachment rails.
// A ceiling falloff toward the perimeter keeps the white steel legible.
export function steppeRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  roof.block(0, 22.64, 0, 81.63, .87, 103.92, 0x777e84);
  for (let i = -8; i <= 8; i++) {
    const z = 5.68 * i;
    roof.block(0, 21.91, z, 75.8, .53, .43, silver);
    if (!compact) for (const x of [-25.1, -13.36, 13.36, 25.1])
      roof.beam([x, 19.7, z], [x, 21.89, z], .21, .21, 0x747b81);
  }
  const fabric = (t: number, s: number): Point =>
    [s * 7.43, 19.93 + .92 * t * t + .16 * Math.cos(t * 9.42), 28.4 * t];
  for (let j = -8; j < 8; j++) {
    const t = j / 8, u = (j + 1) / 8;
    roof.sheet(fabric(t, -1), fabric(t, 1), fabric(u, 1), fabric(u, -1), 0xeae6df, ivory);
    for (const s of sides) {
      roof.beam(fabric(t, s), fabric(u, s), .11, .13, iron);
      if (j % 2 === 0) roof.beam(fabric(t, s), [s * 8.81, 21.9, t * 28.4], .067, .068, iron);
    }
  }
  for (const s of sides) {
    for (const x of [8.91, 13.36, 25.1, 35.26]) {
      roof.block(s * x, 19.61, 0, .27, .36, 94.9, silver);
      roof.block(s * x, 21.99, 0, .24, .26, 94.9, iron);
      const n = compact ? 10 : 17;
      for (let j = -n; j < n; j++) {
        roof.beam([s * x, j % 2 ? 19.61 : 21.91, 47.4 * j / n],
          [s * x, j % 2 ? 21.91 : 19.61, 47.4 * (j + 1) / n], .152, .164, silver);
      }
    }
    for (const k of sides) {
      const [x, y, z] = steppeBank(s, k);
      for (let j = -6; j <= 6; j++) {
        const v = z + j * 1.97;
        roof.block(x + .24 * s, y, v, .65, .61, .95, iron);
        roof.block(x + .18 * s, 19.22, v, .21, .93, .22, silver);
        panel([x - s * .096, y - .24, v - .4 * s], [x - s * .096, y + .24, v + .4 * s], 3.1, 1.86);
      }
    }
  }
}

// Stacked warm suite windows wrap three faces of the arena. The dark
// curtain behind the far stand and the cool light across the seats
// separate the court from the much larger concert hall.
export function archGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const lamps = new VenueTrim();
  band(trim, -.31, 2.43, .12, .21, 0x193531);
  band(trim, 19.35, 12.29, .26, 1.01, black);
  band(lamps, 19.19, 12.68, .09, .08, 0x115483);
  for (const frame of galleryFrames('arch-indoor')) {
    const strip = galleryBand(trim, frame);
    const { at, span, end, side } = frame;
    const blackout = at(0, 0)[2] < 0 && !side;
    strip(15.83, 1.93, .34, 8.5, shadow);
    strip(19.51, 1.13, 2.99, .68, black);
    for (const h of [12.81, 16.22]) {
      strip(h, .49, 1.86, 1.5, black);
      strip(h + .63, -.59, .21, .26, blue);
      if (!blackout) strip(h + 1.75, .74, .13, 1.97, 0x694131);
      for (let j = 0; j < (side ? 12 : 8); j++) {
        const width = span / (side ? 12 : 8);
        const centre = (j + .5) * width - span / 2;
        const beam = (u: number, z: number, d: number, w: number, height: number, tint: number) =>
          lamps.beam(at(centre + u - w / 2, z, d), at(centre + u + w / 2, z, d), .091, height, tint);
        trim.beam(at(centre - width / 2, h + .43), at(centre - width / 2, h + 2.92), .84, .31, truss);
        if (blackout) {
          if (end && j % 3 === 0) beam(0, h + .18, -.55, .51, .14, sapphire);
          continue;
        }
        const tint = j % 3 === 1 ? 0xd2985b : 0xb57840;
        beam(0, h + 1.57, .54, width * .71, 1.42, tint);
        beam(.15, h + 1.21, .46, width * .57, .53, j % 3 ? 0x69412c : 0x4b3430);
        beam(0, h + 2.33, .53, width * .84, .12, 0xf5c680);
        beam(.3, h - .09, -.58, width * .66, .076, 0x2d7397);
        trim.beam(at(centre, h + .71, .41), at(centre, h + 2.46, .41), .19, .17, black);
        for (const u of [-.18, .18]) {
          const t = centre + width * u;
          trim.beam(at(t, h + .9, .34), at(t, h + 2.46, .34), .25, .12, shadow);
          if (!compact) trim.beam(at(t, h + 1.21, .27), at(t + .37, h + 1.21, .27), .11, .68, shadow);
        }
      }
    }
    strip(12.97, 18.14, .67, 26.3, black);
    for (let i = -5; i <= 5; i++) {
      const t = i * (span + 10) / 11;
      trim.beam(at(t, 2.1, 17.86), at(t, 26.13, 17.86), .41, .67, blackout ? shadow : blue);
    }
  }
  lamps.install(root, false, 'Arch suites');

  // Lights on the flown ring and the four turret speakers stay with
  // the removable equipment. No separate transparent passes or shadows.
  const rim = new VenueTrim();
  for (let j = 0; j < 36; j++) {
    const angle = j * Math.PI / 18;
    const x = Math.cos(angle), z = Math.sin(angle);
    rim.block(x * 7.65, 26.29, z * 7.65, .27, .13, .31, 0x3968fb);
    if (j % 3 === 0) rim.block(x * 4.14, 18.52, z * 4.14, .19, .21, .19, 0x3f9286);
  }
  rim.install(root, true, 'Flown light ring');
}

function mediaRig(roof: VenueTrim, compact: boolean) {
  roof.block(0, 22.16, 0, 11.24, 5.13, 11.24, black);
  for (const s of sides) for (const k of sides) {
    const x = 5.43 * s, z = 5.43 * k;
    roof.block(x, 22.02, z, .35, 5.75, .38, blue);
    roof.beam([x, 24.61, z], [x, 35.36, z], .17, .17, truss);
    roof.beam([x, 19.74, z], [2.81 * s, 18.37, 2.81 * k], .16, .16, iron);
  }
  const ring = (i: number, h: number, r: number): Point => [r * Math.cos(i * Math.PI / 18), h, r * Math.sin(i * Math.PI / 18)];
  for (let i = 0; i < 36; i++) {
    const rail = (r: number, h: number, w: number, depth: number, tint: number) =>
      roof.beam(ring(i, h, r), ring(i + 1, h, r), w, depth, tint);
    rail(4.1, 18.64, .31, 1.49, 0x164b55);
    rail(4.1, 17.93, .36, .12, 0x9b9560);
    rail(4.1, 19.39, .37, .12, truss);
    rail(7.65, 26.65, .48, .64, truss);
    rail(7.65, 27.73, .24, .19, iron);
    if (!compact) roof.beam(ring(i, 26.74, 7.65), ring(i + 1, 27.73, 7.65), .11, .14, truss);
    if (i % 6 === 0) roof.beam(ring(i, 27.5, 7.65), ring(i, 35.05, 7.65), .12, .12, iron);
  }
}

export function archRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  roof.block(0, 38.86, 0, 118, .73, 134, black);
  for (const s of sides) {
    roof.block(58.64 * s, 29.51, 0, .42, 18.68, 133.81, shadow);
    roof.block(0, 29.59, 66.76 * s, 117.71, 18.78, .32, black);
  }
  for (const frame of galleryFrames('arch-indoor')) {
    const strip = galleryBand(roof, frame);
    strip(31.86, 18.14, .71, 13.3, black);
    strip(32.41, 17.41, .69, .54, blue);
  }
  for (let i = -5; i <= 5; i++) {
    const z = 10.81 * i;
    for (const h of [35.07, 38.19]) roof.block(0, h, z, 116.8, .32, .32, truss);
    for (let j = -10; j < 10; j++) {
      roof.beam([j * 5.82, j % 2 ? 35.07 : 38.19, z], [(j + 1) * 5.82, j % 2 ? 38.19 : 35.07, z], .16, .16, truss);
    }
  }
  for (const s of sides) {
    roof.block(s * 5.43, 35.15, 0, .31, .48, 24.69, iron);
    for (const x of [18.73, 37.43]) {
      const lower = x < 30 ? 26.49 : 31.7;
      for (const h of [lower, lower + 1.39]) roof.block(x * s, h, 0, .31, .23, 87.18, truss);
      for (let j = -18; j <= 18; j++) {
        const z = j * 2.4;
        if (j < 18) roof.beam([x * s, lower, z], [x * s, lower + 1.39, z + 2.4], .13, .16, truss);
        if (j % 3 === 0) roof.block(x * s, (35.16 + lower) / 2, z, .097, 35.21 - lower, .11, iron);
        if (x > 30) {
          roof.block(x * s, lower - .57, z, .79, 1.06, .81, black);
          roof.block((x - .41) * s, lower - .52, z, .18, .52, .51, sapphire);
        }
      }
    }
    for (const k of sides) {
      const [x, y, z] = archBank(s, k);
      floodRack(roof, panel, (u, h, d) => [x + d * s, h, z + u * s], y, 24.57, 14, 1, shadow);
      // Vertical line array under the outer truss.
      roof.block(s * 37.43, 29, k * 32.4, .18, 5.26, .22, truss);
      for (let n = 0; n < 6; n++)
        roof.block(s * (37.43 - n * n * .02), 26.42 - n * .56, 32.4 * k, 1.41, .51, 1.26, shadow);
    }
  }
  mediaRig(roof, compact);
}
