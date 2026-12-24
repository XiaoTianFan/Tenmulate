import type { Point, ServeSetup, SpeedInput, StreakFit } from './types';

type Sample = Point & { time: number };

/**
 * Locate the second centre along the *outgoing* projected flight. The contact
 * picture's local PTS interval is an upper bound on visible travel, not a
 * measured shutter time. Camera movement and lens correction are already in
 * this path. Work in source pixels so aspect and display zoom cannot bias it.
 */
export function measureStreak(
  input: SpeedInput,
  s: ServeSetup,
  nominal: number,
  path: Sample[],
  precision: number
): StreakFit {
  const { width, height, index } = input;
  const contact = s.contact!,
    end = s.streak!,
    frame = contact.frame;
  const frameSeconds = (index.timestamps[frame + 1] - index.timestamps[frame]) / s.slowdown;
  const displacementPixels = Math.hypot((end.x - contact.x) * width, (end.y - contact.y) * height);
  const noise = Math.hypot(Math.max(contact.radius, precision), Math.max(end.radius, precision));
  const fit: StreakFit = {
    status: 'inconsistent',
    frame,
    frameSeconds,
    displacementPixels,
    nominalFlightSeconds: nominal,
    residualPixels: displacementPixels,
    travelSeconds: null,
    advanceSeconds: 0
  };
  if (displacementPixels < Math.max(2, 2 * noise)) return { ...fit, status: 'too-short' };
  if (!(frameSeconds > 0 && frameSeconds < nominal)) return fit;
  let best = 0;
  for (let i = 1; i < path.length && path[i - 1].time < frameSeconds; i++) {
    const a = path[i - 1],
      b = path[i],
      dt = b.time - a.time;
    const dx = (b.x - a.x) * width,
      dy = (b.y - a.y) * height;
    const x = (end.x - a.x) * width,
      y = (end.y - a.y) * height;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-12) continue;
    const t = Math.max(0, Math.min(1, (frameSeconds - a.time) / dt, (x * dx + y * dy) / l2));
    const residual = Math.hypot(x - t * dx, y - t * dy);
    if (residual < fit.residualPixels) {
      fit.residualPixels = residual;
      best = a.time + t * dt;
    }
  }
  if (!best || fit.residualPixels > Math.min(0.4 * displacementPixels, 2.5 * noise)) return fit;
  // Reference the picture at its centre. Both instants must fit within the
  // frame, so the contact advance belongs to [travel - frame/2, frame/2].
  // Without more observations use the midpoint, retaining full timing error.
  return { ...fit, status: 'used', travelSeconds: best, advanceSeconds: best / 2 };
}

/** Fit phase only inside the exposure window when additional source frames
 * supply timing evidence. A broad midpoint prior breaks depth/curvature ties. */
export function refineAdvance(streak: StreakFit, score: (advance: number) => number) {
  const half = streak.frameSeconds / 2;
  const low = streak.travelSeconds! - half,
    high = half;
  let best = streak.advanceSeconds,
    loss = Infinity;
  const step = (high - low) / 8;
  if (step < 1e-6) return best;
  const evaluate = (advance: number) => {
    const value = score(advance) + ((advance - streak.advanceSeconds) / half) ** 2;
    if (value < loss) {
      loss = value;
      best = advance;
    }
  };
  for (let i = 0; i <= 8; i++) evaluate(low + step * i);
  for (let delta = step / 2; delta > 0.00005; delta /= 2) {
    const around = best;
    evaluate(Math.max(low, around - delta));
    evaluate(Math.min(high, around + delta));
  }
  return best;
}
