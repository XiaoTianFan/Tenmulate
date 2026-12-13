import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { OPPONENT_ASSET } from '../src/domain/opponent';
import { OPPONENT_MOTION } from '../src/engine/session/opponentTimeline';
import { OpponentRig } from '../src/engine/rendering/OpponentRig';

async function load(url: string) {
  const bytes = await readFile(new URL(`../public${url}`, import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

it.each([OPPONENT_MOTION.url, OPPONENT_ASSET.url])('draws the face, cap and body in one skinned pass in %s', async url => {
  const gltf = await load(url);
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const rig = new OpponentRig();
  try {
    await rig.load(url);
    const skinned: THREE.SkinnedMesh[] = [];
    rig.group.traverse(object => { if (object instanceof THREE.SkinnedMesh) skinned.push(object); });
    expect(skinned).toHaveLength(1);
    const body = skinned[0]!;
    expect(body.material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(body.geometry.index!.count / 3).toBeLessThan(32_000);
    expect(body.geometry.attributes.position.count).toBeLessThan(18_500);
    expect(rig.group.getObjectByName('OpponentHeadDetails')).toBeUndefined();
    const disposed = vi.fn();
    body.geometry.addEventListener('dispose', disposed);
    rig.dispose();
    expect(disposed).toHaveBeenCalledTimes(1);
  } finally {
    loader.mockRestore();
    rig.dispose();
  }
});

it('bends continuous skin at both elbows and knees while eyes and cap stay attached to the skull', async () => {
  const { scene } = await load(OPPONENT_MOTION.url);
  const body = scene.getObjectByName('NeutralOpponentBody') as THREE.SkinnedMesh;
  const { uv, skinIndex, skinWeight, normal, position } = body.geometry.attributes;
  const bones = body.skeleton.bones.map(bone => bone.name);
  const panels = new Set<number>();
  const bends = new Set<string>();
  let shortestNormal = Infinity, leastHeadWeight = 1;
  let neckRadius = 0;
  for (let i = 0; i < uv.count; ++i) {
    const panel = uv.getX(i);
    panels.add(panel);
    shortestNormal = Math.min(shortestNormal, Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)));
    if (panel === 3 && Math.abs(position.getY(i) - 1.611) < .007) {
      neckRadius = Math.max(neckRadius, Math.abs(position.getX(i)));
    }
    if (panel === 6 || panel === 8 || panel === 9) {
      leastHeadWeight = Math.min(leastHeadWeight, bones[skinIndex.getX(i)] === 'Head' ? skinWeight.getX(i) : 0);
    }
    if (panel !== 0 || skinWeight.getY(i) < .15) continue;
    const pair = [bones[skinIndex.getX(i)], bones[skinIndex.getY(i)]].sort();
    bends.add(pair.join('/'));
  }
  expect(panels).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  expect(shortestNormal).toBeCloseTo(1, 5);
  expect(leastHeadWeight).toBeCloseTo(1, 5);
  expect(neckRadius).toBeGreaterThan(.045);
  expect(neckRadius).toBeLessThan(.061);
  for (const side of ['l', 'r']) {
    expect(bends.has(`lowerarm_${side}/upperarm_${side}`)).toBe(true);
    expect(bends.has(`calf_${side}/thigh_${side}`)).toBe(true);
  }
});

it('wraps the fingers around the handle and frees the guide hand for the toss', async () => {
  const gltf = await load(OPPONENT_MOTION.url);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const racket = gltf.scene.getObjectByName('TennisRacket')!;
  const point = (name: string) =>
    racket.worldToLocal(gltf.scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()));
  for (const name of ['backhand', 'forehand', 'serve'] as const) {
    mixer.stopAllAction();
    const action = mixer.clipAction(gltf.animations.find(clip => clip.name === name)!).play();
    action.time = OPPONENT_MOTION.clips[name].contact;
    mixer.update(0);
    for (const side of name === 'backhand' ? ['r', 'l'] : ['r']) {
      for (const finger of ['index', 'middle', 'ring', 'pinky']) {
        const base = point(finger + '_01_' + side);
        const middle = point(finger + '_02_' + side);
        const tip = point(finger + '_03_' + side);
        // A finger passing through the 19 mm grip could still have both joints outside.
        for (const p of [base.lerp(middle, .5), middle.lerp(tip, .5)]) {
          const radius = Math.hypot(p.x, p.z);
          expect(radius).toBeGreaterThan(.021);
          expect(radius).toBeLessThan(.034);
        }
      }
    }
    if (name === 'serve') expect(point('index_02_l').length()).toBeGreaterThan(.5);
  }
});
