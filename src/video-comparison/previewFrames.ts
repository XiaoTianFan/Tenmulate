import { ALL_FORMATS, BlobSource, Input, VideoSampleSink, type VideoSample } from 'mediabunny';
import { avcReader, type AvcRun } from './avcSeek';
import { frameAt, frameSeekTime, previousSync, type FrameIndex } from './timeline';
import { mountNativeVideo, openReviewVideo, seekReviewPicture } from './nativeVideo';
import { mediaDeadline, MediaQueue, reviewSize } from './mediaResources';
import type { ReviewFrame } from './videoFrames';

const queue = new MediaQueue();
const interactive = new MediaQueue(2);
// Only idle containers are eligible for eviction. A peer can never evict
// the other clip's live decoder during a synchronized presentation.
const warm = new Set<PreviewFrames>();
const thumbnails = new Set<() => void>();
let activityUntil = 0;
export function prioritizeReview() {
  activityUntil = performance.now() + 320;
  for (const abort of thumbnails) abort();
}
export function reviewDelay() {
  return Math.max(0, activityUntil - performance.now());
}

export class PreviewFrames {
  private input?: Input;
  private sink?: VideoSampleSink;
  private video?: HTMLVideoElement;
  private firstPictureTime?: number;
  private url?: string;
  private initialized = false;
  private native = false;
  private last = -1;
  private stream?: AsyncGenerator<VideoSample, void, unknown>;
  private next = -1;
  private fast?: Awaited<ReturnType<typeof avcReader>>;
  private runAvc?: AvcRun;
  private retire?: ReturnType<typeof setTimeout>;
  private idle?: ReturnType<typeof setTimeout>;
  private controller = new AbortController();
  private loadingThumbnail = false;
  constructor(
    private file: File,
    private index: FrameIndex,
    private nativeHost?: HTMLElement,
    private maxPixels?: number,
    private idleMilliseconds = 1500,
    private continuous = false,
    private card = false
  ) {}

  get supportsRuns() {
    return this.card && !this.native && typeof VideoDecoder !== 'undefined';
  }
  get nativeMode() {
    return this.native;
  }

  get(frame: number, priority = 0, signal?: AbortSignal, preemptible = false): Promise<ReviewFrame> {
    return this.run((s) => this.read(frame, s), priority, signal, preemptible);
  }

