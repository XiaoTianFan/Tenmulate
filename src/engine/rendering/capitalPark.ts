import { floodRack, galleryBand } from './galleryDetails';
import { cornerFrame, galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';
import { clubCourts, treeRow } from './venueGrounds';

const signs = [-1, 1];
const azure = 0x1763a2, blue = 0x164b78, slate = 0x273c50, zinc = 0xafb8be, sill = 0xf6f2e8;
const profile = standsProfile['capital-hard'];
const rear = profile.inset + profile.rows * profile.tread;
const top = profile.base + (profile.rows - 1) * profile.rise;
const poleX = 34.8, poleZ = 43.8;

/** Lawn paths, distant practice courts and the forest rim around a
 * two-level summer stadium. The shallow loge is open to the air. */
export function capitalGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.82, 0, 350, .56, 340, 0x527447);
  trim.block(0, -.34, 0, 114, .32, 132, 0xa6aa9d);
  for (const s of signs) {
    clubCourts(trim, 81 * s, 18, 2, 0x38537a, 0x254637);
    trim.block(0, -.38, s * 70, 203, .22, 4.9, 0xbbbaae);
    treeRow(trim, compact, -82, s * 81, 11.7, 0, 15, 5.45);
    treeRow(trim, compact, 64 * s, -63, 0, 9.28, 6, 5.27);
    treeRow(trim, compact, s * 61, 46, 0, 8.1, 4, 4.72);
    treeRow(trim, compact, s * 109, -47, 0, 11.93, 10, 5.63);
    trim.block(s * 55, -.34, 0, 4.6, .26, 151, 0xc5c1b3);
    for (const k of signs) {
      const x = s * poleX, z = k * poleZ;
      trim.block(x, 9.2, z, .69, 18.88, .69, zinc);
      trim.block(x, .44, z, 1.37, 1.52, 1.37, 0xb8b8b0);
      for (const y of [9.8, 17.7]) trim.block(x, y, z, .8, .27, .8, slate);
      for (const t of [-3, 3]) {
        trim.block(19.77 * s + t, 10.02, 56.25 * k, .35, 20.57, .35, zinc);
        trim.beam([19.77 * s + t, 10.68, 56.25 * k], [19.77 * s - t, 19.74, 56.25 * k], .24, .22, zinc);
      }
    }
  }
  band(trim, -.26, 2.4, .18, .16, azure);
  band(trim, 16.54, 12.14, .22, .59, blue);
  band(trim, 16.51, 12.49, .26, .09, zinc);
  for (const frame of galleryFrames('capital-hard')) {
    const { at, span, side, end } = frame;
    const strip = galleryBand(trim, frame);
    strip(12.97, 1.61, .41, 2.58, slate);
    strip(14.59, -.46, 3.93, .36, zinc);
    strip(14.98, -2.31, .3, 1.22, azure);
    strip(15.57, -2.36, .4, .11, blue);
    strip(15.83, -2.36, .12, .055, sill);
    const count = Math.ceil(span / 4.4), w = galleryEdge(span, -2.35);
    for (let i = 0; i < count; i++) {
      const t = w * (2 * i / count - 1);
      trim.beam(at(t, 11.73, -.05), at(t, 14.52, -.05), .19, .23, azure);
      trim.beam(at(t, 15.51, -2.35), at(t, 15.85, -2.35), .055, .055, blue);
      trim.beam(at(t, 13.15, -.05), at(t, 14.45, -1.94), .13, .15, blue);
      if (!compact) {
        trim.beam(at(t + .2, 14.41, -.7), at(t + 2.51, 14.41, -.7), .19, .08, sill);
        trim.beam(at(t + .09, 12.22, -.42), at(t + 2.69, 12.22, -.42), .43, .74, 0x495465);
      }
    }
    // Narrow flags and boundary screens in the stepped skyline.
    const back = galleryEdge(span, rear);
    strip(top + 1.58, rear + .02, .11, .41, blue);
    const m = side || end ? 6 : 3;
    for (let i = 0; i < m; i++) {
      const t = ((2 * i + 1) / m - 1) * back;
      if ((end && Math.abs(t) < 17) || (side && Math.abs(t) < 5)) continue;
      trim.beam(at(t, top + 1.3, rear), at(t, top + 3.59, rear), .069, .069, zinc);
      const flag = i % 2 ? sill : 0xdb6553;
      trim.sheet(at(t, top + 3.55, rear), at(t + 1.19, top + 3.36, rear + .36),
        at(t + 1.06, top + 2.74, rear + .34), at(t, top + 2.83, rear), flag, flag);
    }
    if (side) {
      const y = 24.04;
      trim.beam(at(-4.37, y, rear - .06), at(4.37, y, rear - .06), .52, 3.94, slate, true);
      for (const s of signs) trim.beam(at(s * 2.86, 20.74, rear + .16), at(s * 2.86, y, rear + .16), .22, .21, blue);
    }
  }
}

