import type { Group } from 'three';
import { courtsideLayout } from './courtside';
import { hallWall, perimeter, rearWalk, sideLamps } from './indoorCourts';
import type { Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1];
const iron = 0x2e3233, black = 0x121516, concrete = 0xb3b0a7, grey = 0x898c8c;
const glass = 0x263941, red = 0x9f2824, ivory = 0xe4e0d6, pine = 0x0f3526;
const halfX = hallWall(1, true).half, halfZ = hallWall(1, false).half;
const eave = 19.84, bay = halfZ / 6;
const teamSide = courtsideLayout('hard-open-arena', 'trier-indoor').side;

// Pleated masking cloth starts at the top of the padded walls, in front
// of the bleachers. Follow the curved corners behind each speed board.
function courtDrapes(trim: VenueTrim, compact: boolean) {
  const folds = compact ? 48 : 92;
  for (const k of signs) {
    const hem = (i: number, y: number): Point => {
      const x = 21.94 * (i / folds - .5), r = 7.57 + .099 * (i % 2);
      return [x, y, k * (15.3 + Math.sqrt(r * r - Math.max(0, Math.abs(x) - 6.3) ** 2))];
    };
    for (let i = 0; i < folds; i++) {
      const tint = i % 2 ? 0x141617 : 0x1b1b1d;
      trim.sheet(hem(i, 2.38), hem(i + 1, 2.38), hem(i + 1, 5.04), hem(i, 5.04), tint, tint);
      if (i % 4 === 0) trim.beam(hem(i, 5.05), hem(i + 4, 5.05), .13, .13, iron);
    }
    // Small floor planters sit opposite the speed displays.
    const x = -k * 8.62, z = k * 21.91;
    trim.block(x, .24, z, .47, .49, .47, iron);
    trim.block(x, .46, z, .55, .1, .55, black);
    const leaves = compact ? 9 : 23;
    for (let j = 0; j < leaves; j++) {
      const u = Math.sin(j * 2.4), v = Math.cos(j * 2.4), r = .24 + j * .37 / leaves;
      const h = 1.06 - .46 * r + .11 * Math.cos(j);
      const green = [0x406437, 0x667542, 0x829151][j % 3];
      trim.sheet([x, .5, z], [x + .6 * u * r - v * .12, h, z + .6 * v * r + u * .12],
        [x + u * r, h - .11, z + v * r], [x + .6 * u * r + v * .12, h, z + .6 * v * r - u * .12],
        green, green);
    }
  }
  // The team side has a taller black apron. Keep the other sideline
  // open to the front-row rail and leave the four access lanes clear.
  trim.block(teamSide * 13.89, 3.13, 0, .12, 1.46, 30.36, black);
  for (const y of [3.9, 4.32]) trim.block(teamSide * 13.89, y, 0, .076, .072, 30.36, iron);
  for (let j = -10; j <= 10; j++) trim.block(teamSide * 13.89, 4.08, j * 1.51, .071, .53, .069, iron);
}

export function trierGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const glow = new VenueTrim();
  rearWalk(trim, band, false, pine);
  perimeter(trim, -.39, eave, concrete);
  courtDrapes(trim, compact);
  for (const k of signs) for (const end of [false, true]) {
    const { at, half } = hallWall(k, end);
    const n = end ? 10 : 12, pitch = 2 * half / n;
    trim.beam(at(-half, 14.86, -1), at(half, 14.86, -1), 1.53, .37, grey);
    trim.beam(at(-half, 19.31, -.77), at(half, 19.31, -.77), 1.04, .84, iron);
    for (let j = 0; j < n; j++) {
      const a = -half + j * pitch, b = a + pitch, m = (a + b) / 2;
      trim.beam(at(a, 11.41, -.94), at(a, eave, -.94), 1.19, .52, concrete);
      trim.beam(at(a + .26, 13, -.35), at(b - .26, 13, -.35), .12, 3.32, j % 3 ? glass : black);
      trim.beam(at(m, 11.41, -.52), at(m, 14.8, -.52), .29, .16, grey);
      const balcony = !end && k !== teamSide;
      if (balcony) {
        trim.beam(at(a, 14.87, -2.04), at(b, 14.87, -2.04), 2.57, .49, iron);
        trim.beam(at(a, 16.25, -3.18), at(b, 16.25, -3.18), .12, .12, grey);
        for (let i = 0; i < 4; i++) {
          const u = a + i * pitch / 4;
          trim.beam(at(u, 14.98, -3.18), at(u, 16.29, -3.18), .08, .08, grey);
        }
        trim.beam(at(a + .24, 16.68, -.44), at(b - .24, 16.68, -.44), .22, 3.14, glass);
      }
      glow.beam(at(m - .53, 14.56, -1.24), at(m + .53, 14.56, -1.24), .21, .11, j % 3 ? 0xffdeae : 0xb1e1cd);
      if (compact) continue;
      for (const s of signs) {
        const u = m + s * pitch * .25;
        trim.beam(at(u, 11.43, -.47), at(u, 14.74, -.47), .13, .09, grey);
      }
      trim.beam(at(a + .32, 17.07, -.5), at(b - .32, 17.07, -.5), .24, .15, grey);
    }
    if (!end) continue;
    trim.block(0, 16.56, k * 42.48, 8.67, 4.08, .66, black);
    trim.block(0, 18.62, k * 42.57, 8.89, .15, .95, grey);
    for (const s of signs) {
      trim.block(s * 3.61, 15.09, k * 42.98, .35, 7.42, .41, iron);
      trim.block(s * 3.61, 17.94, k * 44.51, .3, .37, 3.83, iron);
    }
  }
  // Projecting red control booth faces the continuous balcony. Two pale
  // rail lines and short returns frame its lower apron.
  const face = teamSide * 31.96;
  trim.block(teamSide * 33.99, 16.93, 0, 3.93, 4.1, 19.12, red);
  for (const y of [15.22, 16.05]) trim.block(face, y, 0, .12, .13, 18.78, ivory);
  for (let j = -4; j <= 4; j++) {
    const z = j * 2.07;
    trim.block(face, 17.46, z, .16, 1.97, 1.78, j % 3 ? glass : black);
    trim.block(face, 15.64, z + .98, .12, .86, .11, ivory);
    if (compact) continue;
    trim.block(face - .12 * teamSide, 18.4, z, .17, .13, 1.83, grey);
    trim.block(face - .11 * teamSide, 16.45, z, .27, .1, 1.94, iron);
  }
  trim.block(face, 15.64, -9.33, .12, .86, .11, ivory);
  glow.install(root, false, 'Trier concourse lights');
}

