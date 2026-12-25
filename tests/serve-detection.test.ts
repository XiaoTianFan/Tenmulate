import { describe, expect, it } from 'vitest';
import { detectServe } from '../src/video-comparison/speed/serveDetection';
import { ServeMotion, type Observation } from '../src/video-comparison/speed/serveMotion';
import { continuousShots, exposureTimes } from '../src/video-comparison/speed/serveTiming';
import { alignEvent, serveWindow } from '../src/video-comparison/speed/scanServe';
import { applyServeMark } from '../src/video-comparison/speed/marking';
import { estimateServe } from '../src/video-comparison/speed/estimate';
import { calibrate, project } from '../src/video-comparison/speed/geometry';
import { reconstruct } from '../src/video-comparison/speed/physics';
import { serveArc } from '../src/video-comparison/speed/serveArc';
import { serveSpeedData } from '../src/video-comparison/dataExport/serve';
import { fixture } from './serve-fixture';
import type { FrameIndex } from '../src/video-comparison/timeline';
import type { BallMark } from '../src/video-comparison/speed/types';

function clock(count: number, fps: number): FrameIndex {
  return {
    timestamps: Float64Array.from({ length: count }, (_, i) => i / fps),
    end: count / fps,
    variable: false,
    fps
  };
}

describe('serve evidence and frame identity', () => {
  it('tracks a moving ball, leaves a static highlight alone and retains no evidence at a cut', () => {
    const width = 300,
      height = 175;
    const scan = new ServeMotion(width, height);
    for (let f = 0; f < 10; f++) {
      const data = new Uint8ClampedArray(4 * width * height).fill(f >= 5 ? 143 : 60);
      for (const x of [45, 100 + f * 7])
        for (let i = -2; i <= 2; i++)
          for (let j = -2; j <= 2; j++) {
            if (i * i + j * j <= 4) data.set([225, 255, 17, 255], 4 * ((73 + j) * width + x + i));
          }
      scan.add(40 + f, f / 30, { width, height, data });
    }
    expect(scan.observations).toHaveLength(6);
    const { frame, spots } = scan.observations[0];
    expect(frame).toBe(42);
    expect(spots).toHaveLength(1);
    expect(spots[0].x).toBeCloseTo(114.5, 0);
    expect(scan.observations[3].change).toBeGreaterThan(0.5);
    expect(continuousShots(scan.observations)).toEqual([]);
  });
  it('keeps real frame IDs when removing a repeated picture per cadence, without rewriting VFR', () => {
    const rows: Observation[] = Array.from({ length: 60 }, (_, i) => ({
      frame: i + 40,
      time: i / 60,
      change: i % 6 === 2 ? 0 : 0.01,
      spots: []
    }));
    const frames = exposureTimes(rows);
    expect(frames).toHaveLength(50);
    expect(frames.map((m) => m.frame)).not.toContain(42);
    for (let i = 1; i < frames.length; i++)
      expect(frames[i].time - frames[i - 1].time).toBeCloseTo(1 / 50, 8);
    const variable = rows.map((r, i) => ({ ...r, time: r.time + (i >= 15 ? 0.025 : 0) }));
    expect(exposureTimes(variable).find((r) => r.frame === 55)?.time).toBe(variable[15].time);
    expect(continuousShots(rows.map((r, i) => (i === 30 ? { ...r, change: 0.35 } : r)))).toHaveLength(2);
  });
  it('respects trim and recording speed, caps work and maps fitted instants to original timestamps', () => {
    const index = clock(3000, 240);
    const req = serveWindow(index, { start: 37, end: 2441 }, 39, 2);
    expect(req.at(0)).toBe(37);
    expect(req.length).toBe(361);
    expect(req.at(req.length - 1)).toBe(1477);
    expect(serveWindow(index, { start: 37, end: 2441 }, 2440, 2).at(360)).toBe(2441);
    const mark = { frame: 160, x: 0.3, y: 0.4, radius: 3, offsetSeconds: 1.75 / 240 };
    const corrected = alignEvent(index, mark);
    expect(corrected.frame).toBe(162);
    expect(corrected.offsetSeconds).toBeCloseTo(-0.25 / 240, 9);
    const vfr = { ...index, timestamps: Float64Array.from([0, 0.01, 0.011, 0.022, 0.029]) };
    expect(alignEvent(vfr, { ...mark, frame: 1, offsetSeconds: 0.004 }).frame).toBe(2);
  });
});

