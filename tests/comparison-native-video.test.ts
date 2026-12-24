import { afterEach, describe, expect, it, vi } from 'vitest';
import { nativeFrames, openNativeVideo, openReviewVideo, seekNativeVideo, seekReviewPicture, waitForMedia } from '../src/video-comparison/nativeVideo';
import { createFrameIndex } from '../src/video-comparison/timeline';

class Video extends EventTarget {
  muted = false; playsInline = false; preload = ''; seeking = false; readyState = 4; videoWidth = 320; videoHeight = 240;
  style = {}; setAttribute = vi.fn(); remove = vi.fn(); play = vi.fn(async () => {});
  time = 0; seeks: number[] = []; load = vi.fn(); pause = vi.fn(); removeAttribute = vi.fn();
  get currentTime() { return this.time; }
  set currentTime(value: number) { this.time = value; this.seeks.push(value); this.seeking = true; queueMicrotask(() => { this.seeking = false; this.dispatchEvent(new Event('seeked')); }); }
  set src(_url: string) { queueMicrotask(() => this.dispatchEvent(new Event('loadeddata'))); }
}
const index = createFrameIndex([0,0.04,0.1,0.12].map(timestamp => ({ timestamp, duration: 0.02 })));
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('native compatibility frame decoding', () => {
  it('measures a presentation-clock offset before the first native seek', async () => {
    const video = Object.assign(new Video(), {
      requestVideoFrameCallback: (fn: VideoFrameRequestCallback) => {
        queueMicrotask(() => fn(0, { mediaTime: 2 / 30 } as VideoFrameCallbackMetadata));
        return 7;
      },
      cancelVideoFrameCallback: vi.fn()
    });
    expect(await openReviewVideo(video as unknown as HTMLVideoElement, 'blob:camera', new AbortController().signal)).toBeCloseTo(2 / 30);
    expect(video.cancelVideoFrameCallback).toHaveBeenCalledWith(7);
    expect(video.seeks).toEqual([]);
  });
  it('checks the presented sample before caching a native seek, including a late correction', async () => {
    vi.useFakeTimers();
    let present!: VideoFrameRequestCallback;
    const cancel = vi.fn();
    const element = Object.assign(new Video(), {
      requestVideoFrameCallback: (cb: VideoFrameRequestCallback) => { present = cb; return 12; },
      cancelVideoFrameCallback: cancel
    });
    const video = element as unknown as HTMLVideoElement;
    const seek = (frame: number, signal = new AbortController().signal, origin = 0) =>
      seekReviewPicture(video, index, frame, signal, origin);
    const show = (mediaTime: number) => present(0, { mediaTime } as VideoFrameCallbackMetadata);
    const wrong = seek(2);
    // Media time and the clock can disagree even if the seek succeeded.
    show(1.73);
    expect(element.currentTime).toBeCloseTo(.101);
    const failed = expect(wrong).rejects.toThrow('does not match');
    await vi.advanceTimersByTimeAsync(150); await failed;
    const corrected = seek(1, undefined, 2 / 30);
    show(.43);
    await vi.advanceTimersByTimeAsync(4);
    show(.041 + 2 / 30); // Variable-length sample, seek offset and reordered video.
    await corrected;
    const early = seek(3);
    show(.12); await early;
    const adjacent = seek(2);
    show(.12); // One actual picture ahead even in the variable-rate section.
    const off = expect(adjacent).rejects.toThrow('does not match');
    await vi.advanceTimersByTimeAsync(150); await off;
    const hidden = seek(2);
    await vi.advanceTimersByTimeAsync(150); await hidden;
    const stop = new AbortController();
    const interrupted = seek(1, stop.signal);
    await vi.advanceTimersByTimeAsync(1);
    stop.abort();
    await expect(interrupted).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancel).toHaveBeenCalledTimes(6);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('lets the paused first picture settle before seeking directly to the requested impact', async () => {
    vi.useFakeTimers();
    let present!: FrameRequestCallback;
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { present = fn; return 7; });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const video = new Video(), signal = new AbortController().signal;
    const decoder = video as unknown as HTMLVideoElement;
    const hit = openNativeVideo(decoder, 'blob:serve', signal).then(() => seekNativeVideo(decoder, .701, signal));
    await vi.advanceTimersByTimeAsync(0);
    expect(video.play).not.toHaveBeenCalled();
    expect(video.seeks).toEqual([]);
    present(16);
    await hit;
    expect(video.seeks).toEqual([.701]);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('can request pixels on a metadata-only device without playing or mixing the two seeks', async () => {
    vi.useFakeTimers();
    const video = new Video(), signal = new AbortController().signal;
    const decoder = video as unknown as HTMLVideoElement;
    video.readyState = 1;
    Object.defineProperty(video, 'src', { set: () => video.dispatchEvent(new Event('loadedmetadata')) });
    video.addEventListener('seeked', () => {
      video.readyState = 4;
      video.dispatchEvent(new Event('loadeddata'));
    }, { once: true });
    const opened = openNativeVideo(decoder, 'blob:serve', signal);
    await vi.advanceTimersByTimeAsync(260);
    await opened;
    await seekNativeVideo(decoder, .701, signal);
    expect(video.play).not.toHaveBeenCalled();
    expect(video.seeks).toEqual([.001, .701]);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('cancels a pending first paint when a scrub replaces the decoder and bounds hidden-tab waits', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    vi.stubGlobal('requestAnimationFrame', () => 7);
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const controller = new AbortController(), decoder = new Video() as unknown as HTMLVideoElement;
    const opening = openNativeVideo(decoder, 'blob:first', controller.signal);
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await expect(opening).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancel).toHaveBeenCalledWith(7);
    expect(vi.getTimerCount()).toBe(0);

    const hidden = openNativeVideo(decoder, 'blob:second', new AbortController().signal);
    await vi.advanceTimersByTimeAsync(150);
    await hidden;
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('seeks only requested indexed frames, snapshots them, and releases its isolated player', async () => {
    const video = new Video(), snapshots: { width: number; height: number; getContext: () => any }[] = [];
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:decoder');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.stubGlobal('document', { querySelector: () => null, body: { append: vi.fn() }, createElement: (tag: string) => {
      if (tag === 'video') return video;
      const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: vi.fn() }) }; snapshots.push(canvas); return canvas;
    } });
    const order = [0,2,2,3], frames = nativeFrames(new File([], 'example.mov'), index, { length: order.length, at: i => order[i]! }, 0, new AbortController().signal);
    const seen: number[] = [];
    for await (const frame of frames) { seen.push(frame.frame); expect(frame.width).toBe(320); frame.close(); }
    expect(seen).toEqual(order);
    expect(video.seeks).toEqual([0.001,0.101,0.121]);
    snapshots.forEach(canvas => expect(canvas.width * canvas.height).toBe(0));
    expect(video.pause).toHaveBeenCalled(); expect(video.remove).toHaveBeenCalledOnce(); expect(video.removeAttribute).toHaveBeenCalledWith('src');
    expect(revoke).toHaveBeenCalledWith('blob:decoder');
  });
  it('aborts an outstanding media wait and removes listeners and timers', async () => {
    const video = new Video(), controller = new AbortController();
    const remove = vi.spyOn(video, 'removeEventListener');
    const waiting = waitForMedia(video as unknown as HTMLVideoElement, 'seeked', controller.signal, () => {});
    controller.abort();
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
    expect(remove).toHaveBeenCalledTimes(2);
  });
  it('reports native decode failure when both decoding paths are unavailable', async () => {
    const video = new Video();
    const waiting = waitForMedia(video as unknown as HTMLVideoElement, 'loadeddata', new AbortController().signal, () => { video.dispatchEvent(new Event('error')); });
    await expect(waiting).rejects.toThrow('H.264 MP4');
  });
});
