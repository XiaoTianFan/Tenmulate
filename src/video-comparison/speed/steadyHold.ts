import type { Point } from './types';

const HOLD_MS = 5000;
const STILL_RADIUS_PX = 2;

/** Small touch jitter is allowed, but cumulative drift restarts the dwell.
 * Screen coordinates control timing; the last exact image point is confirmed. */
export function createSteadyHold(confirm: (point: Point) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let anchor: Point | null = null;
  let latest: Point | null = null;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    anchor = latest = null;
  };
  const start = (screen: Point, point: Point) => {
    cancel();
    anchor = screen;
    latest = point;
    timer = setTimeout(() => {
      const selected = latest;
      cancel(); // A held pointer can confirm only once, even if it moves again.
      if (selected) confirm(selected);
    }, HOLD_MS);
  };
  return {
    start,
    move(screen: Point, point: Point) {
      if (!anchor) return;
      if (Math.hypot(screen.x - anchor.x, screen.y - anchor.y) > STILL_RADIUS_PX)
        start(screen, point);
      else latest = point;
    },
    cancel
  };
}
