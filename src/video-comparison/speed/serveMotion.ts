/** Short-lived pixels stay inside a worker. A frame contributes a small set
 * of moving highlights, not a bitmap, to the shot search. */
import type { Point } from './types';

export type Spot = Point & { strength: number; yellow: number };
export type Observation = { frame: number; time: number; change: number; spots: Spot[] };
type Image = Pick<ImageData, 'data' | 'width' | 'height'>;
type Sample = { frame: number; time: number; change: number; pixels: Uint8ClampedArray };

/** Moving yellow/white highlights against two neighbours. Chroma *changes*
 * preserve weak, motion-blurred balls against blue paint and the net mesh. */
function peaks(
  previous: Sample,
  current: Sample,
  next: Sample,
  width: number,
  height: number,
  field: Int16Array
) {
  const a = previous.pixels,
    b = current.pixels,
    c = next.pixels;
  for (let j = 0, i = 0; j < field.length; j++, i += 4) {
    const g = b[i + 1];
    if (g < 52) {
      field[j] = 0;
      continue;
    }
    const dr = 2 * b[i] - a[i] - c[i],
      dg = 2 * g - a[i + 1] - c[i + 1],
      db = 2 * b[i + 2] - a[i + 2] - c[i + 2];
    const dark = Math.min(a[i + 1], c[i + 1]) - g;
    const chroma = 2 * dr + 3 * dg - 5 * db;
    const light = dr + 2 * dg + db;
    // Reward gaining yellow in flight, but keep white highlights in
    // compressed footage. Static lines and the old ball shadow score zero.
    // Against a backlit roof the ball can be a dark silhouette. Both
    // neighbours must be brighter, otherwise the ball's old position
    // creates two false highlights one temporal radius away.
    field[j] =
      dark > 28 && g + dark > 155
        ? Math.round(dark * 0.91)
        : chroma > 65 || light > 115
          ? Math.max(0, (chroma * 2 + light) >> 4)
          : 0;
  }
  const local = (i: number) => field[i - 1] + field[i] + field[i + 1] + field[i - width] + field[i + width];
  const candidates: Spot[] = [];
  for (let j = width * 6; j < field.length - width * 6; j++) {
    if (field[j] < 11) continue;
    const x = j % width;
    if (x < 6 || x >= width - 6) continue;
    const v = local(j);
    if (v < 65 || v < local(j - 1) || v <= local(j + 1) || v < local(j - width) || v <= local(j + width))
      continue;
    const i = j * 4,
      r = b[i],
      g = b[i + 1],
      blue = b[i + 2];
    if (g + 26 < r) continue;
    const yellow = Math.min(1, Math.max(0, (g - blue + 0.35 * (g - r) + 12) / 80));
    const silhouette = Math.min(a[i + 1], c[i + 1]) - g > 28 && Math.min(a[i + 1], c[i + 1]) > 155;
    const strength = v * (silhouette ? 1.1 : 0.35 + yellow * 1.15);
    // A global change or heavy noise cannot isolate an individual ball.
    if (candidates.length >= 12000) return [];
    candidates.push({ x, y: (j - x) / width, strength, yellow });
  }
  candidates.sort((a, b) => b.strength - a.strength);
  const selected: Spot[] = [];
  for (const p of candidates) {
    if (selected.some((q) => Math.abs(q.x - p.x) < 8 && Math.abs(q.y - p.y) < 8)) continue;
    const j = p.y * width + p.x,
      threshold = field[j] * 0.27;
    let mass = 0,
      dx = 0,
      dy = 0;
    for (let v = -6; v <= 6; v++)
      for (let u = -6; u <= 6; u++) {
        const value = field[j + u + v * width];
        if (value > threshold && u * u + v * v <= 40) {
          mass += value;
          dx += value * u;
          dy += value * v;
        }
      }
    if (mass)
      selected.push({
        x: p.x + 0.5 + dx / mass,
        y: p.y + 0.5 + dy / mass,
        strength: Math.round(p.strength),
        yellow: p.yellow
      });
    if (selected.length >= 80) break;
  }
  return selected;
}

export class ServeMotion {
  private frames: Sample[] = [];
  private readonly field: Int16Array;
  readonly observations: Observation[] = [];
  constructor(
    readonly width: number,
    readonly height: number
  ) {
    this.field = new Int16Array(width * height);
  }
  add(frame: number, time: number, image: Image) {
    const { width, height } = this;
    if (image.width !== width || image.height !== height || image.data.length !== width * height * 4)
      throw new Error('The picture size changed during detection.');
    const pixels = image.data,
      prior = this.frames.at(-1);
    let changed = 0;
    if (prior)
      for (let y = 2; y < height; y += 5)
        for (let i = (y * width + 2) * 4; i < 4 * (y + 1) * width; i += 20) {
          if (Math.abs(prior.pixels[i + 1] - pixels[i + 1]) > 20) changed++;
        }
    this.frames.push({ frame, time, pixels, change: (changed * 25) / (width * height) });
    if (this.frames.length >= 5) {
      const [before, , current, , after] = this.frames;
      const spots = peaks(before, current, after, width, height, this.field);
      this.observations.push({ frame: current.frame, time: current.time, change: current.change, spots });
      this.frames.shift();
    }
  }
}
