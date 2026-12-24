import { describe, expect, it } from 'vitest';
import { fixture } from './serve-fixture';
import { estimateServe } from '../src/video-comparison/speed/estimate';
import { calibrate, COURT, project } from '../src/video-comparison/speed/geometry';
import { distortLens } from '../src/video-comparison/speed/lens';
import { cameraAt, cameraMotion, forAnchor, mappingIssue } from '../src/video-comparison/speed/cameraMotion';
import { reconstruct } from '../src/video-comparison/speed/physics';
import { serveSpeedData } from '../src/video-comparison/dataExport/serve';
import type { Point, SpeedInput } from '../src/video-comparison/speed/types';

const width = 1280,
  height = 720;
// Independently move the image plane, including a small change in roll and focal length.
// Warp by elapsed source time, which need not follow the frame number.
function shift<T extends Point>(point: T, f: number, lens = 0): T {
  const x = (point.x - 0.5) * width,
    y = (point.y - 0.5) * height;
  const moved = {
    x: point.x + (f * (22 + 0.018 * x - 0.012 * y)) / width,
    y: point.y + (f * (-10 + 0.018 * y + 0.012 * x)) / height
  };
  return { ...point, ...distortLens(moved, lens, width, height) };
}
function two(input: SpeedInput, a = 10, b = 43, lens = 0, advance = 0) {
  const {
    setup,
    index: { timestamps: t }
  } = input;
  const origin = t[setup.contact!.frame],
    span = t[setup.bounce!.frame] - origin;
  const group = (frame: number) =>
    Object.fromEntries(
      Object.entries(setup.lines).map(([k, line]) => [
        k,
        { ...line, frame, points: line!.points.map((p) => shift(p, (t[frame] - origin) / span, lens)) }
      ])
    );
  setup.motion = { enabled: true, lines: group(b) };
  setup.lines = group(a);
  setup.lens = lens;
  setup.contact = shift(setup.contact!, (-advance * setup.slowdown) / span, lens);
  setup.bounce = shift(setup.bounce!, 1, lens);
  setup.flight = setup.flight.map((p) => shift(p, (t[p.frame] - origin) / span, lens));
  return input;
}
const distance = Math.hypot(2, 19.6);
describe('two source pictures', () => {
  it.each([false, true])(
    'undoes pan, zoom, roll and lens distortion for either server (far %s)',
    (reverse) => {
      const input = two(fixture(reverse), 10, 43, 0.18);
      const copy = structuredClone(input);
      const result = estimateServe(input);
      expect(input).toEqual(copy);
      expect(result.motion?.extrapolated).toBe(false);
      expect(result.motion!.driftPixels).toBeGreaterThan(20);
      expect(result.motion!.withinMarkError).toBe(false);
      expect(result.launchKph).toBeCloseTo(reconstruct(distance, 0.55, 2.6).kph, 4);
      expect(result.bounce3D[1]).toBeCloseTo(reverse ? 3.77 : 20, 4);
      expect(result.contact3D[2]).toBeCloseTo(2.6, 4);
      expect(result.path.at(-1)!.y).toBeCloseTo(input.setup.bounce!.y, 6);
      expect(result.variants).toBeGreaterThan(170);
    }
  );
  it('recovers endpoints from intermediate VFR pictures, even with different homogeneous scales', () => {
    const input = fixture();
    input.index = { ...input.index, variable: true };
    const t = input.index.timestamps;
    for (let f = 10; f <= 43; f++) t[f] = t[10] + 0.55 * ((f - 10) / 33) ** 1.4;
    const { setup } = two(input, 17, 36);
    const result = estimateServe(input);
    expect(result.motion?.extrapolated).toBe(true);
    expect(result.launchKph).toBeCloseTo(reconstruct(distance, 0.55, 2.6).kph, 4);
    expect(result.motion!.firstFraction).toBeCloseTo((7 / 33) ** 1.4);
    const a = result.camera,
      b = calibrate(forAnchor(setup, 'second'), width, height);
    b.p = b.p.map((row) => row.map((x) => x * 5.3));
    const motion = cameraMotion(setup, input.index, width, height, a, b);
    expect(project(cameraAt(a, motion, 1).p, result.bounce3D).x).toBeCloseTo(setup.bounce!.x, 5);
  });
  it('compares the measured shift to marking noise before extrapolating the two views', () => {
    const input = two(fixture(), 21, 32);
    const { setup } = input;
    const first = calibrate(setup, width, height);
    const second = structuredClone(first);
    // 1.5 px over the middle third extrapolates to 4.5 px across the flight.
    second.p[0] = first.p[0].map((x, j) => x + (1.5 * first.p[2][j]) / width);
    const m = cameraMotion(setup, input.index, width, height, first, second);
    expect(m.referenceDriftPixels).toBeCloseTo(1.5);
    expect(m.driftPixels).toBeCloseTo(4.5);
    expect(m.withinMarkError).toBe(true);
  });
  it('keeps legacy single-frame fits and ignores disabled marks', () => {
    const input = fixture();
    const expected = estimateServe(input);
    input.setup.motion = { enabled: false, lines: { near: input.setup.lines.netB } };
    expect(estimateServe(input)).toEqual(expected);
  });
  it('reports incomplete, crossed, mixed or insufficiently separated mappings and cuts', () => {
    const input = two(fixture()),
      s = input.setup,
      second = s.motion!.lines;
    second.near!.frame = 12;
    expect(() => estimateServe(input)).toThrow(/one picture/);
    for (const line of Object.values(second)) line!.frame = 10;
    expect(mappingIssue(s, input.index)).toMatch(/in order/);
    for (const line of Object.values(second)) line!.frame = 12;
    expect(mappingIssue(s, input.index)).toMatch(/quarter/);
    s.motion!.lines = {};
    expect(() => estimateServe(input)).toThrow(/court|lines/i);
    const jump = two(fixture());
    for (const mark of Object.values(jump.setup.motion!.lines)) for (const p of mark!.points) p.x += 0.25;
    expect(() => estimateServe(jump)).toThrow(/mappings disagree/);
  });
});

