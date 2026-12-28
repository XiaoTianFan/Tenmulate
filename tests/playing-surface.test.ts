import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createSurfaceAtlas, dressSurface, setHardCourtPigment } from '../src/engine/rendering/playingSurface';
import { applyCourtSurface, createSceneMaterialBundle } from '../src/engine/rendering/sceneMaterials';

it('limits the Milan baseline to singles width and restores doubles alleys when switching courts', () => {
  const material = new THREE.MeshStandardMaterial();
  const compile = (singles: boolean) => {
    dressSurface(material, 'hard', undefined, singles ? 'milan-indoor' : undefined);
    const shader = { vertexShader: '', fragmentShader: '#include <map_fragment>', uniforms: {} };
    material.onBeforeCompile(shader as never, {} as never);
    return { key: material.customProgramCacheKey(), glsl: shader.fragmentShader };
  };
  const standard = compile(false), milan = compile(true);
  expect(standard.key).not.toBe(milan.key);
  expect(standard.glsl).toContain('const float outerEdge = 5.485;');
  expect(milan.glsl).toContain('const float outerEdge = 4.115;');
  expect(milan.glsl).toContain('const float service = 6.4;');
  expect(compile(false)).toEqual(standard);
  material.dispose();
});

it('keeps clay texture, chalk and slide marks while changing the mineral dye only on the blue court', () => {
  const compile = (blue: boolean) => {
    const material = new THREE.MeshStandardMaterial();
    dressSurface(material, 'clay', undefined, blue ? 'blue-clay' : undefined);
    const shader = { vertexShader: '', fragmentShader: '#include <map_fragment>', uniforms: {} as Record<string, THREE.IUniform> };
    material.onBeforeCompile(shader as never, {} as never);
    return { material, ...shader };
  };
  const red = compile(false);
  const blue = compile(true);
  expect(blue.material.customProgramCacheKey()).not.toBe(red.material.customProgramCacheKey());
  expect(blue.uniforms.courtAtlas.value).toBe(red.uniforms.courtAtlas.value);
  expect(blue.fragmentShader).toContain('float dust');
  expect(blue.fragmentShader).toContain('float earth');
  expect(red.fragmentShader).not.toContain('float earth');
  expect(blue.fragmentShader.indexOf('float earth')).toBeLessThan(blue.fragmentShader.indexOf('vec3 chalk'));
  expect(blue.fragmentShader.indexOf('float earth')).toBeLessThan(blue.fragmentShader.indexOf('courtMarking(courtPoint)'));
  dressSurface(blue.material, 'clay');
  expect(blue.material.customProgramCacheKey()).toBe(red.material.customProgramCacheKey());
  blue.material.dispose();
  red.material.dispose();
});

it('keeps the broad dry patches on the hill lawn while sharing the grass atlas and chalk', () => {
  const material = new THREE.MeshStandardMaterial();
  const compile = () => {
    const shader = { vertexShader: '', fragmentShader: '#include <map_fragment>', uniforms: {} as Record<string, THREE.IUniform> };
    material.onBeforeCompile(shader as never, {} as never);
    return { key: material.customProgramCacheKey(), atlas: shader.uniforms.courtAtlas.value, source: shader.fragmentShader };
  };
  dressSurface(material, 'grass', undefined, 'hill-grass');
  const dry = compile();
  dressSurface(material, 'grass');
  const ordinary = compile();
  expect(dry.atlas).toBe(ordinary.atlas);
  expect(dry.key).not.toBe(ordinary.key);
  expect(dry.source).toContain('float drySoil');
  expect(dry.source.indexOf('float drySoil')).toBeLessThan(dry.source.indexOf('vec3 chalk'));
  expect(ordinary.source).not.toContain('float drySoil');
  material.dispose();
});