// Independent low, baseline pinhole projection. A rebound in the foreground
// may initially look level because it is approaching the camera.
function observationFixture(far: boolean, fps: number) {
  const width = 800,
    height = 450,
    index = clock(2 * fps, fps);
  const p = (x: number, y: number, z = 0) => {
    const c = Math.cos(0.205),
      s = Math.sin(0.205);
    const d = (y + 6) * c + (3 - z) * s;
    return { x: 0.5 + (390 * x) / d / width, y: 0.5 + (390 * ((3 - z) * c - (y + 6) * s)) / d / height };
  };
  const setup = fixture().setup;
  const line = (a: ReturnType<typeof p>, b: ReturnType<typeof p>) => ({
    frame: 0,
    points: [a, b] as [typeof a, typeof b],
    pixelFloor: 1
  });
  setup.lines = {
    near: line(p(-4.115, 0), p(4.115, 0)),
    far: line(p(-4.115, 23.77), p(4.115, 23.77)),
    service: line(p(-4.115, 18.285), p(4.115, 18.285)),
    netCenter: line(p(0, 11.885, 0.914), p(0, 11.885)),
    netA: line(p(-6.399, 11.885, 1.07), p(-6.399, 11.885))
  };
  setup.contactDepth = 0.5;
  const camera = calibrate(setup, width, height),
    view = { camera, width, height, contactDepth: 0.5 };
  const duration = 0.48,
    y = far ? 23.27 : 0.5,
    dy = far ? -16.92 : 16.92,
    dist = Math.hypot(2.45, dy);
  const model = reconstruct(dist, duration, 2.78, 0.0335, 0.02, -0.006);
  const position = (t: number) => {
    if (t < 0) return p(-1 + 0.28 * t, y, 2.78 - 2.8 * t - 4.905 * t * t);
    if (t > duration) {
      const d = t - duration;
      return p(1.45 + 3.4 * d, y + dy + (far ? -22 : 22) * d, 0.0335 + 5.7 * d - 4.905 * d * d);
    }
    const k = (t / duration) * (model.path.length - 1),
      a = model.path[Math.floor(k)],
      b = model.path[Math.ceil(k)],
      f = k % 1;
    const frac = (a.distance * (1 - f) + b.distance * f) / dist;
    return p(-1 + 2.45 * frac, y + dy * frac, a.z * (1 - f) + b.z * f);
  };
  const rows: Observation[] = Array.from(index.timestamps, (time, frame) => {
    const q = position(time - 1);
    const spots =
      time > 0.28 && time < 1.75 ? [{ x: q.x * width, y: q.y * height, strength: 660, yellow: 0.9 }] : [];
    spots.push({ x: 72 + frame * 0.6, y: 215 + frame * 0.2, strength: 780, yellow: 0.2 });
    return { time, frame, change: 0.03, spots };
  });
  return { view, index, rows, setup, model, contact: position(0), bounce: position(duration) };
}

