import { PreviewFrames, prioritizeReview } from './previewFrames';
import {
  reviewCache,
  snapshotReviewFrame,
  closeReviewImage,
  SCRUB_PIXELS,
  type ReviewCache,
  type ReviewCachePool,
  type ReviewImage
} from './reviewCache';
import { previousSync, type FrameIndex } from './timeline';
import type { ReviewFrame } from './videoFrames';

const REFINE_MS = 180;

export type ReviewReader = Pick<PreviewFrames, 'get' | 'fill' | 'dispose'> & {
  useNative?: () => void;
  readonly nativeMode?: boolean;
  readonly supportsRuns?: boolean;
  readonly nextFrame?: number;
};
type Options = {
  file: File;
  index: FrameIndex;
  host?: HTMLElement;
  pixels: number;
  retainDetail?: boolean;
  singleFrame?: boolean;
  present: (image: ReviewImage, detail: boolean) => void;
  pending: (busy: boolean) => void;
  error: (message: string) => void;
  pool?: ReviewCachePool;
  reader?: () => ReviewReader;
};

/** Bound work by time and memory, with more runway in the current scrub direction.
 * Frame indices (not nominal FPS timestamps) retain VFR/source-frame precision. */
export function reviewWindow(index: FrameIndex, frame: number, direction: number, capacity: number) {
  const count = Math.min(index.timestamps.length, capacity, Math.max(4, Math.ceil(index.fps * 0.8)));
  const behind = Math.floor((count - 1) * (direction > 0 ? 1 / 3 : direction < 0 ? 2 / 3 : 1 / 2));
  const start = Math.max(0, Math.min(index.timestamps.length - count, frame - behind));
  return Array.from({ length: count }, (_, i) => start + i);
}

/** Cache presentation never waits for an active decoder. Only the latest target
 * may paint; speculative samples can populate the LRU but cannot move the cursor. */
export class ReviewSession {
  private cache: ReviewCache;
  private source?: ReviewReader;
  private active = false;
  private disposed = false;
  private wanted = -1;
  private staged?: (ok: boolean) => void;
  private direction = 0;
  private distance = 0;
  private steered = -1;
  private movingUntil = 0;
  private lastMove = 0;
  private sweeping = false;
  private requestedAt = 0;
  private refined = -1;
  private shown = -1;
  private failed = -1;
  private prefetchFailed = -1;
  private detail?: ReviewImage;
  private width = 0;
  private height = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private timerAt = 0;
  private job?: { controller: AbortController; kind: 'target' | 'detail' | 'prefetch'; next?: number; batch?: number[] };
  constructor(private options: Options) {
    this.cache = (options.pool ?? reviewCache).acquire(options.file);
  }

  setActive(active: boolean) {
    if (this.disposed || active === this.active) return;
    this.active = active;
    this.cache.active += active ? 1 : -1;
    if (active) {
      this.source =
        this.options.reader?.() ??
        new PreviewFrames(
          this.options.file,
          this.options.index,
          this.options.host,
          this.options.pixels,
          8000,
          !this.options.singleFrame,
          !this.options.singleFrame && !this.options.retainDetail
        );
      if (this.wanted >= 0) this.request(this.wanted, true);
    } else {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.job?.controller.abort();
      this.source?.dispose();
      this.source = undefined;
      if (this.detail) this.cache.pool.rememberDetail(this.cache, this.detail);
      this.detail = undefined;
      this.refined = -1;
      this.staged = undefined;
      this.cache.reserved = -1;
      this.shown = -1;
      this.options.pending(false);
    }
  }
  /** A stopped playback view already owns this exact, full-quality frame.
   * Resume paused review without a seek, copy, or additional cache entry. */
  resume(frame: number, width: number, height: number) {
    if (!this.active || this.shown >= 0 || this.options.retainDetail || !(width > 0 && height > 0) ||
        !Number.isInteger(frame) || frame < 0 || frame >= this.options.index.timestamps.length) return;
    this.width = width;
    this.height = height;
    this.shown = this.refined = frame;
  }

  hasPicture(frame: number) {
    return this.active && (this.shown === frame || this.cache.has(frame));
  }

  seekCost(frame: number) {
    if (this.hasPicture(frame)) return 0;
    if (!this.options.index.sync || !this.source?.supportsRuns) return 1;
    const next = this.source.nextFrame;
    const first = previousSync(this.options.index, frame, 480);
    const start = next !== undefined && next <= frame ? Math.max(first, next) : first;
    return 1 + frame - start;
  }

