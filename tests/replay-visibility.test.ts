import { homeOrbit, orbitCamera, parisHomeOrbit, zoomLens } from '../src/match-replay/orbit';
import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { sampleMatch, volleySample } from './fixtures/replay';
import { reconstruct } from '../src/match-replay/timeline';
import { cameraRotationRadians } from '../src/domain/camera';
import { COURT } from '../src/domain/court';

it.each(['timber-hall', 'clay-stadium', 'covered-grass-arena', 'hard-open-arena', 'paris'] as const)(
  'frames a return well behind the baseline throughout one run in %s', venue => {
    const { data } = sampleMatch;
    const point = data.points[0];
    const returner = point.shots[1];
    const at = returner.tMs;
    const hit = { ...returner, feetM: [3.4, 16.4] as const,
      track: { basis: 'estimated' as const, samples: [[at, 2.5, 16.3, 1.45], [at + 120, 2.15, 14, 1.7]] as const } };
    const run = reconstruct(data, { ...point, shots: [hit] }, hit.playerId);
    const orbit = venue === 'paris' ? parisHomeOrbit : homeOrbit;
    for (const aspect of [16 / 9, .85, 2.2, 16 / 9]) {
      const frame = run.frameAt(at, aspect, true, orbit, venue)!;
      const eye = frame.camera;
      const camera = new PerspectiveCamera(2 * Math.atan(Math.tan(eye.fov * Math.PI / 360) / aspect) * 180 / Math.PI, aspect);
      camera.position.set(eye.lateral, eye.eyeHeight, -COURT.halfLength - eye.behindBaseline);
      const { pitch, yaw } = cameraRotationRadians(eye);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      camera.updateMatrixWorld();
      const seen = new Vector3().copy(frame.ball!).project(camera);
      expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(.89);
      expect(Math.abs(seen.z)).toBeLessThan(1);
      expect(run.frameAt(at - 180, aspect, false, orbit, venue)!.camera).toEqual(eye);
      expect(run.frameAt(at + 95, aspect, false, orbit, venue)!.camera).toEqual(eye);
      const fixed = { ...orbit, fov: 71 };
      expect(run.frameAt(at, aspect, true, fixed, venue)!.camera).toEqual(orbitCamera(fixed, aspect, venue));
      expect(run.frameAt(at, aspect, true, orbit, venue)!.camera).toEqual(eye);
    }
  });

it('zooms from the displayed lens at a wall and respects a manual lens across aspect changes', () => {
  const start = { ...homeOrbit, radius: 29 };
  const before = orbitCamera(start, 16 / 9);
  const wider = zoomLens(start, 1.22, 97);
  const after = orbitCamera(wider, 16 / 9);
  expect(after.behindBaseline).toEqual(before.behindBaseline);
  expect(after.fov).toBeGreaterThan(97);
  expect(orbitCamera(wider, .8).fov).toBe(after.fov);
  expect(zoomLens(wider, 1 / 1.22, 80).fov).toBeCloseTo(97, 7);
  expect(zoomLens(start, .001, 97).fov).toBe(35);
  expect(zoomLens(start, 500, 97).fov).toBe(135);
});

