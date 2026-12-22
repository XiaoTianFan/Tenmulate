import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_ENVIRONMENT, SCENE_DEFINITIONS } from '../src/domain/environment';
import { DynamicSkySystem } from '../src/engine/rendering/DynamicSkySystem';
import { readRoomMap, roomMaps } from '../src/engine/rendering/roomMap';

const hall = { ...DEFAULT_ENVIRONMENT, venue: 'timber-hall' as const };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('decodes the shipped indoor maps to neutral linear half floats with one request per resolution', async () => {
  const fetch = vi.fn(async (path: string) => new Response(new Uint8Array(readFileSync('public' + path))));
  vi.stubGlobal('fetch', fetch);
  for (const size of [128, 256] as const) {
    const map = await readRoomMap(size, new AbortController().signal);
    const texture = map.texture;
    expect(texture.mapping).toBe(THREE.CubeUVReflectionMapping);
    expect(texture.colorSpace).toBe(THREE.LinearSRGBColorSpace);
    expect(texture.image).toMatchObject({ width: 3 * size, height: 4 * size });
    const data = texture.image.data as Uint16Array;
    expect(data).toHaveLength(48 * size * size);
    const sample = new Uint16Array(12 * size * size);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] !== data[i + 1] || data[i] !== data[i + 2] || data[i] >= 0x7c00 || data[i + 3] !== 0x3c00) {
        throw new Error('Invalid half-float radiance');
      }
      sample[i / 4] = data[i];
    }
    // Reference is the unpacked neutral channel read directly from Three.
    const sha = createHash('sha256').update(sample).digest('hex');
    expect(sha).toBe(size === 128 ? 'ba1769e1d889b7254d1b2e0d6d56e571b734506d75b0463280d7062d6d898f58' : '6391f64111f228db1f30ed209ec900c38b81907afdad481eefb033dee651276c');
    map.dispose();
  }
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[0][0]).toContain(roomMaps[128].slice(0, 12));
});

it('rejects corrupt maps, aborts slow requests and builds the local fallback once without blocking startup', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([1, 2, 3]))));
  await expect(readRoomMap(128, new AbortController().signal)).rejects.toThrow('Invalid lighting map');
  const generate = vi.spyOn(THREE.PMREMGenerator.prototype, 'fromScene').mockImplementation(() =>
    new THREE.WebGLRenderTarget(768, 1024));
  let pending: AbortSignal | undefined;
  vi.stubGlobal('fetch', vi.fn((_url, init) => {
    pending = init.signal;
    return new Promise((_resolve, reject) => pending!.addEventListener('abort', () => reject(new Error('aborted'))));
  }));
  const scene = new THREE.Scene();
  const system = new DynamicSkySystem(scene, {} as THREE.WebGLRenderer, new THREE.DirectionalLight(), new THREE.HemisphereLight());
  try {
    system.apply(hall, SCENE_DEFINITIONS[hall.venue]);
    system.warmRoom();
    expect(generate).not.toHaveBeenCalled();
    expect(pending?.aborted).toBe(false);
    system.update(1);
    system.update(2);
    expect(generate).toHaveBeenCalledOnce();
    expect(pending?.aborted).toBe(true);
    expect(scene.environment).toBe(generate.mock.results[0].value.texture);
  } finally { system.dispose(); }
});