  steer(frame: number) {
    if (frame === this.steered) return;
    const now = performance.now();
    if (now - this.lastMove >= REFINE_MS && this.steered === this.shown)
      this.cache.remember(this.shown);
    this.sweeping = now - this.lastMove < 125 && this.steered >= 0;
    this.lastMove = now;
    if (this.steered >= 0) this.movingUntil = now + (this.sweeping ? 150 : 0);
    this.steered = frame;
    prioritizeReview();
  }

  stage(frame: number, ready: (ok: boolean) => void) {
    this.cache.reserved = frame;
    this.staged = ready;
    this.request(frame, true);
  }

  unstage(replacement?: number) {
    this.cache.reserved = -1;
    this.staged = undefined;
    const forward = replacement !== undefined && replacement >= this.wanted &&
      replacement - this.wanted <= this.options.index.fps && !this.source?.nativeMode;
    // A reverse batch may already be on its way through the desired
    // frame. Aborting it at pointer-up would repeat an entire keyframe seek.
    const inBatch = replacement !== undefined && this.job?.batch?.includes(replacement);
    if (!forward && !inBatch) this.job?.controller.abort();
    this.wanted = this.shown;
    if (replacement === undefined) {
      this.steered = -1;
      this.lastMove = 0;
      this.movingUntil = 0;
      this.sweeping = false;
      this.wanted = -1;
    }
    this.options.pending(false);
  }

  show(frame: number) {
    this.cache.reserved = -1;
    this.staged = undefined;
    if (this.shown === frame) {
      this.wanted = frame;
      this.options.pending(false);
      if (this.refined !== frame) this.schedule(REFINE_MS);
      return;
    }
    this.request(frame, true);
  }

