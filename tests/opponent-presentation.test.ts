import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { OPPONENT_MOTION } from '../src/engine/session/opponentTimeline';
import { OpponentRig } from '../src/engine/rendering/OpponentRig';

it('keeps the fitted player to one skinned draw and a single rigid head batch during playback', async () => {
  const bytes = await readFile(new URL(`../public${OPPONENT_MOTION.url}`, import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const rig = new OpponentRig();
  try {
    await rig.load();
    const skinned: THREE.SkinnedMesh[] = [];
    rig.group.traverse(object => { if (object instanceof THREE.SkinnedMesh) skinned.push(object); });
    expect(skinned).toHaveLength(1);
    const details = rig.group.getObjectByName('OpponentHeadDetails') as THREE.Mesh;
    expect(details.parent?.name).toBe('Head');
    expect(details.geometry.index!.count / 3).toBeLessThan(1500);
    const disposed = vi.fn();
    details.geometry.addEventListener('dispose', disposed);
    for (const hand of ['right', 'left'] as const) {
      rig.sampleMotion({ root: { x: 1, y: 0, z: 12 }, yaw: Math.PI, hand, lookYaw: .21,
        layers: [{ clip: 'ready', time: .4, weight: 1 }], event: null, verticalCorrection: 0, toss: null });
      const bounds = new THREE.Box3().setFromObject(details);
      expect(bounds.isEmpty()).toBe(false);
      expect(bounds.getCenter(new THREE.Vector3()).y).toBeGreaterThan(1.3);
      expect(bounds.getSize(new THREE.Vector3()).length()).toBeLessThan(.5);
    }
    rig.dispose();
    expect(disposed).toHaveBeenCalledTimes(1);
  } finally {
    loader.mockRestore();
    rig.dispose();
  }
});
