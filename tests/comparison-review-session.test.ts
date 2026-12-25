import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewSession, reviewWindow, type ReviewReader } from '../src/video-comparison/reviewSession';
import { ReviewCachePool, snapshotReviewFrame, SCRUB_PIXELS } from '../src/video-comparison/reviewCache';
import { createFrameIndex } from '../src/video-comparison/timeline';
import type { ReviewFrame } from '../src/video-comparison/videoFrames';

const index = createFrameIndex(Array.from({ length: 600 }, (_, frame) => ({ timestamp: frame / 60, duration: 1 / 60 })));
const sessions: ReviewSession[] = [];
const canvases: any[] = [];
function sample(frame: number, width = 1280, height = 720): ReviewFrame {
  return { frame, width, height, bytes: width * height * 4, draw: vi.fn(), close: vi.fn() };
}
function reader() {
  return { get: vi.fn(async (frame: number) => sample(frame)), fill: vi.fn(async (frames: number[], consume: (s: ReviewFrame) => void, _signal: AbortSignal) => {
    for (const frame of frames) { const s = sample(frame); try { consume(s); } finally { s.close(); } }
  }), dispose: vi.fn() } satisfies ReviewReader;
}
function setup(source = reader(), file = new File([], 'stroke.mp4'), pool = new ReviewCachePool(), retainDetail = false, singleFrame = false) {
  const present = vi.fn(), pending = vi.fn(), error = vi.fn();
  const session = new ReviewSession({ file, index, pixels: 1280 * 720, retainDetail, singleFrame, reader: () => source, pool, present, pending, error });
  sessions.push(session); session.setActive(true);
  return { session, source, pool, present, pending, error, file };
}
async function tick(ms = 20) { await vi.advanceTimersByTimeAsync(ms); }
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { createElement: () => {
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: vi.fn() }) }; canvases.push(canvas); return canvas;
  } });
});
afterEach(() => { sessions.splice(0).forEach(s => s.dispose()); vi.unstubAllGlobals(); vi.useRealTimers(); canvases.length = 0; });

