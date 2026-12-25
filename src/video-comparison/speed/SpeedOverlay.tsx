import { useMemo } from 'react';
import { correctLens, distortLens, projectImage } from './lens';
import { cameraAt } from './cameraMotion';
import type { FrameIndex } from '../timeline';
import type { Camera, CourtLines, Point, ServeSetup, SpeedResult } from './types';
import type { ServeCalibration } from './useCourtCalibration';

function guideLines(camera: Camera, second?: Camera) {
  const lines: CourtLines = {};
  for (const view of [camera, second]) {
    for (const control of view?.controls ?? []) {
      const { mark, endpoint, world } = control;
      if (view === second && camera.controls?.some((c) => c.mark === mark)) continue;
      const line = (lines[mark] ??= {
        frame: -1,
        pixelFloor: 0,
        points: [
          { x: 0, y: 0 },
          { x: 0, y: 0 }
        ]
      });
      line.points[endpoint] = projectImage(camera, world);
    }
  }
  return lines;
}

export function SpeedOverlay({
  setup,
  result,
  maps,
  frame,
  index,
  width,
  height
}: {
  setup: ServeSetup;
  result?: SpeedResult;
  maps: ServeCalibration;
  frame: number;
  index?: FrameIndex;
  width: number;
  height: number;
}) {
  const moving = !!setup.motion?.enabled;
  const motion = result?.motion ?? maps.motion;
  const first = result?.camera ?? maps.first.camera;
  const start = setup.contact?.frame,
    end = setup.bounce?.frame;
  const inside = start !== undefined && end !== undefined && frame >= start && frame <= end;
  const time =
    index && start !== undefined
      ? (index.timestamps[frame] - index.timestamps[start] - (result?.fittedTiming?.hitOffset ?? 0)) /
          setup.slowdown +
        (result?.streakFit?.advanceSeconds ?? 0)
      : -1;
  // A point seen at an earlier time is tied to that picture. Show metric
  // geometry in the current view, never a frozen trace across camera motion.
  const fraction =
    moving && index && inside && end > start
      ? (index.timestamps[frame] - index.timestamps[start]) /
        (index.timestamps[end] - index.timestamps[start])
      : 0;
  const view = useMemo(
    () => (moving && inside && first && motion ? cameraAt(first, motion, fraction) : undefined),
    [moving, inside, first, motion, fraction]
  );
  const path = useMemo(() => {
    if (!setup.showBallOverlay || !result || (moving && !view)) return;
    if (!view) return result.path;
    try {
      return result.path.map((p) => ({ ...projectImage(view, p.world), time: p.time }));
    } catch {
      return;
    } // Unprojectable in this picture.
  }, [setup.showBallOverlay, result, moving, view]);
  const pathPoints = useMemo(
    () => path?.map((p) => `${(p.x * width).toFixed(2)},${(p.y * height).toFixed(2)}`).join(' '),
    [path, width, height]
  );
  const picture = moving ? frame : -1;
  const court = useMemo(() => {
    if (!setup.showCourtOverlay) return [];
    let lines = setup.lines;
    if (moving) {
      const raw = [...Object.entries(lines), ...Object.entries(setup.motion!.lines)].filter(
        ([, line]) => line?.frame === picture
      );
      try {
        lines = view ? guideLines(view, motion?.second) : {};
      } catch {
        lines = {};
      }
      // Show the actual line, including any misalignment, on its own source frame.
      Object.assign(lines, Object.fromEntries(raw));
    }
    return Object.entries(lines).flatMap(([key, line]) => {
      if (!line) return [];
      const lens = setup.lens ?? 0;
      const [a, b] = line.points.map((p) => correctLens(p, lens, width, height));
      const points = Array.from({ length: lens ? 25 : 2 }, (_, i) => {
        const f = i / (lens ? 24 : 1);
        const p = distortLens({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }, lens, width, height);
        return `${p.x * width},${p.y * height}`;
      }).join(' ');
      return [{ key, points }];
    });
  }, [setup, picture, moving, view, motion, width, height]);
  if (!setup.showCourtOverlay && !setup.showBallOverlay) return null;
  let cursor: Point | undefined;
  if (path && result && time >= 0 && time <= result.flightSeconds + 1e-8) {
    const i = Math.min(path.length - 2, Math.floor((time / result.flightSeconds) * (path.length - 1)));
    const a = path[i],
      b = path[i + 1],
      f = (time - a.time) / (b.time - a.time);
    cursor = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }
  return (
    <svg className="speed-overlay" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {court.map((line) => (
        <polyline key={line.key} points={line.points} className="speed-court-line" />
      ))}
      {path ? <polyline points={pathPoints} className="speed-flight-line" /> : null}
      {setup.showBallOverlay
        ? [setup.contact, setup.bounce, ...setup.flight].map((mark, i) =>
            mark && (!moving || mark.frame === frame) ? (
              <circle
                key={i}
                cx={mark.x * width}
                cy={mark.y * height}
                r={width / 180}
                className={`speed-ball-mark${mark.frame === frame ? ' is-current' : ''}`}
              />
            ) : null
          )
        : null}
      {setup.showBallOverlay &&
      setup.contact &&
      setup.streak &&
      setup.streak.frame === frame &&
      frame === start ? (
        <line
          x1={setup.contact.x * width}
          y1={setup.contact.y * height}
          x2={setup.streak.x * width}
          y2={setup.streak.y * height}
          className="speed-court-line"
        />
      ) : null}
      {cursor ? (
        <circle cx={cursor.x * width} cy={cursor.y * height} r={width / 140} className="speed-model-ball" />
      ) : null}
    </svg>
  );
}
