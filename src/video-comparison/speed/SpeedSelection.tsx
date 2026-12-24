import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
  type PointerEvent
} from 'react';
import { markingToSource, markingToSurface } from './marking';
import { SelectionMagnifier } from '../SelectionMagnifier';
import { t } from '../../i18n/locale';
import type { CropRect } from '../crop';
import { COURT_LINES, isNetLine, type Point, type SpeedSelection as Selection } from './types';
import { createSteadyHold } from './steadyHold';

export const isCourtSelection = (kind: Selection['kind']) => kind in COURT_LINES;
export const selectionName = (kind: Selection['kind']) =>
  kind in COURT_LINES
    ? COURT_LINES[kind as keyof typeof COURT_LINES]
    : kind === 'contact'
      ? 'Contact ball position'
      : kind === 'bounce'
        ? 'First bounce ball position'
        : kind === 'streak'
          ? 'Streak end at contact'
          : kind === 'courtFrame'
            ? 'Choose reference frame'
            : 'Flight correction ball position';
export function SpeedSelection({
  selection,
  crop,
  mirrored,
  width,
  height,
  frame,
  ready,
  lens = 0,
  canvas,
  onSelect,
  onStart
}: {
  selection: Selection;
  crop: CropRect;
  mirrored: boolean;
  width: number;
  height: number;
  frame: number;
  ready: boolean;
  lens?: number;
  canvas: RefObject<HTMLCanvasElement | null>;
  onSelect: (points: Point[], radius: number, frame: number, pixelFloor: number) => void;
  onStart: () => void;
}) {
  const surface = useRef<HTMLDivElement>(null),
    down = useRef<Point | null>(null),
    pointer = useRef<number | null>(null),
    confirm = useRef<(point: Point) => void>(() => {});
  const [dwell] = useState(() => createSteadyHold((point) => confirm.current(point)));
  const [holding, setHolding] = useState(false);
  const [keyboardAim, setKeyboardAim] = useState(false);
  const [first, setFirst] = useState<Point | null>(null),
    [aim, setAim] = useState<Point>({ x: 0.5, y: 0.5 });
  const line = selection.kind in COURT_LINES;
  useEffect(() => {
    surface.current?.focus({ preventScroll: true });
  }, []);
  const cancelGesture = useCallback(() => {
    dwell.cancel();
    down.current = null;
    const id = pointer.current;
    pointer.current = null;
    if (id !== null && surface.current?.hasPointerCapture(id)) surface.current.releasePointerCapture(id);
    setHolding(false);
  }, [dwell]);
  useLayoutEffect(() => {
    cancelGesture();
    setFirst(null);
    setKeyboardAim(false);
    return () => {
      dwell.cancel();
      down.current = null;
      pointer.current = null;
    };
  }, [
    frame,
    lens,
    ready,
    selection.kind,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    mirrored,
    width,
    height,
    cancelGesture,
    dwell
  ]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) cancelGesture();
    };
    window.addEventListener('blur', cancelGesture);
    window.addEventListener('resize', cancelGesture);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', cancelGesture);
      window.removeEventListener('resize', cancelGesture);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [cancelGesture]);
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const r = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (event.clientY - r.top) / r.height))
    };
  };
  const raw = (p: Point) => markingToSource(p, crop, mirrored, lens, width, height);
  const inside = (p: Point) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
  const commit = (a: Point, b?: Point) => {
    if (!ready || !inside(raw(a)) || (b && !inside(raw(b)))) return;
    // A small preview cannot justify sub-screen-pixel annotation precision.
    const rect = surface.current!.getBoundingClientRect();
    const center = raw(b ?? a),
      dx = raw({ x: (b ?? a).x + 1 / rect.width, y: (b ?? a).y }),
      dy = raw({ x: (b ?? a).x, y: (b ?? a).y + 1 / rect.height });
    const pixelFloor =
      Math.ceil(
        Math.max(
          width / (canvas.current?.width || width),
          height / (canvas.current?.height || height),
          Math.hypot((dx.x - center.x) * width, (dx.y - center.y) * height),
          Math.hypot((dy.x - center.x) * width, (dy.y - center.y) * height)
        ) * 4
      ) / 4;
    if (line) {
      if (!b || Math.hypot((a.x - b.x) * crop.width * width, (a.y - b.y) * crop.height * height) < 2) {
        setFirst(a);
        return;
      }
      // The centre segment keeps semantic service-to-net order, even in rolled
      // or mirrored views. Other lines keep their original-image ordering.
      const ends = [raw(a), raw(b)];
      if (selection.kind !== 'nearCenter')
        ends.sort((p, q) => (isNetLine(selection.kind) ? p.y - q.y : p.x - q.x));
      setFirst(null);
      onSelect(ends, 0, frame, pixelFloor);
    } else {
      // A ball mark is the crosshair position, never the midpoint of a drag.
      // Keep screen/source precision as uncertainty without shifting the point.
      onSelect([raw(a)], 0, frame, pixelFloor);
    }
  };
  const finish = (p: Point) => {
    if (!down.current) return;
    dwell.cancel();
    down.current = null;
    setHolding(false);
    setAim(p);
    if (line) commit(first ?? p, first ? p : undefined);
    else commit(p);
    // Keep the pointer ID until release: subsequent moves/up from this same
    // press must not change the confirmed point or become the next endpoint.
  };
  useLayoutEffect(() => {
    confirm.current = finish;
  });
  return (
    <>
      <div
        className="motion-selection speed-selection"
        role="group"
        aria-label={t('Serve measurement selection')}
      >
        <div
          ref={surface}
          className="motion-selection-surface"
          role="button"
          tabIndex={0}
          aria-label={t('Mark serve measurement. Arrow keys aim; Enter selects.')}
          aria-disabled={!ready}
          onContextMenu={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if (!ready || pointer.current !== null) return;
            if (event.key === 'Enter') {
              event.preventDefault();
              onStart();
              commit(first ?? aim, first ? aim : undefined);
              setKeyboardAim(false);
            }
            if (event.key.startsWith('Arrow')) {
              event.preventDefault();
              onStart();
              setKeyboardAim(true);
              const step = event.shiftKey ? 10 : 1;
              setAim((a) => {
                const source = raw(a);
                source.x = Math.max(
                  0,
                  Math.min(
                    1,
                    source.x +
                      (((mirrored ? -1 : 1) * step) / width) *
                        (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0)
                  )
                );
                source.y = Math.max(
                  0,
                  Math.min(
                    1,
                    source.y +
                      (step / height) * (event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0)
                  )
                );
                const corrected = markingToSurface(source, crop, mirrored, lens, width, height);
                return {
                  x: Math.max(0, Math.min(1, corrected.x)),
                  y: Math.max(0, Math.min(1, corrected.y))
                };
              });
            }
          }}
          onPointerDown={(event) => {
            if (!ready || event.button !== 0 || !event.isPrimary || pointer.current !== null) return;
            event.preventDefault();
            onStart();
            event.currentTarget.setPointerCapture(event.pointerId);
            pointer.current = event.pointerId;
            down.current = point(event);
            setHolding(true);
            setKeyboardAim(false);
            setAim(down.current);
            dwell.start({ x: event.clientX, y: event.clientY }, down.current);
          }}
          onPointerMove={(event) => {
            if (pointer.current !== event.pointerId || !down.current) return;
            const end = point(event);
            setAim(end);
            dwell.move({ x: event.clientX, y: event.clientY }, end);
          }}
          onPointerCancel={(event) => {
            if (pointer.current === event.pointerId) cancelGesture();
          }}
          onLostPointerCapture={(event) => {
            if (pointer.current === event.pointerId) cancelGesture();
          }}
          onPointerUp={(event) => {
            if (pointer.current !== event.pointerId) return;
            finish(point(event));
            cancelGesture();
          }}
        >
          <i
            className="motion-selection-aim"
            style={{
              display: holding || keyboardAim ? 'block' : 'none',
              left: `${aim.x * 100}%`,
              top: `${aim.y * 100}%`
            }}
          >
            +
          </i>
          {line && first && (holding || keyboardAim) ? (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <line x1={first.x * 100} y1={first.y * 100} x2={aim.x * 100} y2={aim.y * 100} />
            </svg>
          ) : null}
          {line && first ? (
            <i className="serve-first-point" style={{ left: `${first.x * 100}%`, top: `${first.y * 100}%` }} />
          ) : null}
          {holding && ready ? (
            <SelectionMagnifier
              crop={crop}
              point={aim}
              source={canvas}
              surface={surface}
              mirrored={mirrored}
            />
          ) : null}
          {line ? (
            <output className="serve-placement-step" aria-live="polite">
              {t(
                first
                  ? '2 · Hold to adjust the end; release to set.'
                  : '1 · Hold to adjust the start; release to set.'
              )}
            </output>
          ) : null}
        </div>
      </div>
    </>
  );
}
