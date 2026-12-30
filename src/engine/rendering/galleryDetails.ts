import { galleryEdge, standsProfile, type StandFrame } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import type { Point, VenueTrim } from './venueTrim';

/** Trim on the clipped gallery follows the same tangents as the steps. */
export function galleryBand(trim: VenueTrim, frame: StandFrame) {
  return (y: number, d: number, width: number, height: number, colour: number) => {
    const w = galleryEdge(frame.span, d);
    trim.beam(frame.at(-w, y, d), frame.at(w, y, d), width, height, colour, true);
  };
}

/** Give the exposed stair fans real steps from both sides. Extend the
 * tread to the mitre shared with the next stand. The sloping sheet in
 * the terrace mesh remains the underside of these concrete landings. */
export function cornerSteps(trim: VenueTrim, frame: StandFrame,
  style: 'classic-clay' | 'houston-hard' | 'sofia-indoor' | 'malaga-indoor'
    | 'benidorm-clay' | 'belgrade-indoor' | 'birmingham-indoor' | 'glasgow-indoor' | 'queens-grandstand') {
  const { at, span } = frame;
  const { deck, fascia, rows, inset, base, tread, rise } = standsProfile[style];
  const run = (rows - 1) * rise + .16;
  const height = (i: number) => base - .11 + run * i / rows;
  const rear = inset + rows * tread;
  for (const k of [-1, 1]) {
    const inner = k * (span * .5 - .10);
    const tip = (d: number, y: number) => at(k * galleryEdge(span, d), y, d);
    for (let i = 0; i < rows; i++) {
      const a = inset + i * tread, b = a + tread, h = height(i + 1);
      trim.sheet(at(inner, h, a), at(inner, h, b), tip(b, h), tip(a, h), deck, deck);
      trim.sheet(at(inner, h, a), at(inner, height(i), a), tip(a, height(i)), tip(a, h), fascia, fascia);
      if (i % 3 === 0 && k === 1) trim.beam(tip(a, h), tip(a, h + 1.03), .077, .073, 0x788589);
    }
    if (k === 1) trim.beam(tip(inset, height(1) + 1.03), tip(rear, height(rows + 1) + 1.03), .089, .081, 0x9aa6a3);
  }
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
