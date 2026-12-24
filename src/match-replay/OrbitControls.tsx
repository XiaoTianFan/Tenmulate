import { Hand, Minus, Plus, Rotate3D, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject, type PointerEvent } from 'react';
import { t } from '../i18n/locale';
import { homeOrbit, panOrbit, rotateOrbit, zoomLens, type Orbit } from './orbit';

type Position = { x: number; y: number };
function gesture(points: Map<number, Position>) {
  const [a, b] = points.values();
  return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(b.x - a.x, b.y - a.y) }
    : { ...a, span: 0 };
}

/** Keep high-frequency gestures off React's render path. The scene observes
 * each new immutable camera pose even while the point clock is paused. */
export function OrbitControls({ camera, home = homeOrbit, lens }: {
  camera: RefObject<Orbit>; home?: Orbit; lens: RefObject<{ fov: number } | null>;
}) {
  const area = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Position>());
  const [pan, setPan] = useState(false);
  useEffect(() => {
    const node = area.current!;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const amount = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientHeight : 1);
      if (lens.current) camera.current = zoomLens(camera.current, Math.exp(Math.max(-1, Math.min(1, amount * .0016))), lens.current.fov);
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [camera, lens]);
  const zoom = (scale: number) => {
    if (lens.current) camera.current = zoomLens(camera.current, scale, lens.current.fov);
  };
  // Starting a pan must not snap from an auto-fitted wide shot to a
  // tighter venue default. Home restores the automatic framing.
  const manual = () => camera.current.fov || !lens.current ? camera.current : { ...camera.current, fov: lens.current.fov };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const active = pointers.current;
    if (!active.has(event.pointerId)) return;
    const before = gesture(active);
    active.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = gesture(active);
    const dx = after.x - before.x, dy = after.y - before.y;
    let o = manual();
    if (pan || active.size > 1 || event.shiftKey || (event.buttons & 2)) {
      const meters = o.radius / Math.max(200, event.currentTarget.clientHeight);
      o = panOrbit(o, -dx * meters, dy * meters);
      if (before.span > 4 && after.span > 4 && lens.current) o = zoomLens(o, before.span / after.span, lens.current.fov);
    } else o = rotateOrbit(o, dx * .28, dy * .23);
    camera.current = o;
  };
  const release = (event: PointerEvent<HTMLDivElement>) => { pointers.current.delete(event.pointerId); };
  const instructions = t('Drag to orbit. Shift-drag or use two fingers to pan. Scroll or pinch to zoom. Arrow keys rotate, WASD moves.');
  const zoomIn = t('Zoom in'), zoomOut = t('Zoom out'), reset = t('Reset view');
  return <>
    <div className="replay-orbit-surface" ref={area} tabIndex={0} aria-label={instructions} role="group"
      onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        e.currentTarget.focus({ preventScroll: true });
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }} onPointerMove={move} onLostPointerCapture={release} onPointerCancel={release} onPointerUp={release}
      onKeyDown={e => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const o = manual();
        switch (e.key.toLowerCase()) {
          case 'arrowleft': camera.current = rotateOrbit(o, -5, 0); break;
          case 'arrowright': camera.current = rotateOrbit(o, 5, 0); break;
          case 'arrowup': camera.current = rotateOrbit(o, 0, 4); break;
          case 'arrowdown': camera.current = rotateOrbit(o, 0, -4); break;
          case 'a': camera.current = panOrbit(o, -.6, 0); break;
          case 'd': camera.current = panOrbit(o, .6, 0); break;
          case 'w': camera.current = panOrbit(o, 0, .6); break;
          case 's': camera.current = panOrbit(o, 0, -.6); break;
          case '+': case '=': zoom(.83); break;
          case '-': zoom(1.2); break;
          case 'home': camera.current = home; break;
          default: return;
        }
        e.preventDefault();
      }}/>
    <div className="replay-orbit-tools" role="group" aria-label={t('3D camera')}>
      <button onClick={() => setPan(!pan)} title={instructions} aria-pressed={pan}>
        {pan ? <Hand size={17}/> : <Rotate3D size={17}/>}{pan ? t('Pan') : t('Orbit')}
      </button>
      <button aria-label={zoomOut} title={zoomOut} onClick={() => zoom(1.22)}><Minus size={17}/></button>
      <button aria-label={zoomIn} title={zoomIn} onClick={() => zoom(.82)}><Plus size={17}/></button>
      <button aria-label={reset} title={reset} onClick={() => { camera.current = home; setPan(false); }}><RotateCcw size={16}/></button>
    </div>
  </>;
}
