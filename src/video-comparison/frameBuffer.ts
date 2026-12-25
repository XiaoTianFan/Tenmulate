import type { PlaybackSource } from './playback';

export type BufferedFrame = { frame: number; bytes: number; draw: () => void; close: () => void };
const MAX_FRAMES = 12;

/** A bounded sequential decoder queue. Requests never start a second seek/decoder.
 * Frames arrive asynchronously, but only the shared scheduler may present them.
 */
export class FrameBuffer implements PlaybackSource {
  private frames: BufferedFrame[] = [];
  private bytes = 0;
  private requested: number;
  private presented = -1;
  private primed = false;
  private reading = false;
  private done = false;
  private stopped = false;
  private error: unknown;

  constructor(private readonly iterator: AsyncIterator<BufferedFrame>, first: number, private readonly release: () => void,
    private readonly maxBytes = 32 * 1024 * 1024, private readonly maxOvershoot = Infinity) {
    this.requested = first;
    this.fill();
  }

  get requestedFrame() {
    return this.requested;
  }

  availableThrough(): number {
    return this.frames.at(-1)?.frame ?? -1;
  }

  prepare(frame: number): boolean {
    if (this.error) throw this.error;
    this.requested = frame;
    if (frame === this.presented) return true;
    while (this.frames.length && this.frames[0]!.frame < frame) this.dropFirst();
    this.fill();
    if (this.frames[0]?.frame === frame) {
      // Prime once. Waiting for four frames again on every small miss
      // destroys the requested playback rate on high-FPS material.
      this.primed ||= this.frames.length >= 2 || this.bytes > this.maxBytes / 2 || this.done;
      return this.primed;
    }
    if (this.done || (this.frames[0] && this.frames[0].frame > frame)) {
      throw new Error('Cannot read this video. Try an MP4, MOV or WebM file.');
    }
    return false;
  }

  present(frame: number): void {
    if (this.stopped || frame === this.presented) return;
    const sample = this.frames[0];
    if (sample?.frame !== frame) throw new Error('Cannot read this video. Try an MP4, MOV or WebM file.');
    sample.draw();
    this.presented = frame;
    // Large pictures should leave the queue as soon as they are on the
    // visible canvas. The canvas itself can hold the same frame for later
    // refreshes, including slow motion and trimmed edges.
    if (sample.bytes > this.maxBytes / 2 && sample.bytes > this.maxOvershoot) {
      this.dropFirst();
      this.fill();
    }
  }

  private dropFirst(): void {
    const sample = this.frames.shift()!;
    this.bytes -= sample.bytes;
    sample.close();
  }

  private hasSpace() {
    if (!this.frames.length) return true;
    if (this.frames.length >= MAX_FRAMES || this.bytes >= this.maxBytes) return false;
    const size = this.frames[0].bytes;
    return size <= this.maxOvershoot || this.bytes + size <= this.maxBytes;
  }

  private fill(): void {
    if (this.reading || this.done || this.stopped || this.error) return;
    this.reading = true;
    void (async () => {
      try {
        // At most one sample can exceed the byte budget. Keep at least one frame
        // so a single very large source sample cannot deadlock the queue.
        while (!this.stopped && this.hasSpace()) {
          const item = await this.iterator.next();
          if (item.done) { this.done = true; break; }
          if (this.stopped || item.value.frame < this.requested) item.value.close();
          else { this.frames.push(item.value); this.bytes += item.value.bytes; }
        }
      } catch (error) {
        if (!this.stopped) this.error = error;
      } finally { this.reading = false; }
    })();
  }

  dispose(): void {
    if (this.stopped) return;
    this.stopped = true;
    while (this.frames.length) this.dropFirst();
    this.release();
    void this.iterator.return?.().catch(() => { /* The input may already be disposed. */ });
  }
}
