import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { arenaModel, arenaStyles, clayArenaStyles, isClayArenaStyle, isGrassArenaStyle, normalizeEnvironmentConfiguration } from '../src/domain/environment';
import { courtId, courtMaterial, switchCourt } from '../src/domain/venueSelection';
import { venueHardCourtColors } from '../src/domain/hardCourtColors';
import { DEFAULT_PREFERENCES } from '../src/storage/appStorage';
import { validatePracticeConfig } from '../src/storage/projectConfigs';
import { disposeVenue, VenueAssetManager } from '../src/engine/rendering/VenueAssetManager';
import { bowls, roofOpenings } from '../src/engine/rendering/venueSections';
import { detailArchitecture } from '../src/engine/rendering/venueArchitecture';
import { FixtureUniforms } from '../src/engine/rendering/venueLuminaires';
import { orderCompactSeats } from '../src/engine/rendering/seatSectors';
import { cornerBoard, fitDeckSeats } from '../src/engine/rendering/upperDeck';

it('fills uneven colour batches without losing the last Benidorm rows', () => {
  const root = new THREE.Group();
  const shells = [2, 4].map(capacity => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), capacity);
    mesh.material.name = 'Laminated ash seating • ' + capacity;
    mesh.count = 1;
    root.add(mesh);
    return mesh;
  });
  const seats = [0, 1, 2, 3].map(x => [x, 15, 42, 0] as const);
  expect(() => fitDeckSeats(root, [...seats, [4, 15, 42, 0]], true)).toThrow('Upper stand exceeds shell capacity');
  expect(shells.map(s => s.count)).toEqual([1, 1]);
  fitDeckSeats(root, seats, true);
  expect(shells.map(s => s.count)).toEqual([2, 4]);
  const m = new THREE.Matrix4();
  shells[1].getMatrixAt(3, m);
  expect(m.elements[12]).toBe(3);
  disposeVenue(root);
});