it('packs non-repeating baseline abrasion into a bounded mipmapped atlas', () => {
  const atlas = createSurfaceAtlas();
  const { data, width, height } = atlas.image;
  const pixels = data as Uint8Array;
  expect(pixels.length).toBeLessThan(1.25 * 1024 * 1024);
  expect(atlas.generateMipmaps).toBe(true);
  const traffic = (z: number) => {
    let sum = 0;
    for (let y = Math.floor((z + 15) * height / 32); y < (z + 17) * height / 32; y++) {
      for (let x = 0; x < width; x++) sum += pixels[4 * (y * width + x) + 3];
    }
    return sum;
  };
  expect(traffic(12)).toBeGreaterThan(traffic(5));
  expect(traffic(-12)).toBeGreaterThan(traffic(-5));
  expect(traffic(-12)).not.toBe(traffic(12));
  atlas.dispose();
});

it('shares one atlas across surface changes and releases it with the last material', () => {
  const bundle = createSceneMaterialBundle('grass');
  const native = new THREE.MeshStandardMaterial();
  dressSurface(native, 'hard');
  const palette = (material: THREE.MeshStandardMaterial) => {
    const shader = { vertexShader: '', fragmentShader: '', uniforms: {} as Record<string, THREE.IUniform> };
    material.onBeforeCompile(shader as never, {} as never);
    return shader.uniforms;
  };
  const atlasOf = (material: THREE.MeshStandardMaterial) => palette(material).courtAtlas.value as THREE.DataTexture;
  const atlas = atlasOf(native), dispose = vi.spyOn(atlas, 'dispose');
  const key = bundle.materials.court.customProgramCacheKey();
  const first = palette(bundle.materials.court);
  applyCourtSurface(bundle, 'clay');
  expect(bundle.materials.court.customProgramCacheKey()).not.toBe(key);
  expect(Object.keys(palette(bundle.materials.court))).toEqual(Object.keys(first));
  expect(atlasOf(bundle.materials.court)).toBe(atlas);
  expect(atlasOf(bundle.materials.runoff)).toBe(atlas);
  applyCourtSurface(bundle, 'grass');
  expect(bundle.materials.court.customProgramCacheKey()).toBe(key);
  expect(palette(bundle.materials.court).courtColorA).toBe(first.courtColorA);
  expect(palette(bundle.materials.runoff).courtColorA).not.toBe(first.courtColorA);
  for (const material of Object.values(bundle.materials)) material.dispose();
  expect(dispose).not.toHaveBeenCalled();
  native.dispose();
  expect(dispose).toHaveBeenCalledOnce();
});

it('changes linear hard-court pigment in place and restores the unmodified source material', () => {
  const material = new THREE.MeshStandardMaterial();
  const compile = () => {
    const shader = { vertexShader: '', fragmentShader: '#include <map_fragment>', uniforms: {} as Record<string, THREE.IUniform> };
    material.onBeforeCompile(shader as never, {} as never);
    return shader;
  };
  dressSurface(material, 'hard');
  const initial = compile(), key = material.customProgramCacheKey(), version = material.version;
  const tint = initial.uniforms.hardCourtPigment.value as THREE.Vector4;
  expect(tint.w).toBe(0);
  expect(initial.fragmentShader).toContain('hardCourtPigment.rgb');
  for (const hex of ['#ffffff', '#123a87', '#000000']) {
    setHardCourtPigment(material, '#23668d', hex);
    expect(tint.toArray().slice(0, 3)).toEqual(new THREE.Color(hex).toArray());
    expect(tint.w).toBeGreaterThan(0);
    expect(compile().uniforms.hardCourtPigment.value).toBe(tint);
    expect(material.customProgramCacheKey()).toBe(key);
    expect(material.version).toBe(version);
  }
  setHardCourtPigment(material, '#23668d', '#23668D');
  expect(tint.w).toBe(0);
  for (const surface of ['clay', 'grass'] as const) {
    dressSurface(material, surface);
    const shader = compile();
    expect(shader.uniforms.hardCourtPigment).toBeUndefined();
    expect(shader.fragmentShader).not.toContain('hardCourtPigment');
  }
  material.dispose();
});
