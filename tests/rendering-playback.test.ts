import { describe, expect, it } from 'vitest';
import { BufferGeometry, PerspectiveCamera, Vector3 } from 'three';
import { COURT } from '../src/domain/court';
import { magnitude } from '../src/domain/vector';
import { closestPointOnScreenSegment, TennisScene, trajectoryPlaybackState, trajectoryPlaybackTimes } from '../src/engine/rendering/TennisScene';
import { samplePathSegment, trajectoryGeometry, trajectoryPath } from '../src/engine/rendering/trajectoryPath';
import { resolveTrajectory, sampleTrajectoryAt } from '../src/engine/trajectory/physics';
import { rotateCourtFlight } from '../src/engine/session/courtFlight';
import type { CompiledSession } from '../src/engine/session/compileSession';

describe('setup trajectory playback timing', () => {
  it('uses the configured interval as the relaunch cycle', () => {
    expect(trajectoryPlaybackState(5.2, 2.4, true, 5)).toEqual({ sampleTime: expect.closeTo(0.2, 8), visible: true });
    expect(trajectoryPlaybackState(3.2, 2.4, true, 5)).toEqual({ sampleTime: expect.closeTo(3.2, 8), visible: false });
    expect(trajectoryPlaybackState(3.2, 2.4, true, 3)).toEqual({ sampleTime: expect.closeTo(0.2, 8), visible: true });
  });

  it('leaves non-looping rehearsal playback on elapsed time', () => {
    expect(trajectoryPlaybackState(3.2, 2.4, false, 5)).toEqual({ sampleTime: 3.2, visible: true });
  });

  it('keeps earlier balls alive when the configured launch interval overlaps the trajectory', () => {
    expect(trajectoryPlaybackTimes(3.2, 4.4, true, 3)).toEqual([
      expect.closeTo(0.2, 8),
      expect.closeTo(3.2, 8),
    ]);
    expect(trajectoryPlaybackTimes(4.5, 4.4, true, 3)).toEqual([expect.closeTo(1.5, 8)]);
  });

  it('interpolates the nearest point along a projected trajectory segment', () => {
    expect(closestPointOnScreenSegment({ x: 15, y: 7 }, { x: 10, y: 10 }, { x: 30, y: 10 })).toEqual({
      alpha: 0.25,
      distancePx: 3,
    });
    expect(closestPointOnScreenSegment({ x: 4, y: 10 }, { x: 10, y: 10 }, { x: 30, y: 10 })).toEqual({
      alpha: 0,
      distancePx: 6,
    });
  });
});

describe('visible trajectory and hover alignment', () => {
  const flight = resolveTrajectory({
    source: { x: 0, y: 1.15, z: COURT.halfLength - .65 }, target: { x: -2.35, z: -8.9 },
    launchSpeedKmh: 78, spin: 'topspin', surface: 'hard',
  });

  it('draws each landing once and keeps approach and rebound velocities distinct', () => {
    const original = JSON.stringify(flight);
    const path = trajectoryPath(flight), geometry = trajectoryGeometry(path);
    const positions = geometry.getAttribute('position');
    expect(positions.count).toBe(path.length);
    for (const impact of flight.events.filter(e => e.type === 'bounce' || e.type === 'second-bounce')) {
      const i = path.findIndex(point => point.time === impact.time), point = path[i]!;
      expect(path.filter(sample => sample.time === impact.time)).toHaveLength(1);
      expect(point.position).toEqual(impact.position);
      expect(positions.getY(i)).toBeCloseTo(COURT.ballRadius, 7);
      expect(magnitude(point.incomingVelocity!) * 3.6).toBeCloseTo(impact.speedKmh, 8);
      if (impact.postSpeedKmh) expect(magnitude(point.velocity) * 3.6).toBeCloseTo(impact.postSpeedKmh, 8);
      expect(samplePathSegment(path[i - 1]!, point, .99, 1, 1).velocity.y).toBeLessThan(0);
      expect(samplePathSegment(point, path[i + 1]!, .01, 1, 1).velocity.y).toBeGreaterThan(0);
    }
    geometry.dispose();
    expect(JSON.stringify(flight)).toBe(original);
  });

  it('respects a clipped volley and an exact terminal racket sample', () => {
    const clipped = { ...flight, samples: flight.samples.slice(0, 4) };
    expect(trajectoryPath(clipped)).toBe(clipped.samples);
    const bounce = flight.events.find(e => e.type === 'bounce')!;
    const hit = { ...clipped.samples[3]!, time: bounce.time };
    const path = trajectoryPath({ ...clipped, samples: [...clipped.samples, hit] });
    expect(path).toHaveLength(5);
    expect(path.at(-1)?.position).toEqual(hit.position);
  });

  it('clears the secondary guide when an editor changes shots on the same clock', () => {
    const preview = { geometry: new BufferGeometry() };
    const scene = {
      canvas: { dataset: {} }, balls: [], ballTrail: {}, landingZoneControl: { acceptModel() {} },
      playerPreviewLine: preview, setTrajectoryLine() {}, setShotPreviewPending() {},
    } as unknown as TennisScene;
    const clock = { current: 2.4 };
    const select = (player?: typeof flight) => TennisScene.prototype.setSession.call(scene, {
      mode: 'drill', drill: { category: 'preview' }, repetitions: [], shotPreview: { opponent: flight, player },
    } as unknown as CompiledSession, clock);
    select(rotateCourtFlight(flight));
    expect(preview.geometry.getAttribute('position').count).toBeGreaterThan(0);
    select();
    expect(preview.geometry.getAttribute('position').count).toBe(0);
    preview.geometry.dispose();
  });

  it('maps pointer pixels back to the rendered time on both guide lines without a WebGL context', () => {
    const player = rotateCourtFlight(flight);
    const camera = new PerspectiveCamera(55, 1.5, .1, 100);
    camera.position.set(18, 6, -8); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const scene = {
      camera, canvas: { getBoundingClientRect: () => ({ left: 20, top: 10, width: 1200, height: 800 }) },
      trajectoryLine: { visible: true }, session: { shotPreview: { player } },
      lineTrajectory: flight, linePath: trajectoryPath(flight), playerPath: trajectoryPath(player),
    } as unknown as TennisScene;
    const bounce = flight.events.find(e => e.type === 'bounce')!;
    for (const trajectory of [flight, player]) {
      for (const offset of [-.001, 0, .001]) {
        const time = bounce.time + offset;
        const p = sampleTrajectoryAt(trajectory, time, false);
        const screen = new Vector3(p.x, p.y, p.z).project(camera);
        const hit = TennisScene.prototype.trajectorySampleFromClientPoint.call(scene,
          20 + (1 + screen.x) * 600, 10 + (1 - screen.y) * 400, .001, trajectory);
        expect(hit?.time).toBeCloseTo(time, 9);
        expect(hit?.position.y).toBeCloseTo(p.y, 9);
      }
    }
  });
});
