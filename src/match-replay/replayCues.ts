import type { Point } from '../../collaboration/match/decode.mjs';
import type { ViewShot } from '../../collaboration/match/view.mjs';
import type { SpatialCue } from '../engine/audio/sessionCues';
import type { Alternative } from './alternative';
import { knotPosition, vec, type Flight } from './flight';

export type ReplayCue = SpatialCue & { kind: 'bounce' | 'contact' };

// Approximate impact strength from nearby samples only. Sparse tracks still
// have contact times. They get the practice palette's neutral gain.
function speed(flight: Flight | undefined, time: number) {
  const samples = flight?.samples;
  if (!samples) return;
  const index = samples.findIndex(p => p[0] >= time);
  if (index < 0) return;
  const a = samples[Math.max(0, index - 1)], b = samples[Math.max(1, index)];
  if (!b || b[0] <= a[0] || b[0] - a[0] > 400) return;
  return Math.min(250, 3600 * Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) / (b[0] - a[0]));
}

/** Point-local seconds, in the same orientation as the replay camera. */
export function replayCues(point: Point, hits: readonly ViewShot[], branch: Alternative | null = null): ReplayCue[] {
  if (point.coverage === 'gap' || point.startMs === null) return [];
  const start = branch?.anchor.tMs ?? point.startMs;
  const end = branch ? start + branch.durationMs : point.endMs ?? Infinity;
  const cues: ReplayCue[] = [];
  point.shots.forEach((shot, i) => {
    if (branch && shot.shotId !== branch.anchor.shotId) return;
    if (shot.tMs < start || shot.tMs >= end) return;
    const id = point.pointId + '/' + shot.shotId;
    const flight = branch?.flight ?? hits[i];
    const source = flight?.samples?.[0];
    const family = shot.stroke === 'serve' || shot.stroke === 'overhead' ? shot.stroke
      : shot.form === 'drop' ? 'drop-shot' : shot.form ?? 'groundstroke';
    cues.push({ id: 'contact:' + id, kind: 'contact', time: (shot.tMs - start) / 1000,
      family, spin: shot.form === 'slice' ? 'slice' : undefined, speedKmh: branch?.paceKmh ?? speed(flight, shot.tMs),
      position: source ? knotPosition(source) : undefined });
    const bounce = branch ? branch.flight.bounce : shot.bounce;
    if (!bounce || bounce.tMs <= shot.tMs || bounce.tMs >= end ||
        (!branch && bounce.tMs >= (point.shots[i + 1]?.tMs ?? Infinity))) return;
    const floor = flight?.bounce?.floor;
    const pin = !floor && flight?.samples?.find(p => p[0] === bounce.tMs && p[2] <= .1);
    cues.push({ id: 'bounce:' + id, kind: 'bounce', time: (bounce.tMs - start) / 1000,
      position: floor ? vec(floor) : pin ? knotPosition(pin) : undefined, speedKmh: speed(flight, bounce.tMs) });
  });
  return cues;
}

export const REPLAY_LOOKAHEAD_MS = 360;
export const REPLAY_SOUND_SEED = 1729;

// Schedule a small rolling window on Web Audio's clock. Slow WebGL frames
// should not swallow hits, nor should a stalled tab replay a backlog.
export class ReplayCueQueue {
  private next = -1;
  private pending: { at: number; stop: () => void }[] = [];
  constructor(private readonly cues: readonly SpatialCue[]) {}

  cancel(now: number | null) {
    for (const voice of this.pending) if (now === null || voice.at > now) voice.stop();
    this.pending = [];
    this.next = -1;
  }

  schedule(fromMs: number, nowMs: number, opening: boolean, speed: number, audioTime: number,
    start: (cue: SpatialCue, when: number) => (() => void) | undefined) {
    if (opening) this.cancel(audioTime);
    if (this.next < 0) {
      this.next = 0;
      while (this.next < this.cues.length) {
        const ms = this.cues[this.next].time * 1000 - fromMs;
        if (opening ? ms >= -1e-5 : ms > 1e-5) break;
        this.next++;
      }
    }
    if (this.pending.length) this.pending = this.pending.filter(v => v.at > audioTime);
    while (this.next < this.cues.length) {
      const cue = this.cues[this.next];
      const lead = (cue.time - nowMs / 1000) / speed;
      if (lead > REPLAY_LOOKAHEAD_MS / 1000) break;
      this.next++;
      if (lead < -.18) continue;
      const at = audioTime + Math.max(0, lead);
      const stop = start(cue, at);
      if (stop && at > audioTime) this.pending.push({ at, stop });
    }
  }
}