// Independent analytic ballistic source, no drag or spin. The 30 fps label is
// intentionally wrong. At 2x recording slowdown, the local 80 ms interval spans 40 ms.
function streakScene(advance = 0.013, checks = false, moving = false) {
  const input = fixture(),
    s = input.setup,
    { p } = calibrate(s, width, height);
  s.pixelError = 1;
  s.slowdown = 2;
  s.drag = s.dragError = s.liftError = 0;
  const t = Float64Array.from({ length: 90 }, (_, i) => i / 15 + (i > 10 && i < 26 ? 0.01333333333333 : 0));
  input.index = { timestamps: t, variable: true, fps: 30, end: 6 };
  s.bounce!.frame = 26;
  const nominal = (t[26] - t[10]) / s.slowdown,
    T = nominal + advance,
    travel = 0.026;
  const vz = (COURT.ballRadius - 2.6) / T + (9.81 * T) / 2;
  const at = (seconds: number) =>
    project(p, [
      -1 + (2 * seconds) / T,
      0.4 + (19.6 * seconds) / T,
      2.6 + vz * seconds - (9.81 * seconds ** 2) / 2
    ]);
  s.streak = { ...shift(at(travel), moving ? (travel - advance) / nominal : 0), frame: 10, radius: 1 };
  if (checks)
    s.flight = [11, 13, 16, 19, 22, 24].map((frame) => ({
      ...at((t[frame] - t[10]) / s.slowdown + advance),
      frame,
      radius: 1
    }));
  if (moving) two(input, 10, 26, 0, advance);
  return { input, T, kph: 3.6 * Math.hypot(distance / T, vz), travel };
}

describe('sub-frame contact cues', () => {
  it('uses the local interval and visible travel, not one whole frame', () => {
    const { input, T, kph, travel } = streakScene();
    const r = estimateServe(input);
    expect(r.streakFit!.frameSeconds).toBeCloseTo(0.04);
    expect(r.streakFit!.travelSeconds).toBeCloseTo(travel, 4);
    expect(r.flightSeconds).toBeCloseTo(T, 4);
    expect(r.launchKph).toBeCloseTo(kph, 2);
    delete input.setup.streak;
    const base = estimateServe(input);
    expect(Math.abs(base.launchKph - kph)).toBeGreaterThan(2);
    expect(r.rangeKph[0]).toBeLessThan(base.launchKph);
    expect(r.rangeKph[1]).toBeGreaterThan(base.launchKph);
  });
  it('fits both moving camera and within-frame phase against independent ball centres and exports both', () => {
    const { input, kph } = streakScene(0.018, true, true);
    const result = estimateServe(input);
    expect(result.streakFit!.status).toBe('used');
    expect(result.streakFit!.advanceSeconds).toBeCloseTo(0.018, 3);
    expect(result.launchKph).toBeCloseTo(kph, 0);
    expect(result.flightRms!).toBeLessThan(0.5);
    const data = serveSpeedData({
      section: 'serve-speed',
      result,
      clip: {
        id: 'x',
        name: 'x.mp4',
        speed: 1,
        sourceWidth: width,
        sourceHeight: height,
        serve: input.setup,
        contact: 10,
        index: input.index
      }
    });
    expect(data.cameraMovement?.secondCourtMarks).toHaveLength(6);
    expect(data.cameraMovement?.secondCalibration).toEqual(result.motion!.second);
    expect(data.ballMarks.streakEnd?.sourceTimeSeconds).toBeCloseTo(input.index.timestamps[10]);
    const samples = data.trajectory!.samples;
    expect(samples[0].sourceTimeSeconds).toBeCloseTo(
      input.index.timestamps[10] - 2 * result.streakFit!.advanceSeconds,
      6
    );
    expect(samples.at(-1)!.sourceTimeSeconds).toBeCloseTo(input.index.timestamps[26], 6);
  });
  it('rejects a stale frame and visibly ignores short, reversed or excessive streaks', () => {
    const input = fixture(),
      s = input.setup,
      c = s.contact!,
      base = estimateServe(input);
    s.streak = { ...c, frame: c.frame - 1 };
    expect(() => estimateServe(input)).toThrow(/same frame/);
    for (const delta of [0, -0.03, 0.2]) {
      s.streak = { ...c, x: c.x + delta };
      const result = estimateServe(input);
      expect(result.streakFit?.status).toBe(delta ? 'inconsistent' : 'too-short');
      expect(result.flightSeconds).toBe(base.flightSeconds);
      expect(result.launchKph).toBe(base.launchKph);
      expect(result.rangeKph).toEqual(base.rangeKph);
    }
  });
});