  /** A finite ascending batch shares one keyframe decode. Only owned, resized
   * snapshots may escape consume; each hardware sample is closed immediately. */
  fill(frames: number[], consume: (sample: ReviewFrame) => void, signal: AbortSignal, foreground = false) {
    return this.run(
      async (s) => {
        let delivered = 0;
        for await (const sample of this.range(frames, s, foreground)) {
          try {
            s.throwIfAborted();
            consume(sample);
          } finally {
            sample.close();
          }
          // Give pointer events/cache-hit painting a turn even on a very fast decoder.
          if (++delivered % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
        }
      },
      foreground ? -10 : 1,
      signal,
      !foreground
    );
  }

  private async run<T>(
    work: (signal: AbortSignal) => Promise<T>,
    priority: number,
    signal?: AbortSignal,
    preemptible = false
  ): Promise<T> {
    if (this.continuous) prioritizeReview();
    const operation = new AbortController(),
      abort = () => operation.abort();
    this.loadingThumbnail = priority === 3 && preemptible;
    if (this.loadingThumbnail) thumbnails.add(abort);
    const signals = [this.controller.signal, ...(signal ? [signal] : [])];
    for (const source of signals) {
      source.addEventListener('abort', abort, { once: true });
      if (source.aborted) abort();
    }
    try {
      return await (this.continuous ? interactive : queue).run(
        operation.signal,
        async () => {
          clearTimeout(this.idle);
          warm.delete(this);
          const interrupt = () => this.release();
          operation.signal.addEventListener('abort', interrupt, { once: true });
          try {
            return await work(operation.signal);
          } catch (error) {
            this.release();
            throw error;
          } finally {
            operation.signal.removeEventListener('abort', interrupt);
            if (!operation.signal.aborted && (this.initialized || this.video)) {
              warm.add(this);
              while (warm.size > 2) {
                const oldest = [...warm].find(reader => !reader.continuous) ?? warm.values().next().value!;
                oldest.release();
              }
              this.idle = setTimeout(() => this.release(), this.idleMilliseconds);
            }
          }
        },
        priority,
        preemptible ? abort : undefined
      );
    } finally {
      thumbnails.delete(abort);
      for (const source of signals) source.removeEventListener('abort', abort);
    }
  }

  private async prepare(signal: AbortSignal) {
    if (this.initialized) return;
    this.initialized = true;
    this.input = new Input({ source: new BlobSource(this.file, { maxCacheSize: this.continuous ? 2 * 1024 * 1024 : undefined }), formats: ALL_FORMATS });
    const track = await mediaDeadline(this.input.getPrimaryVideoTrack(), signal);
    if (!track || !(await mediaDeadline(track.canDecode(), signal)))
      throw new Error('Native decoder required');
    signal.throwIfAborted();
    this.sink = new VideoSampleSink(track);
    if (this.card && this.index.sync) {
      this.fast = await mediaDeadline(avcReader(track), signal).catch(() => undefined);
      signal.throwIfAborted();
    }
  }
  private wrap(frame: number, sample: VideoSample): ReviewFrame {
    try {
      if (!(sample.displayWidth > 0 && sample.displayHeight > 0))
        throw new Error('No readable video frames.');
      return {
        frame,
        width: sample.displayWidth,
        height: sample.displayHeight,
        bytes: sample.allocationSize(),
        draw: (context, x, y, width, height) => sample.draw(context, x, y, width, height),
        close: () => sample.close()
      };
    } catch (error) {
      sample.close();
      throw error;
    }
  }
  /** A short forward drag shares the decoder's reference pictures. Closing
   * the iterator drops its internal output queue, keeping only our LRU. */
  finishRun() {
    clearTimeout(this.retire);
    void this.stream?.return().catch(() => {});
    this.runAvc?.close();
    this.runAvc = undefined;
    this.stream = undefined;
    this.next = -1;
  }

  get nextFrame() {
    return this.stream || this.runAvc ? this.next : undefined;
  }

  private async advance(frame: number, signal: AbortSignal) {
    const gap = frame - this.next;
    const restart = gap > 12 && this.next >= 0 && previousSync(this.index, frame, gap) > this.next + 8;
    const reset = gap < 0 || restart || gap > Math.max(240, this.index.fps * 6);
    if (reset) this.finishRun();
    clearTimeout(this.retire);
    const stamp = this.index.timestamps[frame];
    if (this.fast && (this.runAvc || (!this.stream && previousSync(this.index, frame, 25) <= frame - 25))) {
      try {
        this.runAvc ??= this.fast(stamp);
        const sample = await mediaDeadline(this.runAvc.read(stamp), signal, 5000, late => late.close());
        if (signal.aborted) { sample.close(); signal.throwIfAborted(); }
        this.next = frame + 1;
        this.retire = setTimeout(() => this.finishRun(), 1150);
        return this.wrap(frame, sample);
      } catch {
        signal.throwIfAborted();
        this.finishRun();
        this.fast = undefined;
      }
    }
    if (!this.stream) {
      this.stream = this.sink!.samples(frameSeekTime(this.index, frame));
      this.next = frame;
    }
    clearTimeout(this.retire);
    // 'samples' emits in presentation order even when packets use B-frames.
    // Check the real timestamp instead of inferring frame numbers from FPS.
    for (;;) {
      const item = await mediaDeadline(this.stream.next(), signal, 10_000, result => {
        if (!result.done) result.value.close();
      });
      if (item.done) throw new Error('No readable video frames.');
      const sample = item.value;
      const actual = frameAt(this.index, sample.timestamp + 0.000001);
      if (signal.aborted || actual > frame || Math.abs(sample.timestamp - this.index.timestamps[actual]) > 0.00001) {
        sample.close();
        signal.throwIfAborted();
        throw new Error('The decoded picture does not match the selected frame. Retry the preview.');
      }
      this.next = actual + 1;
      if (actual === frame) {
        this.retire = setTimeout(() => this.finishRun(), 1150);
        return this.wrap(frame, sample);
      }
      sample.close();
    }
  }

  private fallback() {
    this.finishRun();
    this.native = true;
    this.input?.dispose();
    this.input = undefined;
    this.sink = undefined;
    this.fast = undefined;
  }

  private async *range(frames: number[], signal: AbortSignal, foreground: boolean): AsyncGenerator<ReviewFrame> {
    let delivered = 0,
      samples: AsyncGenerator<VideoSample | null, void, unknown> | undefined;
    signal.throwIfAborted();
    if (this.continuous) {
      for (const frame of frames) {
        // A decoder can switch to native seeking during this batch. Each
        // older picture would then cost another seek before the actual target.
        if (foreground && this.native && frame !== frames[frames.length - 1]) continue;
        yield await this.read(frame, signal);
      }
      return;
    }
    if (!this.native) {
      try {
        await this.prepare(signal);
        samples = this.sink!.samplesAtTimestamps(frames.map((frame) => frameSeekTime(this.index, frame)));
        while (delivered < frames.length) {
          const item = await mediaDeadline(samples.next(), signal, 10_000, (value) => {
            if (!value.done) value.value?.close();
          });
          if (item.done || !item.value) throw new Error('No readable video frames.');
          const sample = this.wrap(frames[delivered], item.value);
          delivered++;
          yield sample;
          signal.throwIfAborted();
        }
      } catch {
        signal.throwIfAborted();
        this.fallback();
      } finally {
        await samples?.return().catch(() => {});
      }
    }
    while (delivered < frames.length) yield await this.read(frames[delivered++], signal);
  }

  private async read(frame: number, signal: AbortSignal): Promise<ReviewFrame> {
    signal.throwIfAborted();
    if (!this.native) {
      try {
        await this.prepare(signal);
        if (this.continuous) return await this.advance(frame, signal);
        const sample = await mediaDeadline(
          this.sink!.getSample(frameSeekTime(this.index, frame)),
          signal,
          10_000,
          (value) => value?.close()
        );
        if (!sample) throw new Error('No readable video frames.');
        if (signal.aborted) {
          sample.close();
          signal.throwIfAborted();
        }
        return this.wrap(frame, sample);
      } catch {
        signal.throwIfAborted();
        this.fallback();
      }
    }
    if (!this.video) {
      this.video = document.createElement('video');
      mountNativeVideo(this.video, this.nativeHost);
      this.url = URL.createObjectURL(this.file);
      this.firstPictureTime = await openReviewVideo(this.video, this.url, signal);
      // A fresh, paused player has just settled on the initial picture. Avoid
      // a second seek into frame zero, especially while priming a filmstrip.
      if (this.index.timestamps[0] === 0 && this.video.currentTime === 0 &&
          !this.video.seeking && this.video.readyState >= 2)
        this.last = 0;
    }
    if (this.last !== frame) {
      await seekReviewPicture(this.video, this.index, frame, signal, this.firstPictureTime);
      this.last = frame;
    }
    signal.throwIfAborted();
    // Owned snapshots survive eviction/another seek, including in grid exports.
    const video = this.video,
      snapshot = document.createElement('canvas');
    const size = this.maxPixels
      ? reviewSize(video.videoWidth, video.videoHeight, this.maxPixels)
      : { width: video.videoWidth, height: video.videoHeight };
    snapshot.width = size.width;
    snapshot.height = size.height;
    try {
      const context = snapshot.getContext('2d', { alpha: false });
      if (!context || !size.width || !size.height) throw new Error('No readable video frames.');
      context.drawImage(video, 0, 0, size.width, size.height);
      return {
        frame,
        width: video.videoWidth,
        height: video.videoHeight,
        bytes: size.width * size.height * 4,
        draw: (target, x, y, width, height) => target.drawImage(snapshot, x, y, width, height),
        close: () => {
          snapshot.width = snapshot.height = 0;
        }
      };
    } catch (error) {
      snapshot.width = snapshot.height = 0;
      throw error;
    }
  }

  private release() {
    this.finishRun();
    clearTimeout(this.idle);
    warm.delete(this);
    this.input?.dispose();
    this.input = undefined;
    this.sink = undefined;
    this.fast = undefined;
    this.initialized = false;
    this.video?.pause();
    this.video?.removeAttribute('src');
    this.video?.load();
    this.video?.remove();
    this.video = undefined;
    this.firstPictureTime = undefined;
    this.last = -1;
    const url = this.url;
    // Let a cancelled media load release its pending range request before
    // revoking the blob. Revoking during seek can produce a spurious 404.
    if (url && (this.continuous || this.loadingThumbnail)) setTimeout(() => URL.revokeObjectURL(url), 0);
    else if (url) URL.revokeObjectURL(url);
    this.url = undefined;
  }
  dispose() {
    this.controller.abort();
    this.release();
  }
  useNative() {
    this.release();
    this.native = true;
  }
}
