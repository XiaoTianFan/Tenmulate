// This optional WASM encoder is loaded only for a browser with H.264
// support but no native WebCodecs AAC encoder.
import { registerAacEncoder } from '@mediabunny/aac-encoder';
let registered = false;
export function enableAac() {
  if (registered) return;
  registerAacEncoder();
  registered = true;
}
