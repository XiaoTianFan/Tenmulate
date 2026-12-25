import { mountNativeVideo, openReviewVideo, seekReviewPicture } from './nativeVideo';
import { mediaDeadline, reviewSize } from './mediaResources';
import {
  clamp, clipFrameRange, comparisonRange, comparisonTime, frameAt, frameForTime, mediaTime,
  type AlignedClip
} from './timeline';

export type PlaybackView = {
  clip: AlignedClip & { url: string; file: File };
  canvas: HTMLCanvasElement;
  present: (frame: number) => void;
};

// On browsers exposing VideoFrame independently of VideoDecoder, retain at
// most two small, timestamped surface references per card. An element can
// advance after its frame callback; only the selected surface may be drawn.
type Picture = { frame: number; image: VideoFrame | HTMLCanvasElement; bytes: number };
function release(p: Picture) {
  if ('close' in p.image) p.image.close();
  else p.image.width = p.image.height = 0;
}

class Player {
  private video = document.createElement('video');
  private context: CanvasRenderingContext2D;
  private firstTime?: number;
  private shown = -1;
  private playing = false;
  private frame: number;
  private readonly bounds;
  private pictures: Picture[] = [];
  private driftSince?: number;
  private captureSince?: number;
  readonly start: number;
  readonly end: number;
  constructor(readonly view: PlaybackView, time: number, private signal: AbortSignal,
    private budget: number, private fail: (error: unknown) => void) {
    const { clip, canvas } = view;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Could not create the preview canvas.');
    this.context = context;
    this.bounds = clipFrameRange(clip);
    this.start = comparisonTime(clip, this.bounds.start);
    this.end = comparisonTime(clip, this.bounds.end);
    this.frame = frameForTime(clip, time);
    mountNativeVideo(this.video, canvas.parentElement ?? undefined);
  }

  async open(time: number) {
    this.firstTime = await openReviewVideo(this.video, this.view.clip.url, this.signal);
    this.signal.throwIfAborted();
    // The just-loaded first picture requires no extra seek.
    if (this.frame !== 0 || this.video.currentTime !== 0) await this.align(time);
  }

  async align(time: number) {
    this.stop();
    this.clear();
    const frame = frameForTime(this.view.clip, time);
    await seekReviewPicture(this.video, this.view.clip.index, frame, this.signal, this.firstTime);
    this.signal.throwIfAborted();
    this.frame = frame;
  }

  private stop() {
    this.playing = false;
    this.driftSince = this.captureSince = undefined;
    this.video.pause();
  }

  /** The shared time drives playback. Correct small drift by pacing, never
   * by pausing and seeking the element on every requested frame. */
  advance(time: number, rate: number, now: number) {
    const { clip } = this.view;
    const video = this.video;
    if (video.error) throw new Error('Unable to decode this video. Try converting it to H.264 MP4.');
    if (time < this.start || time >= this.end) {
      if (this.playing) this.stop();
      const edge = frameForTime(clip, time);
      return this.shown === edge || this.pictures.some(p => p.frame === edge);
    }
    const drift = mediaTime(clip, time) - video.currentTime;
    const speed = rate * clip.speed;
    if (this.playing && Math.abs(drift) > Math.max(.16, speed * .20, 2 / clip.index.fps)) {
      this.driftSince ??= now;
      if (now - this.driftSince > 250) return false;
    } else this.driftSince = undefined;
    // Do not perturb the decoder on every refresh or overcompensate
    // for startup. A small number of rate changes suffices for drift.
    const correction = this.playing && Math.abs(drift) > Math.max(.035, speed * .06)
      ? Math.sign(drift) * speed * .06 : 0;
    const adjusted = Math.round((speed + correction) * 1000) / 1000;
    if (Math.abs(video.playbackRate - adjusted) > .001) video.playbackRate = adjusted;
    if (!this.playing) {
      this.playing = true;
      void mediaDeadline(video.play(), this.signal).catch(error => {
        if (this.playing && !this.signal.aborted && error?.name !== 'AbortError') this.fail(error);
      });
    }
    if (video.readyState < 2 || video.seeking) return false;
    // Bind timing and pixels to a single decoder surface. A frame
    // callback followed by drawImage(video) can sample two different
    // pictures on a busy compositor.
    let image: VideoFrame;
    try { image = new VideoFrame(video); }
    catch {
      // A browser may take a refresh to make the first frame readable.
      this.captureSince ??= now;
      if (now - this.captureSince < 150) return true;
      throw new Error('Native picture timing unavailable');
    }
    this.captureSince = undefined;
    let keep = false;
    try {
      const frame = this.sourceFrame(image.timestamp / 1e6);
      // Under load the compositor can briefly repeat the last picture
      // while the media clock runs ahead. Never publish the stale surface
      // or abandon continuous playback on a single missed refresh. The
      // group's starvation timer can realign all elements if needed.
      if (Math.abs(clip.index.timestamps[frame] - video.currentTime) > Math.max(.35, speed * .2, 2 / clip.index.fps))
        return true;
      if (this.canQueue(frame)) {
        const bytes = image.allocationSize();
        if (bytes > 0 && bytes <= this.budget) {
          this.enqueue({ frame, image, bytes });
          keep = true;
        } else {
          // Large native surfaces are reduced to the same review size
          // used for an indexed preview, then released immediately.
          const canvas = document.createElement('canvas');
          const {width, height} = reviewSize(video.videoWidth, video.videoHeight);
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext('2d', { alpha: false });
          if (!context) throw new Error('Could not create the preview canvas.');
          context.drawImage(image, 0, 0, width, height);
          this.enqueue({ frame, image: canvas, bytes: width * height * 4 });
        }
      }
    } finally { if (!keep) image.close(); }
    return true;
  }

