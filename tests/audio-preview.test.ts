import { expect, it } from 'vitest';
import { previewFlightCues, PreviewAudioCursor } from '../src/engine/audio/previewCues';
import { AudioCueCursor, spatialSessionCues } from '../src/engine/audio/spatialCues';
import type { CompiledSession } from '../src/engine/session/compileSession';
import { sessionFlights } from '../src/engine/session/sessionFlights';
import type { ResolvedTrajectory } from '../src/engine/trajectory/physics';

const trajectory = { intent: { source: { x: 0, y: 2, z: 10 } }, resolved: { launchSpeedKmh: 90 },
  events: [{ type: 'bounce', time: .1, position: { x: 0, y: 0, z: -4 }, speedKmh: 60 }] } as unknown as ResolvedTrajectory;

it('uses rendered flight ages for new continuous batches instead of the original session times', () => {
  const cursor = new AudioCueCursor();
  cursor.advance([], 99.99, true);
  const start = previewFlightCues(100.01, [{ trajectory, time: .01 }]);
  expect(cursor.advance(start, 100.01, true).map(cue => cue.kind)).toEqual(['contact']);
  const bounce = previewFlightCues(100.11, [{ trajectory, time: .11 }]);
  expect(cursor.advance(bounce, 100.11, true).map(cue => cue.kind)).toEqual(['bounce']);
  expect(cursor.advance(bounce, 100.11, true)).toEqual([]);
});

it('replays an editor loop after its clock wraps without replaying crossed cues on a seek', () => {
  const cursor = new AudioCueCursor();
  const cues = previewFlightCues(2.51, [{ trajectory, time: .11 }]);
  cursor.advance([], 2.39, true);
  expect(cursor.advance(cues, 2.51, true)).toHaveLength(2);
  expect(cursor.advance(cues, 2.39, true)).toEqual([]);
  expect(cursor.advance(cues, 2.51, true)).toHaveLength(2);
  expect(cursor.advance(cues, 5, true)).toEqual([]);
  expect(cursor.advance(cues, 2.51, false)).toEqual([]);
});

it('sounds a zero-time opening once per preview loop', () => {
  const cursor = new PreviewAudioCursor();
  const cues = previewFlightCues(0, [{ trajectory, time: 0 }]);
  expect(cursor.advance(cues, 0, true)).toHaveLength(1);
  expect(cursor.advance(cues, 0, true)).toEqual([]);
  cursor.advance([], 3, true);
  expect(cursor.advance(cues, 0, true)).toHaveLength(1);
});

it('orders overlapping feeds and plays a quieter second impact only within the court runoff', () => {
  const second = { ...trajectory.events[0]!, type: 'second-bounce' as const, time: .8 };
  const active = { ...trajectory, events: [...trajectory.events, second] };
  const outside = { ...trajectory, events: [...trajectory.events, { ...second, position: { x: 1, y: .0335, z: -23 } }] };
  const cursor = new PreviewAudioCursor();
  cursor.advance([], 12.75, true);
  const overlapping = previewFlightCues(12.86, [
    { trajectory, time: .02 }, { trajectory: active, time: .86 }, { trajectory: outside, time: .9 },
  ]);
  const crossed = cursor.advance(overlapping, 12.86, true);
  expect(crossed.map(cue => cue.kind)).toEqual(['bounce', 'contact']);
  expect(crossed[0]).toMatchObject({ secondaryBounce: true, time: 12.8 });
  expect(cursor.advance(overlapping, 12.86, true)).toEqual([]);
});

it.each([
  [.09, ['contact']],                // volley before the projected bounce
  [.11, ['bounce', 'contact']],      // half-volley one hundredth after the bounce
] as const)('handles a handoff at %f when both events fall between draws', (handoff, expected) => {
  const session = { scheduledFlights: [
    { owner: 'opponent', startTime: 0, endTime: handoff, trajectory },
    { owner: 'player', startTime: handoff, endTime: 1, trajectory },
  ] } as unknown as CompiledSession;
  const cursor = new PreviewAudioCursor();
  const draw = (time: number) => cursor.advanceFlights(time, sessionFlights(session, time), true).map(cue => cue.kind);
  expect(draw(.08)).toEqual(['contact']);
  expect(draw(.13)).toEqual(expected);
  expect(draw(.15)).toEqual([]);
});

