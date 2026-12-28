import type { Group } from 'three';
import { floodRack, galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const sides = [-1, 1];
const coal = 0x131319, graphite = 0x262935, gunmetal = 0x464b58, silver = 0x818996;
const team = (x: number) => x > 0 ? 0xe13945 : 0x277ee9;
const wash = (x: number) => x > 0 ? 0x6f1e2a : 0x173a87;
const profile = standsProfile['exhibition-black'];

export function exhibitionBlackBank(sx: number, sz: number): Point {
  return [18.35 * sx, 27.42, 15.9 * sz];
}

// This travelling exhibition retains the split galleries and a monochrome
// lower court. The seating footprint is an interpretation of the tour's
// larger indoor stops, with two levels of private suites below the rake.
export function exhibitionBlackGallery(root: Group, trim: VenueTrim, compact: boolean, band: Band) {
  const glow = new VenueTrim();
  trim.block(0, -.46, 0, 137, .51, 158, graphite);
  band(trim, -.29, 2.44, .13, .22, coal);
  band(trim, 17.75, 12.22, .58, 1.14, graphite);
  band(trim, 17.45, 12.81, .19, .12, silver);
  const top = profile.base + profile.rise * (profile.rows - 1);
  const back = profile.inset + profile.tread * profile.rows;
  for (const frame of galleryFrames('exhibition-black')) {
    const { span, at } = frame;
    const led = galleryBand(glow, frame), strip = galleryBand(trim, frame);
    // The diagonal soffit is narrower than the straight promenade.
    // Leave headroom above the curved final row at all four corners.
    strip(12.01, -.02, 2.65, .77, coal);
    for (const tier of [0, 1]) {
      const base = 12.33 + 3.26 * tier, d = .56 + .64 * tier;
      strip(base + 1.36, d + .34, .69, 3.44, coal);
      strip(base + 2.92, d - .43, 1.69, .43, gunmetal);
      strip(base + .28, d - .98, .5, .89, graphite);
      strip(base + .81, d - 1.15, .094, .096, silver);
      const half = galleryEdge(span, d), bays = Math.round(half / 2.65), length = half / bays;
      for (let i = -bays; i < bays; i++) {
        const a = length * i, b = a + length;
        const occupied = ((i * i + 1) * (tier + 1)) % 7 !== 2;
        trim.beam(at(a, base + .4, d - .22), at(a, base + 2.94, d - .22), .29, .24, gunmetal);
        trim.beam(at(a + .13, base + 1.66, d - .12), at(b - .13, base + 1.66, d - .12),
          .18, 1.98, occupied ? 0x3d3d45 : 0x20212a);
        const [x] = at(a + length * .5, 0);
        glow.beam(at(a, base + .22, d - 1.25), at(b, base + .22, d - 1.25), .064, .17, team(x));
        if (occupied) glow.beam(at(a + .51, base + 2.37, d - .26), at(b - .51, base + 2.37, d - .26),
          .073, .095, 0xc58f65);
        if (!compact) trim.beam(at(a, base + .38, d - 1.15), at(a, base + .82, d - 1.15), .082, .085, silver);
      }
    }
    strip(profile.base - .52, profile.inset - .47, 1.28, 1.19, graphite);
    strip(profile.base - .12, profile.inset - 1.11, .3, .39, coal);
    led(profile.base - .73, profile.inset - 1.14, .056, .063, 0xa5afc7);
    strip(top - .24, back + .71, 2.66, .66, graphite);
    strip(top + 3.27, back + 1.78, .71, 7.91, coal);
    strip(top + 1.26, back + 1.38, .82, .76, gunmetal);
    strip(top + 6.89, back + .96, 2.38, .71, gunmetal);
    const bays = Math.ceil(galleryEdge(span, back) / 4.72), w = galleryEdge(span, back) / bays;
    for (let i = -bays; i < bays; i++) {
      const a = i * w, b = a + w, [x] = at(a + w * .5, 0);
      trim.beam(at(a, top, back + 1.13), at(a, top + 6.61, back + 1.13), .71, .37, graphite);
      trim.beam(at(a + .21, top + 4.12, back + 1.19), at(b - .21, top + 4.12, back + 1.19),
        .26, 4.34, wash(x));
      glow.beam(at(a, top + 2.13, back + .94), at(b, top + 2.13, back + .94), .12, .22, team(x));
    }
  }
  glow.install(root, false, 'Twin gallery lights');

  // A split halo follows the flown assembly through overhead cutaways.
  const halo = new VenueTrim();
  for (let i = 0; i < 48; i++) {
    const rim = (j: number, h: number, r: number): Point =>
      [r * Math.cos(j * Math.PI / 24), h, r * Math.sin(j * Math.PI / 24)];
    const tint = team(rim(i + .5, 0, 1)[0]);
    for (const y of [21.44, 28.51]) halo.beam(rim(i + .01, y, 6.74), rim(i + .99, y, 6.74), .13, .22, tint);
  }
  halo.install(root, true, 'Split exhibition halo');
}

// Concentric rings run above and below the video cube. Axial hoists
// connect to a pair of central girders at the crown of the roof.
function scoreboard(roof: VenueTrim) {
  roof.block(0, 24.95, 0, 12.05, 5.32, 12.05, coal);
  for (const k of sides) {
    for (const s of sides) {
      roof.block(5.91 * s, 24.95, 5.91 * k, .6, 5.84, .61, graphite);
      roof.block(5.1 * s, 33.5, 5.1 * k, .29, 11.23, .29, gunmetal);
      roof.beam([5.1 * s, 28.36, 5.1 * k], [13.8 * s, 38.49, 5.1 * k], .17, .18, silver);
    }
    roof.block(0, 24.95 + 2.8 * k, 0, 12.52, .34, 12.52, gunmetal);
  }
  for (let i = 0; i < 32; i++) {
    const rim = (j: number, h: number, r: number): Point =>
      [r * Math.cos(j * Math.PI / 16), h, r * Math.sin(j * Math.PI / 16)];
    for (const y of [21.44, 28.51]) {
      roof.beam(rim(i, y, 6.31), rim(i + 1, y, 6.31), .57, 1.37, graphite);
      roof.beam(rim(i, y - .58, 6.51), rim(i + 1, y - .58, 6.51), .28, .16, silver);
    }
    if (i % 2 === 0) roof.beam(rim(i, 21.17, 6.13), rim(i, 22.52, 2.85), .26, .23, gunmetal);
  }
  roof.block(0, 22.05, 0, 8.72, .58, 8.72, coal);
}

export function exhibitionBlackRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  scoreboard(roof);
  const height = (x: number) => 44.5 - .00251 * x * x;
  const xCount = compact ? 8 : 12;
  const pitch = 57.6 / xCount;
  for (let i = -xCount; i < xCount; i++) {
    const x = pitch * i, b = x + pitch;
    roof.sheet([x, height(x), -66.87], [x, height(x), 66.87], [b, height(b), 66.87], [b, height(b), -66.87],
      0x536074, i % 2 ? 0x151826 : 0x1b1b27);
    roof.block(x, height(x) - .35, 0, .46, .63, 133.6, graphite);
    for (const s of sides) roof.sheet([x, height(x), 66.85 * s], [x, 29.6, 66.85 * s],
      [b, 29.6, 66.85 * s], [b, height(b), 66.85 * s], coal, coal);
    for (let j = -5; j <= 5; j++) {
      const z = j * 11.17;
      roof.beam([x, height(x) - 4.77, z], [b, height(b) - 4.77, z], .65, .61, gunmetal);
      roof.beam([x, height(x) - (i % 2 ? .37 : 4.74), z], [b, height(b) - (i % 2 ? 4.74 : .37), z],
        .27, .26, silver);
      roof.block(x, height(x) - 2.56, z, .25, 4.63, .24, graphite);
    }
  }
  for (const s of sides) {
    roof.block(57.49 * s, 33.18, 0, .64, 6.72, 133.7, coal);
    roof.block(0, 38.62, 5.1 * s, 42.8, .56, .65, gunmetal);
    for (const x of [5.1, 13.8, 18.67, 29.5, 42.42]) {
      roof.block(x * s, height(x) - 5.05, 0, .5, .52, 114.22, gunmetal);
    }
    for (const y of [28.22, 29.85]) roof.block(18.67 * s, y, 0, .36, .33, 79.28, gunmetal);
    for (let i = -14; i < 14; i++) {
      const z = i * 2.79;
      roof.beam([18.67 * s, 28.22, z], [18.67 * s, 29.85, z + 2.79], .18, .18, silver);
      if (i % 4 === 0) roof.block(18.67 * s, 34.27, z, .17, 8.99, .17, silver);
      if (i % 3 === 0) {
        roof.block(18.88 * s, 27.08, z, .67, 2.36, 1.21, coal);
        roof.block(18.55 * s, 26.22, z, .64, .25, 1.33, wash(s));
      }
    }
    for (const k of sides) {
      const [x, h, z] = exhibitionBlackBank(s, k);
      const at = (u: number, y: number, d: number): Point => [x + s * d, y, z + s * u];
      floodRack(roof, panel, at, h, 22.45, compact ? 16 : 24, 2, gunmetal);
    }
  }
}
