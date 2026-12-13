import { expect, it } from 'vitest';
import * as THREE from 'three';
import { AdaptiveResolution, ContactShadows, courtRatio, mobileAuto, orientBall } from '../src/engine/rendering/courtDetail';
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

it('projects the mobile ball away from the sun and avoids doubling dynamic shadows', () => {
  const batch = new ContactShadows(), rig = new THREE.Group(), ball = new THREE.Mesh();
  rig.visible = false;
  ball.position.set(0, 1, 0);
  const sun = new THREE.DirectionalLight(0xffffff, 4);
  sun.position.set(10, 10, -10);
  sun.shadow.autoUpdate = false;
  batch.setLighting(sun, 0);
  batch.update(rig, [ball]);
  expect(batch.mesh.count).toBe(2);
  const matrix = new THREE.Matrix4();
  batch.mesh.getMatrixAt(1, matrix);
  expect(matrix.elements[12]).toBeCloseTo(-1);
  expect(matrix.elements[14]).toBeCloseTo(1);
  sun.shadow.autoUpdate = true;
  batch.setLighting(sun, 0);
  batch.update(rig, [ball]);
  expect(batch.mesh.count).toBe(1);
});

it('projects a close ball from the actual finite lamp and clears the projection on a venue swap', () => {
  const batch = new ContactShadows(), rig = new THREE.Group(), ball = new THREE.Mesh();
  rig.visible = false;
  ball.position.set(2, 1, 8);
  const lamp = new THREE.SpotLight(0xffffff, 450);
  lamp.position.set(8, 9, 8);
  lamp.target.position.set(2, 0, 8);
  batch.setLighting(new THREE.DirectionalLight(), 1);
  batch.setFixtures([lamp]);
  batch.update(rig, [ball]);
  expect(batch.mesh.count).toBe(2);
  const matrix = new THREE.Matrix4();
  batch.mesh.getMatrixAt(1, matrix);
  expect(matrix.elements[12]).toBeCloseTo(2 - 6 / 8);
  expect(matrix.elements[14]).toBeCloseTo(8);
  lamp.distance = 7;
  batch.setFixtures([lamp]);
  batch.update(rig, [ball]);
  expect(batch.mesh.count).toBe(1);
  lamp.distance = 0;
  batch.setFixtures([lamp]);
  batch.update(rig, [ball]);
  expect(batch.mesh.count).toBe(2);
  batch.setFixtures([]);
  batch.update(rig, [ball]);
  expect(batch.mesh.count).toBe(1);
});

it('keeps the toe contact while lifting the heel and uploads only active shadow instances', () => {
  const batch = new ContactShadows(), rig = new THREE.Group();
  const heel = new THREE.Bone(), toe = new THREE.Bone();
  heel.name = 'foot_l'; toe.name = 'ball_l';
  heel.position.set(.3, .1, 0); toe.position.set(.46, .034, 0);
  rig.add(heel, toe);
  batch.bind(rig);
  function density(x: number) {
    rig.updateMatrixWorld(true);
    batch.update(rig, []);
    const m = new THREE.Matrix4();
    for (let i = 0; i < batch.mesh.count; i++) {
      batch.mesh.getMatrixAt(i, m);
      if (Math.abs(m.elements[12] - x) < .001) return m.elements[5];
    }
    return 0;
  }
  const planted = density(.3), forefoot = density(.46);
  expect(forefoot).toBeGreaterThan(.4);
  heel.position.y += .2;
  expect(density(.3)).toBeLessThan(planted * .25);
  expect(density(.46)).toBeCloseTo(forefoot);
  expect(batch.mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 16 * batch.mesh.count }]);
});

it('keeps the projected string bed centred and front-facing for either racket hand', () => {
  const rig = new THREE.Group(), batch = new ContactShadows();
  const hoop = new THREE.Mesh(new THREE.BoxGeometry(.24, .32, .02).translate(0, .46, 0));
  hoop.name = 'RacketHoop';
  hoop.position.set(.34, 1, 0);
  hoop.rotation.x = Math.PI / 2;
  rig.add(hoop);
  const sun = new THREE.DirectionalLight(0xffffff, 4);
  sun.position.set(0, 10, 0);
  sun.shadow.autoUpdate = false;
  batch.setLighting(sun, 0);
  batch.bind(rig);
  for (const sign of [-1, 1]) {
    rig.scale.x = sign;
    rig.updateMatrixWorld(true);
    batch.update(rig, []);
    const matrix = new THREE.Matrix4();
    batch.mesh.getMatrixAt(batch.mesh.count - 1, matrix);
    const m = matrix.elements;
    expect(m[12]).toBeCloseTo(sign * .34);
    expect(m[14]).toBeCloseTo(.46);
    expect(m[0] * m[10] - m[2] * m[8]).toBeGreaterThan(0);
  }
});

it('bounds the solar silhouette with a single plane across overlapping joints and changing light angles', () => {
  const batch = new ContactShadows(), rig = new THREE.Group();
  const joints = ['upperarm_l', 'lowerarm_l', 'hand_l'].map((name, i) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(1 + .14 * i, 1.4 - .2 * i, 7 + .11 * i);
    return bone;
  });
  rig.add(...joints);
  rig.updateMatrixWorld(true);
  batch.bind(rig);
  const sun = new THREE.DirectionalLight(0xffffff, 4);
  sun.shadow.autoUpdate = false;
  for (const direction of [[0, 10, 0], [-15, 8, 6], [13, 9, -5]]) {
    sun.position.fromArray(direction);
    batch.setLighting(sun, 0);
    batch.update(rig, []);
    // One diffuse contact and one combined projection for both arm segments.
    expect(batch.mesh.count).toBe(2);
    const inverse = new THREE.Matrix4();
    batch.mesh.getMatrixAt(1, inverse);
    const height = inverse.elements[13];
    inverse.invert();
    for (const joint of joints) {
      const hit = joint.position.clone().addScaledVector(sun.position, -joint.position.y / sun.position.y);
      hit.y = height;
      hit.applyMatrix4(inverse);
      expect(Math.max(Math.abs(hit.x), Math.abs(hit.z))).toBeLessThan(.5);
    }
  }
});

it('adapts from actual tablet resolution and recovers only with sustained headroom', () => {
  const adaptation = new AdaptiveResolution();
  const slow = () => adaptation.sample(43, 1.12, 1.12, true);
  expect(slow()).toBeNull();
  expect(slow()).toBeNull();
  expect(adaptation.sample(3, 1.12, 1.12, false)).toBeNull();
  expect(slow()).toBeNull();
  expect(slow()).toBeNull();
  expect(slow()?.ratio).toBeCloseTo(.97);
  const fast = () => adaptation.sample(60, .97, 1.12, true);
  for (let i = 0; i < 11; i++) expect(fast()).toBeNull();
  expect(fast()?.ratio).toBeCloseTo(1.045);
});