  private sourceFrame(stamp: number) {
    const { index } = this.view.clip;
    const offset = this.firstTime === undefined ? 0 : this.firstTime - index.timestamps[0];
    return frameAt(index, stamp - offset + 1e-6);
  }
  private canQueue(frame: number) {
    return frame > this.shown && frame > (this.pictures.at(-1)?.frame ?? -1) &&
      frame >= this.bounds.start && frame <= this.bounds.end;
  }
  private enqueue(p: Picture) {
    while (this.pictures.length && (this.pictures.length >= 2 || this.pictures[0].bytes + p.bytes > this.budget))
      release(this.pictures.shift()!);
    this.pictures.push(p);
  }
  private clear() {
    for (const p of this.pictures) release(p);
    this.pictures.length = 0;
  }

  /** Only source intervals shared by every card are eligible to present.
   * A held boundary has an open-ended interval. */
  candidates() {
    return this.pictures.map(p => comparisonTime(this.view.clip, p.frame));
  }
  has(time: number) {
    const frame = frameForTime(this.view.clip, time);
    return frame === this.shown || this.pictures.some(p => p.frame === frame);
  }
  draw(time: number, aligned: boolean) {
    const frame = aligned ? this.frame : frameForTime(this.view.clip, time);
    if (this.shown === frame) return;
    const picture = this.pictures.find(p => p.frame === frame);
    const { canvas } = this.view;
    const video = this.video;
    const size = reviewSize(video.videoWidth, video.videoHeight);
    if (canvas.width !== size.width || canvas.height !== size.height) {
      canvas.width = size.width;
      canvas.height = size.height;
    }
    this.context.drawImage(picture?.image ?? video, 0, 0, size.width, size.height);
    this.frame = frame;
    while (this.pictures.length && this.pictures[0].frame <= frame) release(this.pictures.shift()!);
    canvas.dataset.frame = String(this.frame);
    canvas.dataset.sourceWidth = String(video.videoWidth);
    canvas.dataset.sourceHeight = String(video.videoHeight);
    canvas.dataset.quality = 'detail';
    canvas.hidden = false;
    this.view.present(this.frame);
    this.shown = this.frame;
  }

  dispose() {
    this.stop();
    this.clear();
    this.video.removeAttribute('src');
    this.video.load();
    this.video.remove();
  }
}

/** Compatibility playback uses the platform's continuous decoders. The
 * comparison timeline owns all visible commits and exact contact/edge
 * barriers. Indexed single-frame reading remains available for manual
 * review, export and platforms refusing simultaneous muted playback. */
export class NativePlayback {
  private players: Player[] = [];
  private controller = new AbortController();
  private range;
  private time: number;
  private wall?: number;
  private anchor: number;
  private seeking = true;
  private ready = false;
  private error?: unknown;
  private missed?: number;

  constructor(views: PlaybackView[], time: number, private rate: number) {
    this.range = comparisonRange(views.map(v => v.clip));
    this.time = this.anchor = clamp(time, this.range.start, this.range.end);
    try {
      const budget = Math.min(16, 48 / views.length) * 1024 * 1024;
      for (const view of views)
        this.players.push(new Player(view, this.time, this.controller.signal, budget, error => { this.error = error; }));
      this.prepare(this.time, true);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  private prepare(time: number, opening = false) {
    this.seeking = true;
    this.anchor = time;
    void Promise.all(this.players.map(player => opening ? player.open(time) : player.align(time))).then(
      () => { this.ready = true; },
      error => { this.error = error; }
    );
  }
  setRate(rate: number, now: number) {
    if (rate === this.rate) return;
    if (this.wall !== undefined && !this.seeking) {
      this.anchor += (now - this.wall) / 1000 * this.rate;
      this.wall = now;
    }
    this.rate = rate;
  }
  tick(now: number) {
    if (this.error) throw this.error;
    const waiting = { time: this.time, buffering: true, ended: false };
    if (this.seeking && !this.ready) return waiting;
    const aligned = this.seeking;
    if (aligned) {
      this.seeking = this.ready = false;
      this.wall = now;
    }
    const target = Math.min(this.range.end, this.anchor + (now - this.wall!) / 1000 * this.rate);
    const contact = this.time < 0 && target >= 0;
    let time = target;
    if (!aligned) {
      const ready = this.players.map(p => p.advance(target, this.rate, now)).every(Boolean);
      const candidates = contact ? [0] : target === this.range.end ? [target] :
        [target, ...this.players.flatMap(p => p.candidates())]
          .filter(t => t > this.time && t <= target + this.rate * .024 && (target >= 0 || t < 0))
          .sort((a, b) => b - a);
      const match = candidates.find(t => this.players.every(p => p.has(t)));
      if (!ready || match === undefined) {
        this.missed ??= now;
        if (!ready || contact || target === this.range.end || now - this.missed > 320) {
          this.prepare(contact ? 0 : target);
          return waiting;
        }
        return { ...waiting, buffering: false };
      }
      time = Math.min(match, this.range.end);
    }
    this.missed = undefined;
    for (const p of this.players) p.draw(time, aligned);
    this.time = time;
    const ended = time >= this.range.end;
    if (ended) this.dispose();
    return { time, buffering: false, ended };
  }
  dispose() {
    if (this.controller.signal.aborted) return;
    this.controller.abort();
    for (const p of this.players) p.dispose();
  }
}