describe.each(arenaStyles)('%s', style => {
  const finals = style === 'indoor-finals';
  const seville = style === 'seville-04' || style === 'seville-11';
  const broadcastHall = style === 'marseille-indoor' || style === 'metz-indoor' || style === 'cologne-indoor'
    || style === 'sofia-indoor' || style === 'malaga-indoor';
  const clubClay = style === 'hill-clay' || style === 'riviera-clay';
  const openClubs = style === 'queens-grandstand' || style === 'buenos-aires-clay' || style === 'estoril-clay'
    || style === 'eastbourne-grass' || style === 'los-angeles-hard';
  const australia = style === 'sydney-open' || style === 'adelaide-hard';
  const teamClay = style === 'madrid-ring' || style === 'valencia-ring' || style === 'benidorm-clay';
  const teamHall = style === 'belgrade-indoor' || style === 'nis-indoor' || style === 'glasgow-indoor'
    || style === 'birmingham-indoor' || style === 'trier-indoor';
  const indoor = finals || style === 'london-indoor' || style === 'basel-indoor' || style === 'paris-indoor'
    || style === 'harbour-arena' || style === 'vienna-indoor' || style === 'rotterdam-indoor' || style === 'iberian-indoor'
    || style === 'nordic-indoor' || style === 'nordic-charcoal' || style === 'bluff-indoor'
    || style === 'pavilion-indoor' || style === 'valley-indoor'
    || style === 'exhibition-black' || style === 'neva-indoor' || style === 'milan-indoor'
    || style === 'lake-indoor' || style === 'lake-clay'
    || style === 'antwerp-indoor' || seville || broadcastHall || teamHall
    || style === 'steppe-indoor' || style === 'arch-indoor' || style === 'riverbank-arena' || style === 'adelaide-hard';
  const clay = isClayArenaStyle(style);
  const grass = isGrassArenaStyle(style);
  const model = arenaModel(style);

  it('retains its own lights, colors and audience across practice and replay settings', () => {
    const env = switchCourt(style);
    expect(env.audience).toBe(style === 'cologne-indoor' || style === 'queens-grandstand' ? 'empty' : 'full');
    if (broadcastHall || style === 'queens-grandstand') expect(switchCourt(style, { ...env, audience: 'half' }).audience).toBe('half');
    const night = style === 'pacific-arena' || style === 'pacific-bowl';
    expect(env.lighting).toBe(indoor ? 'indoor-bright' : night ? 'night' : 'day');
    expect(courtMaterial(env)).toBe(clay ? 'clay' : grass ? 'grass' : 'hard');
    if (clay || grass) {
      expect(env.venue).toBe(indoor ? 'clay-stadium' : clay ? 'clay-sunset-arena' : 'grass-center-court');
      expect(venueHardCourtColors(env.venue, undefined, style)).toEqual(venueHardCourtColors(env.venue));
      expect(switchCourt(env.venue, env).arenaStyle).toBeUndefined();
    } else expect(venueHardCourtColors(env.venue, undefined, style)).not.toEqual(venueHardCourtColors(env.venue));
    const restored = validatePracticeConfig({ ...DEFAULT_PREFERENCES, environment: env });
    expect(courtId(normalizeEnvironmentConfiguration(restored.environment))).toBe(style);
    expect(switchCourt('paris', env).arenaStyle).toBeUndefined();
    expect(switchCourt('hard-open-arena', env).arenaStyle).toBeUndefined();
    const bad = { ...env, venue: indoor && clay ? 'timber-hall' : 'clay-stadium' };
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
    const fixtures = new FixtureUniforms();
    const upper = detailArchitecture(root, model, compact, fixtures, style);
    expect(oldRoof.visible).toBe(false);
    expect(oldRoof.userData.arenaPart).toBeUndefined();
    expect(root.getObjectByName('Blue LED ribbons and aisle lights') !== undefined).toBe(finals);
    const keys = root.children.filter(o => o.userData.role === 'venue-light');
    expect(keys).toHaveLength(4);
    expect(keys.reduce((sum, o) => sum.add(o.position), new THREE.Vector3()).toArray()).toEqual([0, expect.any(Number), 0]);
    const roof = root.getObjectByName('Canopy hardware') as THREE.Mesh;
    const lights = root.getObjectByName('Luminaire scatter') as THREE.Mesh;
    for (const part of [roof, lights]) {
      expect(part.userData.arenaPart).toBe('roof');
      expect(part.geometry.index!.count / 3).toBeLessThan(16_000);
      part.geometry.computeBoundingBox();
      expect(part.geometry.boundingBox!.min.y).toBeGreaterThan(15);
    }
    const overhead = new THREE.Raycaster(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0));
    expect(overhead.intersectObject(roof).length > 0).toBe(indoor);
    if (style === 'metal-clay' || style === 'river-arena' || style === 'basel-indoor' || style === 'paris-indoor'
      || style === 'island-arena' || style === 'canopy-arena' || style === 'oasis-arena'
      || style === 'maple-arena' || style === 'park-arena' || style === 'diamond-stadium' || style === 'dune-arena'
      || style === 'harbour-arena' || style === 'vienna-indoor' || style === 'rotterdam-indoor'
      || style === 'iberian-indoor' || style === 'metropolitan-open' || style === 'metropolitan-hard'
      || style === 'capital-hard' || grass || style === 'blue-clay'
      || style === 'steppe-indoor' || style === 'arch-indoor' || style === 'riverbank-arena'
      || style === 'lagoon-arena' || style === 'bay-stadium' || style === 'bay-blue' || style === 'lotus-stadium'
      || style === 'nordic-indoor' || style === 'nordic-charcoal' || style === 'bluff-indoor'
      || style === 'pavilion-indoor' || style === 'valley-indoor' || style === 'pacific-bowl'
      || style === 'bavarian-clay' || style === 'adriatic-clay'
      || style === 'exhibition-black' || style === 'neva-indoor' || style === 'milan-indoor'
      || style === 'lake-indoor' || style === 'lake-clay'
      || style === 'antwerp-indoor' || seville || clubClay || broadcastHall || teamClay || teamHall || openClubs || australia
      || style === 'classic-clay' || style === 'houston-hard' || style === 'melbourne-green'
      || style === 'pacific-arena' || style === 'garden-clay' || style === 'canopy-clay') {
      expect(roof.castShadow).toBe(!indoor);
      expect(roof.geometry.index!.array).toBeInstanceOf(Uint16Array);
      expect((root.getObjectByName('Stand hardware') as THREE.Mesh).geometry.index!.array).toBeInstanceOf(Uint16Array);
      const height = (x: number, z: number) => {
        overhead.ray.origin.set(x, 0, z);
        return overhead.intersectObject(roof)[0]?.point.y;
      };
      for (const x of [-9, 9]) for (const z of [-19, 19]) expect(height(x, z) !== undefined).toBe(indoor);
      if (style === 'metal-clay' || style === 'blue-clay') {
        for (const [x, z] of [[24.4, 1.5], [-24.4, 1.5], [1.5, 35.7], [1.5, -35.7]]) expect(height(x, z)).toBeGreaterThan(27);
        expect(height(-60, 4)).toBeGreaterThan(30);
        expect(height(60, 4)).toBeUndefined();
      } else if (seville) {
        const early = style === 'seville-04';
        expect(upper?.seats).toHaveLength(early ? 2268 : 1890);
        expect(upper?.seats.every(([, , z]) => Math.abs(z) > 44)).toBe(true);
        // The later space frame is lower and shorter. Its sloping
        // wings continue up from the central grid over both end stands.
        expect(height(.32, 2.14)).toBeGreaterThan(early ? 21.7 : 19.7);
        expect(height(.32, 2.14)).toBeLessThan(early ? 25.9 : 23.4);
        for (const k of [-1, 1]) {
          const aboveEnd = height(2, k * 43);
          if (early) expect(aboveEnd).toBeUndefined();
          else expect(aboveEnd).toBeGreaterThan(25);
        }
        expect(height(37, 47)).toBeUndefined();
        expect(roofOpenings[style]).toBeUndefined();
      } else if (style === 'madrid-ring' || style === 'valencia-ring') {
        const madrid = style === 'madrid-ring';
        expect(upper?.seats).toHaveLength(madrid ? 5824 : 3456);
        // Both box levels wrap the court. Every tread sits under the
        // circular roof and outside the last temporary bleacher.
        const radii = upper!.seats.map(([x, , z]) => Math.hypot(x, z));
        expect(Math.min(...radii)).toBeGreaterThan(47);
        expect(Math.max(...radii)).toBeLessThan(madrid ? 54 : 51);
        for (let j = 0; j < 12; j++) {
          const x = Math.sin(j * Math.PI / 6), z = Math.cos(j * Math.PI / 6);
          expect(height(x * 49, z * 49)).toBeGreaterThan(madrid ? 27 : 23);
          expect(height(x * 39, z * 39)).toBeUndefined();
        }
      } else if (style === 'benidorm-clay') {
        expect(upper?.seats).toHaveLength(380 * 19);
        expect(height(43, 0)).toBeUndefined();
        expect(height(51.4, 24.6)).toBeGreaterThan(28);
      } else if (teamHall) {
        if (style === 'belgrade-indoor') {
          expect(upper?.seats).toHaveLength(342 * 19);
          expect(height(1, 43)).toBeGreaterThan(19);
          expect(height(1, 43)).toBeLessThan(21);
          expect(height(9, 8)).toBeGreaterThan(33);
        } else if (style === 'nis-indoor') {
          expect(upper).toBeUndefined();
          expect(height(30, 3)).toBeGreaterThan(height(1, 1)! + 1);
        } else if (style === 'trier-indoor') {
          expect(upper).toBeUndefined();
          expect(root.getObjectByName('Trier concourse lights')).toBeTruthy();
          const booth = new THREE.Raycaster(new THREE.Vector3(0, 17.5, 0), new THREE.Vector3(-1, 0, 0));
          const stands = root.getObjectByName('Stand hardware')!;
          expect(booth.intersectObject(stands)[0].distance).toBeCloseTo(31.88, 2);
          expect(height(.32, 2.14)).toBeGreaterThan(height(31, 2.14)! + 1);
          expect(height(1, 44)).toBeGreaterThan(20);
          expect(venueHardCourtColors(model, undefined, style)).toEqual({ court: '#405536', runoff: '#2a271f' });
        } else if (style === 'glasgow-indoor') {
          expect(upper?.seats).toHaveLength(342 * 9);
          expect(height(3, 10.47)).toBeGreaterThan(22);
          expect(height(3, 10.47)).toBeLessThan(24);
        } else {
          expect(upper?.seats).toHaveLength(342 * 17);
          expect(height(.7, .9)).toBeGreaterThan(18);
          expect(height(.7, .9)).toBeLessThan(20);
        }
      } else if (broadcastHall) {
        if (style === 'sofia-indoor' || style === 'malaga-indoor') {
          const sofia = style === 'sofia-indoor';
          expect(upper?.seats).toHaveLength(342 * (sofia ? 17 : 13));
          expect(height(.34, .41)).toBeGreaterThan(sofia ? 34 : 19);
          if (!sofia) expect(height(.34, .41)).toBeLessThan(20); // centre-hung cube
          for (const k of [-1, 1]) {
            const screen = sofia ? height(.54, k * 43.25) : height(.54, k * 5.26);
            expect(screen).toBeGreaterThan(19);
            expect(screen).toBeLessThan(22);
          }
        } else {
          expect(upper).toBeUndefined();
          expect(height(.17, .21)).toBeGreaterThan(style === 'cologne-indoor' ? 27 : 19);
          if (style === 'cologne-indoor') {
            expect(lights.geometry.getAttribute('position').count).toBe(80 * 8);
            expect(root.getObjectByName('Cologne backdrop wash')).toBeTruthy();
          }
        }
      } else if (style === 'antwerp-indoor') {
        expect(upper?.seats).toHaveLength(816);
        expect(upper?.seats.every(([x]) => Math.abs(x) > 35)).toBe(true);
        expect(height(0, 3)).toBeGreaterThan(22);
        expect(height(14.35, 8)).toBeLessThan(18);
        expect(root.getObjectByName('Antwerp gallery ribbons')).toBeDefined();
      } else if (clubClay) {
        expect(upper).toBeUndefined();
        const [width, depth] = roofOpenings[style]!;
        for (const s of [-1, 1]) for (const k of [-1, 1]) {
          expect(height(s * width / 2, k * depth / 2)).toBeUndefined();
          const lamp = style === 'hill-clay' ? height(s * 34.01, k * 41.23) : height(s * 32.68, k * 22);
          expect(lamp).toBeGreaterThan(style === 'hill-clay' ? 25 : 20);
        }
      } else if (style === 'classic-clay' || style === 'houston-hard') {
        const classic = style === 'classic-clay';
        expect(upper?.style).toBe(style);
        expect(upper?.seats).toHaveLength(classic ? 6840 : 3060);
        const deck = root.getObjectByName('Upper stand terraces') as THREE.Mesh;
        expect(deck.geometry.index!.count / 3).toBeLessThan(14_000);
        expect(deck.geometry.index!.array).toBeInstanceOf(Uint16Array);
        expect(deck.castShadow).toBe(true);
        const flags = root.getObjectByName('Clay arena pennants');
        expect(flags?.userData.arenaPart).toBe(classic ? 'roof' : undefined);
        // Sky through both ends and above the main stands. The only
        // overhead elements here are on the rear parapet or the masts.
        for (const k of [-1, 1]) {
          expect(height(.1, k * 44)).toBeUndefined();
          expect(height(k * 36, .1)).toBeUndefined();
          expect(height(k * 26, k * 31)).toBeUndefined();
        }
      } else if (style === 'melbourne-green') {
        expect(upper).toBeUndefined();
        expect(root.getObjectByName('Terraced corner beds')).toBeDefined();
        // Two parked leaf skins on side rails. Nothing spans the open
        // centre and the end of each guide track bears on the fixed roof.
        for (const k of [-1, 1]) {
          expect(height(k * 18.8, 21)).toBeUndefined();
          expect(height(k * 28, .43)).toBeGreaterThan(25);
          expect(height(.31, k * 28)).toBeGreaterThan(25);
          expect(height(k * 41, 5)).toBeGreaterThan(24);
        }
      } else if (openClubs) {
        // The banks must follow all four lighting anchors, leaving
        // the entire sky above the central court open.
        const [x, z, y] = style === 'buenos-aires-clay' ? [31.65, 37.3, 25.4]
          : style === 'estoril-clay' ? [32.3, 21.2, 22.24]
          : style === 'queens-grandstand' ? [36, 32, 28.8]
          : style === 'eastbourne-grass' ? [25.92, 33.4, 20.1] : [32.4, 40.8, 27.1];
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const head = new THREE.Vector3(x * sx, style === 'queens-grandstand' && sx < 0 ? 21.45 : y, z * sz);
          expect(keys.some(k => k.position.distanceTo(head) < .05)).toBe(true);
          if (style === 'queens-grandstand') {
            // The western racks must illuminate the court without shining through the membrane.
            const ray = new THREE.Raycaster(new THREE.Vector3(), head.clone().normalize(), 0, head.length() - .65);
            expect(ray.intersectObject(roof)).toHaveLength(0);
          }
          expect(height(21 * sx, 27 * sz)).toBeUndefined();
        }
        if (style === 'eastbourne-grass') {
          expect(upper?.seats).toHaveLength(1908);
          expect(upper?.seats.some(([x]) => x < -22)).toBe(false);
        } else if (style === 'queens-grandstand') {
          expect(upper?.seats).toHaveLength(1764);
          expect(upper?.seats.every(([x]) => x < 0)).toBe(true);
          // Shade the west gallery and both ends, but leave the eastern walkway open.
          expect(height(-39, 1)).toBeGreaterThan(25);
          expect(height(39, 1)).toBeUndefined();
          for (const s of [-1, 1]) expect(height(.5, s * 47)).toBeGreaterThan(20);
        } else if (style === 'los-angeles-hard') {
          expect(upper?.seats).toHaveLength(880);
          expect(upper?.seats.every(([x]) => x > 34)).toBe(true);
        } else expect(upper).toBeUndefined();
      } else if (style === 'sydney-open') {
        expect(upper).toBeUndefined();
        expect(height(24, 10)).toBeUndefined();
        expect(height(47, .14)).toBeGreaterThan(28);
        expect(height(1.46, 52)).toBeGreaterThan(28);
        const [width, length] = roofOpenings[style]!;
        for (const x of [-width / 2, width / 2]) for (const z of [-length / 2, length / 2])
          expect(height(x, z)).toBeUndefined();
      } else if (style === 'adelaide-hard') {
        expect(upper).toBeUndefined();
        expect(height(.41, 2.03)).toBeGreaterThan(26);
        expect(height(34.65, 44.18)).toBeGreaterThan(19);
        expect(height(36.95, 1.55)).toBeUndefined();
      } else if (style === 'riverbank-arena') {
        expect(upper).toBeUndefined();
        expect(height(1.41, .39)).toBeGreaterThan(26);
        expect(height(41.3, 1.8)).toBeGreaterThan(23);
        expect(height(42.9, 1.8)).toBeUndefined();
      } else if (style === 'steppe-indoor') {
        expect(upper).toBeUndefined();
        expect(height(.47, .34)).toBeLessThan(21);
        expect(height(31.35, 1.8)).toBeGreaterThan(21);
        expect(root.getObjectByName('Steppe press lighting')).toBeDefined();
      } else if (style === 'nordic-indoor' || style === 'nordic-charcoal') {
        expect(upper).toBeUndefined();
        expect(height(.26, 1.16)).toBeGreaterThan(29);
        expect(height(32.87, 1.16)).toBeLessThan(20);
        expect(root.getObjectByName('Nordic light boxes')).toBeDefined();
      } else if (style === 'bluff-indoor') {
        expect(upper).toBeUndefined();
        expect(height(.26, 1.16)).toBeLessThan(17);
        expect(height(.26, 11.64)).toBeGreaterThan(25);
        expect(root.getObjectByName('Bluff press windows')).toBeDefined();
      } else if (style === 'neva-indoor' || style === 'milan-indoor' || style === 'lake-indoor' || style === 'lake-clay') {
        expect(upper).toBeUndefined();
        if (style === 'milan-indoor') {
          expect(height(1, 1)).toBeGreaterThan(17);
          expect(height(1, 1)).toBeLessThan(18);
          expect(height(9, 3)).toBeGreaterThan(28);
          expect(root.getObjectByName('Milan portal lighting')).toBeDefined();
        } else if (style === 'neva-indoor') {
          expect(height(1.5, 3.5)).toBeGreaterThan(26);
          expect(height(32.5, 3.5)).toBeLessThan(24);
          expect(root.getObjectByName('Neva press cabins')).toBeDefined();
        } else {
          expect(height(.5, 3.5)).toBeGreaterThan(25);
          expect(height(3.09, 3.51)).toBeLessThan(20);
          expect(root.getObjectByName('Lakeside press lights')).toBeDefined();
        }
      } else if (style === 'adriatic-clay' || style === 'bavarian-clay') {
        expect(upper).toBeUndefined();
        const [width, length] = roofOpenings[style]!;
        for (const x of [-width / 2, width / 2]) for (const z of [-length / 2, length / 2])
          expect(height(x, z)).toBeUndefined();
        if (style === 'adriatic-clay') {
          expect(height(15, 44)).toBeGreaterThan(15);
          expect(height(15, -44)).toBeUndefined();
        } else {
          expect(height(-38.5, 4)).toBeGreaterThan(18);
          expect(height(38.5, 4)).toBeUndefined();
        }
      } else if (style === 'metropolitan-open' || style === 'metropolitan-hard' || style === 'capital-hard'
        || style === 'exhibition-black'
        || style === 'pavilion-indoor' || style === 'valley-indoor' || style === 'pacific-bowl'
        || style === 'bay-stadium' || style === 'bay-blue' || style === 'lotus-stadium' || style === 'lagoon-arena' || style === 'arch-indoor'
        || style === 'iberian-indoor' || grass) {
        const seats = {
          'metropolitan-open': 7524, 'metropolitan-hard': 7524, 'capital-hard': 3780,
          'iberian-indoor': 5404, 'club-grass': 3465, 'westphalia-grass': 6512,
          'hill-grass': 3636, 'bay-stadium': 4914, 'bay-blue': 4914,
          'lagoon-arena': 4784, 'lotus-stadium': 5152, 'arch-indoor': 6804,
          'pavilion-indoor': 4896, 'valley-indoor': 6156, 'pacific-bowl': 6176,
          'exhibition-black': 6498,
        };
        expect(upper?.style).toBe(style);
        expect(upper?.seats.length).toBe(seats[style]);
        const tiers = root.getObjectByName('Upper stand terraces') as THREE.Mesh;
        expect(tiers.castShadow).toBe(true);
        expect(tiers.geometry.index!.array).toBeInstanceOf(Uint16Array);
        expect(tiers.geometry.index!.count / 3).toBeLessThan(14_000);
        if (style === 'metropolitan-open' || style === 'metropolitan-hard') {
          for (const s of [-1, 1]) {
            expect(height(35.8 * s, 35.8)).toBeUndefined();
            expect(height(46 * s, 3) !== undefined).toBe(style === 'metropolitan-hard');
            expect(height(2, 47 * s) !== undefined).toBe(style === 'metropolitan-hard');
          }
        } else if (style === 'bay-stadium' || style === 'bay-blue') {
          for (const s of [-1, 1]) {
            expect(height(33 * s, 1)).toBeUndefined();
            expect(height(69 * s, 1)).toBeGreaterThan(45);
            expect(height(69 * s, 58)).toBeLessThan(39);
          }
        } else if (style === 'lagoon-arena') {
          expect(height(1, 48)).toBeGreaterThan(25);
          expect(height(1, -48)).toBeUndefined();
          const [width, length] = roofOpenings[style]!;
          for (const x of [-width / 2, width / 2]) for (const z of [-length / 2, length / 2])
            expect(height(x, z)).toBeUndefined();
        } else if (style === 'lotus-stadium') {
          const [width, length] = roofOpenings[style]!;
          for (const x of [-width / 2, width / 2]) for (const z of [-length / 2, length / 2])
            expect(height(x, z)).toBeUndefined();
          for (let i = 0; i < 12; i++) {
            const a = i * Math.PI / 6;
            expect(height(41 * Math.sin(a), 48 * Math.cos(a))).toBeGreaterThan(28);
          }
        } else if (style === 'pavilion-indoor') {
          expect(upper!.seats.some(([x, , z]) => x > 34 && Math.abs(z) < 21)).toBe(false);
          expect(upper!.seats.some(([x, , z]) => x < -34 && Math.abs(z) < 21)).toBe(true);
          expect(root.getObjectByName('Pavilion light channels')).toBeDefined();
          expect(height(30.1, 49.27)).toBeGreaterThan(26);
          expect(height(1, 1)).toBeGreaterThan(31);
        } else if (style === 'exhibition-black') {
          expect(height(1, 1)).toBeLessThan(22);
          expect(height(9, 19)).toBeGreaterThan(36);
          expect(root.getObjectByName('Split exhibition halo')?.userData.arenaPart).toBe('roof');
          expect(root.getObjectByName('Twin gallery lights')).toBeDefined();
        } else if (style === 'valley-indoor') {
          expect(height(1, 1)).toBeLessThan(22);
          expect(height(8, 19)).toBeGreaterThan(31);
          expect(root.getObjectByName('Valley suite lighting')).toBeDefined();
        } else if (style === 'pacific-bowl') {
          expect(height(1, 62)).toBeGreaterThan(30);
          expect(height(51, 2)).toBeGreaterThan(26);
          expect(height(35, 0)).toBeUndefined();
        } else if (style === 'arch-indoor') {
          expect(root.getObjectByName('Flown light ring')?.userData.arenaPart).toBe('roof');
          expect(root.getObjectByName('Arch suites')).toBeDefined();
          expect(height(1, 1)).toBeLessThan(20);
          expect(height(-9, -14)).toBeGreaterThan(30);
        } else if (style === 'hill-grass') {
          expect(upper!.seats.some(([, , z]) => z > 30)).toBe(false);
          expect(upper!.seats.some(([, , z]) => z < -30)).toBe(true);
          expect(height(1, 42)).toBeUndefined();
        } else if (style === 'westphalia-grass') {
          expect(height(16, .12)).toBeUndefined();
          expect(height(24, .12)).toBeGreaterThan(23);
          expect(height(.1, 31)).toBeGreaterThan(23);
          const [width, length] = roofOpenings[style]!;
          for (const x of [-width / 2, width / 2]) for (const z of [-length / 2, length / 2])
            expect(height(x, z)).toBeUndefined();
        } else if (style === 'club-grass') {
          expect(upper?.seats.some(([x]) => x < -22)).toBe(false);
          expect(height(1, 42)).toBeUndefined();
        } else if (style === 'capital-hard') {
          expect(height(1, 53)).toBeGreaterThan(20);
          expect(height(38, 1)).toBeUndefined();
        } else {
          expect(height(1, 1)).toBeGreaterThan(30);
          expect(root.getObjectByName('Diffused clerestory')).toBeDefined();
        }
      } else if (style === 'river-arena') {
        expect(height(6, 45)).toBeGreaterThan(30);
        expect(height(6, -45)).toBeUndefined();
        expect(lights.geometry.boundingBox!.min.y).toBeGreaterThan(35);
      } else if (style === 'basel-indoor') {
        expect(height(1, 1)).toBeLessThan(21);
        for (const x of [-39, 39]) expect(height(x, 1)).toBeGreaterThan(24);
        expect(root.getObjectByName('Press box windows')?.userData.arenaPart).toBe('roof');
      } else if (style === 'paris-indoor') {
        expect(height(1, 1)).toBeGreaterThan(31);
        expect(root.getObjectByName('Octagonal catwalk lights')?.userData.arenaPart).toBe('roof');
      } else if (style === 'island-arena') {
        for (const x of [-48, 48]) expect(height(x, 5)).toBeGreaterThan(27);
        expect(height(36, 1)).toBeUndefined();
      } else if (style === 'canopy-arena') {
        for (const [x, z] of [[30, 2], [-30, 2], [0, 42], [0, -42]]) expect(height(x, z)).toBeGreaterThan(35);
        expect(roof.geometry.boundingBox!.max.y).toBeGreaterThan(60);
      } else if (style === 'oasis-arena') {
        expect(height(-25, 7)).toBeGreaterThan(16);
        expect(height(25, 7)).toBeUndefined();
        expect(height(31, 7)).toBeGreaterThan(16);
        expect(height(-5, 42)).toBeUndefined();
      } else if (style === 'diamond-stadium') {
        expect(root.getObjectByName('Double blue club ribbons')?.visible).toBe(true);
        for (const side of [-1, 1]) {
          expect(height(side * 21.95, 25.95)).toBeUndefined();
          expect(height(side * 26, .62)).toBeGreaterThan(29);
          expect(height(.37, side * 29)).toBeGreaterThan(29);
        }
        expect(roof.geometry.boundingBox!.max.y).toBeGreaterThan(39);
      } else if (style === 'harbour-arena') {
        expect(height(1.42, .81)).toBeGreaterThan(35);
        expect(height(42, 5)).toBeGreaterThan(28);
        expect(root.getObjectByName('Harbour clerestory')?.userData.arenaPart).toBe('roof');
      } else if (style === 'canopy-clay') {
        expect(height(-3, 23.91)).toBeGreaterThan(30);
        expect(height(34.4, 1.3)).toBeGreaterThan(24);
        expect(height(-3, -23.91)).toBeUndefined();
      } else if (style === 'garden-clay' || style === 'vienna-indoor' || style === 'rotterdam-indoor'
        || style === 'pacific-arena') {
        const capacity = { 'garden-clay': 1980, 'vienna-indoor': 2880, 'rotterdam-indoor': 3876, 'pacific-arena': 5684 };
        expect(upper?.style).toBe(style);
        expect(upper?.seats).toHaveLength(capacity[style]);
        const tiers = root.getObjectByName('Upper stand terraces') as THREE.Mesh;
        expect(tiers.castShadow).toBe(true);
        expect(tiers.geometry.index!.array).toBeInstanceOf(Uint16Array);
        expect(tiers.geometry.index!.count / 3).toBeLessThan(14_000);
        if (style === 'garden-clay') {
          expect(height(3, 43)).toBeUndefined();
          expect(root.getObjectByName('Garden hillside')?.visible).toBe(true);
        } else if (style === 'pacific-arena') {
          for (const s of [-1, 1]) expect(height(39.33 * s, 1.2)).toBeGreaterThan(23);
        } else if (style === 'vienna-indoor') {
          expect(height(3.24, 4)).toBeGreaterThan(26);
          expect(height(31.7, 4)).toBeGreaterThan(29);
          expect(root.getObjectByName('Blue transverse floods')?.userData.arenaPart).toBe('roof');
        } else {
          expect(height(0, 0)).toBeCloseTo(17.83);
          expect(height(6, 0)).toBeGreaterThan(29);
          expect(root.getObjectByName('Harbour skyline lights')?.userData.arenaPart).toBe('roof');
        }
      } else if (style === 'maple-arena' || style === 'park-arena' || style === 'dune-arena') {
        expect(upper?.style).toBe(style);
        const capacity = { 'maple-arena': 7520, 'park-arena': 5400, 'dune-arena': 1936 };
        const target = { 'maple-arena': 36, 'park-arena': 33, 'dune-arena': 30 };
        expect(upper?.seats.length).toBe(capacity[style]);
        expect(lights.geometry.boundingBox!.getCenter(new THREE.Vector3()).y).toBeCloseTo(target[style], 0);
        const tiers = root.getObjectByName('Upper stand terraces') as THREE.Mesh;
        expect(tiers.castShadow).toBe(true);
        expect(tiers.geometry.index!.array).toBeInstanceOf(Uint16Array);
        expect(tiers.geometry.index!.count / 3).toBeLessThan(14_000);
        const lamps = root.getObjectByName('Gallery and skyline lamps') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        const brightness = (level: number) => {
          fixtures.fixtureLevel.value = level;
          lamps.onBeforeRender({} as THREE.WebGLRenderer, new THREE.Scene(), new THREE.Camera(),
            lamps.geometry, lamps.material, new THREE.Group());
          return lamps.material.color.r;
        };
        expect(brightness(1)).toBeGreaterThan(brightness(0));
        // The diagonally mounted video walls face the run-off, above the
        // promenade. No floodlight should hang over the playing surface.
        for (const s of [-1, 1]) {
          const { at, y } = cornerBoard(style, s);
          const a = new THREE.Vector3(...at(0, y)), b = new THREE.Vector3(...at(1, y));
          const normal = b.sub(a).cross(new THREE.Vector3(0, 1, 0));
          expect(normal.dot(a)).toBeLessThan(-30);
          expect(height(0, s * 34)).toBeUndefined();
        }
      }
      const p = lights.geometry.getAttribute('position');
      const position = new THREE.Vector3();
      if (style === 'nordic-indoor' || style === 'nordic-charcoal' || style === 'pavilion-indoor'
        || style === 'valley-indoor' || style === 'bluff-indoor' || style === 'pacific-bowl'
        || style === 'exhibition-black' || style === 'neva-indoor' || style === 'milan-indoor'
        || style === 'lake-indoor' || style === 'lake-clay'
        || style === 'antwerp-indoor' || seville || clubClay || broadcastHall || teamClay || teamHall || openClubs || australia
        || style === 'classic-clay' || style === 'houston-hard' || style === 'melbourne-green'
        || style === 'adriatic-clay' || style === 'bavarian-clay') {
        // Every physical lens and its billboard halo share one draw.
        // Check winding separately from the position of the light anchor.
        const normal = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
        for (let i = 0; i < p.count; i += 8) {
          position.fromBufferAttribute(p, i);
          normal.fromBufferAttribute(p, i + 1).sub(position).cross(up);
          if (normal.dot(position) >= 0) throw Error('A court light faces away from the playing surface');
        }
      }
      for (const key of keys) {
        let distance = Infinity;
        for (let i = 0; i < p.count; i++) distance = Math.min(distance, position.fromBufferAttribute(p, i).distanceTo(key.position));
        expect(distance).toBeLessThan(.55);
      }
    }
    if (style === 'london-indoor' || style === 'petal-stadium') {
      const halo = root.getObjectByName(indoor ? 'Suspended blue halos' : 'Gallery perimeter light');
      expect(halo?.userData.arenaPart).toBe('roof');
      for (let i = 0; i < 8; i++) {
        const a = (i + .5) * Math.PI / 4 + .34;
        const covered = (r: number) => {
          overhead.ray.origin.set(54 * r * Math.cos(a), 32, 64 * r * Math.sin(a));
          return overhead.intersectObject(roof).length > 0;
        };
        expect(covered(.19)).toBe(indoor);
        expect(covered(.49)).toBe(true);
      }
    }
    for (const mesh of root.children) {
      if (!(mesh instanceof THREE.Mesh) || !mesh.visible) continue;
      const p = mesh.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(p.getX(i)), h = p.getY(i), z = Math.abs(p.getZ(i));
        if (!Number.isFinite(x + h + z) || (x < 10.7 && z < 19.9 && h < 13.1)) throw Error('Invalid court clearance');
        const b = bowls[model]!;
        if (h < 2 && Math.abs(x - b.x) < 1.4 && Math.abs(z - b.access.z) < .97) throw Error('Blocked player entry');
      }
    }
    disposeVenue(root);
  });
});

