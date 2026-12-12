import { expect, it } from 'vitest';
import * as THREE from 'three';
import { ContactShadows, courtRatio, mobileAuto, orientBall } from '../src/engine/rendering/courtDetail';
import type { ResolvedTrajectory } from '../src/engine/trajectory/physics';

it('bounds tablet fill cost and retains manual quality resolution', () => {
  expect(mobileAuto(1180, 5, true)).toBe(true);
  expect(mobileAuto(1180, 1, true)).toBe(true);
  expect(mobileAuto(1180, 0, false)).toBe(false);
  expect(mobileAuto(390, 0, false)).toBe(true);
  const ratio = courtRatio(1180, 820, 1.5, true);
  expect(1180 * 820 * ratio ** 2).toBeCloseTo(1_250_000);
  expect(courtRatio(1180, 820, 1.75, false)).toBe(1.75);
  expect(courtRatio(820, 1180, .8, true)).toBe(.8);
});

it('reconstructs spin from absolute time even after seeking', () => {
  const trajectory = { intent: { spin: 'topspin' }, launchVelocity: { x: 0, y: 0, z: -30 },
    resolved: { spinRateRpm: 600 } } as ResolvedTrajectory;
  const ball = new THREE.Mesh();
  orientBall(ball, trajectory, .025);
  const quarter = ball.quaternion.clone();
  expect(quarter.x).toBeCloseTo(-Math.SQRT1_2);
  orientBall(ball, trajectory, .8);
  orientBall(ball, trajectory, .025);
  expect(ball.quaternion.equals(quarter)).toBe(true);
});

it('fades ball occlusion with height and clears the batch on hide', () => {
  const batch = new ContactShadows(), rig = new THREE.Group(), ball = new THREE.Mesh();
  rig.visible = false;
  const matrix = new THREE.Matrix4();
  const opacity = () => {
    batch.update(rig, [ball]);
    batch.mesh.getMatrixAt(0, matrix);
    return matrix.elements[5];
  };
  const ground = opacity();
  ball.position.y = 1;
  expect(opacity()).toBeLessThan(ground);
  ball.visible = false;
  batch.update(rig, [ball]);
  expect(batch.mesh.visible).toBe(false);
  expect(batch.mesh.count).toBe(0);
});
