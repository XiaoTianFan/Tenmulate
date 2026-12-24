import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Match } from '../collaboration/match/decode.mjs';
import { chooseReplayFile, diskOutput } from '../src/match-replay/exportFile';
import { exportPlan, fitRange, type ExportSelection } from '../src/match-replay/exportPlan';
import { aacClock } from '../src/match-replay/audioClock';
import { sampleMatch } from './fixtures/replay';
import { verifyRecording } from '../src/match-replay/verifyRecording';
import { createFrameIndex, frameAt } from '../src/video-comparison/timeline';

const { data } = sampleMatch;
const all: ExportSelection = {
  first: 0, last: data.points.length - 1, viewer: 'A', width: 960, fps: 30, stacked: true, audio: false, guide: false,
};

describe('replay video edit clock', () => {
  it('keeps the same 60 fps contact clock at Full HD and budgets both panels', () => {
    const selection = { ...all, fps: 60, width: 1920 } as const;
    const one = exportPlan(data, { ...selection, stacked: false });
    const pair = exportPlan(data, selection);
    expect([one.height, pair.height]).toEqual([1080, 2160]);
    expect(one.segments).toEqual(pair.segments);
    expect(pair.bytes).toBe(2 * one.bytes);
    expect(pair.count).toBe(one.count);
  });
  it('does not turn orbit-only player estimates into either first-person export', () => {
    const points = data.points.map(p => ({ ...p, shots: p.shots.map(s => ({ ...s, feetM: null, opponentM: null })) }));
    for (const viewer of data.players) expect(exportPlan({ ...data, points }, { ...all, viewer }).count).toBe(0);
  });

  it('cuts gaps and timing-only points and follows the same player across ends', () => {
    const plan = exportPlan(data, all);
    expect(plan.segments.map(s => s.point)).toEqual([0, 2]);
    expect(plan.skipped).toBe(2);
    expect(plan.seconds).toBe(9.6);
    expect(plan.width).toBe(960);
    expect(plan.height).toBe(1080);
    expect(plan.at(0)).toMatchObject({ point: 0, timeMs: 0, tick: 0 });
    expect(plan.at(144)).toMatchObject({ point: 2, timeMs: 9600, tick: 0 });
    expect(plan.at(287).timeMs).toBeLessThan(14400);
    expect(() => plan.at(-1)).toThrow(RangeError);
    expect(() => plan.at(plan.count)).toThrow(RangeError);
    expect(exportPlan(data, { ...all, viewer: 'B', fps: 60, stacked: false, first: 2, last: 2 }))
      .toMatchObject({ skipped: 0, height: 540, count: 288, seconds: 4.8 });
    expect(exportPlan(data, { ...all, first: 1, last: 1 }).count).toBe(0);
  });

  it('omits points missing the selected eye or all ball samples', () => {
    const point = data.points[0];
    const single: Match = { ...data, points: [{ ...point, shots: point.shots.map(s => s.playerId === 'A'
      ? { ...s, feetM: null } : { ...s, opponentM: null }) }] };
    expect(exportPlan(single, { ...all, last: 0 }).count).toBe(0);
    expect(exportPlan(single, { ...all, last: 0, viewer: 'B' }).count).toBe(144);
  });

  it('keeps all fractional-rate contacts on the nearest tick without accumulating drift', () => {
    const edited: Match = { ...data, points: Array.from({ length: 170 }, (_, i) => {
      const startMs = i * 5201;
      return { ...data.points[0], pointId: 'r' + i, startMs, endMs: startMs + 4811,
        shots: data.points[0].shots.map(shot => ({ ...shot, tMs: shot.tMs + startMs + 7 })) };
    }) };
    for (const fps of [30, 60] as const) {
      const plan = exportPlan(edited, { ...all, fps, last: edited.points.length - 1 });
      expect(Math.abs(plan.seconds - edited.points.length * 4.811)).toBeLessThanOrEqual(.5 / fps);
      let last = -1;
      for (const segment of plan.segments) {
        for (const shot of edited.points[segment.point].shots) {
          const tick = Math.round((shot.tMs - segment.startMs) * fps / 1000);
          const { timeMs, sourceMs } = plan.at(segment.firstFrame + tick);
          expect(timeMs).toBe(shot.tMs);
          expect(Math.abs(sourceMs - timeMs)).toBeLessThanOrEqual(500 / fps + .0001);
          expect(sourceMs).toBeCloseTo(segment.startMs + tick * 1000 / fps, 3);
        }
        for (let i = segment.firstFrame; i < segment.firstFrame + segment.count; i++) {
          const ms = plan.at(i).timeMs;
          if (ms < last || ms < segment.startMs || ms >= segment.endMs) throw new Error('Invalid source clock');
          last = ms;
        }
      }
    }
  });

  it('offers whole playable points that fit even if the range starts with a gap', () => {
    const plan = exportPlan(data, all);
    expect(fitRange(plan, plan.bytes * .6)).toEqual({ first: 0, last: 0 });
    expect(fitRange(plan, 180)).toBeUndefined();
    expect(fitRange(exportPlan(data, { ...all, first: 1 }), plan.bytes)).toEqual({ first: 2, last: 2 });
    expect(fitRange(exportPlan(data, { ...all, first: 1, last: 1 }), plan.bytes)).toBeUndefined();
  });

  it('keeps the presentation frame across a variable-rate hold', () => {
    const index = createFrameIndex([0, .033333, .11, .17].map(timestamp => ({ timestamp, duration: .033333 })));
    const plan = exportPlan(data, all);
    expect(Array.from({ length: 6 }, (_, i) => frameAt(index, (plan.at(i).sourceMs + .5) / 1000))).toEqual([0, 1, 1, 1, 2, 2]);
  });
});

