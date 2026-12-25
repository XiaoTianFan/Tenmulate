import { afterEach, describe, expect, it, vi } from 'vitest';
import { NativePlayback, type PlaybackView } from '../src/video-comparison/nativePlayback';
import { createFrameIndex, type FrameIndex } from '../src/video-comparison/timeline';
import { seekReviewPicture } from '../src/video-comparison/nativeVideo';

vi.mock('../src/video-comparison/nativeVideo', () => ({
  mountNativeVideo: vi.fn(),
  openReviewVideo: async () => 0,
  seekReviewPicture: vi.fn(async (video: HTMLVideoElement, index: FrameIndex, frame: number) => {
    video.currentTime = index.timestamps[frame];
  }),
}));

const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const setup = (contact = 0) => {
  const videos = [0, 1].map(() => ({
    currentTime: 0, stamp: 0, readyState: 4, videoWidth: 1920, videoHeight: 1080, playbackRate: 1,
    play: vi.fn(async () => {}), pause: vi.fn(), removeAttribute: vi.fn(), load: vi.fn(), remove: vi.fn()
  }));
  const closes: ReturnType<typeof vi.fn>[] = [];
  let created = 0;
  vi.stubGlobal('document', { createElement: () => videos[created++] });
  vi.stubGlobal('VideoFrame', class {
    timestamp: number;
    close = vi.fn();
    allocationSize = () => 1920 * 1080 * 1.5;
    constructor(video: typeof videos[number]) {
      this.timestamp = Math.round(video.stamp * 1e6);
      closes.push(this.close);
    }
  });
  const views = [60, 30].map(fps => ({
    clip: {
      index: createFrameIndex(Array.from({ length: fps }, (_, i) => ({ timestamp: i / fps, duration: 1 / fps }))),
      speed: 1, contact: contact * fps, url: 'blob:fixture', file: {} as File
    },
    canvas: { dataset: {}, getContext: () => ({ drawImage: vi.fn() }) } as unknown as HTMLCanvasElement,
    present: vi.fn()
  } satisfies PlaybackView));
  const pair = () => views.map(v => Number(v.canvas.dataset.frame));
  const advance = (time: number) => videos.forEach(v => { v.stamp = v.currentTime = time; });
  return { views, pair, advance, videos, closes, engine: new NativePlayback(views, -contact, 1) };
};
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('continuous compatibility playback', () => {
  it('follows decoded stamps across rate changes without seeking or restarting on each tick', async () => {
    const { engine, videos, pair, closes, advance } = setup();
    expect(engine.tick(0).buffering).toBe(true);
    await flush();
    engine.tick(10);
    expect(pair()).toEqual([0, 0]);
    advance(.1);
    engine.tick(110);
    expect(pair()).toEqual([6, 3]);
    engine.setRate(2, 110);
    advance(.2);
    engine.tick(160);
    expect(pair()).toEqual([12, 6]);
    videos.forEach(v => {
      expect(v.play).toHaveBeenCalledOnce();
      expect(v.playbackRate).toBe(2);
    });
    expect(seekReviewPicture).not.toHaveBeenCalled();
    engine.dispose();
    engine.dispose();
    videos.forEach(v => expect(v.remove).toHaveBeenCalledOnce());
    closes.forEach(close => expect(close).toHaveBeenCalledOnce());
  });

  it('keeps continuous playback through a stale compositor surface, without showing it under another timestamp', async () => {
    const { engine, pair, videos, advance, closes } = setup();
    await flush();
    engine.tick(0);
    advance(.5);
    videos[1].stamp = 0;
    engine.tick(500);
    expect(pair()).toEqual([0, 0]);
    advance(.55);
    engine.tick(550);
    expect(pair()).toEqual([33, 16]);
    expect(seekReviewPicture).not.toHaveBeenCalled();
    engine.dispose();
    closes.forEach(close => expect(close).toHaveBeenCalledOnce());
  });

  it('rejects a mismatched picture even when the media clocks agree and recovers skipped contact together', async () => {
    const { engine, pair, videos, advance, closes } = setup(.2);
    await flush();
    engine.tick(0);
    advance(.1);
    videos[1].stamp = .05;
    engine.tick(100);
    expect(pair()).toEqual([0, 0]);
    videos[1].stamp = .1;
    engine.tick(105);
    expect(pair()).toEqual([6, 3]);
    advance(.25);
    expect(engine.tick(250).buffering).toBe(true);
    expect(pair()).toEqual([6, 3]);
    expect(seekReviewPicture).toHaveBeenCalledTimes(2);
    await flush();
    expect(engine.tick(275).time).toBe(0);
    expect(pair()).toEqual([12, 6]);
    engine.dispose();
    closes.forEach(close => expect(close).toHaveBeenCalledOnce());
  });
});