describe('baseline serve finder', () => {
  it.each([
    [false, 60],
    [true, 60],
    [false, 30],
    [true, 30]
  ] as const)('detects contact and rebound, far=%s at %i fps', (far, fps) => {
    const { view, index, rows, setup, model, contact, bounce } = observationFixture(far, fps);
    const a = detectServe(rows, view, 1, view.width)!;
    expect(a).toBeDefined();
    expect(a.servingEnd).toBe(far ? 'far' : 'near');
    expect(a.contact.frame).toBe(fps);
    expect(Math.abs(a.bounce.frame - Math.round(1.48 * fps))).toBeLessThanOrEqual(1);
    for (const [mark, truth] of [
      [a.contact, contact],
      [a.bounce, bounce]
    ]) {
      expect(Math.hypot((mark.x - truth.x) * view.width, (mark.y - truth.y) * view.height)).toBeLessThan(4);
    }
    expect(new Set(a.flight.map((p) => p.frame)).size).toBe(a.flight.length);
    expect(a.flight.every((p) => p.frame > a.contact.frame && p.frame < a.bounce.frame)).toBe(true);
    const speed = estimateServe({
      index,
      width: view.width,
      height: view.height,
      start: 0,
      end: rows.length - 1,
      setup: { ...setup, ...a },
      contact: a.contact.frame
    });
    expect(Math.abs(speed.launchKph - model.kph)).toBeLessThan(7);
  });
  it('accepts a muted incoming flight only with a sustained bright rebound', () => {
    const { rows, view } = observationFixture(true, 30);
    for (const r of rows) {
      if (r.time >= 1 && r.time < 1.48) Object.assign(r.spots[0], { strength: 195, yellow: 0.15 });
    }
    const a = detectServe(rows, view, 1, view.width);
    expect(a?.contact.frame).toBe(30);
    expect(Math.abs(a!.bounce.frame - 44)).toBeLessThanOrEqual(1);
    for (const r of rows) {
      if (r.time > 1.48 && r.time < 1.75) Object.assign(r.spots[0], { strength: 95, yellow: 0.05 });
    }
    expect(detectServe(rows, view, 1, view.width)).toBeUndefined();
  });
  it('rejects a short trail of faint spots after an otherwise clear flight', () => {
    const { rows, view } = observationFixture(false, 30);
    for (const r of rows) {
      if (r.time <= 1.48) continue;
      if (r.frame > 47) r.spots = [];
      else Object.assign(r.spots[0], { strength: 150, yellow: 0.1 });
    }
    expect(detectServe(rows, view, 1, view.width)).toBeUndefined();
  });
  it('declines an absent toss, a missing rebound, an uncalibrated view and a cut across the flight', () => {
    const { rows, view } = observationFixture(false, 60);
    expect(detectServe(rows.slice(60), view, 1, 800)).toBeUndefined();
    expect(detectServe(rows.slice(0, 90), view, 1, 800)).toBeUndefined();
    expect(detectServe(rows, { ...view, camera: undefined }, 1, 800)).toBeUndefined();
    expect(
      detectServe(
        rows.map((r) => (r.frame === 75 ? { ...r, change: 0.4 } : r)),
        view,
        1,
        800
      )
    ).toBeUndefined();
  });
});

describe('reviewed event timing and lateral motion', () => {
  it('preserves the unedited instant, resets a manual replacement and exports both clocks', () => {
    const input = fixture();
    const { setup } = input;
    setup.contact!.offsetSeconds = 0.006;
    setup.bounce!.offsetSeconds = -0.004;
    const result = estimateServe(input);
    expect(result.flightSeconds).toBeCloseTo(0.54, 7);
    const clip = {
      id: 'a',
      name: 'a',
      serve: setup,
      sourceWidth: 1280,
      sourceHeight: 720,
      index: input.index,
      contact: 10,
      speed: 0.25
    };
    const data = serveSpeedData({ section: 'serve-speed', result, clip });
    expect(data.trajectory!.samples[0].sourceTimeSeconds).toBeCloseTo(10 / 60 + 0.006);
    expect(data.trajectory!.samples.at(-1)!.sourceTimeSeconds).toBeCloseTo(43 / 60 - 0.004);
    expect(data.ballMarks.contact!.sourceTimeSeconds).toBeCloseTo(10 / 60);
    const revised = applyServeMark(setup, 'contact', {
      frame: 10,
      points: [setup.contact!],
      pixelFloor: 2,
      radius: 0
    });
    expect(revised.contact!.offsetSeconds).toBeUndefined();
    expect(revised.bounce!.offsetSeconds).toBe(-0.004);
    expect(estimateServe({ ...input, setup: revised }).flightSeconds).toBeCloseTo(0.546, 7);
    setup.bounce!.offsetSeconds = 0.3;
    expect(() => estimateServe(input)).toThrow();
  });
  it('a distributed lateral bend preserves both endpoints, camera and launch tangent', () => {
    const input = fixture(),
      { setup } = input;
    const cam = calibrate(setup, 1280, 720),
      arc = serveArc(2, 19.6, 0.3);
    const model = reconstruct(arc.distance, 0.55, 2.6);
    setup.flight = [16, 20, 26, 32, 38].map((frame): BallMark => {
      const q = model.path[Math.round(((frame - 10) * (model.path.length - 1)) / 33)];
      const [x, y] = arc.step(q.distance);
      return { frame, ...project(cam.p, [x - 1, y + 0.4, q.z]), radius: 2 };
    });
    const result = estimateServe(input);
    expect(result.flightFit!.lateralBendMeters).toBeCloseTo(0.3, 1);
    expect(result.flightRms).toBeLessThan(2);
    expect(result.path[0].world[0]).toBeCloseTo(-1, 5);
    expect(result.path.at(-1)!.world[0]).toBeCloseTo(1, 5);
    expect(result.launchDirection![0]).toBeCloseTo(arc.tangent[0], 2);
    expect(Math.hypot(...result.launchDirection!)).toBeCloseTo(1);
  });
});