it('consumes a terminal landing once, and discards old crossings on pause, reset or editor loop', () => {
  const cursor = new PreviewAudioCursor();
  const last = { ...trajectory, events: [{ ...trajectory.events[0]!, type: 'second-bounce' as const }] };
  const pending = [{ trajectory: last, time: .08, endTime: .1 }];
  cursor.advanceFlights(.08, pending, true);
  expect(cursor.advanceFlights(.1, [], true)).toMatchObject([{ time: .1, secondaryBounce: true }]);
  expect(cursor.advanceFlights(.1, [], true)).toEqual([]);
  cursor.reset();
  cursor.advanceFlights(.08, pending, true);
  expect(cursor.advanceFlights(.1, [], false)).toEqual([]);
  expect(cursor.advanceFlights(.11, [], true)).toEqual([]);
  cursor.reset();
  cursor.advanceFlights(.08, pending, true);
  cursor.reset();
  expect(cursor.advanceFlights(.1, [], true)).toEqual([]);
  cursor.advanceFlights(3, [{ trajectory: last, time: .08, endTime: 3.02 }], true);
  const opening = [{ trajectory, time: 0, endTime: .5 }];
  expect(cursor.advanceFlights(0, opening, true)).toMatchObject([{ time: 0, kind: 'contact' }]);
  expect(cursor.advanceFlights(0, opening, true)).toEqual([]);
});

it('preserves the final return landing when relative ages round past the session clock', () => {
  const duration = 3 + (1.4 + 2.2);
  const landing = { ...trajectory.events[0]!, type: 'second-bounce' as const, time: 2.2 };
  const rallyReturn = { contactTime: 1.4, duration: 2.2, trajectory: { ...trajectory, events: [...trajectory.events, landing] } };
  const session = { mode: 'quick-practice', duration, repetitions: [
    { index: 0, startTime: 3, trajectory, rallyReturn },
  ] } as unknown as CompiledSession;
  const live = new AudioCueCursor(), preview = new PreviewAudioCursor(), cues = spatialSessionCues(session);
  const draw = (time: number) => [
    live.advance(cues, time, true), preview.advanceFlights(time, sessionFlights(session, time), true),
  ];
  expect(draw(duration - .04)).toEqual([[], []]);
  for (const events of draw(duration)) expect(events).toMatchObject([{ time: duration, secondaryBounce: true }]);
  expect(draw(duration)).toEqual([[], []]);
});

it.each([-1, 0, 1])('keeps one ball at the strings and plays one contact on a shifted frame boundary (%i)', offset => {
  const hit = 6.45 + 215 / 60;
  const before = hit - 2e-12;
  const scheduledFlights = [
    { owner: 'player', startTime: 8.27, endTime: hit + offset * 1e-12, trajectory },
    { owner: 'opponent', startTime: hit, endTime: hit + 1, trajectory },
  ];
  const session = { scheduledFlights } as unknown as CompiledSession;
  const cursor = new PreviewAudioCursor();
  const incoming = sessionFlights(session, before);
  expect(incoming).toMatchObject([{ phase: 'return', endTime: hit }]);
  expect(cursor.advanceFlights(before, incoming, true)).toEqual([]);
  const contact = sessionFlights(session, hit);
  expect(contact).toMatchObject([{ phase: 'outgoing', time: 0 }]);
  expect(cursor.advanceFlights(hit, contact, true)).toMatchObject([{ kind: 'contact' }]);
  expect(cursor.advanceFlights(hit, contact, true)).toEqual([]);
});

it('preserves overlapping independent balls and seeks through long sessions with different flight lengths', () => {
  const repetitions = Array.from({ length: 1000 }, (_, index) => ({
    index, startTime: 3 + index,
    trajectory: { ...trajectory, samples: [{ time: index % 9 === 0 ? 3.25 : .6 }] },
  }));
  const session = { mode: 'quick-practice', repetitions } as unknown as CompiledSession;
  const scheduledFlights = repetitions.map(({ index, startTime, trajectory }) => ({
    owner: 'opponent', eventIndex: index, startTime, endTime: startTime + trajectory.samples[0]!.time, trajectory,
  }));
  const drill = { scheduledFlights } as unknown as CompiledSession;
  for (const t of [1002.35, 14.17, 2.4, 3, 997.35, 6.25, 6.29, 31.73, 1009, 3.1]) {
    const live = scheduledFlights.filter(f => f.startTime <= t && f.endTime > t);
    const feeds = scheduledFlights.filter(f => f.startTime <= t && f.endTime >= t);
    expect(sessionFlights(session, t).map(f => f.index)).toEqual(feeds.reverse().map(f => f.eventIndex));
    expect(sessionFlights(drill, t).map(f => f.index)).toEqual(live.map(f => f.eventIndex));
  }
});