describe('court audio at point boundaries', () => {
  it('fills only complete AAC-LC mono or stereo slots', () => {
    expect(aacClock('mp4a.40.2', 1, 44100)?.silence).toHaveLength(4);
    expect(aacClock('mp4a.40.2', 2, 48000)?.silence).toHaveLength(6);
    expect(aacClock('mp4a.40.5', 2, 48000)).toBeUndefined();
    expect(aacClock('mp4a.40.2', 6, 48000)).toBeUndefined();
    expect(aacClock('mp4a.40.2', 2, 0)).toBeUndefined();
  });

  it('stays within half a packet after many cuts and missing intervals', () => {
    for (const rate of [44100, 48000]) {
      const clock = aacClock('mp4a.40.2', 2, rate)!;
      let previous = -1;
      for (let i = 0; i < 300; i++) {
        const time = i * 4.627 + .014;
        while (clock.cursor < clock.target(time)) {
          const at = clock.take();
          if (previous >= 0 && Math.abs(at - previous - clock.seconds) > 1e-9) throw new Error('gap');
          previous = at;
        }
        const next = clock.take();
        expect(Math.abs(next - time)).toBeLessThanOrEqual(clock.seconds / 2 + 1e-10);
        previous = next;
      }
    }
  });
});

describe('save to a chosen file', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('requires the right extension and refuses the original filename', async () => {
    const picker = vi.fn().mockResolvedValueOnce({ name: 'clip.mp4' }).mockResolvedValueOnce({ name: 'new.mov' })
      .mockResolvedValueOnce({ name: 'replay.webm' });
    vi.stubGlobal('window', { showSaveFilePicker: picker });
    const file = new File([], 'CLIP.mp4');
    await expect(chooseReplayFile('avc', file)).rejects.toThrow('new video filename');
    await expect(chooseReplayFile('vp9', file)).rejects.toThrow('new video filename');
    await expect(chooseReplayFile('vp8', file)).resolves.toMatchObject({ name: 'replay.webm' });
  });

  it('forwards seekable writes and only commits after a successful finalize', async () => {
    for (const cancel of [true, false]) {
      const handle = { write: vi.fn(), close: vi.fn(), abort: vi.fn(async () => {}) };
      const getFile = vi.fn(async () => new File([], 'video.mp4'));
      const controller = new AbortController();
      const createWritable = vi.fn(async () => handle);
      const disk = diskOutput({ createWritable, getFile } as unknown as FileSystemFileHandle,
        controller.signal);
      const stream = disk.writable.getWriter();
      expect(createWritable).not.toHaveBeenCalled();
      for (const position of [1024, 0]) await stream.write({ type: 'write', position, data: new Uint8Array([12]) });
      expect(createWritable).toHaveBeenCalledTimes(1);
      await stream.close();
      expect(handle.write.mock.calls.map(c => c[0].position)).toEqual([1024, 0]);
      expect(handle.close).not.toHaveBeenCalled();
      if (cancel) {
        controller.abort();
        await expect(disk.commit()).rejects.toMatchObject({ name: 'AbortError' });
      } else expect((await disk.commit()).name).toBe('video.mp4');
      await disk.abort();
      expect(handle.abort).toHaveBeenCalledTimes(cancel ? 1 : 0);
      expect(handle.close).toHaveBeenCalledTimes(cancel ? 0 : 1);
      expect(getFile).toHaveBeenCalledTimes(cancel ? 0 : 1);
    }
  });

  it('never opens or truncates a target when no packets arrive', async () => {
    const createWritable = vi.fn();
    const disk = diskOutput({ createWritable } as unknown as FileSystemFileHandle, new AbortController().signal);
    await disk.writable.getWriter().close();
    await expect(disk.commit()).rejects.toThrow('Could not save');
    await disk.abort();
    expect(createWritable).not.toHaveBeenCalled();
  });

  it('discards a late writable when cancelled while opening the first chunk', async () => {
    const controller = new AbortController();
    const handle = { write: vi.fn(), close: vi.fn(), abort: vi.fn(async () => {}) };
    let resolve!: (handle: unknown) => void;
    const createWritable = vi.fn(() => new Promise(done => { resolve = done; }));
    const disk = diskOutput({ createWritable } as unknown as FileSystemFileHandle, controller.signal);
    const writer = disk.writable.getWriter();
    await writer.ready;
    const write = writer.write({ type: 'write', position: 0, data: new Uint8Array([12]) });
    await Promise.resolve();
    expect(createWritable).toHaveBeenCalledTimes(1);
    controller.abort();
    await expect(write).rejects.toMatchObject({ name: 'AbortError' });
    await disk.abort();
    resolve(handle);
    await Promise.resolve();
    expect(handle.abort).toHaveBeenCalledTimes(1);
    expect(handle.write).not.toHaveBeenCalled();
    expect(handle.close).not.toHaveBeenCalled();
  });
});

