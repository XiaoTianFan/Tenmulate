import * as THREE from 'three';

// Three r185 RoomEnvironment. Only the static bounce-light map is shared.
// Outdoor sky, sun, moving shadows and court fixtures remain live.
export const roomMaps = {
  128: '5b1840768bcdfe08ef0735f19a4d486ae7472a5f213140d7e6550429d92edb10',
  256: '79ca1198b5941658aa17ebba30201f169b46f944949e257e15dbbb371969c826',
};

export async function readRoomMap(size: keyof typeof roomMaps, signal: AbortSignal) {
  const sha = roomMaps[size];
  const url = `/assets/venues/room-${size}.${sha.slice(0, 12)}.bin`;
  const response = await fetch(url, { signal, credentials: 'omit' });
  if (!response.ok) throw new Error('Missing lighting map');
  const bytes = await response.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, v => v.toString(16).padStart(2, '0')).join('') !== sha) throw new Error('Invalid lighting map');
  signal.throwIfAborted();
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'), { signal });
  const packed = new Uint8Array(await new Response(stream).arrayBuffer());
  const width = 3 * size, height = 4 * size, count = width * height;
  if (packed.length !== count * 2) throw new Error('Incorrect lighting map size');
  signal.throwIfAborted();
  // Reverse row deltas in half-float bit space. The scene is achromatic,
  // so a single channel preserves all three colour channels exactly.
  const values = new Uint16Array(count * 4);
  let value = 0;
  for (let i = 0; i < count; i++) {
    if (i % width === 0) value = 0;
    value = (value + packed[i] + (packed[count + i] << 8)) & 0xffff;
    values[i * 4] = values[i * 4 + 1] = values[i * 4 + 2] = value;
    values[i * 4 + 3] = 0x3c00;
  }
  const texture = new THREE.DataTexture(values, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.CubeUVReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { width, texture, dispose: () => texture.dispose() };
}
