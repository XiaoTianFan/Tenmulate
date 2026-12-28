import { readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { COURT, OPPONENT_POSITION_LIMITS } from '../src/domain/court';
import { SCENE_DEFINITIONS, VENUE_IDS, type ArenaStyle, type VenueId } from '../src/domain/environment';
import { netHeightAt } from '../src/engine/trajectory/physics';
import { dressCourtFixtures } from '../src/engine/rendering/courtFixtures';
import { installFilteredNet } from '../src/engine/rendering/filteredNet';
import { dressSurface } from '../src/engine/rendering/playingSurface';
import { createBallMachine } from '../src/engine/rendering/sceneProps';
import { disposeVenue } from '../src/engine/rendering/VenueAssetManager';

async function loadModel(venue: VenueId, quality = false) {
  await MeshoptDecoder.ready;
  const manifest = JSON.parse(await readFile(`public/assets/venues/${venue}/manifest.json`, 'utf8'));
  const bytes = await readFile('public' + (quality ? manifest : manifest.performance).url);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).readBinary(bytes);
}

// Load only fixture geometry into Three. Keep the real mesh names, sharing,
// transforms and compressed coordinates without a DOM or texture decoder.
async function loadFixtures(venue: VenueId, quality = false, arenaStyle?: ArenaStyle) {
  const model = await loadModel(venue, quality);
  const root = new THREE.Group();
  const geometries = new Map<object, THREE.BufferGeometry>();
  for (const node of model.getRoot().listNodes()) {
    const data = node.getExtras(), name = node.getName();
    if (!data.surfaceRole && !/net |player (chair|cushion|bench|cooler)|timber bench|^regulation |^padded court perimeter/i.test(name)) continue;
    for (const source of node.getMesh()?.listPrimitives() ?? []) {
      let geometry = geometries.get(source);
      if (!geometry) {
        const p = source.getAttribute('POSITION')!;
        const xyz = new THREE.Float32BufferAttribute(new Float32Array(p.getCount() * 3), 3);
        for (let i = 0; i < p.getCount(); i++) {
          const v = p.getElement(i, []);
          xyz.setXYZ(i, v[0], v[1], v[2]);
        }
        geometry = new THREE.BufferGeometry().setAttribute('position', xyz);
        const indices = source.getIndices()?.getArray();
        if (indices) geometry.setIndex(Array.from(indices));
        geometries.set(source, geometry);
      }
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }));
      mesh.name = name;
      mesh.userData = data;
      if (data.surfaceRole) dressSurface(mesh.material, SCENE_DEFINITIONS[venue].defaultSurface);
      mesh.applyMatrix4(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
      root.add(mesh);
    }
  }
  installFilteredNet(root);
  dressCourtFixtures(root, venue, arenaStyle);
  root.updateWorldMatrix(true, true);
  return root;
}

function heightAt(meshes: THREE.Object3D[], x: number, z: number) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 1.5, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObjects(meshes, false)[0]?.point.y;
}

it.each([true, false])('matches the apron cutout to the Milan singles lines (quality %s)', async quality => {
  const root = await loadFixtures('hard-open-arena', quality, 'milan-indoor');
  try {
    const slabs = root.children.filter(mesh => mesh.userData.surfaceRole);
    for (const s of [-1, 1]) for (const offset of [-.001, .001, 1.4]) {
      const x = s * (COURT.singlesWidth / 2 + offset);
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 1, 4), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(slabs)[0];
      expect(hit?.point.y).toBeCloseTo(0, 4);
      expect(hit?.object.userData.surfaceRole).toBe(offset > 0 ? 'runoff' : 'court');
    }
  } finally {
    disposeVenue(root);
  }
});

