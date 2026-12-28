import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { AudienceSystem } from '../src/engine/rendering/AudienceSystem';
import { spectatorPoses, spectatorSection, type SeatPlacement } from '../src/engine/rendering/seatedSpectators';

const data = JSON.stringify({ version: 1, stride: 4, count: 5,
  seats: [[-2,0,3,0],[-1,0,3,0],[0,0,3,0],[1,0,3,0],[2,0,3,0]] });
const sha256 = createHash('sha256').update(data).digest('hex');
const descriptor = { bytes: Buffer.byteLength(data), sha256, count: 5,
  url: `/assets/venues/timber-hall/audience-seats.${sha256.slice(0,12)}.json` };
function serve() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(url.endsWith('.json') ? data : 'image')));
  const images: { close: ReturnType<typeof vi.fn>; width: number; height: number }[] = [];
  vi.stubGlobal('createImageBitmap', vi.fn(async () => {
    const image = { close: vi.fn(), width: 512, height: 512 }; images.push(image); return image;
  }));
  return images;
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('audience resource ownership', () => {
  it('does no network work for empty occupancy or an unready venue', () => {
    serve(); const audience = new AudienceSystem();
    audience.apply('timber-hall', descriptor, 'empty', 'quality');
    audience.apply('timber-hall', undefined, 'full', 'quality');
    expect(fetch).not.toHaveBeenCalled();
    expect(audience.group.children).toHaveLength(0);
    audience.dispose();
  });
  it('fetches only low-resolution artwork in Performance and reuses it across exact occupancy changes', async () => {
    const images = serve(); const audience = new AudienceSystem();
    audience.apply('timber-hall', descriptor, 'full', 'performance');
    await vi.waitFor(() => expect(audience.state).toEqual({ status: 'ready', count: 5 }));
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([descriptor.url,
      '/assets/audience/spectators-front-512.webp', '/assets/audience/spectators-back-512.webp']);
    const textureDispose = vi.spyOn(((audience.group.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).map!, 'dispose');
    audience.apply('timber-hall', descriptor, 'half', 'performance');
    expect(audience.state.count).toBe(2);
    audience.apply('timber-hall', descriptor, 'full', 'performance');
    expect(audience.state.count).toBe(5);
    expect(fetch).toHaveBeenCalledTimes(3);
    audience.apply('timber-hall', descriptor, 'empty', 'performance');
    expect(audience.state).toEqual({ status: 'empty', count: 0 });
    expect(audience.group.children).toHaveLength(0);
    expect(textureDispose).toHaveBeenCalledOnce();
    images.forEach(image => expect(image.close).toHaveBeenCalledOnce());
    audience.dispose();
    images.forEach(image => expect(image.close).toHaveBeenCalledOnce());
  });
  it('switches between one and two clay decks without retaining seats in thin air', async () => {
    const images = serve();
    const audience = new AudienceSystem();
    const version = JSON.stringify({ version: 1, stride: 4, count: 4,
      seats: [[0, 14.15, 45, 0], [0, 11.44, 40, 0], [0, 2.47, 24, 0], [0, 22.4, 56, 0]] });
    const sha = createHash('sha256').update(version).digest('hex');
    const map = { count: 4, bytes: Buffer.byteLength(version), sha256: sha,
      url: `/assets/venues/clay-sunset-arena/audience-seats.${sha.slice(0, 12)}.json` };
    vi.mocked(fetch).mockImplementation(async url => new Response(String(url).endsWith('.json') ? version : 'image'));
    for (const ceiling of [14.15, undefined, 14.15]) {
      audience.apply('clay-sunset-arena', map, 'full', 'quality', ceiling);
      await vi.waitFor(() => expect(audience.state).toEqual({ status: 'ready', count: ceiling ? 2 : 4 }));
      const heights: number[] = [];
      for (const block of audience.group.children) if (block instanceof THREE.InstancedMesh) {
        const matrix = new THREE.Matrix4();
        for (let i = 0; i < block.count; i++) {
          block.getMatrixAt(i, matrix);
          heights.push(Number(matrix.elements[13].toFixed(2)));
        }
      }
      expect(heights.sort((a, b) => a - b)).toEqual(ceiling ? [2.47, 11.44] : [2.47, 11.44, 14.15, 22.4]);
    }
    audience.dispose();
    images.forEach(image => expect(image.close).toHaveBeenCalledOnce());
  });
  it('rejects corrupt seats before downloading artwork and supports retry', async () => {
    serve(); const audience = new AudienceSystem();
    vi.mocked(fetch).mockResolvedValueOnce(new Response('{}'));
    audience.apply('timber-hall', descriptor, 'half', 'quality');
    await vi.waitFor(() => expect(audience.state.status).toBe('error'));
    expect(fetch).toHaveBeenCalledOnce();
    audience.retry();
    audience.apply('timber-hall', descriptor, 'half', 'quality');
    await vi.waitFor(() => expect(audience.state).toEqual({ status: 'ready', count: 2 }));
    audience.dispose();
  });
  it('changes upper stands when several venues share a lower map and ceiling', async () => {
    const images = serve();
    const audience = new AudienceSystem();
    const map = { ...descriptor, url: descriptor.url.replace('timber-hall', 'hard-open-arena') };
    for (const [style, y] of [['maple-arena', 17.78], ['park-arena', 16.91], ['dune-arena', 15.34]] as const) {
      const upper = { style, seats: [[37, y, 0, -Math.PI / 2]] as const };
      audience.setStandTint(style);
      audience.apply('hard-open-arena', map, 'full', 'performance', 13.8, upper);
      await vi.waitFor(() => expect(audience.state).toEqual({ status: 'ready', count: 6 }));
      const matrix = new THREE.Matrix4();
      let highest = 0;
      for (const mesh of audience.group.children) if (mesh instanceof THREE.InstancedMesh) {
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          highest = Math.max(highest, matrix.elements[13]);
          expect(mesh.geometry.getAttribute('audienceCover').getX(i)).toBe(0);
        }
      }
      expect(highest).toBeCloseTo(y, 3);
      audience.apply('hard-open-arena', map, 'half', 'performance', 13.8, upper);
      expect(audience.state.count).toBe(3);
    }
    audience.setStandTint(undefined);
    audience.apply('hard-open-arena', map, 'full', 'performance', 13.8);
    await vi.waitFor(() => expect(audience.state).toEqual({ status: 'ready', count: 5 }));
    audience.dispose();
    images.forEach(image => expect(image.close).toHaveBeenCalledOnce());
  });
  it('shades suites under their own balcony and only covers the closed portion of the roof', () => {
    const seats: SeatPlacement[] = [[0, 2.65, 23.73, 0], [34.16, 14.02, 0, 0], [48.11, 22.25, 0, 0]];
    const poses = spectatorPoses(seats);
    const cover = (style?: 'maple-arena' | 'park-arena' | 'diamond-stadium' | 'dune-arena') => {
      const mesh = spectatorSection('hard-open-arena', new THREE.MeshLambertMaterial(), seats, poses, [0, 1, 2], false, style);
      const shades = mesh.geometry.getAttribute('audienceCover');
      return [0, 1, 2].map(i => shades.getX(i));
    };
    for (const style of ['maple-arena', 'park-arena'] as const) {
      const [front, suite, upper] = cover(style);
      expect(front).toBe(0);
      expect(suite).toBeGreaterThan(.6);
      expect(upper).toBe(0);
    }
    expect(cover('dune-arena')).toEqual([0, 0, 0]);
    expect(cover('diamond-stadium')[0]).toBeLessThan(cover()[0]);
    expect(cover('diamond-stadium')[2]).toBeGreaterThan(.5);
  });
  it('closes an already decoded front atlas if the back request fails', async () => {
    const images = serve(); const audience = new AudienceSystem();
    vi.mocked(fetch).mockImplementation(async url => new Response(String(url).endsWith('.json') ? data : 'image',
      { status: String(url).includes('back') ? 503 : 200 }));
    audience.apply('timber-hall', descriptor, 'full', 'quality');
    await vi.waitFor(() => expect(audience.state.status).toBe('error'));
    expect(images).toHaveLength(1); expect(images[0]!.close).toHaveBeenCalledOnce();
    expect(audience.group.children).toHaveLength(0); audience.dispose();
  });
  it('aborts pending artwork on deselection and never reattaches a late decode', async () => {
    const images = serve(); const audience = new AudienceSystem();
    let finish: ((image: ImageBitmap) => void) | undefined;
    const late = { close: vi.fn(), width: 512, height: 512 };
    vi.mocked(createImageBitmap).mockImplementationOnce(async () => {
      images[0] = { close: vi.fn(), width: 512, height: 512 }; return images[0] as unknown as ImageBitmap;
    })
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    audience.apply('timber-hall', descriptor, 'full', 'quality');
    await vi.waitFor(() => expect(finish).toBeDefined());
    const signal = vi.mocked(fetch).mock.calls[2]![1]!.signal!;
    audience.apply('timber-hall', descriptor, 'empty', 'quality');
    expect(signal.aborted).toBe(true); finish!(late as unknown as ImageBitmap);
    await vi.waitFor(() => expect(late.close).toHaveBeenCalledOnce());
    expect(images[0]!.close).toHaveBeenCalledOnce();
    expect(audience.state.status).toBe('empty');
    expect(audience.group.children).toHaveLength(0); audience.dispose();
  });
});
