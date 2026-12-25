import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LinkedScrub, type ScrubReader } from '../src/video-comparison/scrub';
import { createFrameIndex, previousSync } from '../src/video-comparison/timeline';
import { disposableAvcPicture } from '../src/video-comparison/avcSeek';

const targets = (n: number) => [{ id: 'a', frame: n * 2 }, { id: 'b', frame: n }];
function reader() {
  const frames = new Set([0]);
  const callbacks = new Map<number, (ok: boolean) => void>();
  const shown: number[] = [];
  return {
    frames, callbacks, shown,
    steer: vi.fn(), unstage: vi.fn(),
    hasPicture: (frame: number) => frames.has(frame),
    stage: vi.fn((frame: number, ready: (ok: boolean) => void) => { callbacks.set(frame, ready); }),
    show: (frame: number) => { expect(frames.has(frame)).toBe(true); shown.push(frame); },
    supply(frame: number) { frames.add(frame); callbacks.get(frame)?.(true); }
  } satisfies ScrubReader & Record<string, unknown>;
}
function setup() {
  const link = new LinkedScrub(), a = reader(), b = reader();
  link.move(targets(0));
  link.join('a', a);
  const leave = link.join('b', b);
  return { link, a, b, leave };
}

describe('linked drag', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

  it('publishes complete pairs and coalesces intervening cursor positions', () => {
    const { link, a, b } = setup();
    for (let n = 1; n <= 20; n++) link.move(targets(n));
    expect(a.stage).toHaveBeenCalledOnce();
    a.supply(2);
    expect(a.shown).toEqual([0]);
    b.supply(1);
    expect([a.shown, b.shown]).toEqual([[0, 2], [0, 1]]);
    expect(b.stage.mock.calls.map(call => call[0])).toEqual([1, 20]);
    b.supply(20);
    a.supply(40);
    expect([a.shown, b.shown]).toEqual([[0, 2, 40], [0, 1, 20]]);
  });
  it('picks a cheaper recent requested pair on a sweep, then lands on the exact release frames', () => {
    const { link, a, b } = setup();
    Object.assign(a, { seekCost: (frame: number) => frame % 120 });
    Object.assign(b, { seekCost: (frame: number) => frame % 60 });
    link.move(targets(2));
    link.move(targets(61));
    vi.advanceTimersByTime(16);
    link.move(targets(95));
    a.supply(4); b.supply(2);
    expect(a.stage.mock.calls.at(-1)?.[0]).toBe(122);
    expect(b.stage.mock.calls.at(-1)?.[0]).toBe(61);
    a.supply(122); b.supply(61);
    vi.advanceTimersByTime(90);
    a.supply(190); b.supply(95);
    expect(a.shown).toEqual([0, 4, 122, 190]);
    expect(b.shown).toEqual([0, 2, 61, 95]);
  });

  it('never rewinds toward an older cheap target after a change of direction', () => {
    const { link, a, b } = setup();
    Object.assign(a, { seekCost: (f: number) => f === 120 ? 1 : 200 });
    link.move(targets(60)); a.supply(120); b.supply(60);
    link.move(targets(120)); a.supply(240); b.supply(120);
    link.move(targets(90)); a.supply(180); b.supply(90);
    expect(a.shown.at(-1)).toBe(180);
    expect(b.shown.at(-1)).toBe(90);
  });

  it('hands priority to the release position and ignores the previous decode', () => {
    const { link, a, b } = setup();
    link.move(targets(10));
    link.move(targets(30));
    vi.advanceTimersByTime(100);
    expect(a.unstage).toHaveBeenCalledWith(60);
    a.supply(20); b.supply(10);
    expect(a.shown).toEqual([0]);
    b.supply(30); a.supply(60);
    expect(a.shown).toEqual([0, 60]);
  });
  it('reverses immediately to a visited pair without accepting a late frame', () => {
    const { link, a, b } = setup();
    a.frames.add(24); b.frames.add(12);
    link.move(targets(12));
    link.move(targets(24));
    link.move(targets(0));
    a.supply(48); b.supply(24);
    expect([a.shown, b.shown]).toEqual([[0, 24, 0], [0, 12, 0]]);
  });
  it('never commits a partial cached pair and retries after a failed reader', () => {
    const { link, a, b } = setup();
    a.frames.add(10);
    link.move(targets(5));
    b.callbacks.get(5)?.(false);
    vi.advanceTimersByTime(120);
    expect(a.shown).toEqual([0]);
    link.move(targets(15));
    a.supply(30); b.supply(15);
    expect(a.shown).toEqual([0, 30]);
  });
  it('invalidates old callbacks on reader replacement, unlink and playback', () => {
    const { link, a, b, leave } = setup();
    link.move(targets(10)); a.supply(20);
    leave(); b.supply(10); vi.advanceTimersByTime(120);
    expect(a.shown).toEqual([0]);
    const replacement = reader();
    link.join('b', replacement);
    replacement.supply(10);
    expect(a.shown).toEqual([0, 20]);
    link.move(targets(12));
    link.move([]);
    a.supply(24); replacement.supply(12);
    vi.advanceTimersByTime(120);
    expect(replacement.shown).toEqual([10]);
  });
});

describe('bounded seeking', () => {
  it('uses the nearest random access point only inside the read window', () => {
    const index = createFrameIndex(Array.from({ length: 21 }, (_, i) => ({timestamp: i / 30, duration: 1/30})));
    const sync = Uint8Array.of(1, 1 << 4, 0);
    expect(previousSync({ ...index, sync }, 17, 8)).toBe(12);
    expect(previousSync({ ...index, sync }, 12, 8)).toBe(12);
    expect(previousSync({ ...index, sync }, 17, 3)).toBe(14);
    expect(previousSync(index, 2, 10)).toBe(0);
  });
  it('skips only complete non-reference AVC slices during pre-roll', () => {
    const slice = [0,0,0,2,1,0x80];
    expect(disposableAvcPicture(Uint8Array.from(slice))).toBe(true);
    expect(disposableAvcPicture(Uint8Array.from([...slice, ...slice]))).toBe(true);
    for (const header of [0x41,0x65,0x09,0x67,0x68,0x06,0x81]) {
      expect(disposableAvcPicture(Uint8Array.from([...slice,0,0,0,2,header,0x80]))).toBe(false);
    }
    for (const bad of [[],slice.slice(0,-1),[...slice,0],[0,0,0,0,1,2],[255,255,255,255,1,2]]) {
      expect(disposableAvcPicture(Uint8Array.from(bad))).toBe(false);
    }
  });
});
