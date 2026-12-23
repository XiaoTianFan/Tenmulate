import { describe, expect, it, vi } from 'vitest';
import { pointView } from '../collaboration/match/view.mjs';
import { simulate } from '../src/match-replay/alternative';
import { replayCues, ReplayCueQueue, REPLAY_LOOKAHEAD_MS } from '../src/match-replay/replayCues';
import { sampleMatch, volleySample } from '../src/match-replay/sample';

const { data } = volleySample;
const point = data.points[0];
const hits = pointView(data, point, 'A')!;
const cues = replayCues(point, hits);

describe('replay impacts', () => {
  it('schedules contacts and known floor impacts once, without a bounce before the volley', () => {
    expect(cues.map(c => [c.kind, c.time])).toEqual([
      ['contact', .9], ['bounce', 1.47], ['contact', 1.83], ['bounce', 3],
      ['contact', 3.48], ['bounce', 4.37], ['contact', 4.65], ['contact', 5.5], ['bounce', 6.07],
    ]);
    expect(cues[0].family).toBe('serve');
    expect(cues[7].family).toBe('volley');
    expect(cues[0].speedKmh).toBeGreaterThan(50);
    expect(cues[0].position!.z).toBeLessThan(0);
    const reverse = replayCues(point, pointView(data, point, 'B')!);
    for (const [i, cue] of cues.entries()) {
      expect(reverse[i]).toMatchObject({ id: cue.id, kind: cue.kind, time: cue.time, position: {
        x: -cue.position!.x, y: cue.position!.y, z: -cue.position!.z,
      } });
    }
  });

  it('does not invent positions, edit across a gap or allow the recorded reply into an alternative', () => {
    expect(replayCues(sampleMatch.data.points[1], [])).toEqual([]);
    const times = replayCues(point, []);
    expect(times.map(c => c.time)).toEqual(cues.map(c => c.time));
    expect(times.every(c => c.position === undefined)).toBe(true);
    const branch = simulate(volleySample, point, 0, hits[0], 'A', 'wide')!;
    expect(branch).toBeTruthy();
    const alternative = replayCues(point, hits, branch);
    expect(alternative.map(c => c.kind)).toEqual(['contact', 'bounce']);
    expect(alternative[0].time).toBe(0);
    expect(alternative[1].time).toBeCloseTo((branch.flight.bounce!.tMs - branch.anchor.tMs) / 1000);
  });

  it.each([.25, 1, 2])('keeps exact presentation times through irregular frames at %sx', speed => {
    const queue = new ReplayCueQueue(cues);
    const events: [number, number][] = [];
    const start = (cue: typeof cues[number] | { time: number }, when: number) => {
      events.push([cue.time, when]);
      return undefined;
    };
    let before = 0;
    for (let i = 0; before < 6870; i++) {
      const ms = before + [11, 24, 98, REPLAY_LOOKAHEAD_MS, 53][i % 5] * speed;
      queue.schedule(before, ms, i === 0, speed, 87 + ms / 1000 / speed, start);
      before = ms;
    }
    expect(events.map(([time]) => time)).toEqual(cues.map(c => c.time));
    for (const [time, when] of events) expect(when).toBeCloseTo(87 + time / speed, 8);
  });

  it('plays an exact seek once, cancels future audio and resumes without repeating the contact', () => {
    const queue = new ReplayCueQueue(cues), stop = vi.fn();
    const play = vi.fn(() => stop);
    queue.schedule(5500, 5500, true, 2, 7, play);
    expect(play.mock.calls).toEqual([[cues[7], 7], [cues[8], 7.285]]);
    queue.schedule(5500, 5510, false, 2, 7.005, play);
    queue.cancel(7.01);
    expect(stop).toHaveBeenCalledOnce();
    queue.schedule(5500, 5500, false, 1, 8, play);
    expect(play).toHaveBeenCalledTimes(2);
    queue.schedule(5500, 5900, false, 1, 8.4, play);
    expect(play).toHaveBeenCalledTimes(3);
    queue.schedule(900, 900, true, .5, 8.41, play);
    expect(stop).toHaveBeenCalledTimes(2);
    expect(play).toHaveBeenLastCalledWith(cues[0], 8.41);
  });
});
