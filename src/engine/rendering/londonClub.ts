import { galleryEdge, galleryFrames, standsProfile } from './upperDeck';
import { floodRack, galleryBand } from './galleryDetails';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const signs = [-1, 1];
const profile = standsProfile['club-grass'];
const rear = profile.inset + profile.rows * profile.tread;
const blue = 0x175296, dark = 0x183051, brick = 0x8c4939, clay = 0x773e2a;
const iron = 0x37414c, ash = 0xc4c2b8, white = 0xe8e5d9, glass = 0x25394a;
const front = -26.35;

function clock(trim: VenueTrim, z: number, y: number) {
  const dial = (i: number, r: number, d = 0): Point => [
    front + 1.94 + d, y + r * Math.cos(i * Math.PI / 12), z + r * Math.sin(i * Math.PI / 12),
  ];
  for (let j = 0; j < 24; j++) {
    trim.sheet(dial(j, .025), dial(j, 1.04), dial(j + 1, 1.04), dial(j + 1, .025), white, white);
    trim.beam(dial(j, 1.07), dial(j + 1, 1.07), .119, .12, iron);
    if (!(j % 2)) trim.beam(dial(j, .79, .054), dial(j, .96, .054), .057, .078, dark);
  }
  trim.beam(dial(0, 0, .11), dial(4, .81, .11), .089, .094, iron);
  trim.beam(dial(0, 0, .11), dial(20, .66, .11), .096, .103, iron);
}

/** Two levels of arched sash windows flank a sheltered iron balcony.
 * The west building is part of the courtside scene in roof cutaway too. */
function pavilion(trim: VenueTrim, compact: boolean) {
  trim.block(front - 5.96, 7.22, 0, 12, 15.02, 31.58, brick);
  trim.block(front + 1.08, 6.01, 0, 2.36, 1.24, 30.45, iron);
  trim.block(front + 1.38, 10.64, 0, 3.13, .46, 30.45, dark);
  trim.block(front + 2.97, 10.59, 0, .17, .41, 30.53, iron);
  trim.block(front + 2.97, 11.78, 0, .067, .072, 30.53, iron);
  trim.block(front + 2.97, 11.02, 0, .062, .068, 30.53, white);
  for (let i = -40; i <= 40; i += compact ? 2 : 1) trim.block(front + 2.95, 11.32, i * .38, .052, 1, .052, iron);
  for (let j = -4; j <= 4; j++) {
    const z = j * 3.15;
    for (const y of [8.16, 12.58]) {
      trim.block(front + .074, y, z, .16, 2.37, 1.91, glass);
      trim.block(front + .21, y - 1.27, z, .31, .19, 2.13, white);
      for (const u of [-.92, 0, .92]) trim.block(front + .18, y, z + u, .084, 2.43, .082, ash);
      for (const h of [.18, .72]) trim.block(front + .19, y + h, z, .074, .067, 1.88, ash);
      const arch = (r: number): Point => [front + .19, y + 1.18 + .33 * Math.cos(r * Math.PI / 2), z + .92 * r];
      for (let i = -2; i < 2; i++) {
        const a = arch(i / 2), b = arch((i + 1) / 2);
        trim.beam(a, b, .13, .12, white);
        trim.sheet(a, b, [b[0], y + 1.17, b[2]], [a[0], y + 1.17, a[2]], glass, glass);
      }
    }
    const t = z + 1.575;
    trim.block(front + 2.84, 8.43, t, .155, 4.26, .155, iron);
    trim.block(front + 2.84, 10.09, t, .29, .17, .29, white);
    for (const s of signs) {
      trim.beam([front + 2.84, 9.99, t], [front + 2.84, 10.46, t + .47 * s], .064, .082, ash);
    }
    trim.block(front + 3.12, 10.65, z, .42, .34, 2.66, 0x2d4b3b);
    for (let n = -5; n <= 5; n++) {
      trim.block(front + 3.22, 10.87 + .064 * Math.cos(n + j), z + n * .25, .37, .21, .28, n % 4 ? 0x3b703c : 0xdddbbd);
    }
  }
  for (const s of signs) {
    const z = 16.77 * s;
    trim.block(front - 4.32, 7.53, z, 12.2, 15.71, 4.16, 0xa8563c);
    trim.block(front + 1.81, 13.13, z, .39, .21, 4.29, 0xc97948);
    trim.block(front + 1.81, 15.43, z, .43, .26, 4.28, clay);
    const top: Point = [front + 1.82, 17.53, z];
    for (const end of signs) {
      const base: Point = [front + 1.82, 15.42, z + 2.16 * end];
      trim.beam(base, top, .39, .22, clay);
      trim.sheet(top, base, [front + 1.82, 15.41, z], [front + 1.82, 15.41, z], brick, brick);
      trim.block(front + 1.76, 15.53, z + 1.93 * end, .35, 1.05, .35, clay);
    }
    clock(trim, z, 14.42);
    trim.block(front - .87, 17.68, z, .093, 5.35, .095, ash);
    trim.sheet([front - .84, 20.28, z], [front - 1.34, 20.06, z + 2.05],
      [front - 1.34, 18.89, z + 2.05], [front - .84, 19.07, z], blue, dark);
    // Hipped, clay-tile roof with a zinc-capped ridge and returns.
    const x = front - 6 + s * 6.39;
    trim.sheet([x, 14.76, -15.49], [x, 14.76, 15.49], [front - 6, 18.53, 12.34],
      [front - 6, 18.53, -12.34], clay, clay);
    trim.sheet([front - 12.39, 14.76, s * 15.49], [front + .39, 14.76, s * 15.49],
      [front - 6, 18.53, s * 12.34], [front - 6, 18.53, s * 12.34], clay, clay);
    if (!compact) for (let i = 0; i < 10; i++) {
      const r = i / 10;
      trim.block(x - s * 6.39 * r, 14.81 + 3.77 * r, 0, .12, .10, 30.97 - 6.3 * r, 0x9f5237);
    }
  }
  trim.block(front - 6, 18.57, 0, .28, .24, 24.92, ash);
  trim.block(front + .39, 14.75, 0, .35, .22, 31, iron);
}