const bank = (sx: number, sz: number) => cornerFrame(sx, sz, poleX, poleZ, .69);
export function capitalBank(sx: number, sz: number): Point {
  return bank(sx, sz)(0, 34, -.94);
}

/** Four freestanding flood towers and short navy broadcast awnings.
 * Preserve a clear sky over the sideline bleachers and both baselines. */
export function capitalRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const s of signs) {
    for (const k of signs) {
      const at = bank(s, k);
      roof.beam(at(0, 18.55), at(0, 34.98), .69, .69, zinc);
      roof.beam(at(-4.32, 32.94), at(4.32, 32.94), 1.83, .15, slate, true);
      for (const side of signs) {
        roof.beam(at(0, 30.76), at(3.44 * side, 32.92), .16, .14, zinc);
        roof.beam(at(3.44 * side, 32.97), at(3.44 * side, 34.45, -.59), .16, .14, zinc);
      }
      for (let y = 20; y < 32; y += compact ? 1.4 : .7) {
        roof.beam(at(-.36, y, .41), at(.36, y, .41), .076, .067, slate);
      }
      floodRack(roof, panel, (u, y, d) => at(u, y, d - .93), 34, 8.29, compact ? 5 : 8, 3);
    }
    // The TV position occupies the rear centre section alone.
    const z = s * (profile.z + rear);
    roof.block(0, 23.99, z, 30.2, .24, 6.47, blue);
    roof.block(0, 23.68, z - s * 3.11, 30.3, .92, .21, azure);
    roof.block(0, 23.41, z - s * 3.24, 30.34, .088, .10, sill);
    roof.block(0, 22.33, z + s * 2.17, 13.42, 2.86, .24, 0x323c4c);
    roof.block(0, 20.88, z + s * 1.23, 30.17, .43, 2.83, blue);
    for (let i = -4; i <= 4; i++) {
      const x = 3.71 * i;
      roof.block(x, 22.25, z, .137, 3.42, .137, blue);
      roof.beam([x, 22.53, z], [x, 23.91, z - s * 3.09], .132, .146, blue);
      roof.block(x, 24.14, z, .085, .083, 6.42, zinc);
    }
    // Corner hospitality tents remain visually distinct from the awning.
    for (const k of signs) {
      const x = k * 19.77, tz = z + 3.16 * s;
      roof.block(x, 21.55, tz, 7.5, 2.31, 4.58, sill);
      roof.block(x, 21.72, tz - s * 2.28, 6.85, 1.24, .16, slate);
      roof.block(x, 20.32, tz, 7.92, .33, 5.05, blue);
      roof.beam([x, 20.32, tz], [k * 14.31, 20.32, z], .46, .55, blue);
      for (const edge of signs) {
        const u = x + edge * 3.99;
        roof.sheet([x, 24.98, tz - 2.54], [x, 24.98, tz + 2.54], [u, 22.56, tz + 2.54],
          [u, 22.56, tz - 2.54], sill, sill);
        roof.sheet([x, 24.98, tz + edge * 2.31], [x, 24.98, tz + edge * 2.31],
          [x + 3.9, 22.56, tz + edge * 2.31], [x - 3.9, 22.56, tz + edge * 2.31], sill, sill);
      }
    }
  }
}
