import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { airHall } from '../src/domain/airHall';
import { COURT } from '../src/domain/court';
import { installAirHall } from '../src/engine/rendering/airHall';
import { FixtureUniforms } from '../src/engine/rendering/venueLuminaires';
import { homeOrbit, orbitCamera } from '../src/match-replay/orbit';

describe('Practice Hall 2', () => {
  it.each([true, false])('builds two flanking courts and a removable roof in performance mode %s', fast => {
    const root = new THREE.Group();
    installAirHall(root, fast, new FixtureUniforms());
    const hall = root.getObjectByName('Practice Hall 2')!;
    const roof = hall.getObjectByName('Air-supported vault')!;
    expect(roof.userData.arenaPart).toBe('roof');
    expect(hall.children.filter(n => n.name === 'Adjacent practice court').map(n => n.position.x))
      .toEqual([-airHall.bay, airHall.bay]);
    const bounds = new THREE.Box3().setFromObject(roof);
    expect(bounds.max.y).toBeCloseTo(airHall.skirt + airHall.rise, 0);
    expect(bounds.max.z).toBeGreaterThan(COURT.halfLength + 6);
    let triangles = 0;
    hall.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      expect(node.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      triangles += node.geometry.index.count / 3;
    });
    expect(triangles).toBeLessThan(fast ? 60000 : 110000);
  });

  it('keeps the lens inside the curved membrane and clear of courtside seating', () => {
    for (const z of [-18, 0, 18]) for (const azimuth of [0, 45, 90, 180, -90]) {
      for (const elevation of [1, 24, 45, 86]) {
        const cam = orbitCamera({ ...homeOrbit, z, azimuth, elevation, radius: 32 }, 16/9, 'air-hall');
        const depth = Math.abs(COURT.halfLength + cam.behindBaseline);
        const roof = airHall.skirt + airHall.rise * Math.sqrt(1 - (depth / airHall.halfDepth) ** 2);
        expect(depth).toBeLessThan(airHall.halfDepth);
        expect(cam.eyeHeight).toBeLessThan(roof - .6);
        expect(Math.abs(cam.lateral)).toBeLessThan(airHall.bay / 2);
        if (depth < 4.6 && cam.eyeHeight < 2.5) expect(Math.abs(cam.lateral)).toBeLessThan(7.5);
      }
    }
  });
});