describe('bounded shared navigation pictures', () => {
  it('preserves a staged picture until its peer is ready within the same byte limit', () => {
    const pool = new ReviewCachePool(SCRUB_PIXELS * 4 * 2);
    const a = pool.acquire({}), b = pool.acquire({});
    a.reserved = 10;
    a.put(snapshotReviewFrame(sample(10), SCRUB_PIXELS));
    for (const frame of [3, 4, 5]) b.put(snapshotReviewFrame(sample(frame), SCRUB_PIXELS));
    expect(a.has(10)).toBe(true);
    expect([...b.frames.keys()]).toEqual([5]);
    expect(pool.bytes).toBe(pool.limit);
    a.reserved = -1;
    b.put(snapshotReviewFrame(sample(6), SCRUB_PIXELS));
    expect(a.has(10)).toBe(false);
    a.release(); b.release();
    expect(pool.bytes).toBe(0);
  });

  it('prefers the two last stops over lookahead but releases them under pressure', () => {
    const pool = new ReviewCachePool(SCRUB_PIXELS * 4 * 3), cache = pool.acquire({});
    const put = (frame: number) => cache.put(snapshotReviewFrame(sample(frame), SCRUB_PIXELS));
    for (const frame of [10, 20, 30]) { put(frame); cache.remember(frame); }
    put(40); put(50);
    expect([...cache.frames.keys()]).toEqual([20, 30, 50]);
    cache.reserved = 50;
    put(60);
    expect([...cache.frames.keys()]).toEqual([30, 50, 60]);
    expect(pool.bytes).toBe(pool.limit);
    cache.release();
    expect(pool.bytes).toBe(0);
  });

  it('reuses the already displayed playback picture when pausing without a seek or a copy', async () => {
    const { session, source, pool, present } = setup();
    session.resume(42, 1920, 1080);
    session.steer(42);
    expect(session.hasPicture(42)).toBe(true);
    session.show(42);
    await tick(500);
    expect(source.get).not.toHaveBeenCalled();
    expect(source.fill).not.toHaveBeenCalled();
    expect(present).not.toHaveBeenCalled();
    expect(pool.bytes).toBe(0);
  });

  it('caps application-owned pixels across clips and reclaims evicted and released canvases', () => {
    const pool = new ReviewCachePool(SCRUB_PIXELS * 4 * 3), a = pool.acquire({}), b = pool.acquire({});
    for (let f = 0; f < 10; f++) (f % 2 ? a : b).put(snapshotReviewFrame(sample(f, 3840, 2160), SCRUB_PIXELS));
    expect(pool.bytes).toBeLessThanOrEqual(pool.limit); expect(a.frames.size + b.frames.size).toBe(3);
    expect(canvases.filter(c => c.width * c.height > 0)).toHaveLength(3);
    a.release(); b.release(); expect(pool.bytes).toBe(0); expect(canvases.every(c => !c.width && !c.height)).toBe(true);
  });
  it('charges at most two source pictures to the shared budget and isolates clip identities', () => {
    const pool = new ReviewCachePool(SCRUB_PIXELS * 4 * 3), a = pool.acquire({}), b = pool.acquire({});
    const picture = (n: number) => snapshotReviewFrame(sample(n), SCRUB_PIXELS);
    const hit = picture(22), next = picture(36), other = picture(22);
    for (let i = 0; i < 3; i++) a.put(picture(i));
    pool.rememberDetail(a, hit);
    pool.rememberDetail(a, next);
    expect(a.frames.size).toBe(1);
    expect(pool.navigationBudget).toBe(SCRUB_PIXELS * 4);
    expect(pool.takeDetail(b, 22)).toBeUndefined();
    pool.rememberDetail(b, other);
    expect(hit.canvas.width).toBe(0);
    expect(pool.bytes).toBe(pool.limit);
    expect(pool.takeDetail(a, 22)).toBeUndefined();
    other.canvas.width = 0;
    expect(pool.takeDetail(b, 22)).toBeUndefined();
    expect(other.canvas.height).toBe(0);
    a.release(); b.release();
    expect(next.canvas.width).toBe(0);
    expect(pool.bytes).toBe(0);
    expect(canvases.every(c => !c.width && !c.height)).toBe(true);
  });
  it('invalidates a lost cached canvas so it can be decoded again instead of presenting black', () => {
    const pool = new ReviewCachePool(), cache = pool.acquire({}); const image = snapshotReviewFrame(sample(1), SCRUB_PIXELS); cache.put(image);
    image.canvas.getContext = vi.fn(() => ({ isContextLost: () => true })) as any;
    expect(cache.has(1)).toBe(false); expect(cache.get(1)).toBeUndefined(); expect(pool.bytes).toBe(0); cache.release();
  });
  it('shares a clip between card and modal without releasing frames while either still owns them', () => {
    const pool = new ReviewCachePool(), key = {}, card = pool.acquire(key), modal = pool.acquire(key);
    const image = snapshotReviewFrame(sample(10), SCRUB_PIXELS); card.put(image);
    expect(modal.get(10)).toBe(image); card.release(); expect(modal.get(10)).toBe(image);
    modal.release(); expect(image.canvas.width).toBe(0); expect(pool.bytes).toBe(0);
  });
  it('bounds lookaround by frame budget rather than decoding the entire clip, and biases the scrub direction', () => {
    const forward = reviewWindow(index, 200, 1, 30), backward = reviewWindow(index, 200, -1, 30);
    expect(forward).toHaveLength(30); expect(backward).toHaveLength(30);
    expect(forward.filter(f => f > 200).length).toBeGreaterThan(forward.filter(f => f < 200).length);
    expect(backward.filter(f => f < 200).length).toBeGreaterThan(backward.filter(f => f > 200).length);
    expect(reviewWindow(index, 0, 1, 48)[0]).toBe(0);
    expect(reviewWindow(index, 599, -1, 48).at(-1)).toBe(599);
  });
});

