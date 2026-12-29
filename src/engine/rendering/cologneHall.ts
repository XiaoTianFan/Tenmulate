import type { Group } from 'three';
import { hallWall, perimeter, rearWalk } from './indoorCourts';
import type { Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1];
const blackout = 0x090d1a, steel = 0x596073, charcoal = 0x242b38;
const ember = 0xc02f21, blue = 0x1a3d86;

// Split the long drops at their actual pleats. A shallow return ends
// each run of cloth, so the edge reads even from the opposite corner.
export function cologneGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const glow = new VenueTrim();
  rearWalk(trim, band, false, blackout);
  perimeter(trim, -.4, 25.6, blackout);
  band(trim, 17.41, 12.54, .38, .46, charcoal);
  band(glow, 17.16, 12.49, .12, .092, 0x3058b1);
  for (const k of signs) for (const end of [false, true]) {
    const { at, half } = hallWall(k, end);
    const bays = end ? 12 : 16, pitch = 2 * half / bays;
    trim.beam(at(-half, 13.06, -1.34), at(half, 13.06, -1.34), 1.93, 3.24, charcoal);
    trim.beam(at(-half, 23.58, -2.02), at(half, 23.58, -2.02), .54, .43, steel);
    for (let j = 0; j < bays; j++) {
      const a = -half + j * pitch, b = a + pitch;
      const red = j % 4 === 0 || j % 4 === 3;
      const folds = compact ? 6 : 12;
      const top = 23.42, bottom = 14.19;
      const pleat = (i: number, y: number) => at(a + i * pitch / folds, y, i % 2 ? -2.12 : -1.78);
      for (let i = 0; i < folds; i++) {
        const light = red ? ember : blue, shadow = red ? 0x731e20 : 0x162954;
        const colour = i % 2 ? shadow : light;
        trim.sheet(pleat(i, bottom), pleat(i + 1, bottom), pleat(i + 1, top), pleat(i, top), colour, colour);
      }
      trim.beam(at(a, 11.42, -2.27), at(a, top, -2.27), .29, .23, blackout);
      // A continuous narrow box level, broken by black access portals.
      if (j % 4 === 1) {
        trim.beam(at(a + 1.16, 12.92, -2.38), at(b - 1.16, 12.92, -2.38), .36, 2.8, blackout, true);
        glow.beam(at(a + 2.61, 14.19, -2.6), at(b - 2.61, 14.19, -2.6), .11, .19, 0x68bfab);
      } else {
        trim.beam(at(a + .23, 13.59, -2.36), at(b - .23, 13.59, -2.36), .16, 1.52, 0x28354e, true);
        glow.beam(at(a + .38, 14.21, -2.46), at(b - .38, 14.21, -2.46), .06, .102, 0xc7daf2);
        for (const s of signs) {
          const u = (a + b) / 2 + s * .86;
          trim.beam(at(u, 12.7, -2.44), at(u, 14.39, -2.44), .13, .1, steel);
        }
      }
      // The dark angular crests break the colour field without
      // baking a texture, emblem or lettering into the stage.
      const t = (a + b) / 2;
      trim.sheet(at(a, 16.43, -2.28), at(t, 14.62, -2.28), at(b, 16.43, -2.28), at(t, 18.24, -2.28),
        red ? 0x86221a : 0x122b64, red ? 0x86221a : 0x122b64);
      if (j % 2) {
        trim.beam(at(a, 14.41, -2.45), at(a, 21.67, -2.45), .52, .58, charcoal);
        glow.beam(at(a, 14.62, -2.74), at(a, 21.51, -2.74), .16, .27, 0x316af1);
      }
    }
    if (!end) continue;
    trim.block(0, 16.1, k * 44.32, 10.7, 4.96, .77, blackout);
    trim.block(0, 16.1, k * 44.83, 11.02, 5.26, .37, steel);
    for (const s of signs) trim.block(s * 4.28, 21.13, k * 44.8, .145, 5.1, .19, charcoal);
  }
  glow.install(root, false, 'Cologne backdrop wash');
}

export function cologneBank(sx: number, sz: number): Point {
  return [sx * 12.51, 18.55, sz * 10.14];
}

export function cologneRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // A dark vaulted arena shell above the much lower temporary truss.
  const line = (i: number, x: number, drop = 0): Point =>
    [x, 31.33 - 5.78 * (i / 10) ** 2 - drop, i * 4.72];
  for (let i = -10; i < 10; i++) {
    roof.sheet(line(i, -36.21), line(i + 1, -36.21), line(i + 1, 36.21), line(i, 36.21), charcoal, 0x191e29);
    for (const s of signs) {
      const x = s * 36;
      roof.sheet(line(i, x), line(i + 1, x), [x, 25.33, 4.72 * (i + 1)], [x, 25.33, 4.72 * i], charcoal, blackout);
    }
    if (i % 2 === 0) roof.beam(line(i, -36, 1.4), line(i, 36, 1.4), .39, .51, charcoal);
    for (let j = -4; j <= 4; j++) {
      const x = j * 8.8;
      roof.beam(line(i, x, 1.42), line(i + 1, x, 1.42), .27, .32, steel);
      roof.beam(line(i, x, i % 2 ? 1.42 : 0), line(i + 1, x, i % 2 ? 0 : 1.42), .16, .16, steel);
    }
  }
  // Four banks of twenty individual, hooded lamps. Lenses and haloes
  // use the same lighting pass as the permanent courts.
  for (const s of signs) {
    for (const end of [true, false]) {
      const span = end ? 12.79 : 20.28;
      const at = (u: number, y: number, d: number): Point => end
        ? [u, y, s * (20.28 + d)] : [s * (12.79 + d), y, u];
      for (const y of [19.14, 20.34]) {
        for (const d of [-.35, .35]) roof.beam(at(-span, y, d), at(span, y, d), .147, .132, steel, true);
      }
      const bays = end ? 16 : 24;
      for (let j = 0; j < bays; j++) {
        const u = span * (j * 2 / bays - 1), v = u + span * 2 / bays;
        roof.beam(at(u, j % 2 ? 19.14 : 20.34, -.35), at(v, j % 2 ? 20.34 : 19.14, -.35), .103, .1, steel);
        if (j % 4 === 0) {
          const [x, , z] = at(u, 0, 0);
          roof.beam(at(u, 20.31, 0), line(z / 4.72, x), .087, .091, steel);
          roof.beam(at(u, 20.31, -.42), at(u, 20.31, .42), .14, .14, steel);
        }
      }
    }
    for (const k of signs) {
      const [x, h, z] = cologneBank(s, k);
      const at = (u: number, y: number, d: number): Point => [x + s * d, y, z + s * u];
      for (let i = 0; i < 20; i++) {
        const u = (i - 9.5) * .987;
        roof.block(x + s * .26, h, z + s * u, .53, .49, .48, blackout);
        roof.block(x + s * .28, h + .46, z + s * u, .2, .48, .16, charcoal);
        if (!compact) roof.block(x, h, z + s * u, .064, .36, .36, 0xbfc5ce);
        panel(at(u - .137, h - .137, -.044), at(u + .137, h + .137, -.044), 2.18, 1.21);
      }
    }
  }
}
