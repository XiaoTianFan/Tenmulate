import { clamp, comparisonRange, comparisonTime, frameForTime, type AlignedClip } from './timeline';

export type PlaybackSource = {
  /** Request an indexed frame and predecode its successors, without displaying it. */
  prepare: (frame: number) => boolean;
  /** Last sample already available without waiting on the decoder. */
  availableThrough?: () => number;
  present: (frame: number) => void;
  dispose: () => void;
};
export type PlaybackFollower = { clip: AlignedClip; source: PlaybackSource };

/** One clock selects and presents every clip's actual frame in the same animation
 * callback. No independent media clocks, corrective seeks or rate chasing.
 */
export class ComparisonPlayback {
  private readonly range: { start: number; end: number };
  private time: number;
  private anchorTime: number;
  private anchorWall: number;
  private pendingTime: number | null;
  private waitingSince: number | null;
  private stopped = false;
  private started = false;

  constructor(private readonly followers: PlaybackFollower[], time: number, private rate: number,
    now: number, private readonly onError: (message: string) => void) {
    this.range = comparisonRange(followers.map(item => item.clip));
    this.time = this.anchorTime = clamp(time, this.range.start, this.range.end);
    this.pendingTime = this.time;
    this.anchorWall = now;
    this.waitingSince = now;
  }

  private timeAt(now: number): number {
    return clamp(this.anchorTime + (now - this.anchorWall) / 1000 * this.rate, this.range.start, this.range.end);
  }

  setRate(rate: number, now: number): void {
    if (rate === this.rate) return;
    this.anchorTime = this.pendingTime ?? this.timeAt(now);
    this.anchorWall = now;
    this.rate = rate;
  }

  tick(now: number): { time: number; buffering: boolean; ended: boolean } {
    if (this.stopped) return { time: this.time, buffering: false, ended: true };
    let target = this.pendingTime ?? this.timeAt(now);
    // A display refresh can straddle zero, especially at high playback rates.
    // Present every selected contact frame together, even in that case.
    if (this.time < 0 && target >= 0) target = 0;
    // At 2x on high-FPS material the next display tick can advance beyond
    // one clip's small queue. Use the latest common decoded instant while
    // the reader refills. Never step past or postpone the contact barrier.
    if (this.pendingTime === null && target !== 0 && target < this.range.end && target - this.time < .09 * this.rate) {
      let common = target;
      for (const { clip, source } of this.followers) {
        const last = source.availableThrough?.();
        if (last !== undefined && last >= 0 && last < frameForTime(clip, common))
          common = comparisonTime(clip, last);
      }
      // Advancing by one frame when several are due makes starting to
      // fall behind self-reinforcing. Ask the reader to skip to the clock
      // if the common frame would cover less than three quarters of the step.
      if (common - this.time >= (target - this.time) * .75) target = common;
    }
    const frames = this.followers.map(({ clip }) => frameForTime(clip, target));
    try {
      // Request all clips before checking the barrier so decoders work concurrently.
      const ready = this.followers.map(({ source }, i) => source.prepare(frames[i]!));
      if (ready.some(value => !value)) {
        this.pendingTime = target;
        this.waitingSince ??= now;
        if (now - this.waitingSince > 30_000) throw new Error('Video decoding stalled. Retry the preview or use a smaller H.264 MP4.');
        return { time: this.time, buffering: true, ended: false };
      }
      if (this.pendingTime !== null) {
        // A short miss should cost one display refresh, not slow down the
        // entire rally. Re-anchor only at startup or after a genuine stall.
        if (!this.started || now - this.waitingSince! > 250) {
          this.anchorTime = target;
          this.anchorWall = now;
        }
        this.started = true;
        this.pendingTime = null;
      }
      this.waitingSince = null;
      this.followers.forEach(({ source }, i) => source.present(frames[i]!));
      this.time = target;
      const ended = target >= this.range.end;
      if (ended) this.dispose();
      return { time: this.time, buffering: false, ended };
    } catch (error) {
      this.dispose();
      this.onError(error instanceof Error ? error.message : 'Playback could not start. Try another video codec.');
      return { time: this.time, buffering: false, ended: true };
    }
  }

  dispose(): void {
    if (this.stopped) return;
    this.stopped = true;
    for (const { source } of this.followers) source.dispose();
  }
}