const nativeDecks = [...clayArenaStyles.filter(s => s !== 'garden-clay' && s !== 'classic-clay'
  && s !== 'madrid-ring' && s !== 'valencia-ring' && s !== 'benidorm-clay'
  && s !== 'seville-04' && s !== 'seville-11'), 'oasis-arena', 'steppe-indoor',
  'neva-indoor', 'milan-indoor', 'lake-indoor',
  'marseille-indoor', 'metz-indoor', 'cologne-indoor', 'nis-indoor', 'trier-indoor',
  'riverbank-arena', 'adelaide-hard', 'sydney-open', 'nordic-indoor', 'nordic-charcoal', 'bluff-indoor'] as const;
it.each(nativeDecks)('%s keeps the audience and seat shells on the same decks', style => {
  const root = new THREE.Group();
  const seats = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 4);
  const hard = !isClayArenaStyle(style);
  const singleTier = hard && style !== 'sydney-open' || style === 'buenos-aires-clay' || style === 'estoril-clay'
    || style === 'coastal-clay' || style === 'bavarian-clay' || style === 'adriatic-clay'
    || style === 'hill-clay' || style === 'riviera-clay' || style === 'lake-clay';
  seats.material.name = hard ? 'Moulded polypropylene • blue 1' : 'Laminated ash seating • 1';
  const rows = [14.15, 2.47, 22.4, 11.44];
  rows.forEach((y, i) => seats.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, y + .65, i)));
  const west = new THREE.Mesh(new THREE.BoxGeometry());
  west.name = 'Tier_2_precast_terraces';
  const east = new THREE.Object3D();
  east.name = 'Tier_1_precast_terraces';
  root.add(seats, west, east);
  const model = arenaModel(style);
  const manager = new VenueAssetManager(() => {}, model, undefined, style);
  detailArchitecture(root, model, false, new FixtureUniforms(), style);
  const expected = rows.filter(y => y < (manager.audienceCeiling ?? Infinity));
  expect(expected.length).toBe(singleTier ? 2 : 4);
  expect(seats.count).toBe(expected.length);
  for (const [i, y] of expected.entries()) {
    const matrix = new THREE.Matrix4();
    seats.getMatrixAt(i, matrix);
    expect(matrix.elements[13]).toBeCloseTo(y + .65, 5);
    expect(matrix.elements[14]).toBe(rows.indexOf(y));
  }
  expect(west.visible).toBe(!singleTier);
  expect(!!root.getObjectByName('Terraced hillside')).toBe(style === 'coastal-clay');
  expect(!!root.getObjectByName('Courtside planters')).toBe(!hard && !singleTier && style !== 'canopy-clay');
  manager.dispose();
  disposeVenue(root);
});

