import { normalizeCrop } from '../crop';
import { loadVideoTools } from '../loadVideoTools';
import { mediaDeadline, REVIEW_PIXELS } from '../mediaResources';
import { clamp, clipFrameRange, frameAt, type FrameIndex } from '../timeline';
import type { ComparisonClip } from '../types';
import type { Reply, Request, ScanResult } from './serve.worker';
import type { BallMark, ServeSetup } from './types';

/** Work near the playhead, inside the trim. Use PTS, including the extra
 * recorded seconds in slow motion. Limit long/high-rate clips to a bounded
 * set of pictures while retaining the index of every sampled frame. */
export function serveWindow(
  index: FrameIndex,
  trim: ComparisonClip['trim'],
  frame: number,
  slowdown: number
) {
  const { start, end } = clipFrameRange({ index, trim }),
    times = index.timestamps;
  const focus = times[clamp(frame, start, end)];
  const first = Math.max(times[start], Math.min(focus - 1.1 * slowdown, times[end] - 3 * slowdown));
  const lo = Math.max(start, frameAt(index, first));
  const hi = Math.min(end, frameAt(index, first + 3 * slowdown));
  const length = Math.min(361, hi - lo + 1);
  return {
    focus: focus / slowdown,
    length,
    at: (i: number) => lo + Math.round(((hi - lo) * i) / Math.max(1, length - 1))
  };
}

/** A high-rate scan can skip pictures. Re-anchor an inferred event on the
 * nearest *source* frame. Never move a flight observation to another image. */
export function alignEvent(index: FrameIndex, mark: BallMark): BallMark {
  const t = index.timestamps[mark.frame] + (mark.offsetSeconds ?? 0);
  const before = frameAt(index, t);
  const frame = index.timestamps[before + 1] - t < t - index.timestamps[before] ? before + 1 : before;
  return { ...mark, frame, offsetSeconds: t - index.timestamps[frame] };
}

export class CourtRequired extends Error {}

export async function scanServe(
  clip: ComparisonClip,
  setup: ServeSetup,
  frame: number,
  signal: AbortSignal,
  progress: (percent: number) => void
): Promise<ScanResult | undefined> {
  const { file, index } = clip;
  if (!index || !(setup.slowdown >= 1 && setup.slowdown <= 16)) throw new Error('Invalid serve window');
  const requests = serveWindow(index, clip.trim, frame, setup.slowdown);
  if (requests.length < 17) return;
  const { readVideoFrames } = await loadVideoTools(() => import('../videoFrames'), signal);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) throw new Error('No canvas');
  signal.throwIfAborted();
  const worker = new Worker(new URL('./serve.worker.ts', import.meta.url), { type: 'module' });
  // Acknowledge before advancing the decoder. This caps outstanding image
  // memory at one transfer in addition to the worker's five-frame buffer.
  function send(request: Request) {
    return mediaDeadline(
      new Promise<Reply>((resolve, reject) => {
        worker.onmessage = ({ data }: MessageEvent<Reply>) =>
          data.error ? reject(new Error('Detection failed')) : resolve(data);
        worker.onerror = worker.onmessageerror = () => reject(new Error('Detector unavailable'));
        worker.postMessage(request, request.kind === 'frame' ? [request.sample.image.data.buffer] : []);
      }),
      signal,
      20000
    );
  }
  let n = 0;
  try {
    for await (const sample of readVideoFrames(file, index, requests, signal, undefined, REVIEW_PIXELS)) {
      let image: ImageData;
      const { frame, width, height } = sample;
      try {
        signal.throwIfAborted();
        if (!n) {
          const scale = Math.min(1, 1280 / Math.max(width, height));
          canvas.width = Math.round(width * scale);
          canvas.height = Math.round(height * scale);
          ctx.imageSmoothingQuality = 'high';
        }
        sample.draw(ctx, 0, 0, canvas.width, canvas.height);
        image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      } finally {
        sample.close();
      }
      await send({
        kind: 'frame',
        sample: { frame, time: index.timestamps[frame] / setup.slowdown, image },
        options: n
          ? undefined
          : { width, height, setup, crop: normalizeCrop(clip.crop), focus: requests.focus }
      });
      progress(Math.floor((++n / requests.length) * 95));
    }
    if (n !== requests.length) throw new Error('Incomplete decode');
    const { result, needsCourt } = await send({ kind: 'finish' });
    if (needsCourt) throw new CourtRequired();
    if (!result) return;
    const { serve } = result;
    const contact = alignEvent(index, serve.contact);
    const bounce = alignEvent(index, serve.bounce);
    if (contact.frame >= bounce.frame) return;
    const flight = serve.flight
      .filter((p) => p.frame > contact.frame && p.frame < bounce.frame)
      .map((p) => {
        // A cadence adjustment belongs to the sampled exposure. If sparse
        // sampling makes it larger than half a source interval keep raw PTS.
        if (alignEvent(index, p).frame === p.frame) return p;
        const { offsetSeconds, ...raw } = p;
        return raw;
      });
    return { ...result, serve: { ...serve, contact, bounce, flight } };
  } finally {
    worker.terminate();
    canvas.width = canvas.height = 0;
  }
}
