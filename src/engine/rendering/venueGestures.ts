import type { CameraConfiguration } from './TennisScene';

const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

/** A pinch scales the focal length. Keep the pan rate proportional to the
 * visible angle so the same small drag is useful from the seats or the net. */
export function reviewCamera(view: CameraConfiguration, dx: number, dy: number, magnification: number) {
  const pan = .16 * Math.min(1, view.fov / 85);
  const fov = magnification === 1 ? view.fov
    : clamp(Math.atan(Math.tan(view.fov * Math.PI / 360) / magnification) * 360 / Math.PI, 25, 115);
  return { ...view, yaw: view.yaw - dx * pan, pitch: clamp(view.pitch + dy * pan, -89, 89), fov };
}

export function bindVenueGestures(canvas: HTMLCanvasElement, move: (dx: number, dy: number, zoom: number) => void) {
  const contacts = new Map<number, PointerEvent>();
  const controller = new AbortController();
  const { signal } = controller;
  const span = (a: PointerEvent, b: PointerEvent) =>
    Math.max(12, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));

  canvas.addEventListener('pointerdown', event => {
    if (contacts.size >= 2 || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    contacts.set(event.pointerId, event);
  }, { signal });
  canvas.addEventListener('pointermove', event => {
    const before = contacts.get(event.pointerId);
    if (!before) return;
    contacts.set(event.pointerId, event);
    if (contacts.size === 1) {
      move(event.clientX - before.clientX, event.clientY - before.clientY, 1);
      return;
    }
    // Each pointer reports separately. Use the previous span so either
    // finger can lift without a jump when the other continues panning.
    for (const [id, other] of contacts) {
      if (id !== event.pointerId) move(0, 0, span(event, other) / span(before, other));
    }
  }, { signal });
  const release = (event: PointerEvent) => { contacts.delete(event.pointerId); };
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', release, { signal });
  canvas.addEventListener('lostpointercapture', release, { signal });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    move(0, 0, Math.exp(clamp(-event.deltaY * units * .0007, -1, 1)));
  }, { signal, passive: false });
  return () => { controller.abort(); contacts.clear(); };
}
