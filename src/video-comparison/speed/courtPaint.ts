import type { Point } from './types';

export type Stripe = { nx: number; ny: number; r: number; votes: number };
type Ridge = Point & { weight: number };
export type Paint = {
  width: number;
  height: number;
  grey: Uint8Array;
  mask: Uint8Array;
  ridges: Ridge[];
};

// A line has darker material on BOTH sides. The contrast test is local: a
// one-pixel grey service line behind the net can be dimmer than the near court.
export function courtPaint({ data, width, height }: ImageData): Paint {
  const grey = new Uint8Array(width * height),
    mask = new Uint8Array(grey.length);
  const ridges: Ridge[] = [];
  for (let i = 0, j = 0; i < grey.length; i++, j += 4)
    grey[i] = (data[j] + 2 * data[j + 1] + data[j + 2]) >> 2;
  function response(i: number, step: number) {
    const l = grey[i];
    if (l < grey[i - step] || l <= grey[i + step]) return 0;
    let score = 0;
    for (let d = 2; d <= 8; d *= 2) {
      const a = grey[i - d * step],
        b = grey[i + d * step];
      score = Math.max(score, l - Math.max(a, b) - 0.14 * Math.abs(a - b) - d);
    }
    return score;
  }
  for (let y = 8; y < height - 8; y++) {
    for (let x = 8, i = y * width + x; x < width - 8; x++, i++) {
      if (grey[i] < 54) continue;
      const v = response(i, width),
        h = response(i, 1);
      if (Math.max(v, h) < 9) continue;
      // A broad painted stripe can have a flat top. Use the centre of its
      // contrast mass rather than the brighter edge for the subpixel fit.
      const step = v >= h ? width : 1;
      const base = Math.max(grey[i - 5 * step], grey[i + 5 * step], grey[i] - Math.max(v, h) - 3);
      let sum = 0,
        delta = 0;
      for (let j = -4; j <= 4; j++) {
        const w = Math.max(0, grey[i + j * step] - base);
        sum += w;
        delta += w * j;
      }
      const offset = sum > 0 ? delta / sum : 0;
      const px = x + (step === 1 ? offset : 0),
        py = y + (step === 1 ? 0 : offset);
      const weight = Math.min(1, 0.32 + Math.max(h, v) / 55);
      const k = Math.round(py) * width + Math.round(px);
      mask[k] = Math.max(mask[k], Math.round(weight * 255));
      ridges.push({ x: px, y: py, weight });
    }
  }
  // Suppress high-frequency texture (stands, fences, text). Court markings
  // form isolated bands, even when individually dimmer than those distractors.
  const cols = Math.ceil(width / 16);
  const density = new Uint16Array(cols * Math.ceil(height / 16));
  const cell = (p: Point) => (p.y >> 4) * cols + (p.x >> 4);
  for (const p of ridges) density[cell(p)]++;
  for (const p of ridges) p.weight *= Math.min(1, 25 / density[cell(p)]);
  return { width, height, grey, mask, ridges };
}

export function intersect(a: Stripe, b: Stripe): Point {
  const det = a.nx * b.ny - b.nx * a.ny;
  return { x: (a.r * b.ny - b.r * a.ny) / det, y: (a.nx * b.r - b.nx * a.r) / det };
}

// Refine a quantised normal with orthogonal weighted least squares. Coordinates
// are in pixels, including for portrait input. No near-vertical slope division.
function refine(ridges: Ridge[], seed: Stripe) {
  let { nx, ny, r } = seed;
  let votes = 0;
  for (const radius of [3, 1.8, 1.35]) {
    let x = 0,
      y = 0,
      xx = 0,
      yy = 0,
      xy = 0;
    votes = 0;
    for (const p of ridges) {
      const d = Math.abs(nx * p.x + ny * p.y - r);
      if (d >= radius) continue;
      const w = p.weight * (1 - 0.65 * (d / radius) ** 2);
      votes += w;
      x += w * p.x;
      y += w * p.y;
      xx += w * p.x * p.x;
      yy += w * p.y * p.y;
      xy += w * p.x * p.y;
    }
    if (votes < 12) return seed;
    x /= votes;
    y /= votes;
    const theta = 0.5 * Math.atan2(2 * (xy / votes - x * y), (xx - yy) / votes - x * x + y * y);
    nx = -Math.sin(theta);
    ny = Math.cos(theta);
    r = nx * x + ny * y;
  }
  return { nx, ny, r, votes };
}

/** Bounded, deterministic normal voting. Keep weaker short lines in a separate
 * orientation pool so a busy fence or a scoreboard cannot take every slot. */
export function courtStripes({ width, height, ridges: all }: Paint) {
  const ridges = all.filter((p) => p.y > 0.21 * height && p.weight > 0.26);
  const across: Stripe[] = [],
    sides: Stripe[] = [];
  const half = Math.ceil(Math.hypot(width, height) / 3.2) + 2;
  const bins = new Float32Array(half * 2 + 1);
  const stride = Math.max(1, ridges.length / 17000);
  const peaks: Stripe[] = [];
  for (let k = -300; k < 300; k++) {
    const theta = (Math.PI * k) / 600;
    const nx = -Math.sin(theta),
      ny = Math.cos(theta);
    const origin = (nx * width + ny * height) * 0.5;
    bins.fill(0);
    for (let j = 0; j < ridges.length; j += stride) {
      const p = ridges[Math.floor(j)];
      const b = Math.round((nx * p.x + ny * p.y - origin) / 1.6) + half;
      bins[b] += p.weight;
    }
    for (let i = 1; i < bins.length - 1; i++) {
      if (bins[i] < bins[i - 1] || bins[i] <= bins[i + 1]) continue;
      const votes = (bins[i] + 0.45 * (bins[i - 1] + bins[i + 1])) * stride;
      if (votes > Math.max(25, width * 0.048)) peaks.push({ nx, ny, r: (i - half) * 1.6 + origin, votes });
    }
  }
  peaks.sort((a, b) => b.votes - a.votes);
  for (const peak of peaks.slice(0, 380)) {
    const group = Math.abs(peak.nx) < 0.15 ? across : sides;
    if (group === sides) {
      const x = (peak.r - peak.ny * height * 0.68) / peak.nx;
      if (x < -0.45 * width || x > width * 1.45) continue;
    }
    const similar = (line: Stripe) =>
      group.some((s) => {
        if (Math.abs(s.nx * line.ny - line.nx * s.ny) > 0.035) return false;
        const sign = s.nx * line.nx + s.ny * line.ny > 0 ? 1 : -1;
        return (
          Math.abs(
            s.r - sign * line.r - ((s.nx - sign * line.nx) * width + (s.ny - sign * line.ny) * height) / 2
          ) < 6
        );
      });
    if (group.length >= 14 || similar(peak)) continue;
    const fitted = refine(ridges, peak);
    if (fitted.votes >= Math.max(22, width * 0.047) && !similar(fitted)) group.push(fitted);
    if (across.length === 14 && sides.length === 14) break;
  }
  return { across, sides };
}
