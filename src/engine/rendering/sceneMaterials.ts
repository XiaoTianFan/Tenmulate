import * as THREE from 'three';
import type { SurfaceId } from '../../domain/court';
import { dressSurface } from './playingSurface';

type ProceduralUniforms = Readonly<{
  colorA: { value: THREE.Color };
  colorB: { value: THREE.Color };
  pattern: { value: number };
  wetness: { value: number };
}>;

export type ProceduralMaterial = THREE.MeshStandardMaterial & {
  userData: { proceduralUniforms: ProceduralUniforms } & Record<string, unknown>;
};

export type SceneMaterialLibrary = Readonly<{
  court: ProceduralMaterial;
  runoff: ProceduralMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  darkWall: THREE.MeshStandardMaterial;
}>;

export type SceneMaterialBundle = Readonly<{
  materials: SceneMaterialLibrary;
  textures: readonly THREE.Texture[];
}>;

function overrideMaterial() {
  const material = new THREE.MeshStandardMaterial() as ProceduralMaterial;
  material.userData.proceduralUniforms = {
    colorA: { value: new THREE.Color() }, colorB: { value: new THREE.Color() },
    pattern: { value: 0 }, wetness: { value: 0 },
  };
  return material;
}

const styles = {
  hard: { court: [0x225f91, 0x5091bb], runoff: [0x2a5d47, 0x6c9563], pattern: 0, roughness: .81 },
  clay: { court: [0x9e492a, 0xcf7847], runoff: [0x974527, 0xc26a3d], pattern: 1, roughness: .95 },
  grass: { court: [0x285b31, 0x85a24a], runoff: [0x1f4c2b, 0x7b9946], pattern: 2, roughness: .96 },
} as const;

export function createSceneMaterialBundle(surface: SurfaceId): SceneMaterialBundle {
  const materials = {
    court: overrideMaterial(),
    runoff: overrideMaterial(),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x25343c, roughness: .38, metalness: .72 }),
    darkWall: new THREE.MeshStandardMaterial({ color: 0x242d2e, roughness: .82 }),
  };
  const bundle = { textures: [], materials };
  applyCourtSurface(bundle, surface);
  return bundle;
}

export function applyCourtSurface(bundle: SceneMaterialBundle, surface: SurfaceId) {
  const style = styles[surface];
  for (const role of ['court', 'runoff'] as const) {
    const material = bundle.materials[role];
    const uniforms = material.userData.proceduralUniforms;
    uniforms.colorA.value.setHex(style[role][0]);
    uniforms.colorB.value.setHex(style[role][1]);
    uniforms.pattern.value = style.pattern;
    material.roughness = style.roughness;
    dressSurface(material, surface, uniforms);
  }
}

export function updateSceneMaterialEnvironment(bundle: SceneMaterialBundle, wetness: number) {
  bundle.materials.court.userData.proceduralUniforms.wetness.value = wetness;
  bundle.materials.runoff.userData.proceduralUniforms.wetness.value = wetness;
}
