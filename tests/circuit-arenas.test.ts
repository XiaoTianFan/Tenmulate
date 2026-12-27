import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { arenaStyles, normalizeEnvironmentConfiguration } from '../src/domain/environment';
import { courtId, courtMaterial, switchCourt } from '../src/domain/venueSelection';
import { venueHardCourtColors } from '../src/domain/hardCourtColors';
import { DEFAULT_PREFERENCES } from '../src/storage/appStorage';
import { validatePracticeConfig } from '../src/storage/projectConfigs';
import { disposeVenue } from '../src/engine/rendering/VenueAssetManager';
import { detailArchitecture } from '../src/engine/rendering/venueArchitecture';
import { FixtureUniforms } from '../src/engine/rendering/venueLuminaires';

describe.each(arenaStyles)('%s', style => {
  const finals = style === 'indoor-finals';
  it('retains its own lights, colors and audience across practice and replay settings', () => {
    const env = switchCourt(style);
    expect(env.audience).toBe('full');
    expect(env.lighting).toBe(finals ? 'indoor-bright' : 'day');
    expect(courtMaterial(env)).toBe('hard');
    expect(venueHardCourtColors(env.venue, undefined, style)).not.toEqual(venueHardCourtColors(env.venue));
    const restored = validatePracticeConfig({ ...DEFAULT_PREFERENCES, environment: env });
    expect(courtId(normalizeEnvironmentConfiguration(restored.environment))).toBe(style);
    expect(switchCourt('paris', env).arenaStyle).toBeUndefined();
    expect(switchCourt('hard-open-arena', env).arenaStyle).toBeUndefined();
    const bad = { ...env, venue: 'clay-stadium' };
    expect(normalizeEnvironmentConfiguration(bad).arenaStyle).toBeUndefined();
    expect(() => validatePracticeConfig({ ...restored, environment: bad })).toThrow('Invalid environment');
  });

  it.each([false, true])('keeps the active roof rig registered and both playing ends clear (compact %s)', compact => {
    const root = new THREE.Group();
    const oldRoof = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    oldRoof.userData.arenaPart = 'roof';
    root.add(oldRoof);
    const terraces = new THREE.Object3D();
    terraces.name = 'Tier_1_precast_terraces';
    root.add(terraces);
    detailArchitecture(root, 'hard-open-arena', compact, new FixtureUniforms(), style);
    expect(oldRoof.visible).toBe(false);
    expect(oldRoof.userData.arenaPart).toBeUndefined();
    expect(root.getObjectByName('Blue LED ribbons and aisle lights') !== undefined).toBe(finals);
    const keys = root.children.filter(o => o.userData.role === 'venue-light');
    expect(keys).toHaveLength(4);
    expect(keys.reduce((sum, o) => sum.add(o.position), new THREE.Vector3()).toArray())
      .toEqual([0, expect.any(Number), 0]);
    const roof = root.getObjectByName('Canopy hardware') as THREE.Mesh;
    const lights = root.getObjectByName('Luminaire scatter') as THREE.Mesh;
    for (const part of [roof, lights]) {
      expect(part.userData.arenaPart).toBe('roof');
      expect(part.geometry.index!.count / 3).toBeLessThan(16_000);
      part.geometry.computeBoundingBox();
      expect(part.geometry.boundingBox!.min.y).toBeGreaterThan(15);
    }
    const overhead = new THREE.Raycaster(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0));
    expect(overhead.intersectObject(roof).length > 0).toBe(finals);
    for (const mesh of root.children) {
      if (!(mesh instanceof THREE.Mesh) || !mesh.visible) continue;
      const p = mesh.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(p.getX(i)), h = p.getY(i), z = Math.abs(p.getZ(i));
        if (!Number.isFinite(x + h + z) || (x < 10.7 && z < 19.9 && h < 13.1)) throw Error('Invalid court clearance');
        if (h < 2 && Math.abs(x - 14.3) < 1.4 && Math.abs(z - 10.7) < .97) throw Error('Blocked player entry');
      }
    }
    disposeVenue(root);
  });
});
