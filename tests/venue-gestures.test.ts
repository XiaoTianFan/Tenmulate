import { describe, expect, it } from 'vitest';
import { bindVenueGestures, reviewCamera } from '../src/engine/rendering/venueGestures';

const start = { eyeHeight: 7, behindBaseline: 10, lateral: 16, yaw: -35, pitch: -5, fov: 87 };

function fixture() {
  const canvas = Object.assign(new EventTarget(), { setPointerCapture() {}, clientHeight: 820 });
  let view = start;
  const stop = bindVenueGestures(canvas as unknown as HTMLCanvasElement, (dx, dy, scale) => {
    view = reviewCamera(view, dx, dy, scale);
  });
  const pointer = (type: string, pointerId: number, clientX: number, clientY = 100, button = 0) =>
    canvas.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY, button }));
  return { pointer, canvas, stop, view: () => view };
}

describe('venue inspection camera', () => {
  it('zooms about the same viewing direction and clamps extreme fields of view', () => {
    const near = reviewCamera(start, 0, 0, 2);
    expect(near.yaw).toBe(start.yaw);
    expect(near.pitch).toBe(start.pitch);
    expect(Math.tan(near.fov * Math.PI / 360)).toBeCloseTo(Math.tan(start.fov * Math.PI / 360) / 2, 10);
    expect(reviewCamera(near, 0, 0, .5).fov).toBeCloseTo(start.fov, 10);
    expect(reviewCamera(start, 0, 600, .01)).toMatchObject({ fov: 115, pitch: 89 });
    expect(reviewCamera(start, 0, -600, 100)).toMatchObject({ fov: 25, pitch: -89 });
  });

  it('continues panning from the remaining finger after either touch releases', () => {
    for (const [release, remaining] of [[1, 2], [2, 1]] as const) {
      const { pointer, view, stop } = fixture();
      pointer('pointerdown', 1, 200);
      pointer('pointerdown', 2, 300);
      pointer('pointermove', 1, 150);
      pointer('pointermove', 2, 350);
      const pinch = reviewCamera(start, 0, 0, 2);
      expect(view().fov).toBeCloseTo(pinch.fov, 10);
      expect(view().yaw).toBe(start.yaw);
      pointer('pointerup', release, 0);
      pointer('pointermove', remaining, (remaining === 1 ? 150 : 350) + 3);
      expect(view().yaw).toBeCloseTo(reviewCamera(pinch, 3, 0, 1).yaw, 10);
      stop();
    }
  });

  it('ignores stale and uncaptured pointers, and releases the wheel on disposal', () => {
    const { pointer, view, canvas, stop } = fixture();
    pointer('pointerdown', 5, 10, 20, 2);
    pointer('pointermove', 5, 50);
    for (const end of ['lostpointercapture', 'pointercancel']) {
      pointer('pointerdown', 3, 100);
      pointer(end, 3, 100);
      pointer('pointermove', 3, 200);
    }
    expect(view()).toEqual(start);
    const wheel = () => canvas.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaY: -4, deltaMode: 1 }));
    expect(wheel()).toBe(false);
    const zoomed = view();
    expect(zoomed.fov).toBeLessThan(start.fov);
    stop();
    expect(wheel()).toBe(true);
    expect(view()).toEqual(zoomed);
  });
});
