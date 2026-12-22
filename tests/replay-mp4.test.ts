import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { interleaveReplay } from '../server/replayMp4';

it.each(['dist/modules/src/isobmff/isobmff-muxer.js', 'src/isobmff/isobmff-muxer.ts'])(
  'changes only the reserved multitrack chunk threshold in %s', path => {
    const input = readFileSync('node_modules/mediabunny/' + path, 'utf8');
    const output = interleaveReplay(input);
    const threshold = "(this.fastStart === 'reserve' && this.output.tracks.length > 1 ? 0.08 : 0.5)";
    expect(output).toContain('beginNewChunk = currentChunkDuration >= ' + threshold + ';');
    expect(output.replace(threshold, '0.5')).toBe(input);
  },
);

it('fails closed on a moved, duplicated or already changed muxer decision', () => {
  const input = readFileSync('node_modules/mediabunny/dist/modules/src/isobmff/isobmff-muxer.js', 'utf8');
  for (const unexpected of ['', input + input, interleaveReplay(input)]) {
    expect(() => interleaveReplay(unexpected)).toThrow('Recheck MP4 chunk policy');
  }
});
