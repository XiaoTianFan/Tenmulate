import { floodRack, galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, standsProfile } from './upperDeck';
import { clubCourts, treeRow } from './venueGrounds';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

const profile = standsProfile['hill-grass'];
const rear = profile.inset + profile.rows * profile.tread;
const black = 0x24292b, dark = 0x323b3e, silver = 0xa6afb4;
const white = 0xebe9db, glass = 0x425765, iron = 0x555f66, sides = [-1, 1];

export function hillBank(sx: number, sz: number): Point {
  return [sx * 33.72, 27.11, sz * 41.8];
}

function tent(trim: VenueTrim, x: number, z: number, w: number, height: number) {
  const baseY = 3.66;
  const top: Point = [x, height, z];
  for (const s of sides) {
    const a: Point = [x - w, baseY, z + w * s], b: Point = [x + w, baseY, z + w * s];
    const c: Point = [x + w * s, baseY, z - w], d: Point = [x + w * s, baseY, z + w];
    trim.sheet(a, b, top, top, white, white);
    trim.sheet(c, d, top, top, 0xd8d9d0, 0xd8d9d0);
    trim.beam(a, b, .14, .26, silver);
    trim.beam(c, d, .14, .25, silver);
    for (const k of sides) trim.block(x + k * w, 1.67, z + s * w, .19, 3.97, .19, white);
  }
  trim.block(x, 1.07, z, w * 1.5, 2.71, w * 1.52, glass);
}

// The low end of the club exposes the treetops at eye level. Group
// small leafy crowns around an irregular trunk, using the same opaque
// batch as the stands and keeping the canopies clear of the pitch.
function hillside(trim: VenueTrim, compact: boolean, clay: boolean) {
  const facets = compact ? 6 : 8;
  const foliage = [0x405a32, 0x536f42, 0x667948, 0x364f32, 0x53663c];
  for (let i = -5; i <= 5; i++) {
    const x = i * 5.67, z = (clay ? 50.31 : 46.07) + 1.18 * Math.cos(i * 2.41);
    const h = (clay ? 20.21 : 15.92) + (clay ? 3.96 : 2.21) * Math.sin(i * 1.58 + .52);
    trim.block(x, 4.74, z, .52, 10.01, .61, 0x504337);
    for (let j = 0; j < (compact ? 4 : 6); j++) {
      const a = j * 2.4 + i, shift = j ? 2.92 : .27;
      const cx = x + shift * Math.cos(a), cz = z + shift * Math.sin(a);
      const y = h - (j ? 5.13 + 1.87 * Math.sin(i - a * 2) : 2.45);
      const point = (n: number, r: number, dh: number): Point => {
        const b = a + n * 2 * Math.PI / facets;
        const radius = r * (1 + .19 * Math.sin(b * 3 + j));
        return [cx + radius * Math.cos(b), y + dh + .31 * Math.cos(2 * b), cz + radius * Math.sin(b)];
      };
      trim.beam([x, 6.09, z], [cx, y, cz], .27, .21, 0x524935);
      for (let k = 0; k < facets; k++) {
        const tone = foliage[(k + i + 5 + j) % foliage.length];
        const l = (k + 1) % facets;
        trim.sheet(point(k, .28, -4.37), point(k, 3.88, -.43), point(l, 3.88, -.43), point(l, .28, -4.37), tone, 0x354733);
        trim.sheet(point(k, 3.88, -.43), point(k, 1.86, 2.32), point(l, 1.86, 2.32), point(l, 3.88, -.43), tone, tone);
        trim.sheet(point(k, 1.86, 2.32), [cx, y + 2.95, cz], [cx, y + 2.95, cz], point(l, 1.86, 2.32), tone, tone);
      }
    }
  }
}