it.each([.83, 1.85, 2.4])('keeps contacts and the other player in the first-person frame at aspect %s', aspect => {
  const { data } = sampleMatch;
  const camera = new PerspectiveCamera();
  camera.aspect = aspect;
  const visible = ({ x, y, z }: Vector3) => Math.max(Math.abs(x), Math.abs(y)) < .95 && Math.abs(z) <= 1;
  let count = 0, inside = 0;
  for (const point of data.points.filter(p => p.coverage === 'complete')) for (const viewer of data.players) {
    const timeline = reconstruct(data, point, viewer);
    for (let ms = point.startMs!; ms < point.endMs!; ms += 10) {
      const frame = timeline.frameAt(ms, aspect, true)!;
      if (!frame.ball) continue;
      const { eyeHeight, behindBaseline, lateral, fov } = frame.camera;
      camera.position.set(lateral, eyeHeight, -COURT.halfLength - behindBaseline);
      camera.fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) / aspect) * 180 / Math.PI;
      const { pitch, yaw } = cameraRotationRadians(frame.camera);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const { x, y, z } = frame.ball;
      const seen = visible(new Vector3(x, y, z).project(camera));
      const root = frame.motion!.root;
      expect(visible(new Vector3(root.x, 1.65, root.z).project(camera))).toBe(true);
      if (point.shots.some(s => s.tMs === ms || (s.bounce?.tMs === ms && s.result !== 'out'))) {
        expect(seen, point.pointId + ' / ' + viewer + ' / ' + ms).toBe(true);
      }
      // The pre-existing 99% framing guarantee covers the supplied flight
      // and fitted returns. A new terminal ball can travel behind the eye.
      if (frame.postImpact) {
        expect(y).toBeGreaterThanOrEqual(COURT.ballRadius);
        if (z >= 0) expect(seen).toBe(true);
      } else {
        if (seen) inside++;
        count++;
      }
    }
  }
  // A long miss may leave view as it passes the observer. Avoid a 180° pan.
  expect(inside / count).toBeGreaterThan(.99);
});

it.each([.7, .83, 1.25, 1.55, 16 / 9])('keeps the ball in frame at a wide volley at aspect %s', aspect => {
  const { data } = volleySample;
  const point = data.points[0], shot = point.shots.at(-1)!;
  const r = reconstruct(data, point, shot.playerId);
  const { camera: eye, ball } = r.frameAt(shot.tMs, aspect, false)!;
  const fov = 2 * Math.atan(Math.tan(eye.fov * Math.PI / 360) / aspect) * 180 / Math.PI;
  const camera = new PerspectiveCamera(fov, aspect);
  camera.position.set(eye.lateral, eye.eyeHeight, -COURT.halfLength - eye.behindBaseline);
  const { pitch, yaw } = cameraRotationRadians(eye);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  const p = new Vector3().copy(ball!).project(camera);
  expect(Math.abs(p.x)).toBeLessThan(.89);
  expect(Math.abs(p.y)).toBeLessThan(.89);
  // A sampler on either side of the exact hit should see a stable lens.
  for (const dt of [-17, 17]) {
    const f = r.frameAt(shot.tMs + dt, aspect, false)!;
    expect(Math.abs(f.camera.fov - eye.fov)).toBeLessThan(.2);
  }
});

it('hides only the trajectory when toggled at any contact, from either end and in 3D', () => {
  const { data } = volleySample;
  const point = data.points[0];
  for (const id of data.players) {
    const r = reconstruct(data, point, id);
    for (const shot of [...point.shots].reverse()) {
      for (const orbit of [undefined, homeOrbit]) {
        const clear = r.frameAt(shot.tMs, 1.7, false, orbit)!;
        const line = r.frameAt(shot.tMs, 1.7, true, orbit)!;
        expect(clear.ball).toBeTruthy();
        expect(clear.motion).toBeTruthy();
        if (orbit) expect(clear.nearMotion).toBeTruthy();
        else expect(clear.nearMotion).toBeNull();
        expect(clear.path).toBeNull();
        expect(line.path).toBeInstanceOf(Float32Array);
        expect(!!clear.mark).toBe(!!shot.bounce);
        expect({ ...line, path: null }).toEqual(clear);
        expect(r.frameAt(shot.tMs, 1.7, false, orbit)?.path).toBeNull();
      }
    }
  }
});

it('can mark a measured bounce with no floor annotation and never guesses one from a different time', () => {
  const { data } = volleySample, point = data.points[0], serve = point.shots[0];
  const bounce = { tMs: serve.bounce!.tMs, xyM: null };
  const marker = (tMs: number) => reconstruct(data, { ...point,
    shots: [{ ...serve, bounce: { ...bounce, tMs } }, ...point.shots.slice(1)] }, 'A').frameAt(serve.tMs, 1.7, false)!.mark;
  const [x, z] = serve.bounce!.xyM!;
  expect(marker(bounce.tMs)?.point).toEqual({ x: -x, y: 0, z });
  expect(marker(bounce.tMs - 1)).toBeNull();
});