it.each(VENUE_IDS)('registers the visible net, paint, furniture and runoff in %s', async venue => {
  const root = await loadFixtures(venue);
  try {
    const band = root.getObjectByName('Net cable, headband and centre strap')!;
    for (const x of [-6.1, -5.635, -4.115, -1.73, 0, 3.71, 5.635, 6.12]) {
      expect(heightAt([band], x, 0)).toBeCloseTo(netHeightAt(x), 3);
    }
    const slab = root.children.find(o => o.userData.surfaceRole === 'court')!;
    const bounds = new THREE.Box3().setFromObject(slab);
    expect(bounds.max.y).toBeCloseTo(0, 5);
    expect(bounds.max.x).toBeCloseTo(COURT.doublesWidth / 2, 5);
    expect(bounds.max.z).toBeCloseTo(COURT.halfLength, 5);
    const lines = root.children.find(o => /^Regulation /.test(o.name) && !o.userData.surfaceRole)!;
    expect(lines.visible).toBe(false);

    const trim = root.getObjectByName('Courtside hardware and trim') as THREE.Mesh;
    expect(trim.geometry.index!.count / 3).toBeLessThan(6000);
    const parts = root.children.filter(mesh => mesh === trim || /player (bench|chair|cushion)|equipment frames/i.test(mesh.name));
    const point = new THREE.Vector3();
    let closest = Infinity, lowest = Infinity;
    for (const mesh of parts as THREE.Mesh[]) {
      const p = mesh.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
        if (Math.abs(point.x) < 7 || Math.abs(point.z) > 7) continue;
        closest = Math.min(closest, Math.abs(point.x));
        lowest = Math.min(lowest, point.y);
      }
    }
    expect(closest).toBeGreaterThan(OPPONENT_POSITION_LIMITS.halfWidth + .55);
    expect(lowest).toBeCloseTo(0, 4);
    // A player seat must exist above each pair of supports, even when
    // compact assets have stripped the original seat material.
    const [x, z] = venue === 'hard-open-arena' ? [-10.88, 3.8] : venue === 'clay-sunset-arena'
      ? [-10.60, 3.65] : venue === 'grass-center-court' ? [-10.34, 3.6] : [10.65, 4];
    for (const sign of [-1, 1]) {
      const seat = heightAt(parts, x, z * sign);
      expect(seat).toBeGreaterThan(.44);
      expect(seat).toBeLessThan(.61);
    }
    if (x > 0) {
      const apron = root.children.find(o => o.userData.surfaceRole === 'runoff')!;
      const outer = new THREE.Box3().setFromObject(apron);
      expect(outer.max.x).toBeGreaterThan(12.06);
      expect(outer.max.z).toBeGreaterThan(21.30);
      const pad = root.getObjectByName('Padded court perimeter and aisle gates')!;
      // Closed carts sit behind the competition runoff. The screen
      // counterweights belong to the concourse and the aisles stay open.
      for (const sign of [-1, 1]) {
        expect(heightAt([trim], sign * 10.83, sign * 20.84)).toBeCloseTo(1, 2);
        expect(heightAt([trim], 6, sign * 21.85)).toBeGreaterThan(.11);
        for (const side of [-1, 1]) {
          expect(heightAt([trim, pad], side * 12.04, sign * 5.9)).toBeUndefined();
          expect(heightAt([trim, pad], side * 12.04, sign * 7.5)).toBeGreaterThan(.9);
        }
      }
    }
  } finally { disposeVenue(root); }
});

it('keeps the two clay cooler emblems on their own cabinet faces', async () => {
  const root = await loadFixtures('clay-sunset-arena', true);
  try {
    for (const name of ['Player cooler -6', 'Player cooler 6']) {
      const box = new THREE.Box3().setFromObject(root.getObjectByName(name)!);
      expect(box.max.x).toBeCloseTo(-10.285, 2);
    }
  } finally { disposeVenue(root); }
});

// Check the actual compressed maps, so a future re-export with detailed
// pigment or normal variation cannot silently lose it on the compact path.
it.each(VENUE_IDS)('only folds effectively uniform slab maps in %s', async venue => {
  const model = await loadModel(venue);
  const slabs = model.getRoot().listNodes().filter(node => node.getExtras().surfaceRole);
  expect(slabs).toHaveLength(2);
  for (const slab of slabs) {
    const material = slab.getMesh()!.listPrimitives()[0].getMaterial()!;
    const color = material.getBaseColorTexture()!;
    const { width, height } = await sharp(color.getImage()!).metadata();
    if (width !== 256 || height !== 256) continue;
    if (SCENE_DEFINITIONS[venue].defaultSurface !== 'grass') {
      const { channels } = await sharp(color.getImage()!).stats();
      expect(Math.max(...channels.map(channel => channel.stdev))).toBeLessThan(2);
    }
    const normal = material.getNormalTexture();
    if (normal) {
      const { channels } = await sharp(normal.getImage()!).stats();
      expect(Math.max(...channels.map(channel => channel.stdev))).toBeLessThan(3);
      expect(channels[2].mean).toBeGreaterThan(251);
    }
    const rough = material.getMetallicRoughnessTexture();
    if (rough) {
      const { channels } = await sharp(rough.getImage()!).stats();
      expect(channels[1].stdev).toBeLessThan(1.5);
      expect(channels[2].mean).toBeGreaterThan(253);
    }
  }
});

it('keeps the temporary machine behind the delivery anchor, with both tyres on the court', () => {
  const group = createBallMachine();
  try {
    const carriage = group.getObjectByName('Ball machine carriage') as THREE.Mesh;
    const p = carriage.geometry.getAttribute('position');
    let left = Infinity, right = Infinity;
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) < -.30) left = Math.min(left, p.getY(i));
      if (p.getX(i) > .30) right = Math.min(right, p.getY(i));
    }
    expect(left).toBeCloseTo(0, 5);
    expect(right).toBeCloseTo(0, 5);
    const bounds = new THREE.Box3().setFromObject(group);
    expect(bounds.min.z).toBeCloseTo(group.position.z, 5);
  } finally { disposeVenue(group); }
});
