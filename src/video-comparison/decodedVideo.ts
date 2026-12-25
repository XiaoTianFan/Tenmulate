import { FrameBuffer, type BufferedFrame } from './frameBuffer';
import { frameForTime, clipFrameRange, type FrameIndex } from './timeline';
import { ComparisonPlayback, type PlaybackFollower } from './playback';
import { NativePlayback, type PlaybackView } from './nativePlayback';
import { readVideoFrames } from './videoFrames';
import { REVIEW_PIXELS, reviewSize } from './mediaResources';

/** Both decoders feed the same contact-synchronized presentation barrier. */
export function decodeVideo(file: File, index: FrameIndex, first: number, canvas: HTMLCanvasElement,
  onCompatibility?: () => void, last = index.timestamps.length - 1, onPresented?: (frame: number) => void, clipCount = 1): FrameBuffer {
  const controller = new AbortController();
  const budget = Math.min(16, 48 / Math.max(1, clipCount)) * 1024 * 1024;
  let buffer: FrameBuffer;
  async function* frames(): AsyncGenerator<BufferedFrame> {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Playback could not start. Try another video codec.');
    const requests = { length: last - first + 1, at: (position: number) => first + position };
    for await (const sample of readVideoFrames(file, index, requests, controller.signal, onCompatibility, REVIEW_PIXELS, true)) {
      // A long, late decode can finish after the comparison clock has
      // advanced. Never canvas-convert a picture already passed by all.
      if (sample.frame < buffer.requestedFrame) { sample.close(); continue; }
      const size = reviewSize(sample.width, sample.height);
      let snapshot: HTMLCanvasElement | undefined;
      // Keep the decoder's YUV surface when it fits. A 1080p I420 frame
      // costs less than a 720p RGBA copy. Scale only the selected frame,
      // never all the intermediate pictures consumed at high rates.
      // Charge the real surface size. A single UHD frame can fit a
      // two-card budget, but should never force a nine-card grid to grow.
      const cost = Math.max(sample.bytes, sample.width * sample.height * 1.5);
      if (cost > budget) {
        try {
          snapshot = document.createElement('canvas'); snapshot.width = size.width; snapshot.height = size.height;
          const target = snapshot.getContext('2d', { alpha: false });
          if (!target) throw new Error('Could not create the preview canvas.');
          sample.draw(target, 0, 0, size.width, size.height);
        } catch (error) { if (snapshot) snapshot.width = snapshot.height = 0; throw error; }
        finally { sample.close(); }
      }
      yield { frame: sample.frame, bytes: snapshot ? size.width * size.height * 4 : cost,
        close: () => { if (snapshot) snapshot.width = snapshot.height = 0; else sample.close(); }, draw: () => {
        if (controller.signal.aborted) return;
        if (canvas.width !== size.width || canvas.height !== size.height) { canvas.width = size.width; canvas.height = size.height; }
        if (snapshot) context.drawImage(snapshot, 0, 0); else sample.draw(context, 0, 0, size.width, size.height);
        if (canvas.dataset) {
          canvas.dataset.frame = String(sample.frame);
          canvas.dataset.quality = 'detail';
          canvas.dataset.sourceWidth = String(sample.width);
          canvas.dataset.sourceHeight = String(sample.height);
        }
        canvas.hidden = false; onPresented?.(sample.frame);
      } };
    }
  }
  buffer = new FrameBuffer(frames(), first, () => controller.abort(), budget, REVIEW_PIXELS * 4);
  return buffer;
}

/** Use one presentation mode for the whole group. Never run a per-frame
 * compatibility seek loop alongside a hardware-decoded follower. */
export function createPlayback(views: PlaybackView[], start: number, rate: number,
  onError: (message: string) => void, onCompatibility: () => void) {
  let time = start;
  let stopped = false;
  let native = typeof VideoDecoder === 'undefined';
  let engine: ComparisonPlayback | NativePlayback;
  const open = (compatibility: boolean) => {
    if (native) {
      onCompatibility();
      // Without VideoFrame, the time reported by a video element cannot
      // prove the identity of the pixels read by drawImage. Keep the
      // exact indexed path on such engines.
      if (typeof VideoFrame !== 'undefined') {
        try { return new NativePlayback(views, time, rate); }
        catch { /* Retain the indexed reader for unsupported backends. */ }
      }
      native = false;
    }
    const followers: PlaybackFollower[] = [];
    const switchGroup = () => {
      if (stopped || compatibility) return;
      native = true;
      engine.dispose();
      engine = open(true);
    };
    try {
      for (const { clip, canvas, present } of views) {
        const source = decodeVideo(clip.file, clip.index, frameForTime(clip, time), canvas,
          switchGroup, clipFrameRange(clip).end, present, views.length);
        followers.push({ clip, source });
      }
      return new ComparisonPlayback(followers, time, rate, performance.now(), onError);
    } catch (error) {
      for (const { source } of followers) source.dispose();
      throw error;
    }
  };
  engine = open(native);
  return {
    setRate(value: number, now: number) {
      rate = value;
      engine.setRate(rate, now);
    },
    tick(now: number) {
      try {
        const result = engine.tick(now);
        time = result.time;
        return result;
      } catch (error) {
        if (!native) throw error;
        // Autoplay policy, unsupported mixed codecs, or an unsupported
        // combined rate. The exact indexed reader still works here.
        engine.dispose();
        native = false;
        engine = open(true);
        return { time, buffering: true, ended: false };
      }
    },
    dispose() {
      stopped = true;
      engine.dispose();
    }
  };
}