describe('responsive paused review', () => {
  it('paints cached frames immediately while speculative decoding is blocked, then preempts it for an uncached seek', async () => {
    const source = reader(); let background!: AbortSignal;
    source.fill.mockImplementationOnce(async (_frames, consume, signal) => {
      for (const frame of [1, 2, 3]) consume(sample(frame));
      background = signal;
      await new Promise<void>((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
    });
    const { session, present, pending } = setup(source);
    session.request(0); await tick(60); expect(background).toBeDefined();
    session.request(2); expect(present.mock.lastCall?.[0].frame).toBe(2); expect(pending.mock.lastCall).toEqual([false]);
    session.request(3); expect(present.mock.lastCall?.[0].frame).toBe(3); expect(source.get).toHaveBeenCalledTimes(1);
    session.request(120); expect(background.aborted).toBe(true); await tick(20);
    expect(source.get.mock.calls.map(c => c[0])).toEqual([0, 120]); expect(present.mock.lastCall?.[0].frame).toBe(120);
  });
  it('promotes the frame already being prefetched instead of canceling and seeking to it again', async () => {
    const source = reader(); let consume!: (sample: ReviewFrame) => void, signal!: AbortSignal, finish!: () => void;
    source.fill.mockImplementationOnce(async (_frames, callback, abort) => { consume = callback; signal = abort; await new Promise<void>(resolve => { finish = resolve; }); });
    const { session, present } = setup(source); session.request(0); await tick(80);
    session.request(1); expect(signal.aborted).toBe(false); consume(sample(1));
    expect(present.mock.lastCall?.[0].frame).toBe(1); expect(source.get).toHaveBeenCalledTimes(1); finish(); await tick();
  });
  it('prepares the nearest reverse frame first with the native decoder', async () => {
    const source = { ...reader(), nativeMode: true }; const { session } = setup(source);
    session.request(300); await tick(80); session.request(250); await tick(80);
    const reverse = source.fill.mock.calls.find(c => c[0][0] === 249); expect(reverse).toBeDefined(); expect(reverse![0][1]).toBe(248);
  });
  it('avoids speculative native seeks on slow files but keeps refining and stepping', async () => {
    const native = { ...reader(), nativeMode: true };
    native.get.mockImplementationOnce(async frame => {
      await new Promise(resolve => setTimeout(resolve, 250));
      return sample(frame);
    });
    const card = setup(native);
    card.session.request(301); await tick(600);
    expect(card.present.mock.lastCall?.[0].frame).toBe(301);
    expect(native.fill).not.toHaveBeenCalled();
    card.session.setActive(false);
    const decoder = { ...reader(), nativeMode: true, useNative: vi.fn() };
    const modal = setup(decoder, card.file, card.pool, true);
    modal.session.request(301);
    expect(modal.present.mock.lastCall?.[1]).toBe(false);
    await tick(600);
    expect(modal.present.mock.lastCall?.[1]).toBe(true);
    modal.session.request(302); await tick(600);
    expect(modal.source.get.mock.calls.map(c => c[0])).toEqual([301, 302]);
    expect(decoder.useNative).toHaveBeenCalledTimes(2);
    expect(modal.source.fill).not.toHaveBeenCalled();
    modal.session.dispose();
    card.session.setActive(true); await tick(600);
    expect(card.present.mock.lastCall?.[1]).toBe(true);
    expect(native.fill).not.toHaveBeenCalled();
    const other = setup({ ...reader() }, new File([], 'other.mp4'), card.pool);
    other.session.request(301); await tick(120);
    expect(other.source.fill).toHaveBeenCalled();
  });
  it('cache hits bypass a slow foreground seek and its late result cannot overwrite the newer displayed frame', async () => {
    const { session, source, present } = setup();
    session.request(0); await tick(80);
    let finish!: (value: ReviewFrame) => void;
    source.get.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    session.request(200); await tick(20);
    session.request(4); expect(present.mock.lastCall?.[0].frame).toBe(4);
    const calls = present.mock.calls.length, stale = sample(200); finish(stale); await tick(20);
    expect(stale.close).toHaveBeenCalledOnce(); expect(present.mock.calls).toHaveLength(calls);
    session.request(200); expect(present.mock.lastCall?.[0].frame).toBe(200); expect(source.get).toHaveBeenCalledTimes(2);
  });
  it('coalesces a fast distant drag to its latest target and refines cached frames only after settling', async () => {
    const { session, source, present } = setup();
    for (const f of [100, 240, 400, 10]) session.request(f);
    await tick(80); expect(source.get.mock.calls.map(c => c[0])).toEqual([10]);
    for (const f of [11, 12, 11, 13, 10]) { session.request(f); await tick(20); }
    expect(source.get).toHaveBeenCalledTimes(1); expect(present.mock.lastCall?.[0].frame).toBe(10);
    await tick(200); expect(source.get.mock.calls.map(c => c[0])).toEqual([10, 10]);
    expect(present.mock.lastCall?.[1]).toBe(true);
  });
  it('extends lookahead during a continuous scrub without decoding every requested frame again', async () => {
    const { session, source, present } = setup(); session.request(0); await tick(80);
    for (let frame = 1; frame < 120; frame++) {
      session.request(frame); expect(present.mock.lastCall?.[0].frame).toBe(frame); await tick(20);
    }
    expect(source.get).toHaveBeenCalledTimes(1);
    expect(source.fill.mock.calls.length).toBeGreaterThan(4);
    expect(source.fill.mock.calls.length).toBeLessThan(20);
  });
  it('reopens both measurements at full detail without another seek and frees them with the card', async () => {
    const card = setup();
    card.session.setActive(false);
    const mark = () => setup(reader(), card.file, card.pool, true);
    const originals = new Map();
    for (const frame of [21, 35]) {
      const modal = mark();
      modal.session.request(frame); await tick();
      const image = modal.present.mock.lastCall![0];
      expect(image.canvas.width).toBe(1280);
      originals.set(frame, image);
      modal.session.dispose();
    }
    for (const frame of [21, 35, 21]) {
      const modal = mark();
      modal.session.request(frame);
      expect(modal.present.mock.lastCall).toEqual([originals.get(frame), true]);
      expect(modal.source.get).not.toHaveBeenCalled();
      modal.session.dispose();
      expect(card.pool.bytes).toBeLessThanOrEqual(card.pool.limit);
    }
    card.session.dispose();
    expect(card.pool.bytes).toBe(0);
    expect(canvases.every(c => !c.width && !c.height)).toBe(true);
  });
  it('reads only the exact frame for locked streak and mapping views, even on a cache hit', async () => {
    const card = setup();
    card.session.request(30); await tick(80);
    card.session.setActive(false);
    const modal = setup(reader(), card.file, card.pool, true, true);
    modal.session.request(35); await tick(60);
    expect(modal.present.mock.lastCall?.[1]).toBe(true);
    expect(modal.source.get.mock.calls.map(c => c[0])).toEqual([35]);
    await tick(1000);
    expect(modal.source.fill).not.toHaveBeenCalled();
  });
  it('refines the selected marking frame before any speculative batch can block it', async () => {
    const card = setup();
    card.session.request(30); await tick(80);
    card.session.setActive(false);
    const modal = setup(reader(), card.file, card.pool, true);
    modal.session.request(42);
    expect(modal.present.mock.lastCall?.[1]).toBe(false);
    await tick(170);
    expect(modal.source.fill).not.toHaveBeenCalled();
    await tick(35);
    expect(modal.source.get).toHaveBeenCalledWith(42, -10, expect.any(AbortSignal), false);
    expect(modal.present.mock.lastCall?.[1]).toBe(true);
  });
  it('opens a modal and resumes the card from the same frame cache without a foreground seek', async () => {
    const a = setup(); a.session.request(10); await tick(80); a.session.setActive(false);
    const b = setup(reader(), a.file, a.pool); b.session.request(12);
    expect(b.present.mock.lastCall?.[0].frame).toBe(12); expect(b.source.get).not.toHaveBeenCalled();
    b.session.dispose(); a.session.setActive(true); a.session.request(13);
    expect(a.present.mock.lastCall?.[0].frame).toBe(13); expect(a.source.get).toHaveBeenCalledTimes(1);
  });
  it('silently stops failed optional prefetch while keeping usable frames and permits future seeks', async () => {
    const { session, source, present, error } = setup();
    source.fill.mockRejectedValue(new Error('optional decoder failure'));
    session.request(30); await tick(500); expect(source.fill).toHaveBeenCalledTimes(1); expect(error).not.toHaveBeenCalled();
    expect(present.mock.lastCall?.[0].frame).toBe(30);
    session.request(31); await tick(20); expect(present.mock.lastCall?.[0].frame).toBe(31);
  });
  it('retains one clean native retry for an intermittent initial decoder failure', async () => {
    const source = { ...reader(), useNative: vi.fn() }; source.get.mockRejectedValueOnce(new Error('decoder startup'));
    const { session, present, error } = setup(source); session.request(0); await tick();
    expect(source.useNative).toHaveBeenCalledOnce(); expect(present.mock.lastCall?.[0].frame).toBe(0); expect(error).not.toHaveBeenCalled();
  });
  it('does not turn cache eviction into an unrequested foreground decode of the visible frame', async () => {
    const { session, source, pool } = setup(); session.request(0); await tick();
    const other = pool.acquire({}); for (let f = 0; f < 48; f++) other.put(snapshotReviewFrame(sample(f), SCRUB_PIXELS));
    await tick(100); expect(source.get).toHaveBeenCalledTimes(1); other.release();
  });
  it('reports an uncached-frame failure but cached review remains available', async () => {
    const { session, source, present, error } = setup(); session.request(0); await tick(80);
    source.get.mockRejectedValueOnce(new Error('cannot decode target'));
    session.request(300); await tick(100); expect(error).toHaveBeenCalledWith('cannot decode target');
    session.request(2); expect(present.mock.lastCall?.[0].frame).toBe(2);
  });
  it('disposes a late sample without painting or repopulating a removed clip cache', async () => {
    const { session, source, present, pool } = setup(); let finish!: (value: ReviewFrame) => void;
    source.get.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    session.request(5); await tick(); session.dispose(); const late = sample(5); finish(late); await tick();
    expect(late.close).toHaveBeenCalledOnce(); expect(present).not.toHaveBeenCalled(); expect(pool.bytes).toBe(0);
    expect(source.dispose).toHaveBeenCalledOnce();
  });
  it('releases the high-resolution snapshot after its synchronous consumer has painted it', async () => {
    const { session, present } = setup(); session.request(2); await tick();
    const image = present.mock.lastCall?.[0]; expect(image.width).toBe(1280); expect(image.canvas.width).toBe(0);
    expect(canvases.filter(c => c.width * c.height > SCRUB_PIXELS)).toHaveLength(0);
  });
});
