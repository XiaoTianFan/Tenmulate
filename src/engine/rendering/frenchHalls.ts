import type { Group } from 'three';
import { hallWall, perimeter, rearWalk, sideLamps } from './indoorCourts';
import type { Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1];
const ink = 0x131620, iron = 0x3c4654, silver = 0x848f9c, bronze = 0xa55022, amber = 0xe07a32;
const blue = 0x263b8a, violet = 0x4e4693, deep = 0x151b47, ice = 0x8ba7eb;

export function frenchGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band,
  style: 'marseille-indoor' | 'metz-indoor') {
  const port = style === 'marseille-indoor', glow = new VenueTrim();
  rearWalk(trim, band, false, port ? bronze : blue);
  perimeter(trim, -.4, port ? 22.84 : 22.16, port ? ink : deep);
  for (const k of signs) for (const end of [false, true]) {
    const { at, half } = hallWall(k, end);
    const strip = (y: number, d: number, w: number, h: number, colour: number) =>
      trim.beam(at(-half, y, d), at(half, y, d), w, h, colour, true);
    if (port) {
      // Overhanging orange gallery, dark press boxes and a strip of
      // warm spill below its lip. Keep the screens clear of the fascia.
      strip(12.87, -1.06, 1.83, 2.87, iron);
      strip(14.38, -1.26, 2.02, .26, bronze);
      strip(15.03, -1.46, 1.67, 1.12, amber);
      strip(15.66, -1.42, 1.63, .15, silver);
      strip(18.77, -.83, .97, 5.95, 0x222330);
      const bays = end ? 18 : 24, pitch = 2 * half / bays;
      for (let i = 0; i < bays; i++) {
        const a = -half + i * pitch, b = a + pitch;
        trim.beam(at(a, 13.15, -2), at(b, 13.15, -2), .12, 2.18, i % 3 ? 0x1b222c : 0x2f3442);
        trim.beam(at(a, 11.43, -2.12), at(a, 14.35, -2.12), .18, .15, silver);
        trim.beam(at(a, 14.46, -2.31), at(a, 15.63, -2.31), .044, .085, bronze);
        glow.beam(at(a + .15, 14.27, -2.32), at(b - .15, 14.27, -2.32), .093, .09, 0xf0ad6f);
        if (i % 3 === 1) {
          trim.beam(at(a, 15.72, -1.54), at(a, 22.82, -1.54), .38, .41, iron);
          trim.beam(at(a, 18.32, -1.54), at(a, 22.82, -5.65), .34, .32, iron);
        }
        if (compact) continue;
        for (let j = 1; j <= 3; j++) {
          const u = a + j * pitch / 4;
          trim.beam(at(u, 15.76, -1.32), at(u, 21.63, -1.32), .17, .14, ink);
        }
        trim.beam(at(a + .31, 13.83, -2.07), at(b - .31, 13.83, -2.07), .12, .16, 0x58606b);
      }
    } else {
      // Split blue-violet light pools between the deep wall fins. The
      // diagonal pairs meet at the same point as the high roof girders.
      strip(12.16, -1.2, 1.88, 1.44, blue);
      strip(13.27, -1.26, 1.69, .74, 0x324b93);
      strip(19.81, -1.38, 1.97, .54, iron);
      const bays = end ? 12 : 16, pitch = 2 * half / bays;
      for (let i = 0; i < bays; i++) {
        const a = -half + i * pitch, b = a + pitch, mid = (a + b) * .5;
        trim.sheet(at(a, 19.58, -1), at(mid, 13.67, -1.86), at(b, 13.67, -1.86), at(b, 19.58, -1),
          i % 2 ? violet : blue, i % 2 ? violet : blue);
        trim.beam(at(a, 11.5, -2.12), at(a, 22.17, -2.12), .43, .51, 0x374a7b);
        trim.beam(at(mid, 13.64, -2.21), at(b, 19.68, -2.21), .22, .23, 0x525cb6);
        glow.beam(at(a + .25, 13.73, -2.22), at(a + .25, 18.75, -2.22), .133, .19, i % 2 ? 0x6766ea : 0x4b8af5);
        glow.beam(at(a + .23, 12.96, -2.16), at(b - .23, 12.96, -2.16), .16, .148, 0x829dea);
        if (!compact) {
          trim.beam(at(a + .61, 13.67, -1.06), at(mid - .34, 13.67, -1.06), .63, .43, ink, true);
          for (const s of signs) trim.beam(at(mid, 19.48, -1.97), at(mid + s * 2.65, 22.16, -1.97), .23, .27, ice);
        }
      }
    }
    if (end) {
      const y = port ? 15.92 : 16.45, width = port ? 8.86 : 9.7, h = width * .426;
      trim.block(0, y, k * 44.54, width + .55, h + .52, .77, ink);
      trim.block(0, y, k * 45.63, width + .78, h + .74, 1.72, port ? silver : bronze);
      for (const s of signs) trim.block(s * (width * .5 + .19), y, k * 44.16, .12, h + .31, .13, port ? silver : amber);
    }
  }
  glow.install(root, false, port ? 'Marseille gallery light' : 'Metz wall wash');
}

