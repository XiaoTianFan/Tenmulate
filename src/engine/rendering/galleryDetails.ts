import { galleryEdge, type StandFrame } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

/** Trim on the clipped gallery follows the same tangents as the steps. */
export function galleryBand(trim: VenueTrim, frame: StandFrame) {
  return (y: number, d: number, width: number, height: number, colour: number) => {
    const w = galleryEdge(frame.span, d);
    trim.beam(frame.at(-w, y, d), frame.at(w, y, d), width, height, colour, true);
  };
}

/** One rack of lamps, in the same coordinates as the four light anchors.
 * Positive depth points out of the stadium. U increases to camera right
 * when looking out at the lamps. Mount the diffusers just ahead of the rim. */
export function floodRack(roof: VenueTrim, panel: LampPanel, at: (u: number, y: number, d: number) => Point,
  height: number, span: number, count: number, rows = 1, colour = 0x36404a) {
  const half = span / 2, spacing = span / count;
  roof.beam(at(-half, height, .29), at(half, height, .29), .55, rows * .68 + .11, colour, true);
  for (let j = 0; j < rows; j++) {
    const y = height + (j - (rows - 1) / 2) * .68;
    for (let i = 0; i < count; i++) {
      const u = spacing * (i + .5) - half, w = spacing * .452;
      roof.beam(at(u - w, y, .012), at(u + w, y, .012), .038, .56, 0xb1bcc3, true);
      panel(at(u - w, y - .235, -.012), at(u + w, y + .235, -.012), 3.8, 1.84);
    }
  }
}