  request(frame: number, redraw = false) {
    frame = Math.max(0, Math.min(this.options.index.timestamps.length - 1, Math.round(frame)));
    if (this.disposed || (!redraw && frame === this.wanted)) return;
    if (frame !== this.wanted) {
      this.direction = this.wanted < 0 ? 0 : Math.sign(frame - this.wanted);
      this.distance = this.wanted < 0 ? 0 : Math.abs(frame - this.wanted);
      if (this.active) prioritizeReview();
    }
    this.wanted = frame;
    this.requestedAt = performance.now();
    this.failed = -1;
    this.prefetchFailed = -1;
    if (!this.active) return;
    if (this.options.retainDetail && this.detail?.frame !== frame) {
      const recovered = this.cache.pool.takeDetail(this.cache, frame);
      if (recovered) {
        if (this.detail) closeReviewImage(this.detail);
        this.detail = recovered;
      }
    }
    const image = this.detail?.frame === frame ? this.detail : this.cache.get(frame);
    try {
      if (image || (this.staged && this.shown === frame)) {
        if (this.staged) return;
        this.paint(image!, image === this.detail || (!this.options.retainDetail && !!image?.detail));
      }
      else {
        this.options.pending(true);
        // Only a cache miss needs to interrupt speculative decoding. Cached scrubs
        // stay independent of it, including while another clip is decoding.
        const job = this.job;
        if (job && job.kind !== 'target' && job.next !== frame && !job.batch?.includes(frame)) {
          const forward = this.source?.nextFrame;
          // Finish the in-flight read, then jump forward in the existing stream.
          // Aborting a decoder to advance by a few frames turns a drag into a
          // series of full seeks, each from the preceding keyframe.
          if (job.kind === 'prefetch' && job.batch && forward !== undefined &&
              frame >= forward && frame - forward <= Math.max(120, this.options.index.fps * 2.5)) {
            job.batch.length = 0;
          } else job.controller.abort();
        }
      }
    } catch (error) {
      this.report(error);
      return;
    }
    this.schedule(this.options.retainDetail ? 16 : image ? 8 : 0);
  }
  private paint(image: ReviewImage, detail: boolean) {
    if (!this.active || image.frame !== this.wanted) return;
    this.shown = image.frame;
    this.width = image.width;
    this.height = image.height;
    this.options.present(image, detail);
    this.options.pending(false);
    this.refined = detail ? image.frame : -1;
    if (this.detail && this.detail !== image) {
      closeReviewImage(this.detail);
      this.detail = undefined;
    }
  }
  private accept(sample: ReviewFrame, show: boolean) {
    // A miss already has the original picture. Keep the selected picture
    // at presentation quality in the same LRU; a second seek for detail
    // would discard the decoder's entire forward runway.
    const current = this.staged && sample.frame === this.wanted && show && performance.now() >= this.movingUntil;
    const detail = !!current && this.options.pixels * 4 <= this.cache.pool.navigationBudget / this.cache.pool.activeCount;
    const saved = snapshotReviewFrame(sample, detail ? this.options.pixels : SCRUB_PIXELS);
    saved.detail = detail;
    this.cache.put(saved);
    if (!show || !this.active || sample.frame !== this.wanted) return;
    if (this.staged) {
      this.staged(true);
      return;
    }
    const image = snapshotReviewFrame(sample, this.options.pixels);
    try {
      this.paint(image, true);
      if (this.options.retainDetail) this.detail = image;
    } finally {
      if (this.detail !== image) closeReviewImage(image);
    }
  }
  private report(error: unknown) {
    this.failed = this.wanted;
    this.options.pending(false);
    this.options.error(error instanceof Error ? error.message : 'No readable video frames.');
    this.staged?.(false);
  }
  private schedule(delay: number) {
    const due = performance.now() + delay;
    if (this.timer !== undefined && this.timerAt <= due) return;
    clearTimeout(this.timer);
    this.timerAt = due;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.work();
    }, delay);
  }
  private async work() {
    if (!this.active || this.disposed || !this.source || this.wanted < 0 || this.failed === this.wanted)
      return;
    const target = this.wanted,
      cached = this.cache.has(target),
      elapsed = performance.now() - this.requestedAt;
    if (this.staged && (cached || this.shown === target)) return;
    const needsDetail = this.shown === target && this.refined !== target;
    if (this.steered >= 0 && this.steered !== target && !this.staged) return;
    // Locked streak and court views only need this exact source picture.
    const delay = this.options.singleFrame ? 0 : REFINE_MS;
    if (this.job) {
      if (needsDetail && this.job.kind === 'prefetch' && (this.steered < 0 || this.direction >= 0)) {
        if (elapsed >= delay) this.job.controller.abort();
        else this.schedule(delay - elapsed);
      }
      return;
    }
    // On reopening an annotation, a whole batch of speculative native seeks
    // can otherwise keep a magnified contact at scrub resolution for seconds.
    if (this.options.retainDetail && needsDetail && elapsed < delay) {
      this.schedule(delay - elapsed);
      return;
    }
    const kind =
      !cached && this.shown !== target ? 'target' : needsDetail && elapsed >= delay ? 'detail' : 'prefetch';
    if (kind === 'prefetch' && this.movingUntil > performance.now() &&
        (this.direction >= 0 || this.distance > 2)) {
      this.schedule(this.movingUntil - performance.now());
      return;
    }
    // With long keyframe intervals, a single native seek can already exceed
    // the refinement delay. Avoid queuing dozens of seeks for an idle picture.
    if (kind === 'prefetch' && (this.options.singleFrame || this.cache.slowNativeSeek)) {
      if (needsDetail) this.schedule(delay - elapsed);
      return;
    }
    const capacity = this.width ? this.cache.capacity(this.width, this.height) : 0;
    const linked = this.steered >= 0;
    const window = this.width
      ? reviewWindow(this.options.index, target, this.direction, linked ? Math.max(2, capacity - 4) : capacity)
      : [];
    // In a linked drag, don't start a new backwards seek just to complete
    // the far end of the window while the user is moving forwards.
    const forward = this.source.nextFrame;
    const missing = window.filter((frame) => !this.cache.has(frame));
    const covered = (frame: number) =>
      frame < 0 || frame >= this.options.index.timestamps.length || this.cache.has(frame);
    // Refill in useful batches, not another keyframe seek for every extra lookahead
    // frame. Continue preparing during a sustained scrub; only detail waits for idle.
    const enough = missing.length >= Math.min(8, Math.max(1, Math.floor(window.length / 4)));
    if (
      kind === 'prefetch' &&
      (!missing.length ||
        this.prefetchFailed === target ||
        (!enough && covered(target - 1) && covered(target + 1)))
    ) {
      if (needsDetail && elapsed < delay) this.schedule(delay - elapsed);
      return;
    }
    // Prepare the immediate direction first. In native mode a reverse seek has no
    // sequential WebCodecs advantage, so fetch the closest preceding frame first.
    let before = missing.filter((frame) => frame < target),
      after = missing.filter((frame) => frame > target);
    // Don't let a refill displace an entire swipe's worth of displayed
    // pictures. A few successors let the next drag continue in the stream.
    if (linked) {
      after.splice(Math.min(4, Math.floor(capacity / 4)));
      if (this.direction < 0 && this.distance <= 3 && before.length && !this.source.nativeMode) {
        // Rewind by a batch only when reaching the lower part of the
        // window, not by a whole GOP for each extra frame.
        const nearest = before[before.length - 1];
        if (target - nearest > Math.min(9, Math.ceil(capacity / 3))) before = [];
        else {
          before = [];
          const start = Math.max(0, nearest - Math.min(14, Math.max(0, capacity - 13)));
          for (let i = start; i <= nearest; i++) if (!this.cache.has(i)) before.push(i);
        }
      }
    }
    let batch = this.direction < 0 ? (before.length ? before : after) : after.length ? after : before;
    if (linked && kind === 'prefetch' && (capacity < 5 ||
        (this.direction < 0 && !before.length) ||
        (batch === after && batch[0] > target + 3))) {
      if (needsDetail) this.schedule(delay - elapsed);
      return;
    }
    if (!batch.length) batch.push(...missing);
    if (this.source.nativeMode && batch === before) batch.reverse();
    if (kind === 'prefetch' && forward !== undefined && this.direction >= 0 &&
        (batch === before || batch[0] < forward)) {
      if (needsDetail) this.schedule(Math.max(1, delay - elapsed));
      return;
    }
    // A cold seek already traverses the preceding frames in its GOP. Save
    // some of these on the way to a resting cursor, so the first step back
    // is a memory hit. Never cross a sync sample just to populate the LRU.
    const cold = forward === undefined || target < forward || target - forward > 40;
    const reverse = linked && kind === 'target' && cold && !!this.source.supportsRuns &&
      this.width > 0 && (performance.now() >= this.movingUntil || (this.direction < 0 && this.distance <= 3));
    if (reverse) {
      const steppingBack = this.direction < 0 && this.distance <= 3;
      const count = Math.min(steppingBack ? 15 : 4, Math.max(0, capacity - 10));
      const first = previousSync(this.options.index, target, count);
      batch = [];
      for (let i = first; i <= target; i++) if (!this.cache.has(i)) batch.push(i);
    }
    const job: NonNullable<ReviewSession['job']> = {
      controller: new AbortController(),
      kind,
      next: kind === 'prefetch' ? batch[0] : undefined,
      batch: kind === 'prefetch' || reverse ? batch : undefined
    };
    this.job = job;
    let retryBackground = false;
    try {
      if (kind === 'prefetch' || reverse) {
        // Evict outside the new runway first. Plain LRU would evict unvisited
        // upcoming frames before the just-viewed frames behind the cursor.
        if (!linked) this.cache.retain(window);
        await this.source.fill(
          batch,
          (sample) => {
            this.accept(sample, sample.frame === this.wanted);
            job.next = batch[batch.indexOf(sample.frame) + 1];
          },
          job.controller.signal,
          reverse
        );
      } else {
        let sample: ReviewFrame;
        const foreground = kind === 'target' || this.options.retainDetail;
        // Long-GOP native players can carry a stale keyframe across paused
        // seeks. Isolate each requested measurement once this file proves slow.
        if (this.options.retainDetail && this.cache.slowNativeSeek && this.source.nativeMode)
          this.source.useNative?.();
        const started = performance.now();
        try {
          sample = await this.source.get(
            target,
            foreground ? -10 : 0,
            job.controller.signal,
            !foreground
          );
        } catch (error) {
          if (
            !foreground ||
            target !== this.wanted ||
            job.controller.signal.aborted ||
            !this.source?.useNative
          )
            throw error;
          // Keep the clean native retry used by paused review for intermittent
          // codec/initialization failures. Retry once, without losing annotations.
          this.source.useNative();
          sample = await this.source.get(target, -10, job.controller.signal);
        }
        try {
          if (!job.controller.signal.aborted && this.active) {
            if (this.source?.nativeMode && performance.now() - started >= REFINE_MS)
              this.cache.slowNativeSeek = true;
            this.accept(sample, target === this.wanted);
          }
        } finally {
          sample.close();
        }
      }
    } catch (error) {
      if (this.active && !job.controller.signal.aborted) {
        if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError')
          retryBackground = true; // Priority preemption.
        else if (kind === 'target' && target === this.wanted) this.report(error);
        else if (kind === 'detail' && target === this.wanted)
          this.refined = target; // Keep the usable cached image.
        else if (kind === 'prefetch') this.prefetchFailed = target; // Optional work must not replace a good frame with an error.
      }
    } finally {
      this.job = undefined;
      // A newer cached target may have painted during this await; never repaint it
      // with the older result, and never wait for speculative work to show a cache hit.
      if (this.active && this.failed !== this.wanted)
        this.schedule(retryBackground ? 100 : this.cache.has(this.wanted) ? (this.options.retainDetail ? 30 : 8) : 0);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.setActive(false);
    this.disposed = true;
    clearTimeout(this.timer);
    this.cache.release();
  }
}