it.each(['maple-arena', 'park-arena', 'dune-arena', 'garden-clay', 'pacific-arena', 'vienna-indoor', 'rotterdam-indoor',
  'classic-clay', 'houston-hard', 'antwerp-indoor', 'seville-04', 'seville-11',
  'sofia-indoor', 'malaga-indoor',
  'madrid-ring', 'valencia-ring', 'benidorm-clay', 'belgrade-indoor', 'glasgow-indoor', 'birmingham-indoor',
  'eastbourne-grass', 'los-angeles-hard', 'queens-grandstand', 'hill-grass', 'lagoon-arena', 'bay-stadium', 'bay-blue', 'lotus-stadium', 'arch-indoor',
  'pavilion-indoor', 'valley-indoor', 'pacific-bowl', 'exhibition-black',
  'metropolitan-open', 'metropolitan-hard', 'capital-hard', 'iberian-indoor', 'westphalia-grass', 'club-grass'] as const)(
  '%s registers each replacement seat once in either render mode', style => {
    let whiteSeats: number | undefined;
    for (const compact of [false, true]) {
      const root = new THREE.Group();
      const tiers = new THREE.Object3D();
      tiers.name = 'Tier_1_precast_terraces';
      const old = new THREE.Mesh(new THREE.BoxGeometry());
      old.name = 'Tier_2_precast_terraces';
      root.add(tiers, old);
      if (isGrassArenaStyle(style)) {
        const apron = new THREE.Mesh(new THREE.PlaneGeometry());
        apron.name = 'Continuous_garden_foundation_below_bowl_and_apron';
        root.add(apron);
      }
      const matrix = new THREE.Matrix4();
      const clay = isClayArenaStyle(style);
      const grass = isGrassArenaStyle(style);
      for (let color = 1; color <= 4; color++) {
        const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 2048);
        mesh.material.name = (clay ? 'Laminated ash seating • ' : grass ? 'Moulded garden green seating ' : 'Moulded polypropylene • blue ') + color;
        mesh.setMatrixAt(0, matrix.makeTranslation(color, 3.3, 25));
        for (let i = 1; i < mesh.count; i++) mesh.setMatrixAt(i, matrix.makeTranslation(i, 14.5, 45));
        root.add(mesh);
      }
      const deck = detailArchitecture(root, arenaModel(style), compact, new FixtureUniforms(), style)!;
      expect(old.visible).toBe(false);
      if (grass) expect(root.getObjectByName('Continuous_garden_foundation_below_bowl_and_apron')?.visible).toBe(false);
      // Compare in the actual instance buffer precision. Several even
      // seat spacings end exactly halfway between two millimetre marks.
      const index = (x: number, y: number, z: number) => [x, y, z].map(Math.fround).join(':');
      const offset = compact ? .015 : clay ? .0427 : grass ? .038 : .032;
      const occupants = new Set(deck.seats.map(([x, y, z, yaw]) =>
        index(x - offset * Math.sin(yaw), y + (compact ? .655 : clay ? .635 : grass ? .6375 : .645), z - offset * Math.cos(yaw))));
      expect(occupants.size).toBe(deck.seats.length);
      let lower = 0, white = 0;
      const tint = new THREE.Color();
      root.traverse(mesh => {
        if (!(mesh instanceof THREE.InstancedMesh)) return;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          const { elements: m } = matrix;
          if (style === 'pacific-arena') {
            mesh.getColorAt(i, tint);
            if (tint.b > .4) white++;
          }
          if (m[13] < (grass ? 6.1 : 13.8)) { lower++; continue; }
          if (m[12] * m[8] + m[14] * m[10] >= 0 || !occupants.delete(index(m[12], m[13], m[14]))) {
            throw Error('Unregistered stand seat');
          }
        }
      });
      expect(lower).toBe(4);
      expect(occupants.size).toBe(0);
      if (style === 'pacific-arena') {
        expect(white).toBeGreaterThan(1000);
        expect(white).toBeLessThan(deck.seats.length - 1000);
        whiteSeats ??= white;
        expect(white).toBe(whiteSeats);
      }
      disposeVenue(root);
    }
  },
);

