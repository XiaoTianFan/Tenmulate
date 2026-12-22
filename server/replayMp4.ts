import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

// Mediabunny 1.62.1 does not expose non-fragmented MP4 chunk duration.
// Some WebKit readers stall while priming a second decoder if the first
// half-second of samples is entirely audio or entirely video. Leave the
// video-only comparison exporter and fragmented streaming unchanged.
export function interleaveReplay(code: string) {
  const original = 'beginNewChunk = currentChunkDuration >= 0.5;';
  if (code.split(original).length !== 2) throw new Error('Recheck MP4 chunk policy after updating Mediabunny.');
  return code.replace(original,
    "beginNewChunk = currentChunkDuration >= (this.fastStart === 'reserve' && this.output.tracks.length > 1 ? 0.08 : 0.5);");
}

/** Keep the narrow change in the normal Vite module graph, never write
 * node_modules, and distribute the corresponding modified MPL source. */
export function replayMp4Plugin(): Plugin {
  const module = '/mediabunny/dist/modules/src/isobmff/isobmff-muxer.js';
  const upstream = new URL('../node_modules/mediabunny/', import.meta.url);
  let applied = false;
  return {
    name: 'replay-mp4-interleaving',
    enforce: 'pre',
    config: () => ({ optimizeDeps: { exclude: ['mediabunny'] } }),
    transform(code, id) {
      if (!id.replaceAll('\\', '/').split('?')[0].endsWith(module)) return;
      applied = true;
      return { code: interleaveReplay(code), map: null };
    },
    generateBundle() {
      if (!applied) this.error('Mediabunny module layout changed. Recheck MP4 interleaving.');
      const { version } = JSON.parse(readFileSync(new URL('package.json', upstream), 'utf8'));
      if (version !== '1.62.1') this.error('Recheck MP4 compatibility and source notices after upgrading Mediabunny.');
      const original = readFileSync(new URL('src/isobmff/isobmff-muxer.ts', upstream), 'utf8');
      this.emitFile({ type: 'asset', fileName: 'licenses/mediabunny-replay-source.txt',
        source: '// Tenmulate changes only the chunk interval for multitrack fast-start exports.\n'
          + '// Remaining MPL-2.0 source: https://registry.npmjs.org/mediabunny/-/mediabunny-1.62.1.tgz\n'
          + interleaveReplay(original) });
    },
  };
}
