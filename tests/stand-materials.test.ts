import * as THREE from 'three';
import { expect, it } from 'vitest';
import { dressStands } from '../src/engine/rendering/standMaterials';

it('shades cheap seat shells without additional textures or vertex byte wraparound', () => {
  const material = new THREE.MeshStandardMaterial();
  material.name = 'Moulded hall seating';
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1,
  ], 3));
  const mesh = new THREE.InstancedMesh(geometry, material, 4000);
  dressStands(mesh, 'timber-hall');
  const tint = geometry.getAttribute('color');
  expect(tint.getX(0)).toBeLessThan(tint.getX(1));
  expect(tint.getX(1)).toBeLessThan(tint.getX(2));
  expect(tint.getX(3)).toBe(1);
  expect(material.vertexColors).toBe(true);
  expect(material.map).toBeNull();
  expect(tint.count).toBe(4);
  dressStands(mesh, 'timber-hall');
  expect(geometry.getAttribute('color')).toBe(tint);
});

it('preserves authored occlusion and court materials', () => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  material.name = 'Laminated ash seating • 4';
  const geometry = new THREE.PlaneGeometry();
  const tint = new THREE.Float32BufferAttribute(new Float32Array(12).fill(.4), 3);
  geometry.setAttribute('color', tint);
  dressStands(new THREE.InstancedMesh(geometry, material, 3), 'clay-sunset-arena');
  expect(geometry.getAttribute('color')).toBe(tint);
  const paint = new THREE.MeshStandardMaterial();
  paint.name = 'Court paint and net tape';
  const shader = paint.onBeforeCompile;
  dressStands(new THREE.Mesh(geometry, paint), 'timber-hall');
  expect(paint.onBeforeCompile).toBe(shader);
});