it.each(['diamond-stadium', 'harbour-arena', 'sydney-open', 'riviera-clay'] as const)('%s keeps both color bands after compact seat ordering', style => {
  const root = new THREE.Group();
  const seats = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 4);
  const club = style === 'riviera-clay';
  seats.material.name = club ? 'Laminated ash seating • 2' : 'Moulded polypropylene • blue 2';
  const lower = new THREE.Object3D();
  lower.name = 'Tier_1_precast_terraces';
  root.add(seats, lower);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  const points = club ? [[2, 8, -31], [-14, 3.4, 0], [22, 8, -6], [0, 3.4, 23]]
    : [[34, 15.2, -40], [-14, 3.4, 0], [36, 15.2, 42], [0, 3.4, 23]];
  points.forEach(([x, y, z], i) => seats.setMatrixAt(i, matrix.makeTranslation(x, y, z)));
  detailArchitecture(root, arenaModel(style), true, new FixtureUniforms(), style);
  orderCompactSeats(seats);
  expect(seats.count).toBe(4);
  for (let i = 0; i < seats.count; i++) {
    seats.getMatrixAt(i, matrix);
    seats.getColorAt(i, color);
    if (club) {
      expect(color.b > color.r).toBe(Math.abs(matrix.elements[14]) > 20);
      continue;
    }
    const lowerDeck = style === 'diamond-stadium' ? color.r > color.b
      : style === 'sydney-open' ? color.g > color.b : color.b > .42;
    expect(lowerDeck).toBe(matrix.elements[13] < 13.8);
  }
  disposeVenue(root);
});
