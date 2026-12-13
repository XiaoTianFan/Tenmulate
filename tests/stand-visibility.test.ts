import * as THREE from 'three';
import { it, expect } from 'vitest';
import { installStandVisibility } from '../src/engine/rendering/standVisibility';

const camera = new THREE.PerspectiveCamera(45, 1.48, .1, 225);
const scene = new THREE.Scene();
const renderer = {} as THREE.WebGLRenderer;
const material = new THREE.MeshStandardMaterial();

function loop(count: number, visit: (x: number, z: number, i: number) => void) {
  for (let i = 0; i < count; i++) {
    const angle = 29 * i * Math.PI * 2 / count;
    visit(Math.sin(angle) * 30, Math.cos(angle) * 44, i);
  }
}

function turn(yaw: number) {
  camera.position.set(2, 2, -12);
  camera.lookAt(2 + 20 * Math.sin(yaw), 6, -12 + 20 * Math.cos(yaw));
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
}

it('retains every visible triangle and restores the complete canopy for shadows and cutaways', () => {
  const geometry = new THREE.BufferGeometry();
  const xyz: number[] = [];
  loop(3200, (x, z, i) => {
    // A few long beams have endpoints far outside the centroid sector.
    xyz.push(x, 8, z, x, 9, z, i % 307 ? x + .45 : -x, 8, z);
  });
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  const ids = Array.from({ length: xyz.length / 3 }, (_, i) => i);
  geometry.setIndex(ids);
  const roof = new THREE.Mesh(geometry, material);
  const root = new THREE.Group();
  root.add(roof);
  roof.rotateY(.22);
  root.updateMatrixWorld();
  installStandVisibility(root);
  const index = geometry.index!.array;
  expect(Array.from(index).sort((a, b) => a - b)).toEqual(ids);
  const point = new THREE.Vector3(), bounds = new THREE.Box3();
  for (let angle = 0; angle < 360; angle += 15) {
    const f = turn(angle * Math.PI / 180);
    roof.onBeforeRender(renderer, scene, camera, geometry, material, root);
    const { start, count } = geometry.drawRange;
    if (!angle) expect(count).toBeLessThan(index.length / 2);
    let missing = 0;
    for (let i = 0; i < index.length; i += 3) {
      if (i >= start && i < start + count) continue;
      bounds.makeEmpty();
      for (let k = i; k < i + 3; k++) {
        bounds.expandByPoint(point.fromBufferAttribute(geometry.attributes.position, index[k]).applyMatrix4(roof.matrixWorld));
      }
      if (f.intersectsBox(bounds)) missing++;
    }
    expect(missing).toBe(0);
    roof.onAfterRender(renderer, scene, camera, geometry, material, root);
    expect(geometry.drawRange).toEqual({ start: 0, count: Infinity });
  }
});

it('keeps the compact seat transforms and shortens the draw without any later uploads', () => {
  const geometry = new THREE.BoxGeometry(.4, .6, .4);
  geometry.setAttribute('seatProfile', new THREE.BufferAttribute(new Int8Array(48), 2));
  const seats = new THREE.InstancedMesh(geometry, material, 2048);
  const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  loop(seats.count, (x, z, i) => seats.setMatrixAt(i, matrix.makeTranslation(x, 3 + i / 2048, z)));
  const root = new THREE.Group();
  root.add(seats);
  root.updateMatrixWorld();
  installStandVisibility(root);
  const ids = new Set<number>();
  for (let i = 0; i < seats.count; i++) {
    seats.getMatrixAt(i, matrix);
    ids.add((matrix.elements[13] - 3) * 2048);
  }
  expect(ids.size).toBe(2048);
  const version = seats.instanceMatrix.version;
  for (let angle = 0; angle < 360; angle += 15) {
    const f = turn(angle * Math.PI / 180);
    seats.onBeforeRender(renderer, scene, camera, geometry, material, root);
    if (!angle) expect(seats.count).toBeLessThan(1024);
    let missing = 0;
    for (let i = seats.count; i < 2048; i++) {
      seats.getMatrixAt(i, matrix);
      if (f.containsPoint(point.setFromMatrixPosition(matrix))) missing++;
    }
    expect(missing).toBe(0);
    seats.onAfterRender(renderer, scene, camera, geometry, material, root);
    expect(seats.count).toBe(2048);
    expect(seats.instanceMatrix.version).toBe(version);
  }
});
