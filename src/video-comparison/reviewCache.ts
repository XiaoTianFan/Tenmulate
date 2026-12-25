import { reviewSize } from './mediaResources';
import type { ReviewFrame } from './videoFrames';

// Owned navigation pictures, not retained hardware VideoFrames. Shared by a clip's
// card and marking dialog, and bounded across every loaded clip.
export const SCRUB_PIXELS = 640 * 360;
export const SCRUB_CACHE_BYTES = 48 * 1024 * 1024;
export const SCRUB_CACHE_FRAMES = 48;
export type ReviewImage = { detail?: boolean; frame: number; canvas: HTMLCanvasElement; width: number; height: number };
export function closeReviewImage(image: ReviewImage) {
  image.canvas.width = image.canvas.height = 0;
}
export function snapshotReviewFrame(sample: ReviewFrame, pixels: number): ReviewImage {
  const size = reviewSize(sample.width, sample.height, pixels),
    canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  try {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Could not create the preview canvas.');
    sample.draw(context, 0, 0, size.width, size.height);
    return { frame: sample.frame, canvas, width: sample.width, height: sample.height };
  } catch (error) {
    canvas.width = canvas.height = 0;
    throw error;
  }
}

type Entry = { owner: ReviewCache; image: ReviewImage; bytes: number };
/** A global LRU prevents nine cards from each allocating an independent budget. */
export class ReviewCachePool {
  private entries = new Map<ReviewImage, Entry>();
  private owners = new Map<object, ReviewCache>();
  // Keep the last two marking pictures (typically contact and bounce) across
  // dialog closes. These are owned canvases, charged to the same global LRU.
  private details: Entry[] = [];
  bytes = 0;
  constructor(readonly limit = SCRUB_CACHE_BYTES) {}
  acquire(key: object) {
    let cache = this.owners.get(key);
    if (!cache) {
      cache = new ReviewCache(this, key);
      this.owners.set(key, cache);
    }
    cache.references++;
    return cache;
  }
  get activeCount() {
    return Math.max(1, [...this.owners.values()].filter((c) => c.active > 0).length);
  }
  get navigationBudget() {
    return this.limit - this.details.reduce((sum, entry) => sum + entry.bytes, 0);
  }
  private releaseDetail(entry: Entry) {
    this.details.splice(this.details.indexOf(entry), 1);
    this.bytes -= entry.bytes;
    closeReviewImage(entry.image);
  }
  rememberDetail(owner: ReviewCache, image: ReviewImage) {
    const bytes = image.canvas.width * image.canvas.height * 4;
    // Leave at least a third of the pool available to all navigation surfaces.
    if (!bytes || bytes > this.limit / 3) return closeReviewImage(image);
    const old = this.details.find((e) => e.owner === owner && e.image.frame === image.frame);
    if (old) this.releaseDetail(old);
    if (this.details.length === 2) this.releaseDetail(this.details[0]!);
    while (this.bytes + bytes > this.limit) if (!this.evict()) return closeReviewImage(image);
    this.details.push({ owner, image, bytes });
    this.bytes += bytes;
  }
  /** Transfer ownership back to the live modal. Never hold a hardware sample. */
  takeDetail(owner: ReviewCache, frame: number) {
    const match = this.details.find((e) => e.owner === owner && e.image.frame === frame);
    if (!match) return;
    const { canvas } = match.image;
    if (!canvas.width || !canvas.height || canvas.getContext('2d')?.isContextLost?.()) {
      this.releaseDetail(match);
      return;
    }
    this.details.splice(this.details.indexOf(match), 1);
    this.bytes -= match.bytes;
    return match.image;
  }
  touch(image: ReviewImage) {
    const entry = this.entries.get(image);
    if (entry) {
      this.entries.delete(image);
      this.entries.set(image, entry);
    }
  }
  private evict() {
    // A ready picture can briefly be waiting for the other cards. Evict
    // speculative pictures first so a busy card cannot starve its peer.
    let resting: ReviewImage | undefined;
    for (const [image, { owner }] of this.entries) {
      if (owner.reserved === image.frame) continue;
      if (owner.resting.includes(image.frame)) {
        resting ??= image;
        continue;
      }
      this.remove(image);
      return true;
    }
    if (resting) this.remove(resting);
    return !!resting;
  }
  add(owner: ReviewCache, image: ReviewImage) {
    const bytes = image.canvas.width * image.canvas.height * 4;
    if (bytes > this.navigationBudget) {
      closeReviewImage(image);
      return false;
    }
    while (this.bytes + bytes > this.limit) {
      if (!this.evict()) {
        closeReviewImage(image);
        return false;
      }
    }
    this.entries.set(image, { owner, image, bytes });
    this.bytes += bytes;
    return true;
  }
  remove(image: ReviewImage) {
    const entry = this.entries.get(image);
    if (!entry) return;
    this.entries.delete(image);
    this.bytes -= entry.bytes;
    entry.owner.frames.delete(image.frame);
    closeReviewImage(image);
  }
  release(owner: ReviewCache) {
    if (--owner.references > 0) return;
    for (const image of owner.frames.values()) this.remove(image);
    for (const e of this.details.slice()) if (e.owner === owner) this.releaseDetail(e);
    this.owners.delete(owner.key);
  }
}
export class ReviewCache {
  readonly frames = new Map<number, ReviewImage>();
  reserved = -1;
  // A short drag often retraces its starting position. Give the two most
  // recent stops preference over speculative frames without pinning memory.
  readonly resting: number[] = [];
  remember(frame: number) {
    if (!this.frames.has(frame) || this.resting.at(-1) === frame) return;
    this.resting.push(frame);
    if (this.resting.length > 2) this.resting.shift();
  }
  references = 0;
  active = 0;
  // Shared by the card and its annotations only for this file's lifetime.
  slowNativeSeek = false;
  constructor(
    readonly pool: ReviewCachePool,
    readonly key: object
  ) {}
  get(frame: number) {
    const image = this.frames.get(frame);
    if (image && !this.has(frame)) return undefined;
    if (image) {
      this.frames.delete(frame);
      this.frames.set(frame, image);
      this.pool.touch(image);
    }
    return image;
  }
  has(frame: number) {
    const image = this.frames.get(frame);
    if (!image) return false;
    if (!image.canvas.width || !image.canvas.height || image.canvas.getContext('2d')?.isContextLost?.()) {
      this.pool.remove(image);
      return false;
    }
    return true;
  }
  put(image: ReviewImage) {
    const old = this.frames.get(image.frame);
    if (old) this.pool.remove(old);
    while (this.frames.size >= SCRUB_CACHE_FRAMES) {
      const candidates = [...this.frames.values()].filter(f => f.frame !== this.reserved);
      this.pool.remove(candidates.find(f => !this.resting.includes(f.frame)) ?? candidates[0]);
    }
    if (this.pool.add(this, image)) this.frames.set(image.frame, image);
  }
  retain(window: number[]) {
    const keep = new Set(window);
    for (const [frame, image] of this.frames) if (!keep.has(frame)) this.pool.remove(image);
  }
  capacity(width: number, height: number) {
    const size = reviewSize(width, height, SCRUB_PIXELS);
    return Math.max(
      2,
      Math.min(
        SCRUB_CACHE_FRAMES,
        Math.floor(this.pool.navigationBudget / this.pool.activeCount / (size.width * size.height * 4))
      )
    );
  }
  release() {
    this.pool.release(this);
  }
}
export const reviewCache = new ReviewCachePool();