describe('local recording verification', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('rejects the wrong byte length and cancelled work before reading either file', async () => {
    const worker = vi.fn();
    vi.stubGlobal('Worker', worker);
    const file = new File(['wrong'], 'clip.mp4');
    await expect(verifyRecording(file, data.recording, new AbortController().signal, vi.fn())).rejects.toThrow('does not match');
    await expect(verifyRecording(file, data.recording, AbortSignal.abort(), vi.fn())).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker).not.toHaveBeenCalled();
  });

  it('checks the source digest even if size and timestamps match and reclaims both workers', async () => {
    const terminate = vi.fn();
    class Reader {
      terminate = terminate;
      onmessage!: (message: unknown) => void;
      constructor(private url: URL) {}
      postMessage() {
        queueMicrotask(() => this.onmessage({ data: this.url.pathname.includes('verifyRecording')
          ? { digest: '0'.repeat(64) } : { index: { end: data.recording.durationMs / 1000, fps: 30 } } }));
      }
    }
    vi.stubGlobal('Worker', Reader);
    const file = new File(['bytes'], 'clip.mp4');
    await expect(verifyRecording(file, { ...data.recording, sha256: '1'.repeat(64), size: file.size },
      new AbortController().signal, vi.fn())).rejects.toThrow('does not match');
    expect(terminate).toHaveBeenCalledTimes(2);
  });
});

it('budgets exactly one audio track and leaves the edit clock untouched', () => {
  const silent = exportPlan(data, all);
  const effects = exportPlan(data, { ...all, effects: true });
  const original = exportPlan(data, { ...all, audio: true });
  expect(effects.bytes - silent.bytes).toBe(Math.round(effects.seconds * 16000));
  expect(effects.segments).toEqual(silent.segments);
  expect(exportPlan(data, { ...all, audio: true, effects: true }).bytes).toBe(original.bytes);
  expect(original.bytes).toBeGreaterThan(effects.bytes);
});
