import * as THREE from 'three';
import { floodRack, galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { VenueTrim, type Point } from './venueTrim';

const signs = [-1, 1];
const claret = 0x77272e, iron = 0x67646a, charcoal = 0x252330, grey = 0x919294;
const profile = standsProfile['iberian-indoor'];
const rear = profile.inset + profile.rows * profile.tread;

/** Lower red boxes beneath a bank of charcoal seats. The translucent
 * clerestory varies by bay, diffusing light behind the last few rows. */
export function iberianGallery(root: THREE.Group, trim: VenueTrim, compact: boolean, band: Band) {
  const glow = new VenueTrim();
  band(trim, -.21, 2.51, .18, .19, 0x4c5734);
  band(trim, 16.62, 12.13, .34, .67, claret);
  band(trim, 16.6, 12.52, .39, .14, 0xe7dbc1);
  for (const frame of galleryFrames('iberian-indoor')) {
    const { at, span, side, end } = frame;
    const strip = galleryBand(trim, frame);
    strip(12.88, .15, .43, 2.09, 0x421d29);
    strip(14.04, .08, 1.82, .36, claret);
    strip(14.38, -.73, .26, .61, 0x9b3033);
    strip(14.74, -.75, .28, .083, 0xc8a676);
    strip(13.07, -.14, .051, 1.43, charcoal);
    // Recessed exits and short portico lights at the upper aisle.
    const n = Math.ceil(span / 4.3);
    for (let i = 0; i < n; i++) {
      const t = span * ((i + .5) / n - .5);
      trim.beam(at(t - 1.24, 12.84, -.21), at(t + 1.24, 12.84, -.21), .24, 2.04, claret);
      glow.beam(at(t - .59, 13.72, -.38), at(t + .59, 13.72, -.38), .075, .10, 0xffcf84);
    }
    strip(16.37, rear + .35, .56, 15.5, 0x242531);
    strip(24.39, rear + .39, 1.29, .51, iron);
    const w = galleryEdge(span, rear + .14);
    const bays = Math.round(w / (compact ? 2.36 : 1.59));
    const pane = 2 * w / bays;
    for (let i = 0; i < bays; i++) {
      const t = -w + i * pane;
      const color = side ? i % 3 === 1 ? 0xded7d3 : 0xc5c0c0 : end ? 0xb2b0b3 : 0xd8d5d5;
      glow.beam(at(t, 26.4, rear + .22), at(t + pane, 26.4, rear + .22), .12, 4.17, color);
      trim.beam(at(t, 24.15, rear + .12), at(t, 28.69, rear + .12), .14, .16, iron);
      if (i % 4 === 0) trim.beam(at(t, 24.25, rear), at(t + pane * 2, 28.44, rear), .19, .19, grey);
    }
    strip(26.25, rear + .12, .08, .063, charcoal);
    strip(29.1, rear, 1.47, 1.45, charcoal);
    if (end) {
      trim.beam(at(-5.41, 25.82, rear - .35), at(5.41, 25.82, rear - .35),
        .59, 4.65, 0x191c28, true);
      for (const s of signs) trim.beam(at(s * 4.09, 27.94, rear - .38),
        at(s * 4.09, 28.53, rear - .38), .18, .24, grey);
    }
  }
  // A continuous trough carries pale flowers above the low blue wall.
  for (const s of signs) {
    for (const [x, z, step, count] of [[13.99 * s, -8.97, .21, 86], [13.99 * s, -14.9, .21, 12],
      [13.99 * s, 12.39, .21, 12]]) {
      trim.beam([x, 2.42, z], [x, 2.42, z + step * count], .35, .26, 0x32384b, true);
      for (let j = 0; j < count; j += compact ? 2 : 1) {
        const y = 2.61 + .047 * Math.cos(j * 7.36);
        trim.block(x - .085 * s, y, z + j * step, .28, .17, compact ? .42 : .23, j % 3 ? 0xdad9be : 0xbfbf9a);
        if (!compact) trim.block(x - .21 * s, y - .034, z + (j + .41) * step, .092, .16, .11, 0x54723d);
      }
    }
  }
  glow.install(root, false, 'Diffused clerestory');
}

const ringRadius = 19.4;
const spokes = 24;
function radial(angle: number, radius: number, y: number): Point {
  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
}
export function iberianBank(sx: number, sz: number): Point {
  return [sx * ringRadius * Math.SQRT1_2, 23.42, sz * ringRadius * Math.SQRT1_2];
}

/** Spoked roof with a shallow lantern, a three-dimensional compression
 * ring and an independent lower lighting catwalk. */
export function iberianRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  const extent = (a: number) => {
    const x = Math.abs(Math.cos(a)), z = Math.abs(Math.sin(a));
    const cut = profile.cut + rear * (2 - Math.SQRT2);
    return 1 / Math.max(x / (profile.x + rear), z / (profile.z + rear),
      (x + z) / (profile.x + profile.z + 2 * rear - cut));
  };
  const reach = (a: number, y: number, d = 0) => radial(a, extent(a) + d, y);
  const rim = (a: number, d = 0, h = 0) => radial(a, 22.55 + d, 29.6 + h);
  const iris = (a: number, r: number) => radial(a, r, 32.2 - .09 * r);
  const step = Math.PI * 2 / spokes;
  roof.block(0, 31.87, 0, 4.42, .62, 4.42, grey);
  for (let n = 0; n < spokes; n++) {
    const a = n * step, b = (n + 1) * step;
    // Centre bays have their own cross ties and painted ceiling panels.
    roof.sheet(iris(a, 1.94), iris(b, 1.94), iris(b, 22.59), iris(a, 22.59), 0x5c5961, 0x494953);
    roof.beam(iris(a, 1.88), iris(a, 22.71), .46, .95, 0x888688);
    for (const r of [1.92, 4.11, 6.3, 8.72, 11.15, 13.55, 16.04, 18.73, 21.64]) {
      roof.beam(iris(a, r), iris(b, r), .36, .72, 0x898887);
    }
    roof.beam(rim(a), rim(b), 2.34, 1.41, iron);
    roof.beam(rim(a, -.96, -2.22), rim(b, -.96, -2.22), .27, .29, grey);
    roof.beam(rim(a, .96, -2.22), rim(b, .96, -2.22), .27, .29, iron);
    for (const s of signs) {
      roof.beam(rim(a, s, -2.22), rim(a + .5 * step, s, -.56), .19, .19, grey);
      roof.beam(rim(b, s, -2.22), rim(a + .5 * step, s, -.56), .19, .19, grey);
    }
    roof.sheet(rim(a), rim(b), reach(b, 29.55, 2.44), reach(a, 29.55, 2.44), 0x443f46, 0x403e47);
    roof.beam(rim(a), reach(a, 29.39), .31, .58, iron);
    roof.beam(rim(a, 1, -2.22), reach(a, 27.89), .26, .38, grey);
    roof.beam(rim(a, 1, -2.22), reach(b, 29.39), .24, .27, iron);
    if (!compact) roof.beam(rim(b, 1, -2.22), reach(a, 29.39), .18, .19, grey);
    roof.beam(reach(a, 28.81), reach(b, 28.81), 1.27, 1.71, iron);
    const rack = (u: number, y: number, d: number): Point => [
      (ringRadius + d) * Math.cos(a) - Math.sin(a) * u,
      y, (ringRadius + d) * Math.sin(a) + Math.cos(a) * u,
    ];
    roof.beam(rim(a, -.96, -2.22), rack(0, 24.06, .36), .21, .18, grey);
    roof.beam(radial(a, 19.68, 24), radial(b, 19.68, 24), .46, .52, iron);
    roof.beam(radial(a, 19.68, 25), radial(b, 19.68, 25), .16, .17, grey);
    roof.beam(rack(0, 24.06, .36), rack(0, 25.18, .36), .13, .16, grey);
    floodRack(roof, panel, rack, 23.42, 3.51, compact ? 3 : 5);
    if (n % 2 === 0) {
      const r = extent(a) - 5.45;
      roof.beam(radial(a, r, 27.16), radial(a, r, 28.82), .18, .18, grey);
      const p = radial(a, r, 27.32);
      floodRack(roof, panel, (u, y, d) => [p[0] - Math.sin(a) * u + d * Math.cos(a),
        y, p[2] + Math.cos(a) * u + d * Math.sin(a)], 27.32, 3.77, 4);
    }
  }
}
