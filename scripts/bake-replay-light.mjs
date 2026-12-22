// Developer-only bake of Three's neutral indoor reflection atlas. No game,
// video or authored venue is loaded. See docs/technical-architecture.md.
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({
  root, configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: [{ find: /^three$/, replacement: root + 'node_modules/three/build/three.module.js' }] },
  server: { host: '127.0.0.1', port: 4197, strictPort: true },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://127.0.0.1:4197') return route.abort();
    if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    return route.continue();
  });
  await page.goto('http://127.0.0.1:4197/');
  for (const size of [128, 256]) {
    const encoded = await page.evaluate(async n => {
      const THREE = await import('/node_modules/three/build/three.module.js');
      const { RoomEnvironment } = await import('/node_modules/three/examples/jsm/environments/RoomEnvironment.js');
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      const target = pmrem.fromScene(room, .035, .1, 100, { size: n });
      const count = target.width * target.height;
      const pixels = new Uint16Array(4 * count), packed = new Uint8Array(2 * count);
      renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);
      let previous = 0, peak = 0;
      for (let i = 0; i < count; i++) {
        const value = pixels[i * 4];
        if (pixels[i * 4 + 1] !== value || pixels[i * 4 + 2] !== value || value >= 0x7c00) {
          throw new Error('Expected neutral finite half-float radiance');
        }
        peak = Math.max(peak, value);
        const delta = value - (i % target.width ? previous : 0);
        packed[i] = delta;
        packed[i + count] = delta >> 8;
        previous = value;
      }
      if (!peak || count !== 12 * n * n) throw new Error('Invalid room atlas');
      target.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
      let bytes = '';
      for (let i = 0; i < packed.length; i += 8192) bytes += String.fromCharCode(...packed.subarray(i, i + 8192));
      return btoa(bytes);
    }, size);
    const file = gzipSync(Buffer.from(encoded, 'base64'), { level: 9 });
    const sha = createHash('sha256').update(file).digest('hex');
    const name = 'room-' + size + '.' + sha.slice(0, 12) + '.bin';
    await writeFile(root + 'public/assets/venues/' + name, file);
    console.log(name, file.length, sha);
  }
} finally {
  await browser?.close();
  await server.close();
}