// Trees, open fabric marquees and adjacent practice lawns remain part
// of the exterior when the four floodlight masts are cut away.
function grounds(trim: VenueTrim, compact: boolean, clay = false) {
  trim.block(0, -.71, 0, clay ? 850 : 296, .66, clay ? 850 : 272, 0x567346);
  trim.block(0, -.34, 0, 109, .19, 117, 0x777b6c);
  treeRow(trim, compact, -44, -39, 0, 6.11, 14, 3.88);
  treeRow(trim, compact, -50, -48, 0, 9.54, 11, 4.01);
  hillside(trim, compact, clay);
  treeRow(trim, compact, 44, -51, 0, 8.17, 12, 2.62);
  treeRow(trim, compact, -47, -97, 7.32, 0, 14, 2.04);
  treeRow(trim, compact, 105, -78, 0, 9.41, 15, 1.96);
  clubCourts(trim, 1, -74, 4, clay ? 0xb97346 : 0x708a49, 0x233228);
  clubCourts(trim, 80, -37, 2, clay ? 0xb97346 : 0x758d46, 0x263c32);
  clubCourts(trim, 80, 6, 2, 0xb97346, 0x2c4132);
  for (let i = -3; i <= 3; i++) tent(trim, 51.68, i * 10.22, 4.69, 6.01 + .23 * Math.cos(i));
  for (let i = -2; i <= 2; i++) tent(trim, 9.31 * i, 57.6, 4.38, 6.48);
}

// One end of the club has a low TV position and trees. At the far
// baseline a white media cabin runs behind the temporary bleachers.
function mediaCabin(trim: VenueTrim, z: number, y: number, width: number, compact: boolean) {
  const sign = Math.sign(z);
  trim.block(0, y, z, width, 3.14, 3.96, white);
  trim.block(0, y, z - sign * 1.99, width - .42, 1.89, .19, glass);
  trim.block(0, y + 1.63, z, width + .51, .22, 4.89, silver);
  trim.block(0, y - 1.67, z, width + .51, .38, 4.75, dark);
  for (let j = -5; j <= 5; j++) {
    const x = .095 * width * j;
    trim.block(x, y, z - sign * 2.13, .13, 2.61, .19, white);
    if (j % 2) {
      trim.block(x, y / 2 - .99, z + 1.3 * sign, .26, y - 1.42, .26, silver);
      trim.block(x, y / 2 - .99, z - .06 * sign, .23, y - 1.43, .21, silver);
    }
    if (!compact && j % 2) {
      trim.block(x - .34, y - .37, z - 2.19 * sign, .41, .39, .63, black);
      trim.block(x - .34, y - .74, z - 2.07 * sign, .13, .6, .14, dark);
    }
  }
}

function mastBases(trim: VenueTrim) {
  for (const s of sides) for (const k of sides) {
    const [x, , z] = hillBank(s, k);
    trim.block(x + .59 * s, 7.81, z, .62, 16.28, .65, iron);
    trim.block(x + .59 * s, .5, z, 1.95, 1.92, 1.87, silver);
  }
}

// Before the grass conversion, the blue-fronted boxes stepped back
// from the clay bleachers. The low end still overlooks the same trees.
export function hillClay(trim: VenueTrim, compact: boolean) {
  grounds(trim, compact, true);
  mastBases(trim);
  mediaCabin(trim, -45.85, 15.01, 28.66, compact);
  for (const sign of sides) {
    const blue = 0x234984;
    const x = 33.7 * sign;
    trim.block(x, 12.17, 0, 5.68, .43, 48.88, silver);
    trim.block(sign * 31.12, 13.12, 0, .37, 1.57, 48.81, blue);
    trim.block(sign * 31.03, 13.94, 0, .47, .1, 48.84, white);
    trim.block(x + sign * 1.73, 13.79, 0, 1.2, 3.17, 48.55, glass);
    for (let j = -6; j <= 6; j++) {
      const z = j * 3.89;
      trim.block(x + sign * 1.64, 7.45, z, .19, 15.68, .24, iron);
      trim.block(x + sign * 1.09, 13.94, z, .26, 3.12, .15, white);
      trim.block(x, 12.9, z, 4.65, .88, .12, silver);
      trim.beam([x, 8.18, z], [x - sign * 2.66, 12.13, z], .27, .29, iron);
      if (j === 6) continue;
      trim.sheet([x + sign * 2.1, 15.47, z], [x + sign * 2.1, 15.47, z + 3.87],
        [x - sign * 2.95, 14.78, z + 3.87], [x - sign * 2.95, 14.78, z], white, white);
      trim.block(x - sign * 2.89, 14.59, z + 1.94, .16, .42, 3.85, j % 3 ? white : blue);
    }
    for (let j = 0; j < 3; j++) {
      const t = (9.8 + j * 3.46) * sign;
      trim.block(t, 15.15, 42.53, .09, 6.48, .09, silver);
      trim.beam([t, 17.63, 42.53], [t + 1.15, 17.63, 42.24], .053, 1.52,
        j === 1 ? white : blue, true);
    }
  }
}

