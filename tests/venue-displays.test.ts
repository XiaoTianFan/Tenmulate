import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { arenaModel, arenaStyles, isArenaStyle, isClayArenaStyle, isGrassArenaStyle } from '../src/domain/environment';
import { bindCourtDisplay, installDisplays } from '../src/engine/rendering/venueDisplays';
import { disposeVenue } from '../src/engine/rendering/VenueAssetManager';
import { VenueTrim } from '../src/engine/rendering/venueTrim';
import { lastLaunchSpeed, lastStarted } from '../src/engine/session/sessionFlights';
import type { CompiledSession } from '../src/engine/session/compileSession';

afterEach(() => vi.unstubAllGlobals());

it('shows the last actual launch at either end of a rally, including after a backwards seek', () => {
  const flight = (startTime: number, launchSpeedKmh: number) => ({
    startTime, trajectory: { resolved: { launchSpeedKmh } },
  });
  const scheduledFlights = [flight(3, 173.7), flight(4.9, 81), flight(7.3, 124)];
  const scheduled = { scheduledFlights } as unknown as CompiledSession;
  const repetitions = [{ ...scheduledFlights[0], rallyReturn: { ...scheduledFlights[1], contactTime: 1.9 } }, scheduledFlights[2]];
  const practice = { repetitions } as unknown as CompiledSession;
  for (const [time, expected] of [[2.99, undefined], [3, 173.7], [4.9, 81], [7.3, 124], [30, 124], [5, 81], [0, undefined]] as const) {
    const active = lastStarted(practice.repetitions, time) ?? practice.repetitions[0];
    expect(lastLaunchSpeed(practice, time, active)).toBe(expected);
    expect(lastLaunchSpeed(scheduled, time)).toBe(expected);
  }
});

it.each(['hard-open-arena', 'clay-sunset-arena', 'grass-center-court', ...arenaStyles] as const)(
  'updates both ends of %s without re-uploading art or affecting section signs', venue => {
    const noop = () => undefined;
    const ctx = { createLinearGradient: () => ({ addColorStop: noop }), save: noop, restore: noop, fillRect: noop,
      translate: noop, rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, arc: noop, stroke: noop, clip: noop, fillText: noop };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    const root = new THREE.Group();
    const sign = new THREE.Mesh(new THREE.BoxGeometry(.8, .2, .1));
    sign.name = 'Section_01';
    sign.position.z = 40;
    root.add(sign);
    const style = isArenaStyle(venue) ? venue : undefined;
    installDisplays(root, isArenaStyle(venue) ? arenaModel(venue) : venue, new VenueTrim(), new VenueTrim(), style);
    const set = bindCourtDisplay(root)!;
    const hanging = root.getObjectByName('Hanging court displays');
    const fixed = root.getObjectByName('Fixed court signs') as THREE.Mesh;
    if (style === 'melbourne-green' || style === 'sofia-indoor' || style === 'belgrade-indoor') {
      expect((hanging as THREE.Mesh).geometry.index!.count).toBe(2 * 5 * 6);
    }
    if (style === 'canopy-arena' || style === 'rotterdam-indoor' || style === 'arch-indoor'
      || style === 'exhibition-black' || style === 'milan-indoor' || style === 'malaga-indoor'
      || style === 'valley-indoor' || style === 'bluff-indoor' || style === 'birmingham-indoor') {
      // Four faces, all reading the same live speed atlas.
      expect((hanging as THREE.Mesh).geometry.index!.count).toBe(4 * 5 * 6);
    }
    if (style === 'oasis-arena' || style === 'maple-arena' || style === 'park-arena' || style === 'dune-arena'
      || style === 'classic-clay' || style === 'houston-hard'
      || style === 'buenos-aires-clay' || style === 'estoril-clay'
      || style === 'sydney-open' || style === 'adelaide-hard' || style === 'los-angeles-hard' || style === 'queens-grandstand'
      || style === 'madrid-ring' || style === 'valencia-ring' || style === 'benidorm-clay'
      || style === 'nis-indoor' || style === 'trier-indoor' || style === 'glasgow-indoor'
      || style === 'antwerp-indoor' || style === 'seville-04' || style === 'seville-11'
      || style === 'marseille-indoor' || style === 'metz-indoor' || style === 'cologne-indoor'
      || style === 'hill-clay' || style === 'riviera-clay'
      || style === 'neva-indoor' || style === 'lake-indoor' || style === 'lake-clay'
      || style === 'riverbank-arena' || style === 'steppe-indoor' || style === 'lotus-stadium'
      || style === 'lagoon-arena' || style === 'bay-stadium' || style === 'bay-blue'
      || style === 'nordic-indoor' || style === 'nordic-charcoal' || style === 'pavilion-indoor'
      || style === 'bavarian-clay' || style === 'adriatic-clay' || style === 'pacific-bowl'
      || style === 'pacific-arena' || style === 'garden-clay' || isGrassArenaStyle(style)
      || style === 'metropolitan-hard' || style === 'metropolitan-open' || style === 'capital-hard' || style === 'iberian-indoor') {
      expect(hanging).toBeUndefined();
      const ribbons = isClayArenaStyle(style) || isGrassArenaStyle(style) ? 12 : 10;
      // Open Sydney also retains the upper concourse's section sign.
      const sections = style === 'sydney-open' ? 1 : 0;
      expect(fixed.geometry.getAttribute('position').count).toBe(4 * 5 * 4 + (ribbons + sections) * 4);
    }
    const mesh = (hanging ?? fixed) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    const uv = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
    const map = mesh.material.map!;
    const idle = Array.from(uv.array), version = map.version;
    const sections = () => Array.from(fixed.geometry.getAttribute('uv').array.slice(0, 8));
    const signs = sections();
    const fixedUV = fixed.geometry.getAttribute('uv') as THREE.BufferAttribute;
    const fixedIdle = Array.from(fixedUV.array);
    set(157.86);
    if (style) expect(Array.from(fixedUV.array)).not.toEqual(fixedIdle);
    const update = uv.version;
    expect(update).toBeGreaterThan(0);
    expect(Array.from(uv.array)).not.toEqual(idle);
    expect(Array.from(uv.array).every(u => u >= 0 && u <= 1)).toBe(true);
    expect(uv.array.slice(-32)).toEqual(uv.array.slice(-72, -40));
    set(158.1);
    expect(uv.version).toBe(update);
    set(84);
    expect(uv.version).toBe(update + 1);
    expect(sections()).toEqual(signs);
    set(undefined);
    expect(Array.from(fixedUV.array)).toEqual(fixedIdle);
    expect(Array.from(uv.array)).toEqual(idle);
    expect(map.version).toBe(version);
    disposeVenue(root);
  },
);
