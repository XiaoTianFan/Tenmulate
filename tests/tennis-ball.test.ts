import { expect, it } from 'vitest';
import * as THREE from 'three';
import { feltMap, finishBall, orientBall } from '../src/engine/rendering/tennisBall';
import { integrateTrajectory } from '../src/engine/trajectory/physics';
import type { SurfaceId } from '../src/domain/court';

it('uses a single mipmapped field with sparse ink and recessed rubber seams', () => {
  const map = feltMap();
  expect(map.minFilter).toBe(THREE.LinearMipmapLinearFilter);
  expect(map.generateMipmaps).toBe(true);
  expect(map.wrapS).toBe(THREE.RepeatWrapping);
  const bytes = map.image.data as Uint8Array;
  let seams = 0, ink = 0, overlap = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    if (bytes[i + 1] > 220) {
      seams++;
      if (bytes[i] > 130 || bytes[i + 2] > 0) overlap++;
    }
    if (bytes[i + 2] > 128) ink++;
  }
  expect(overlap).toBe(0);
  expect(seams).toBeGreaterThan(1200);
  expect(ink).toBeGreaterThan(200);
  const material = new THREE.MeshStandardMaterial({ map, bumpMap: map });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(), material);
  finishBall(ball);
  const shader = { fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader as never, {} as never);
  expect(shader.fragmentShader).toContain('float channel');
  expect(shader.fragmentShader).toContain('float fuzz');
});

it('preserves the seam through impact, follows surface-specific impulses and restores a seek', () => {
  const sample = (surface: SurfaceId) => {
    const shot = integrateTrajectory({
      source: { x: 0, y: 1.4, z: 12 }, target: { x: 2, z: -10 }, launchSpeedKmh: 95,
      spin: 'slice', spinRateRpm: 1100, surface,
    }, { x: 1, y: -2, z: -26 });
    const ball = new THREE.Mesh();
    const time = shot.events.find(event => event.type === 'bounce')!.time;
    orientBall(ball, shot, time - .000001);
    const before = ball.quaternion.clone();
    orientBall(ball, shot, time + .000001);
    expect(before.angleTo(ball.quaternion)).toBeLessThan(.001);
    orientBall(ball, shot, time + .06);
    const after = ball.quaternion.clone();
    orientBall(ball, shot, time + 1);
    orientBall(ball, shot, time + .06);
    expect(ball.quaternion.equals(after)).toBe(true);
    return after;
  };
  expect(sample('grass').angleTo(sample('clay'))).toBeGreaterThan(.01);
});
