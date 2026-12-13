import * as THREE from 'three';
import { expect, it } from 'vitest';
import { COURT } from '../src/domain/court';
import { disposeVenue } from '../src/engine/rendering/VenueAssetManager';
import { FixtureUniforms, installLuminaires } from '../src/engine/rendering/venueLuminaires';
import { VenueTrim } from '../src/engine/rendering/venueTrim';

function hardRoof(runway: boolean) {
  const root = new THREE.Group(), roof = new VenueTrim();
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.34, .035, .84), new THREE.MeshStandardMaterial());
  lamp.material.name = 'LED diffuser';
  lamp.position.set(21.5, 26.47, 0);
  root.add(lamp);
  if (runway) root.name = 'Deep_paired_transverse_runway_trusses';
  root.updateMatrixWorld();
  installLuminaires(root, roof, 'hard-open-arena', new FixtureUniforms());
  roof.install(root, true);
  const hardware = root.getObjectByName('Canopy hardware') as THREE.Mesh;
  const scatter = root.getObjectByName('Luminaire scatter') as THREE.Mesh;
  const triangles = (hardware.geometry.index!.count + scatter.geometry.index!.count) / 3;
  return { root, hardware, scatter, triangles };
}

it('registers the end arches outside the hard arena catwalk and moving roof without extra draws', () => {
  const bare = hardRoof(false), fitted = hardRoof(true);
  expect(fitted.root.children).toHaveLength(3); // Original lamp and two shared roof batches
  expect(fitted.triangles - bare.triangles).toBeLessThan(1_200);
  expect(new THREE.Box3().setFromObject(bare.hardware).max.y).toBeLessThan(28);
  const positions = fitted.hardware.geometry.getAttribute('position');
  const peaks = new Set<number>();
  let insideEdge = Infinity;
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) < 28) continue;
    insideEdge = Math.min(insideEdge, Math.abs(positions.getZ(i)));
    if (positions.getY(i) > 34) peaks.add(Math.sign(positions.getZ(i)));
  }
  expect(insideEdge).toBeGreaterThan(20.88);
  expect(peaks).toEqual(new Set([-1, 1]));
  disposeVenue(bare.root);
  disposeVenue(fitted.root);
});

it('keeps the end arrays and their projected glow above the baseline view', () => {
  const { root, hardware, scatter } = hardRoof(true);
  const litEnds = new Set<number>();
  let clearance = Infinity;
  for (const mesh of [hardware, scatter]) {
    expect(mesh.userData.arenaPart).toBe('roof');
    expect(mesh.castShadow).toBe(false);
    const position = mesh.geometry.getAttribute('position');
    const offset = mesh.geometry.getAttribute('offset');
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getX(i)) > 16 || Math.abs(position.getZ(i)) > 20) continue;
      if (offset?.getX(i)) litEnds.add(Math.sign(position.getZ(i)));
      const distance = COURT.halfLength + COURT.defaultBehindBaseline + Math.abs(position.getZ(i));
      const rise = position.getY(i) + (offset?.getY(i) ?? 0) - COURT.defaultEyeHeight;
      clearance = Math.min(clearance, THREE.MathUtils.radToDeg(Math.atan2(rise, distance)));
    }
  }
  // A level 70° vertical view also covers the landscape camera's narrower vertical field.
  expect(litEnds).toEqual(new Set([-1, 1]));
  expect(clearance).toBeGreaterThan(35);
  disposeVenue(root);
});
