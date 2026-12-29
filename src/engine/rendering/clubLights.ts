import { floodRack } from './galleryDetails';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

/** Split the tower at the maintenance platform. The rooted column stays
 * with the stand, while the heads follow the lighting cutaway. */
export function clubLights(x: number, z: number, h: number, count: number, steel: number) {
  const sides = [-1, 1];
  const distance = Math.hypot(x, z), dx = x / distance, dz = z / distance;
  const bank = (sx: number, sz: number): Point => [x * sx, h, z * sz];
  const frame = (sx: number, sz: number) => (u: number, y: number, d: number): Point =>
    [sx * (x + d * dx) - u * sz * dz, y, sz * (z + d * dz) + u * sx * dx];
  const masts = (trim: VenueTrim) => {
    for (const sx of sides) for (const sz of sides) {
      const at = frame(sx, sz);
      trim.beam(at(0, -.2, .88), at(0, 16, .88), .49, .54, steel, true);
      trim.beam(at(0, -.2, .88), at(0, 1.22, .88), .98, .98, 0x92938e, true);
      trim.beam(at(-.91, 15.96, .88), at(.91, 15.96, .88), 1.62, .17, steel, true);
      for (const s of sides) trim.beam(at(0, 14.23, .88), at(s * .84, 15.96, .88), .12, .15, steel);
    }
  };
  const rig = (roof: VenueTrim, compact: boolean, panel: LampPanel) => {
    for (const sx of sides) for (const sz of sides) {
      const at = frame(sx, sz), half = count * .44;
      roof.beam(at(0, 15.94, .88), at(0, h + .6, .88), .34, .38, steel, true);
      roof.beam(at(-half, h - .84, .77), at(half, h - .84, .77), .84, .14, steel, true);
      for (const s of sides) {
        roof.beam(at(0, h - 3.15, .88), at(s * half * .8, h - .84, .77), .14, .15, steel);
        if (!compact) roof.beam(at(s * half * .8, h - .84, .77), at(s * half * .8, h + .6, .57), .09, .12, steel);
      }
      floodRack(roof, panel, at, h, 2 * half, count, 2);
    }
  };
  return { bank, masts, rig };
}
