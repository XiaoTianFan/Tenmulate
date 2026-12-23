import { homeOrbit } from '../src/match-replay/orbit';
import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { sampleMatch, volleySample } from '../src/match-replay/sample';
import { reconstruct } from '../src/match-replay/timeline';
import { cameraRotationRadians } from '../src/domain/camera';
import { COURT } from '../src/domain/court';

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
      if (seen) inside++;
      count++;
    }
  }
  // A long miss may leave view as it passes the observer. Avoid a 180° pan.
  expect(inside / count).toBeGreaterThan(.99);
});

it.each([.7, .83, 1.25, 1.55, 16 / 9])('leaves space for the racket at a wide volley at aspect %s', aspect => {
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
        else if (shot.playerId === id) expect(clear.viewerSwing).toBeTruthy();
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
