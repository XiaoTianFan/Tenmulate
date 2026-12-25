import { nativeFrames } from './nativeVideo';
import { avcReader, type AvcRun } from './avcSeek';
import { ALL_FORMATS, BlobSource, Input, VideoSampleSink, type VideoSample } from 'mediabunny';
import { frameSeekTime, previousSync, type FrameIndex } from './timeline';
import { mediaDeadline } from './mediaResources';

export type ReviewFrame = {
  frame: number; width: number; height: number; bytes: number;
  draw: (context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) => void;
  close: () => void;
};
export type FrameRequests = { length: number; at: (position: number) => number };


/** Prefer sequential WebCodecs decoding; fall back to the native media decoder
 * when the API, profile, hardware configuration, or runtime decoder fails.
 * Requests can be replayed from the last delivered frame without losing alignment.
 */
export async function* readVideoFrames(file: File, index: FrameIndex, requests: FrameRequests,
  signal: AbortSignal, onCompatibility: () => void = () => {}, maxPixels?: number, playback = false): AsyncGenerator<ReviewFrame> {
  signal.throwIfAborted();
  let delivered = 0;
  let input: Input | undefined, samples: AsyncGenerator<VideoSample | null, void, unknown> | undefined;
  let closed = false, run: AvcRun | undefined;
  const dispose = () => {
    if (closed) return;
    closed = true;
    run?.close();
    void samples?.return().catch(() => {});
    input?.dispose();
  };
  signal.addEventListener('abort', dispose, { once: true });
  try {
    input = new Input({ source: new BlobSource(file, playback ? { maxCacheSize: 2 * 1024 * 1024 } : {}), formats: ALL_FORMATS });
    const track = await mediaDeadline(input.getPrimaryVideoTrack(), signal);
    signal.throwIfAborted();
    if (!track || !await mediaDeadline(track.canDecode(), signal)) throw new Error('Native decoder required');
    signal.throwIfAborted();
    function* times(first: number) {
      for (let i = first; i < requests.length; i++) yield frameSeekTime(index, requests.at(i));
    }
    if (playback && requests.length && index.sync) {
      const first = requests.at(0);
      if (previousSync(index, first, 25) <= first - 25) {
        try {
          const fast = await mediaDeadline(avcReader(track), signal);
          signal.throwIfAborted();
          run = fast?.(index.timestamps[first]);
        } catch { signal.throwIfAborted(); }
      }
    }
    while (delivered < requests.length) {
      let sample: VideoSample | null = null;
      if (run) {
        try {
          sample = await mediaDeadline(run.read(index.timestamps[requests.at(delivered)]), signal,
            5000, late => late.close());
        } catch {
          signal.throwIfAborted();
          run.close();
          run = undefined;
        }
      }
      if (!sample) {
        samples ??= new VideoSampleSink(track).samplesAtTimestamps(times(delivered));
        const next = await mediaDeadline(samples.next(), signal, 10_000, item => { if (!item.done) item.value?.close(); });
        if (next.done) break;
        sample = next.value;
      }
      if (!sample) throw new Error('No readable video frames.');
      if (signal.aborted) { sample.close(); signal.throwIfAborted(); }
      const picture = sample;
      let result: ReviewFrame;
      try {
        result = { frame: requests.at(delivered), width: picture.displayWidth, height: picture.displayHeight,
          bytes: picture.allocationSize(),
          draw: (context, x, y, width, height) => picture.draw(context, x, y, width, height),
          close: () => picture.close() };
      } catch (error) { picture.close(); throw error; }
      delivered++;
      yield result;
    }
    if (delivered < requests.length) throw new Error('Incomplete decode');
  } catch {
    signal.throwIfAborted();
    // Native playback can support codecs/profiles that WebCodecs does not expose.
  } finally { signal.removeEventListener('abort', dispose); dispose(); }
  if (delivered < requests.length) {
    signal.throwIfAborted(); onCompatibility();
    signal.throwIfAborted();
    yield* nativeFrames(file, index, requests, delivered, signal, maxPixels);
  }
}