// End racks span the two short sides of a flown rectangular grid.
export function marseilleBank(sx: number, sz: number): Point {
  return [8.54 * sx, 17.81, 22.24 * sz];
}

export function marseilleRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  roof.block(0, 23, 0, 72.52, .37, 94.51, 0x202630);
  for (let i = -6; i <= 6; i++) {
    const z = i * 7.45;
    for (const h of [20.64, 22.62]) roof.block(0, h, z, 71.87, .27, .24, iron);
    for (let j = -9; j < 9; j++) {
      const x = 4 * j;
      roof.beam([x, j % 2 ? 20.64 : 22.62, z], [x + 4, j % 2 ? 22.62 : 20.64, z], .18, .18, silver);
      if (!compact && j % 2) roof.beam([x, 20.61, z], [x, 22.67, z], .11, .14, iron);
    }
  }
  for (const k of signs) {
    for (const x of [7.35, 17.1, 26.84]) {
      roof.block(x * k, 22.54, 0, .24, .43, 93.95, iron);
      if (x === 26.84) continue;
      for (const h of [18.33, 19.16]) roof.block(x * k, h, 0, .18, .16, 45.2, silver);
      for (let j = -12; j < 12; j++) {
        const z = 1.876 * j;
        roof.beam([x * k, j % 2 ? 18.33 : 19.16, z], [x * k, j % 2 ? 19.16 : 18.33, z + 1.876], .09, .09, silver);
        if (j % 4 === 0) roof.beam([x * k, 19.16, z], [x * k, 22.65, z], .099, .099, iron);
        if (!compact && j % 3 === 0) roof.block(x * k, 17.94, z + .26, .48, .7, .48, ink);
      }
    }
    for (const h of [18.33, 19.16]) roof.block(0, h, k * 22.49, 34.34, .16, .16, silver);
    for (let j = -10; j < 10; j++) {
      const x = j * 1.71;
      roof.beam([x, j % 2 ? 18.33 : 19.16, k * 22.49], [x + 1.71, j % 2 ? 19.16 : 18.33, k * 22.49], .09, .09, silver);
    }
    for (const s of signs) {
      const [x, h, z] = marseilleBank(s, k);
      // Keep the black gaps between clusters of three lamps visible
      // from the baseline. All four groups share one lighting pass.
      for (const offset of [-6.21, -1.96, 1.96, 6.21]) {
        const u = x - k * offset;
        roof.block(u, h + .43, z + k * .25, .24, .31, .2, silver);
        roof.block(u, h, z + k * .25, 3.46, .66, .48, ink);
        for (const j of [-1, 0, 1]) {
          const mid = u + j * 1.11;
          panel([mid + k * .46, h - .198, z], [mid - k * .46, h + .198, z], 2.65, 1.35);
        }
      }
    }
  }
}

export function metzBank(sx: number, sz: number): Point {
  return [sx * 13.68, 18.73, sz * 10.44];
}

export function metzRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // Folded acoustic panels sit between long lattice trusses. Closed
  // end caps make the sawtooth profile visible in the outside view.
  const low = 22.14;
  const line = (j: number, z: number): Point => [3 * j, low + (j % 2 ? 2.27 : 0), z];
  for (let j = -12; j < 12; j++) {
    roof.sheet(line(j, -47.22), line(j, 47.22), line(j + 1, 47.22), line(j + 1, -47.22),
      iron, j % 2 ? 0x233258 : 0x2a3854);
    roof.beam(line(j, -47), line(j, 47), .13, .22, j % 2 ? iron : 0x6078ab);
    if (j % 2) continue;
    for (const k of signs) {
      const z = k * 47;
      roof.sheet(line(j, z), line(j + 1, z), line(j + 2, z), [3 * j + 3, low - .43, z], iron, deep);
    }
    roof.block(3 * j, 20.63, 0, .28, .31, 94, silver);
    for (let i = -11; i < 11; i++) {
      const z = 4.27 * i;
      roof.beam([3 * j, i % 2 ? low : 20.63, z], [3 * j, i % 2 ? 20.63 : low, z + 4.27], .17, .17, ice);
    }
  }
  for (let j = -4; j <= 4; j++) {
    const z = j * 10.43;
    roof.block(0, 20.26, z, 72, .46, .41, iron);
    if (Math.abs(j) <= 2) {
      for (const k of signs) {
        roof.block(13.96 * k, 19.51, z, .31, 1.14, .25, silver);
        if (!compact) roof.block(7.3 * k, 19.63, z, .66, .82, .72, ink);
      }
    }
  }
  for (const k of signs) {
    roof.block(k * 13.96, 19.26, 0, .36, .31, 42.09, ice);
    roof.block(k * 35.82, 21.16, 0, .63, 2.09, 94, silver);
  }
  sideLamps(roof, panel, metzBank, 20.39, 18, 1, iron);
}