export function club(trim: VenueTrim, compact: boolean) {
  trim.block(0, -.65, 0, 242, .71, 221, 0x63834e);
  trim.block(0, -.31, 0, 99, .22, 111, 0x909887);
  for (const k of signs) {
    treeRow(trim, compact, -49, 60 * k, 9.97, 0, 11, 2.31);
    treeRow(trim, compact, k * 53, -46, 0, 10, 10, 1.86);
    clubCourts(trim, k * 73, 0, 2, 0x66814d, 0x294839);
    for (const s of signs) {
      trim.block(37.71 * s, 8.82, k * 38.16, .37, 18.06, .37, iron);
    }
  }
  for (const frame of galleryFrames('club-grass')) {
    const { at, span, side, end } = frame;
    const west = at(0, 0)[0] < 0;
    if (side && west) continue;
    const band = galleryBand(trim, frame);
    const n = Math.round(span / 3.8);
    band(5.85, .71, .29, 2.56, dark);
    band(6.76, -.26, 2.59, .33, ash);
    band(7.02, -1.48, .23, .93, blue);
    band(7.53, -1.48, .25, .11, white);
    for (let i = 0; i < n; i++) {
      const t = span * (i / n - .5);
      trim.beam(at(t, 4.63, .06), at(t, 6.79, .06), .13, .19, ash);
      trim.beam(at(t, 5.41, .06), at(t, 6.73, -1.44), .13, .12, ash);
    }
    if (side || end) {
      const w = galleryEdge(span, rear);
      for (let i = 0; i < n; i++) {
        const t = w * (2 * i / n - 1), v = t + 2 * w / n;
        trim.beam(at(t, -.21, rear), at(t, 18.89, rear), .15, .16, iron);
        trim.beam(at(t, 5, rear), at(v, 13, rear), .13, .13, ash);
        trim.beam(at(t, 13, rear), at(v, 5, rear), .13, .13, ash);
      }
      continue;
    }
    const top = west ? 13.35 : 15.76;
    const d = west ? 2.51 : 4.38;
    const w = galleryEdge(span, 1.84);
    trim.beam(at(-w, top / 2, d), at(w, top / 2, d), d * 2, top + .26, west ? brick : dark, true);
    for (const y of [8.21, 11.34]) {
      trim.beam(at(-w, y, -.18), at(w, y, -.18), .32, 2.28, glass, true);
      trim.beam(at(-w, y - 1, -.22), at(w, y - 1, -.22), .67, .28, blue, true);
      for (let j = -4; j <= 4; j++) trim.beam(at(j * 1.61, y - 1.13, -.31), at(j * 1.61, y + 1.27, -.31), .13, .13, ash);
    }
    if (west) {
      trim.beam(at(-4.14, 11.29, -.63), at(4.14, 11.29, -.63), .58, 3.72, blue, true);
    }
    trim.beam(at(-w, top, d), at(w, top, d), d * 2 + .59, .42, white, true);
  }
  pavilion(trim, compact);
}

export function clubBank(sx: number, sz: number): Point {
  return [sx * 37.21, 27.91, 38.16 * sz];
}

/** Open grass grounds with independent lighting poles. Screen mounts
 * stay on the brick returns when switching to the overhead cutaway. */
export function clubRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const k of signs) for (const s of signs) {
    const z = k * 38.16;
    roof.block(s * 37.71, 23.04, z, .37, 10.71, .37, iron);
    roof.block(s * 37.71, 27.12, z, .95, .14, 7.46, ash);
    for (const r of signs) roof.beam([s * 37.71, 25.66, z], [s * 37.71, 27.06, z + 2.95 * r], .21, .19, iron);
    const rack = (u: number, y: number, d: number): Point => [s * (37.21 + d), y, z + s * u];
    floodRack(roof, panel, rack, 27.91, 7.44, compact ? 5 : 8, 2);
  }
  // Canvas cabanas on the two short, open corner galleries.
  for (const frame of galleryFrames('club-grass')) {
    const { at, span, end, side } = frame;
    if (side || end || at(0, 0)[0] < 0) continue;
    const w = span / 2;
    for (const s of signs) {
      roof.sheet(at(-w, 16.02, 4.3 + 4.76 * s), at(w, 16.02, 4.3 + 4.76 * s),
        at(w - 2.28, 18.15, 4.3), at(2.28 - w, 18.15, 4.3), white, white);
      roof.sheet(at(s * w, 16.02, -.46), at(s * w, 16.02, 9.06),
        at(s * (w - 2.28), 18.15, 4.3), at(s * (w - 2.28), 18.15, 4.3), white, white);
    }
  }
}
