import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { sampleMatch } from '../src/match-replay/sample';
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
