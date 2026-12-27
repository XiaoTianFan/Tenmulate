import { describe, expect, it, vi } from 'vitest';
import { browserOptions, browserRequest, registerReplayTools } from '../src/match-replay/browserTools';
import { createReplayAgent } from '../src/match-replay/replayAgent';
import { homeOrbit, parisHomeOrbit } from '../src/match-replay/orbit';
import { inspectRender } from '../src/match-replay/agentPlan';
import { sampleMatch } from './fixtures/replay';

type Tool = { name: string; execute: (input: unknown, client?: { signal: AbortSignal }) => Promise<object> };
function browser() {
  const tools = new Map<string, Tool>();
  const registerTool = (tool: Tool, { signal }: { signal: AbortSignal }) => {
    tools.set(tool.name, tool);
    signal.addEventListener('abort', () => tools.delete(tool.name), { once: true });
  };
  const document = { modelContext: { registerTool } } as unknown as Document;
  const run = (name: string) => tools.get('tenmulate_' + name)!.execute;
  return { document, tools, run };
}

const request = { sha256: sampleMatch.sha256, viewer: 'B', layout: 'comparison' };

describe('browser tools on the empty match page', () => {
  it('selects the requested hall and its camera even if the page used a different hall', () => {
    for (const [venue, orbit] of [['practice-hall-1', parisHomeOrbit], ['practice-hall-2', homeOrbit]] as const) {
      const input = browserRequest({ ...request, layout: 'court', venue });
      const opts = browserOptions(input, sampleMatch.data.players, sampleMatch.data.points.length);
      const { selection, summary } = inspectRender(sampleMatch, opts, undefined, venue === 'practice-hall-2');
      expect(summary.options.venue).toBe(venue);
      expect(selection.orbit).toEqual(orbit);
      expect(selection.camera).toMatchObject({ splitStep: .25, footwork: .25 });
      const still = { ...opts, layout: 'pov', camera: { ...opts.camera, splitStep: 0, footwork: 0 } };
      expect(inspectRender(sampleMatch, still).selection.camera).toMatchObject({ splitStep: 0, footwork: 0 });
      expect(() => inspectRender(sampleMatch, { ...opts, venue: 'bad-venue' })).toThrow();
    }
    expect(() => browserRequest({ ...request, venue: 'https://example.invalid' })).toThrow();
    expect(() => browserRequest({ ...request, layout: 'diagram', venue: 'practice-hall-2' })).toThrow();
  });

  it('uses player slots and the shared inspector with explicit timing, cut and speed', () => {
    const r = browserRequest({ ...request, first: 4, layout: 'comparison', retainTiming: true, speed: .75 });
    const custom = browserOptions(r, ['left', 'right'], 8);
    expect(custom).toMatchObject({ viewer: 'right', speed: .75, retainTiming: true, first: 4, last: 8, audio: false });
    const input = browserOptions(r, sampleMatch.data.players, sampleMatch.data.points.length);
    const { summary } = inspectRender(sampleMatch, input);
    expect(summary.pointNumbers).toEqual([4]);
    expect(summary.coverage.timingClips).toBe(1);
    expect(summary.coverage.selected).toBe(0);
  });

  it('retains the recording for a continuous diagram and rejects conflicting camera presets', () => {
    const r = browserRequest({ ...request, layout: 'diagram', cut: 'full' });
    expect(r.retainTiming).toBe(true);
    const input = browserOptions(r, sampleMatch.data.players, sampleMatch.data.points.length);
    const { summary } = inspectRender(sampleMatch, input);
    expect(summary.pointNumbers).toEqual([1, 3, 4]);
    expect(summary.coverage).toMatchObject({ selected: 0, tracks: 6, renderedTimingOnly: 7, timingClips: 3 });
    for (const patch of [{ retainTiming: false }, { projections: true, cuesSha256: sampleMatch.sha256 },
      { camera: { height: 1.65, setback: .75, fov: 100, tracking: .5 } }]) {
      expect(() => browserRequest({ ...request, layout: 'diagram', ...patch })).toThrow();
    }
  });

  it('carries fixed camera, cuts and explicit estimates across the native file picker', () => {
    const orbit = { x: -1, z: -7, azimuth: 5, elevation: 30, radius: 18, fov: 110 };
    const source = { ...request, layout: 'court-comparison', guide: false, leadMs: 170, tailMs: 601, minShots: 3, orbit };
    const r = browserRequest(source);
    orbit.fov = 85;
    const { selection, summary } = inspectRender(sampleMatch, browserOptions(r, sampleMatch.data.players, 1));
    expect(selection.orbit?.fov).toBe(110);
    expect(summary.options.guide).toBe(false);
    expect(summary.options).toMatchObject({ leadMs: 170, tailMs: 601, minShots: 3 });
    const eye = { height: 1.7, setback: .6, fov: 93, tracking: .42 };
    const near = browserRequest({ ...request, camera: eye, projections: true, cuesSha256: 'f'.repeat(64) });
    expect(browserOptions(near, ['A', 'B'], 4)).toMatchObject({ camera: eye, projections: true });
    for (const extra of [{ orbit: null }, { orbit: { ...orbit, fov: 15 } }, { orbit: { ...orbit, url: 'bad' } },
      { guide: 1 }, { leadMs: 1.5 }, { tailMs: 10001 }, { minShots: 0 }, { projections: true },
      { cut: 'full' }, { camera: eye }, { layout: 'comparison' }]) {
      expect(() => browserRequest({ ...source, ...extra })).toThrow();
    }
    for (const camera of [{ ...eye, height: -1 }, { ...eye, fov: 1 }, { ...eye, tracking: 2 }, { ...eye, path: 'x' }]) {
      expect(() => browserRequest({ ...request, camera })).toThrow();
    }
  });

  it('rejects filenames, URLs, sample shortcuts and contradictory settings before opening any UI', () => {
    for (const extra of [{ sha256: null }, { sha256: 'a'.repeat(63) }, { cuesSha256: 'b' },
      { first: 0 }, { first: 3, last: 2 }, { viewer: 'C' }, { url: 'https://example.org/' }, { path: 'file.json' },
      { demo: true }, { cut: 'editor' }, { layout: 'pov', retainTiming: true }, { actor: 'viewer' },
      { stroke: 'serve' }, { layout: 'unknown' }, { speed: Infinity }, { speed: .2 }, { speed: 3 }]) {
      expect(() => browserRequest({ ...request, ...extra })).toThrow();
    }
    expect(() => browserRequest(null)).toThrow();
    expect(() => browserRequest([])).toThrow();
  });

  it('stages a picker once, never reads a file, and removes both tools with the route', async () => {
    const { document, tools, run } = browser();
    const agent = createReplayAgent(null, vi.fn(), vi.fn());
    const open = vi.fn(() => agent.reservePicker());
    const stop = registerReplayTools(document, () => agent.api.status().state, open);
    const prepare = run('prepare_replay'), status = run('replay_status');
    expect(await status({})).toEqual({
      state: 'empty', canPrepare: true, delivery: 'unverified', fileApi: 'window.tenmulateReplay', version: 1,
      guide: '/llms.txt', matchFile: 'match.json', schema: 'tenmulate-match/v1',
      direct: 'load({match: File}), defaults, inspect, configure, open or render',
    });
    await expect(status({ extra: true })).rejects.toThrow();
    await expect(prepare(request, { signal: AbortSignal.abort() })).rejects.toThrow();
    await expect(prepare({ ...request, file: 'analysis' })).rejects.toThrow();
    expect(open).not.toHaveBeenCalled();
    const staged = prepare({ ...request, cut: 'editor', cuesSha256: 'a'.repeat(64) });
    await expect(agent.api.load({} as never)).rejects.toThrow(/empty/);
    await expect(prepare(request)).rejects.toThrow(/empty/);
    expect(await staged).toEqual({
      state: 'awaiting-local-files', opened: false, rendered: false, files: ['analysis', 'cues', 'edit'],
    });
    expect(open).toHaveBeenCalledOnce();
    stop();
    expect(tools.size).toBe(0);
    await expect(prepare(request)).rejects.toThrow();
    await expect(status({})).rejects.toThrow();
    await agent.dispose();
  });

  it('never commandeers an occupied page or treats a render as a saved file', async () => {
    const { document, run } = browser();
    for (const owner of ['manual', 'demo', 'transfer', 'ready', 'loading', 'inactive', 'rendering', 'configured', 'loaded']) {
      const open = vi.fn();
      const close = registerReplayTools(document, () => owner, open);
      expect(await run('replay_status')({})).toMatchObject({ state: owner, canPrepare: false, delivery: 'unverified' });
      await expect(run('prepare_replay')(request)).rejects.toThrow(/empty/);
      expect(open).not.toHaveBeenCalled();
      close();
    }
  });

  it('preserves manual entry when native tools are unavailable or the browser declines registration', async () => {
    const run = (value: unknown) => registerReplayTools(value as Document, () => 'empty', vi.fn());
    run({})();
    run({ get modelContext() { throw new Error('disabled'); } })();
    const { document, tools } = browser();
    const ctx = (document as unknown as { modelContext: { registerTool: (...args: unknown[]) => void } }).modelContext;
    const register = ctx.registerTool;
    ctx.registerTool = vi.fn().mockImplementationOnce(register).mockRejectedValueOnce(new Error('blocked'));
    const stop = run(document);
    await Promise.resolve();
    expect(tools.size).toBe(0);
    stop();
  });
});
