import * as THREE from 'three';
import type { SurfaceId } from '../../domain/court';
import { applyCourtSurface, createSceneMaterialBundle } from './sceneMaterials';
import { createBallMachine } from './sceneProps';

/** Gameplay equipment and surface overrides only. Visible venue detailing
 * is registered to the active Blender asset after loading. */
export const createCourt = (surface: SurfaceId) => {
  const group = new THREE.Group();
  group.name = 'tenmulate-canonical-court-world';
  const materialBundle = createSceneMaterialBundle(surface);
  group.add(createBallMachine());
  return { group, materialBundle, setSurface: (next: SurfaceId) => applyCourtSurface(materialBundle, next) };
};
