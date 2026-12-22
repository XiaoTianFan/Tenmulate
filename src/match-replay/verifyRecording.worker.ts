import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

// The original can be much larger than the analysis. Keep working memory
// bounded and hashing off the court's render thread.
self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  const hash = sha256.create();
  try {
    const chunk = 4 * 1024 * 1024;
    for (let start = 0; start < file.size; start += chunk) {
      const bytes = await file.slice(start, start + chunk).arrayBuffer();
      hash.update(new Uint8Array(bytes));
      self.postMessage({ progress: (start + bytes.byteLength) / file.size });
    }
    self.postMessage({ digest: bytesToHex(hash.digest()) });
  } catch {
    self.postMessage({ error: true });
  } finally { hash.destroy(); }
};
