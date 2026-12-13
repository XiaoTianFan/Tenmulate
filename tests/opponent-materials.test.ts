import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { finishRacketMaterials, shadePracticeKit } from '../src/engine/rendering/opponentMaterials';
import { fitPracticeKit } from '../src/engine/rendering/presentationMaterials';
import { OPPONENT_MOTION } from '../src/engine/session/opponentTimeline';

function standardShader(material: THREE.MeshStandardMaterial) {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader = { vertexShader, fragmentShader };
  material.onBeforeCompile(shader as never, {} as never);
  return shader;
}

it('preserves the fitted skin and its normals, filtering kit relief on the posed surface', () => {
  const body = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const fitted = body.geometry.attributes.position.array.slice();
  const normals = body.geometry.attributes.normal.array.slice();
  fitPracticeKit(body);
  const shader = standardShader(body.material);
  expect(shader.vertexShader).not.toContain('objectNormal = mix');
  expect(shader.vertexShader).toContain('panelUV = uv');
  expect(body.geometry.attributes.normal.array).toEqual(normals);
  expect(shader.vertexShader).toContain('restPoint = position');
  expect(shader.vertexShader).not.toContain('transformed');
  expect(shader.fragmentShader).toContain('fwidth(restPoint)');
  expect(shader.fragmentShader).toContain('dFdx(relief)');
  expect(shader.fragmentShader.indexOf('dFdx(relief)'))
    .toBeLessThan(shader.fragmentShader.indexOf('#include <lights_physical_fragment>'));
  const samplers = /uniform sampler\w+ [^;]+;/g;
  expect(shader.fragmentShader.match(samplers)).toEqual(THREE.ShaderLib.standard.fragmentShader.match(samplers));
  shadePracticeKit(body.material);
  expect(standardShader(body.material)).toEqual(shader);
  expect(body.geometry.attributes.position.array).toEqual(fitted);
});

it('keeps the rigid graphite frame shared, the strings untouched and the contact socket fixed', async () => {
  const bytes = await readFile(new URL(`../public${OPPONENT_MOTION.url}`, import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const racket = scene.getObjectByName('TennisRacket')!;
  const mesh = (name: string) =>
    racket.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const hoop = mesh('RacketHoop'), handle = mesh('RacketHandle');
  const contact = racket.getObjectByName('RacketContact')!;
  const frame = hoop.material, grip = handle.material;
  const strings = racket.children.find(node => node.name.startsWith('String')) as THREE.Mesh;
  const anchor = contact.getWorldPosition(new THREE.Vector3());
  const childCount = racket.children.length;
  const stringMaterial = strings.material;
  finishRacketMaterials(racket);
  expect(hoop.material).toBe(frame);
  expect(handle.material).toBe(grip);
  expect(mesh('RacketThroat1').material).toBe(frame);
  expect(mesh('RacketThroat-1').material).toBe(frame);
  expect(strings.material).toBe(stringMaterial);
  expect(racket.children).toHaveLength(childCount);
  expect(contact.getWorldPosition(new THREE.Vector3())).toEqual(anchor);
  expect(frame.roughness).toBeLessThan(grip.roughness);
  expect(frame.customProgramCacheKey()).not.toBe(grip.customProgramCacheKey());
  for (const material of [frame, grip]) {
    const shader = standardShader(material);
    expect(shader.vertexShader).toContain('racketPoint = position');
    expect(shader.vertexShader).not.toContain('transformed');
    expect(shader.fragmentShader).toContain('fwidth(racketPoint.y)');
  }
});