export function hillClub(trim: VenueTrim, compact: boolean) {
  grounds(trim, compact);
  mediaCabin(trim, 35.91, 9.39, 17.32, compact);
  mediaCabin(trim, -50.61, 20.39, 25.71, compact);
  for (const frame of galleryFrames('hill-grass')) {
    const { at, span, side, end } = frame;
    const band = galleryBand(trim, frame);
    const north = at(0, 0)[2] < 0;
    const high = side || end && north;
    const count = Math.ceil(span / 3.72);
    band(5.64, .31, .21, 1.99, dark);
    band(6.92, .17, 2.61, .36, silver);
    band(7.46, -.72, .35, .94, black);
    band(8.01, -.75, .35, .084, white);
    for (let i = 0; i < count; i++) {
      const t = span * (i / count - .5);
      trim.beam(at(t, 4.27, -.62), at(t, 7.93, -.62), .12, .14, silver);
      trim.beam(at(t, 4.36, .78), at(t, 6.85, -.87), .11, .11, iron);
    }
    if (high) {
      // Splayed bays are open at the underside, with steel cross-braces.
      const w = galleryEdge(span, rear);
      for (let j = 0; j < count; j++) {
        const u = w * (2 * j / count - 1), v = u + 2 * w / count;
        trim.beam(at(u, -.2, rear), at(u, 17.76, rear), .15, .17, iron);
        trim.beam(at(u, 1, rear), at(v, 9, rear), .13, .11, silver);
        trim.beam(at(u, 9, rear), at(v, 17.1, rear), .13, .12, silver);
        if (!compact) trim.beam(at(u, 17.1, rear), at(v, 1, rear), .13, .14, iron);
      }
    } else if (!end && at(0, 0)[0] * at(0, 0)[2] > 0) {
      // Opposite corner displays keep both baseline views legible.
      trim.beam(at(-5.62, 11.95), at(5.62, 11.95), .84, 4.99, black, true);
      for (const s of sides) {
        const t = s * 4.92;
        trim.beam(at(t, -.19), at(t, 10.79), .53, .54, iron);
        trim.beam(at(t, 4.31, 2.61), at(t, 12.48), .17, .22, silver);
      }
    }
  }
  mastBases(trim);
}

export function hillRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of sides) for (const k of sides) {
    const [x, y, z] = hillBank(s, k);
    const at = (u: number, h: number, d = 0): Point => [x + s * d, h, z + s * u];
    roof.beam(at(0, 15.86, .59), at(0, 27.65, .59), .48, .52, iron);
    roof.beam(at(-3.61, 25.91, .46), at(3.61, 25.91, .46), .52, .34, silver);
    for (const sign of sides) {
      roof.beam(at(0, 24.23, .58), at(sign * 2.67, 25.91, .46), .21, .22, iron);
      roof.beam(at(sign * 2.67, 25.91, .46), at(sign * 2.67, 28.01, .46), .21, .21, iron);
    }
    floodRack(roof, panel, at, y, 7.14, compact ? 6 : 10, 3, iron);
    if (!compact) {
      for (let i = 0; i < 25; i++) roof.beam(at(-.29, 16.06 + i * .38, .88), at(.29, 16.06 + i * .38, .88), .055, .067, silver);
    }
  }
}
