import { describe, expect, it } from 'vitest';
import type { Point } from '../collaboration/match/decode.mjs';
import { cameraLookAtCourtPoint } from '../src/domain/camera';
import { reconstruct } from '../src/match-replay/timeline';
import { sampleMatch, volleySample } from './fixtures/replay';
import { REPLAY_MOTION, courtTravel, travelPeaks } from '../src/engine/session/courtTravel';

const { data } = sampleMatch;
const volley = (sign: number, viewer: string, marked = true): Point => {
  const s = viewer === 'A' ? 1 : -1;
  // The hitter closes on the net and angles a volley away from the defender.
  return { ...data.points[0], nearId: 'A', endMs: 3900, coverage: 'partial', shots: [
    { ...data.points[0].shots[1], playerId: viewer === 'A' ? 'B' : 'A', tMs: 500,
      feetM: [0, s * 12], opponentM: [-2 * s * sign, -s * 10], bounce: null,
      track: { basis: 'estimated', samples: [[500, -.5 * s * sign, s * 12, 1], [830, -s * sign, s * 9, 3],
        [1170, -s * sign, s * 6, 4], [1500, -1.5 * s * sign, s * 3, 4], [1830, -2 * s * sign, 0, 3],
        [2190, -2.3 * s * sign, -2 * s, 2.2]] } },
    { ...data.points[0].shots[2], tMs: 2200, playerId: viewer, form: 'volley',
      feetM: [-3 * s * sign, -2.8 * s], opponentM: [2 * s * sign, 12 * s],
      bounce: marked ? { tMs: 2820, xyM: [3 * s * sign, 3 * s] } : null,
      track: { basis: 'estimated', samples: [[2200, -2.35 * s * sign, -2 * s, 2.2],
        [2530, .2 * s * sign, .4 * s, 1.6], [2820, 3 * s * sign, 3 * s, .034]] } },
  ] };
};

describe('source-time first-person camera', () => {
  it.each([.8, 16 / 9, 2.4])('leads the landing in either direction and holds through the bounce at %s', aspect => {
    for (const sign of [-1, 1]) for (const viewer of data.players) {
      const point = volley(sign, viewer);
      const r = reconstruct(data, point, viewer);
      const eye = (t: number) => r.frameAt(t, aspect, false)!.camera;
      const yaw = (t: number) => -sign * eye(t).yaw;
      expect(yaw(2100)).toBeGreaterThan(yaw(1790) + 4);
      expect(yaw(2550)).toBeGreaterThan(yaw(2200) + 6);
      for (const t of [2690, 2820, 3010]) {
        const target = cameraLookAtCourtPoint(eye(t), { x: -sign * 3, y: 0, z: 3 });
        expect(Math.abs(eye(t).yaw - target.yaw)).toBeLessThan(4);
      }
      const missing = reconstruct(data, volley(sign, viewer, false), viewer);
      expect(Math.abs(missing.frameAt(3010, aspect, false)!.camera.yaw)).toBeLessThan(yaw(3010) - 12);
      expect(eye(2190)).toEqual(reconstruct(data, point, viewer).frameAt(2190, aspect, true)?.camera);
    }
  });

  it('turns smoothly at 60 fps, including a seek and a change of aspect', () => {
    const r = reconstruct(data, volley(1, 'A'), 'A');
    const eye = (t: number) => r.frameAt(t, 16 / 9, false)!.camera;
    const first = eye(2300);
    let prev = eye(1500);
    for (let i = 1; i < 115; ++i) {
      const next = eye(1500 + i * 1000 / 60);
      expect(Math.hypot(next.yaw - prev.yaw, next.pitch - prev.pitch)).toBeLessThan(2.4);
      expect(Math.abs(next.fov - prev.fov)).toBeLessThan(2);
      prev = next;
    }
    r.frameAt(1800, .8, true);
    expect(eye(2300)).toEqual(first);
    for (const t of [2200, 3600]) {
      const frame = r.frameAt(t, 1.8, false)!;
      expect(frame.nearMotion).toBeNull();
      expect(frame.motion).toBeTruthy();
    }
  });

  it('continues a running volley into the court and brakes before the net', () => {
    const sample = volleySample.data;
    const point = sample.points[0], strike = point.shots.at(-1)!;
    const r = reconstruct(sample, point, strike.playerId);
    const eye = (t: number) => r.frameAt(t, 16 / 9, false)!.camera;
    const impact = eye(strike.tMs), bounce = eye(strike.bounce!.tMs);
    const later = eye(strike.bounce!.tMs + 180), stop = eye(point.endMs! - 1);
    expect(impact.lateral).toBeCloseTo(-strike.feetM![0]);
    expect(bounce.lateral - impact.lateral).toBeGreaterThan(.75);
    expect(impact.behindBaseline - bounce.behindBaseline).toBeGreaterThan(.75);
    expect(later.lateral).toBeGreaterThan(bounce.lateral);
    expect(stop.lateral - later.lateral).toBeLessThan(.35);
    expect(stop.behindBaseline).toBeGreaterThan(-11.885);
    expect(bounce.yaw).toBeLessThan(impact.yaw - 16);
    expect(Math.abs(later.yaw - bounce.yaw)).toBeLessThan(4);
    expect(eye(strike.tMs)).toEqual(impact);
  });

  it('avoids a terminal zoom on a close miss or clipped loft', () => {
    const point = volley(1, 'A', false);
    const hit = point.shots[1];
    const miss: Point = { ...point, shots: [{ ...hit, bounce: { tMs: 2820, xyM: [2, 11.55] },
      track: { basis: 'estimated', samples: [[2200, -2.35, -2, 2.2], [2510, 0, 5, 1.4], [2820, 2, 11.55, .034]] },
    }] };
    const loft: Point = { ...point, shots: [{ ...hit,
      track: { basis: 'estimated', samples: [[2200, -2.35, -2, 2.2], [2510, -2, -.5, 5], [2820, -1, 1, 8]] },
    }] };
    for (const replay of [reconstruct(data, miss, 'B'), reconstruct(data, loft, 'A')]) {
      let prev = replay.frameAt(2430, 16 / 9, false)!.camera;
      for (let i = 1; i <= 75; i++) {
        const next = replay.frameAt(2430 + i * 1000 / 60, 16 / 9, false)!.camera;
        expect(next.fov).toBeLessThan(97);
        expect(Math.abs(next.fov - prev.fov)).toBeLessThan(.65);
        expect(Math.abs(next.pitch - prev.pitch)).toBeLessThan(2);
        prev = next;
      }
    }
  });

  it('reserves a faster approach for fixed replay contacts while keeping practice limits', () => {
    const normal = courtTravel(12, 2.5), fast = courtTravel(12, 2.5, true);
    expect(fast.duration).toBeLessThan(normal.duration);
    expect(travelPeaks(12, normal.duration, normal.ramp).peakSpeed).toBeLessThanOrEqual(7.200001);
    const motion = travelPeaks(12, fast.duration, fast.ramp);
    expect(motion.peakSpeed).toBeCloseTo(REPLAY_MOTION.maxSpeed);
    expect(motion.peakAcceleration).toBeCloseTo(REPLAY_MOTION.maxAcceleration);
  });
});
