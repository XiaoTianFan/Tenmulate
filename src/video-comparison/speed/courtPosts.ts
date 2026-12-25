import type { Paint } from './courtPaint';
import type { Line, Point } from './types';

/**
 * A post needs three separate pieces of evidence: a contrasting narrow
 * upright, the tape arriving on its court side and a visible end at floor
 * level. Do not promote the projected dimensions themselves to measurements.
 */
export function netPost(
  { grey, width, height }: Paint,
  foot: Point,
  expected: number,
  tilt: number,
  side: number
): Line | undefined {
  const unit = Math.max(2, Math.round(expected * 0.085));
  if (
    expected < 18 ||
    foot.y < expected * 1.28 ||
    foot.y > height - 3 * unit ||
    foot.x < 5 * unit ||
    foot.x > width - 5 * unit
  )
    return;
  const at = (x: number, y: number) => {
    const i = Math.round(x),
      j = Math.round(y);
    return i < 0 || j < 0 || i >= width || j >= height ? NaN : grey[i + j * width];
  };
  const end = (x: number, y: number, upper: boolean) => {
    let sum = 0;
    for (let i = 2; i <= 9; i++) {
      const k = i * unit * side;
      const row = y + k * tilt + (upper ? i * unit * 0.022 : 0);
      const center = at(x + k, row),
        up = at(x + k, row - unit),
        down = at(x + k, row + unit);
      sum += Math.min(65, upper ? center - Math.max(up, down) : Math.min(up, down) - center);
    }
    return sum / 8;
  };
  let best = 32,
    pair: Line | undefined;
  for (let shift = -unit; shift <= unit; shift++) {
    const x = foot.x + shift;
    let baseScore = -Infinity,
      by = foot.y;
    for (let j = -unit; j <= unit; j++) {
      const score = end(x, foot.y + j, false) - Math.abs(j);
      if (score > baseScore) {
        baseScore = score;
        by = foot.y + j;
      }
    }
    if (baseScore < 9) continue;
    for (let lean = -unit; lean <= unit; lean++) {
      const tx = x + expected * tilt + lean;
      let tapeScore = -Infinity,
        ty = 0;
      for (let j = -unit; j <= unit; j++) {
        const y = by - expected + j;
        const score = end(tx, y, true) - Math.abs(j);
        if (score > tapeScore) {
          tapeScore = score;
          ty = y;
        }
      }
      if (tapeScore < 10) continue;
      let contrast = 0,
        visible = 0;
      for (let i = 1; i <= 16; i++) {
        const f = i / 17,
          col = x + f * (tx - x),
          row = by + f * (ty - by);
        const light = Math.min(at(col - 2 * unit, row), at(col + 2 * unit, row)) - at(col, row);
        contrast += Math.max(-20, Math.min(70, light));
        if (light > 9) visible++;
      }
      const score = contrast / 16 + 0.5 * (tapeScore + baseScore) - 1.2 * Math.abs(shift) - Math.abs(lean);
      if (score > best && visible >= 12 && at(x, by + unit * 2) > at(x, by - unit) + 9) {
        best = score;
        pair = [
          { x: tx, y: ty },
          { x, y: by }
        ];
      }
    }
  }
  return pair;
}
