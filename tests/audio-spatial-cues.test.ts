import { expect, it } from 'vitest';
import { COURT } from '../src/domain/court';
import { AudioCueCursor, cueSpatialMix, spatialSessionCues, type SpatialCue } from '../src/engine/audio/spatialCues';
import { sessionCues } from '../src/engine/audio/sessionCues';
import type { CompiledSession } from '../src/engine/session/compileSession';

const cues: SpatialCue[] = [0, .1, .3, 1].map((time, index) => ({ time, id: `contact:${index}`, kind: 'contact' }));
it('plays an exact-zero opening only once, including after explicit restart', () => {
  const cursor = new AudioCueCursor();
  expect(cursor.advance(cues, 0, true)).toEqual([cues[0]]);
  expect(cursor.advance(cues, 0, true)).toEqual([]);
  expect(cursor.advance(cues, .1, true)).toEqual([cues[1]]);
  cursor.reset();
  expect(cursor.advance(cues, 0, true)).toEqual([cues[0]]);
});

it('suppresses paused crossings, forward/backward seeks and stale impacts on resume', () => {
  const cursor = new AudioCueCursor();
  cursor.advance(cues, 0, true);
  expect(cursor.advance(cues, .1, false)).toEqual([]);
  expect(cursor.advance(cues, .1, true)).toEqual([]);
  expect(cursor.advance(cues, 1, true)).toEqual([]);
  expect(cursor.advance(cues, .3, false)).toEqual([]);
  expect(cursor.advance(cues, .31, true)).toEqual([]);
});

it('silently consumes an adjacent seek even when there is no intervening paused draw', () => {
  const cursor = new AudioCueCursor();
  cursor.advance(cues, .04, true);
  cursor.seek(.1);
  expect(cursor.advance(cues, .11, true)).toEqual([]);
  expect(cursor.advance(cues, .3, true)).toEqual([cues[2]]);
});

it('respects the active ball at volley handoffs and the end of a return', () => {
  const position = { x: 0, y: .0335, z: -8 };
  const trajectory = {
    intent: { source: position }, resolved: { launchSpeedKmh: 90 },
    samples: [{ time: 3 }], events: [
      { type: 'bounce', time: .7, position, speedKmh: 72 },
      { type: 'second-bounce', time: 1.4, position, speedKmh: 48 },
    ],
  };
  const session = { mode: 'quick-practice', repetitions: [
    { startTime: 1, trajectory, rallyReturn: { contactTime: .5, duration: .6, trajectory } },
    { startTime: 4, trajectory },
  ] } as unknown as CompiledSession;
  const spatial = spatialSessionCues(session);
  expect(spatial.filter(c => c.kind === 'contact').map(c => c.time)).toEqual([1, 1.5, 4]);
  const bounces = spatial.filter(c => c.kind === 'bounce');
  expect(bounces.map(c => c.time)).toEqual([4.7, 5.4]);
  expect(bounces[1]).toMatchObject({ secondaryBounce: true, speedKmh: 48 });
  expect(sessionCues(session)).toEqual(spatial.map(({ time, kind }) => ({ time, kind })));
});

it('keeps cue dispatch bounded by the authoritative clock at every supported rate', () => {
  const dense: SpatialCue[] = Array.from({ length: 101 }, (_, i) => ({ id: `contact:${i}`, time: i * .1, kind: 'contact' }));
  for (const rate of [.5, .75, 1, 1.25]) {
    const cursor = new AudioCueCursor(), emitted: SpatialCue[] = [], delays: number[] = [];
    for (let time = 0; time <= 10.1; time += rate / 60) {
      for (const cue of cursor.advance(dense, time, true)) { emitted.push(cue); delays.push(time - cue.time); }
    }
    expect(emitted).toHaveLength(101);
    expect(new Set(emitted.map(cue => cue.id)).size).toBe(101);
    delays.sort((a, b) => a - b);
    expect(delays[Math.floor(delays.length * .95)]).toBeLessThan(.04);
  }
});

it('uses physical metadata and clips bounces at the flight end without altering the session', () => {
  const position = { x: 2, y: 1, z: 10 };
  // Explicit adapter fixture. Physics is not mocked or evaluated by this test.
  const session = { scheduledFlights: [{ startTime: 0, endTime: .4,
    trajectory: { intent: { source: position }, resolved: { launchSpeedKmh: 130 },
      events: [{ type: 'bounce', time: .3, position: { x: 1, y: 0, z: -3 }, speedKmh: 90 },
        { type: 'bounce', time: .5, position, speedKmh: 40 }] } }], playerEvents: [] } as unknown as CompiledSession;
  const before = JSON.stringify(session);
  const result = spatialSessionCues(session);
  expect(result).toHaveLength(2);
  expect(result[0]).toMatchObject({ kind: 'contact', time: 0, position, speedKmh: 130 });
  expect(result[1]).toMatchObject({ kind: 'bounce', time: .3, speedKmh: 90 });
  expect(JSON.stringify(session)).toBe(before);
});

it('follows the camera axis and retains readable near/far impacts', () => {
  const camera = { lateral: 0, eyeHeight: 1.7, behindBaseline: 1.5, yaw: 0 };
  const near = cueSpatialMix({ x: -2, y: 1, z: -10 }, camera);
  const far = cueSpatialMix({ x: -2, y: 1, z: 10 }, camera);
  expect(near.pan).toBeGreaterThan(0);
  expect(cueSpatialMix({ x: 2, y: 1, z: -10 }, camera).pan).toBeLessThan(0);
  expect(cueSpatialMix({ x: -2, y: 1, z: -10 }, { ...camera, yaw: 180 }).pan).toBeLessThan(0);
  expect(far.gain).toBeLessThan(near.gain);
  expect(far.brightness).toBeLessThan(near.brightness);
  expect(cueSpatialMix({ x: -2, y: 1, z: 10 }, { ...camera, yaw: 180 }).brightness).toBeLessThan(far.brightness);
  expect(far.gain).toBeGreaterThanOrEqual(.38);
});

it('keeps equal-distance landings equally bright on both sides of a top-down court', () => {
  const camera = { lateral: 0, eyeHeight: 20, behindBaseline: -COURT.halfLength, yaw: 0, pitch: -90 };
  const near = cueSpatialMix({ x: 1, y: COURT.ballRadius, z: -9 }, camera);
  const far = cueSpatialMix({ x: 1, y: COURT.ballRadius, z: 9 }, camera);
  expect(near.brightness).toBeCloseTo(far.brightness, 10);
  expect(near.pan).toBeCloseTo(far.pan, 10);
});