export function trierBank(sx: number, sz: number): Point {
  return [sx * 12.69, 16.58, sz * 11.74];
}

export function trierRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  // Shallow transverse lattice frames span between the concrete piers.
  const arch = (x: number) => eave + 2.81 * (1 - (x / halfX) ** 2);
  const segments = compact ? 12 : 18;
  for (let i = 0; i < segments; i++) {
    const x = halfX * (2 * i / segments - 1), u = x + 2 * halfX / segments;
    const h = arch(x), v = arch(u);
    roof.sheet([x, h, -halfZ], [x, h, halfZ], [u, v, halfZ], [u, v, -halfZ],
      grey, i % 2 ? 0x5c6062 : 0x626666);
    for (const k of signs) {
      const z = k * halfZ;
      roof.sheet([x, h, z], [u, v, z], [u, eave - .29, z], [x, eave - .29, z], grey, concrete);
    }
    roof.block(x, h - .16, 0, .22, .3, 2 * halfZ, iron);
    for (let j = -5; j <= 5; j++) {
      const z = j * bay;
      const top: Point = [x, h - .44, z], low: Point = [x, h - 2.49, z];
      const nextTop: Point = [u, v - .44, z], nextLow: Point = [u, v - 2.49, z];
      roof.beam(top, nextTop, .49, .38, iron);
      roof.beam(low, nextLow, .41, .31, black);
      roof.beam(i % 2 ? top : low, i % 2 ? nextLow : nextTop, .18, .2, iron);
      if (!compact) roof.beam(top, low, .15, .17, iron);
    }
  }
  for (const k of signs) {
    // Folded white dividers hang crosswise above the team areas.
    const z = k * bay * 2;
    roof.block(0, 19.37, z, 66.56, .19, .68, iron);
    const n = compact ? 16 : 32;
    for (let i = 0; i < n; i++) {
      const a = 66.24 * (i / n - .5), b = a + 66.24 / n;
      const drop = (x: number) => 18.54 + .11 * Math.cos(x * .75);
      for (const s of signs) {
        const edge = z + .28 * s;
        roof.sheet([a, 19.28, edge], [b, 19.28, edge], [b, drop(b), edge], [a, drop(a), edge],
          ivory, ivory);
      }
      roof.beam([a, drop(a), z], [b, drop(b), z], .6, .14, 0xcac8c0);
      if (i % (n / 8) === 0) roof.beam([a, 19.41, z], [a, arch(a) - .41, z], .12, .12, grey);
    }
    const x = k * 12.98;
    roof.block(x, 17.22, 0, .54, .53, 47.05, iron);
    for (let j = -3; j <= 3; j++) {
      roof.beam([x, 17.28, j * bay], [x, arch(x) - 2.48, j * bay], .23, .2, grey);
      if (!compact) for (const s of signs)
        roof.beam([x, 17.28, j * bay], [x + 2.06 * s, arch(x + 2.06 * s) - 2.48, j * bay], .11, .13, iron);
    }
  }
  sideLamps(roof, panel, trierBank, 23.19, 20, 1, black);
}
