import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { maxBytes } from '../collaboration/match/decode.mjs';
import { sampleMatch, volleySample } from './fixtures/replay';
import { readMatch } from '../src/match-replay/readMatch';
import { ballAt, flightPath } from '../src/match-replay/flight';
import { reconstruct, shotIndex } from '../src/match-replay/timeline';
import { hitterChoices, options, simulate } from '../src/match-replay/alternative';

const raw = readFileSync('collaboration/match/example.json', 'utf8');
const file = (content = raw) => new File([content], 'analysis.json');
const editor = { kind: 'editor' } as const;
const ratings = { kind: 'ratings', digest: sampleMatch.sha256.toUpperCase() } as const;
const { data } = sampleMatch;
const [first, gap, third, partial] = data.points;

describe('browser match imports', () => {
  it('opens the net approach example from the original JSON with an unbroken replay', async () => {
    const bytes = readFileSync('tests/fixtures/approach.json', 'utf8');
    expect(await readMatch({ source: editor, file: file(bytes) })).toEqual({ match: volleySample });
    const { data } = volleySample, point = data.points[0];
    for (const viewer of data.players) {
      const replay = reconstruct(data, point, viewer);
      for (const shot of point.shots) {
        const frame = replay.frameAt(shot.tMs, 16/9, false)!;
        expect(frame.ball).toBeTruthy();
        expect(frame.motion).toBeTruthy();
        expect(frame.nearMotion).toBeNull();
      }
      for (let t = point.shots[0].tMs; t < point.shots.at(-1)!.bounce!.tMs; t += 17) {
        expect(replay.viewAt(t).ball).toBeTruthy();
      }
    }
  });
  it('advertises the worker limit and accepts that exact byte count on both routes', async () => {
    expect(__MATCH_ANALYSIS_MIB__ * 1024 * 1024).toBe(maxBytes);
    const content = new Uint8Array(maxBytes).fill(32);
    content.set(new TextEncoder().encode(raw));
    const input = new File([content], 'analysis.json');
    const fromEditor = await readMatch({ source: editor, file: input });
    if ('error' in fromEditor) throw new Error(fromEditor.error);
    const checked = await readMatch({ source: { kind: 'ratings', digest: fromEditor.match.sha256 }, file: input });
    expect(checked).toEqual(fromEditor);
    expect(fromEditor.match.data).toEqual(data);
  }, 20000);
  it('preserves the original editor file, including the digest, on both routes', async () => {
    const a = await readMatch({ source: editor, file: file() });
    const b = await readMatch({ source: ratings, file: file() });
    expect(a).toEqual({ match: sampleMatch });
    expect(b).toEqual(a);
    expect(await readMatch({ source: ratings, file: file(raw + ' ') })).toEqual({ error: 'mismatch' });
    expect(await readMatch({ source: { ...ratings, digest: '' }, file: file() })).toEqual({ error: 'digest' });
  });
  it('fails closed for a wrong version, invalid clock, malformed bytes or excessive size', async () => {
    for (const [input, error] of [
      [file(raw.replace(data.schema, 'v2')), 'version'],
      [file(raw.replace('"tMs": 400', '"tMs": 2000')), 'clock'],
      [file('{'), 'format'], [new File([Uint8Array.of(255)], 'bad'), 'format'],
      [{ size: maxBytes + 1 } as File, 'size'],
    ] as const) expect(await readMatch({ source: editor, file: input })).toEqual({ error });
  });
});

describe('point reconstruction', () => {
  it('uses each player’s own side for feet, contact, ball and floor after a change of ends', () => {
    for (const point of [first, third]) for (const viewer of data.players) {
      const replay = reconstruct(data, point, viewer);
      const sign = point.nearId === viewer ? 1 : -1;
      for (const [i, shot] of point.shots.entries()) {
        const frame = replay.frameAt(shot.tMs, 1.6, true)!;
        const feet = shot.playerId === viewer ? shot.feetM! : shot.opponentM!;
        expect(frame.camera.lateral).toBeCloseTo(-sign * feet[0]);
        expect(frame.camera.behindBaseline).toBeCloseTo(-11.885 - sign * feet[1] + .86);
        expect(shotIndex(point, shot.tMs)).toBe(i);
        expect(shotIndex(point, shot.tMs - 1)).toBe(i - 1);
        for (const [ms, x, y, z] of shot.track!.samples) {
          expect(replay.frameAt(ms, 1.6, true)?.ball).toEqual({ x: -sign * x, y: z, z: sign * y });
        }
        if (viewer !== shot.playerId) {
          expect(frame.motion?.event?.contactTime).toBe(shot.tMs / 1000);
          expect(frame.motion?.event?.source).toEqual(frame.ball);
        }
        const bounce = shot.bounce!, [x, y] = bounce.xyM!;
        const target = { x: -sign * x, y: 0, z: sign * y };
        const next = point.shots[i + 1]?.tMs ?? point.endMs!;
        for (const ms of [shot.tMs, bounce.tMs - 1, bounce.tMs, next - 1]) {
          expect(replay.frameAt(ms, 1.6, false)?.mark?.point).toEqual(target);
          expect(replay.frameAt(ms, 1.6, true)?.mark?.point).toEqual(target);
        }
        expect(replay.frameAt(bounce.tMs + 170, 1.6, false)?.mark?.pulse).toBeCloseTo(1);
        expect(replay.frameAt(shot.tMs, 1.6, true)).toEqual(frame);
      }
    }
  });

  it('distinguishes track samples, interpolation, missing spans and inferred rebounds', () => {
    const flight = { basis: 'measured', samples: [[1, 1, 2, 3], [101, 3, 4, 5], [1000, 6, 1, 2]], bounce: null } as const;
    expect(ballAt(flight, 1).evidence).toBe('sample');
    expect(ballAt(flight, 60).evidence).toBe('estimate');
    expect(ballAt(flight, 500).ball).toBeNull();
    expect(flightPath(flight)).toBeNull();
    expect(ballAt(flight, 1001).ball).toBeNull();
    const replay = reconstruct(data, first, 'A');
    expect(replay.viewAt(100).ball).toBeNull();
    expect(replay.viewAt(1200).evidence).toBe('rebound');
    expect(replay.viewAt(4000).ball).toBeNull();
    expect(reconstruct(data, { ...first, coverage: 'partial' }, 'A').viewAt(1200).ball).toBeNull();
  });

  it('preserves gaps, unknown ends and selected contacts without inventing a viewpoint', () => {
    for (const point of [gap, partial, { ...first, nearId: null }]) {
      const replay = reconstruct(data, point, 'A');
      expect(replay.frameAt(point.shots[0]?.tMs ?? 0, 1.5, true)).toBeNull();
      if (point.shots[0]) expect(options(point.shots[0], replay.hits[0], 'A', 'hard')).toEqual([]);
    }
  });

  it('bounds a simulated shot to one source anchor and leaves both recordings unchanged', () => {
    const original = JSON.stringify(sampleMatch);
    for (const point of [first, third]) for (const [i, shot] of point.shots.entries()) {
      const viewer = shot.playerId;
      const replay = reconstruct(data, point, viewer);
      const hit = replay.hits[i];
      const choices = options(shot, hit, viewer, 'hard');
      expect(choices).toHaveLength(2);
      expect(options(shot, hit, viewer === 'A' ? 'B' : 'A', 'hard')).toEqual([]);
      const before = replay.frameAt(hit.tMs, 1.7, true)!;
      for (const choice of choices) {
        const branch = simulate(sampleMatch, point, i, hit, viewer, choice);
        expect(branch, shot.shotId + ' ' + choice).toBeTruthy();
        expect(branch!.anchor).toMatchObject({ kind: 'simulation', sha256: sampleMatch.sha256, viewerId: viewer,
          shotId: shot.shotId, pointId: point.pointId, tMs: hit.tMs });
        const simulated = reconstruct(data, point, viewer, branch);
        expect(simulated.frameAt(hit.tMs, 1.7, true)?.ball).toEqual(before.ball);
        const stroke = simulated.frameAt(hit.tMs, 1.7, false)!;
        expect(stroke.nearMotion).toBeNull();
        expect(stroke.nearImpact).toBeUndefined();
        expect(stroke.motion?.event).toBeNull();
        expect(stroke.path).toBeNull();
        expect(stroke.mark).toBeTruthy();
        const [x, , z] = branch!.flight.bounce!.floor!;
        expect(Math.abs(x)).toBeLessThan(4.115);
        expect(z).toBeGreaterThan(0);
        expect(z).toBeLessThan(shot.stroke === 'serve' ? 6.4 : 11.885);
        if (shot.stroke === 'serve') expect(x * hit.viewer![0]).toBeLessThan(0);
        expect(replay.frameAt(hit.tMs, 1.7, true)).toEqual(before);
      }
    }
    expect(JSON.stringify(sampleMatch)).toBe(original);
  });
});

describe('match-length playback and unusual sources', () => {
  it('keeps each contact when a let and first fault are followed by a second serve', async () => {
    const serve = first.shots[0];
    const shots = ['let', 'fault', 'ace'].map((result, i) => {
      const tMs = 400 + i * 950;
      return { ...serve, result, shotId: 'serve-' + i, tMs, attempt: i === 2 ? 2 : 1, bounce: null,
        track: { basis: 'measured', samples: [[tMs, .8, -12, 2.76]] } };
    });
    const result = await readMatch({ source: editor, file: file(JSON.stringify({
      ...data, points: [{ ...first, winnerId: 'A', shots }],
    })) });
    if ('error' in result) throw new Error(result.error);
    const point = result.match.data.points[0];
    const timeline = reconstruct(result.match.data, point, 'B');
    for (const [i, shot] of point.shots.entries()) {
      const frame = timeline.frameAt(shot.tMs, 1.8, true)!;
      expect(frame.motion?.event?.index).toBe(i);
      expect(frame.motion?.event?.source).toEqual(frame.ball);
      expect(frame.path).toBeNull();
      expect(timeline.viewAt(shot.tMs + 1).ball).toBeNull();
    }
  });

  it('can seek a late changeover without retaining the geometry of earlier points', async () => {
    const points = Array.from({ length: 180 }, (_, i) => {
      const p = i % 2 ? third : first;
      const startMs = 31000 * i;
      const shift = (ms: number) => ms - p.startMs! + startMs;
      return { ...p, pointId: 'pt-' + i, startMs, endMs: shift(p.endMs!),
        shots: p.shots.map(s => ({ ...s, shotId: s.shotId + '-' + i, tMs: shift(s.tMs),
          bounce: { ...s.bounce, tMs: shift(s.bounce!.tMs) },
          track: { ...s.track, samples: s.track!.samples.map(([ms, ...xyz]) => [shift(ms), ...xyz]) } })) };
    });
    const contents = JSON.stringify({ ...data, coverage: 'whole-match', points, recording: { ...data.recording, durationMs: 5600000 } });
    const original = await readMatch({ source: editor, file: file(contents) });
    if ('error' in original) throw new Error(original.error);
    const full = original.match.data;
    const download = await readMatch({ source: { kind: 'ratings', digest: original.match.sha256 }, file: file(contents) });
    expect(download).toEqual(original);
    const last = full.points[179];
    const late = reconstruct(full, last, 'A');
    const early = reconstruct(data, third, 'A');
    for (const [i, shot] of last.shots.entries()) {
      const a = late.frameAt(shot.tMs, 1.8, true)!, b = early.frameAt(third.shots[i].tMs, 1.8, true)!;
      expect(a.camera).toEqual(b.camera);
      expect(a.ball).toEqual(b.ball);
      expect(a.motion?.event?.source).toEqual(b.motion?.event?.source);
      expect(a.motion?.root.x).toBeCloseTo(b.motion!.root.x);
      expect(a.motion?.root.z).toBeCloseTo(b.motion!.root.z);
    }
    const receive = late.frameAt(last.shots[1].tMs, 1.8, true)!.motion!.event!.incomingContact!;
    expect(receive.releaseTime).toBe(last.shots[0].tMs / 1000);
    expect(receive.netTime).toBeGreaterThan(receive.releaseTime);
    expect(receive.bounceTime).toBe(last.shots[0].bounce!.tMs / 1000);
  });

  it('requires a renderable hitter on the correct side before offering a switch or simulation', () => {
    const shot = first.shots[2];
    const own = reconstruct(data, first, 'A').hits[2];
    const far = reconstruct(data, first, 'B').hits[2];
    expect(hitterChoices(shot, far, 'B', 'hard')).toEqual(options(shot, own, 'A', 'hard'));
    const nearNet = { ...own, viewer: [0, 0, .25], samples: [[shot.tMs, 0, 1, -.8]] } as const;
    expect(options(shot, nearNet, 'A', 'hard')).toEqual([]);
    expect(hitterChoices(shot, { ...far, opponent: [0, 0, -.25], samples: [[shot.tMs, 0, 1, .8]] }, 'B', 'hard')).toEqual([]);
    expect(options(shot, { ...nearNet, viewer: [10.5, 0, -1], samples: [[shot.tMs, 9.5, 1, -.8]] }, 'A', 'hard')).toEqual([]);
  });

  it('does not offer a simulation for unsupported contacts or an unspecified court', () => {
    const hit = reconstruct(data, first, 'A').hits[2], shot = first.shots[2];
    expect(options(shot, hit, 'A', 'unknown')).toEqual([]);
    expect(options({ ...shot, stroke: 'unknown' }, hit, 'A', 'hard')).toEqual([]);
    expect(options(shot, { ...hit, viewer: null }, 'A', 'hard')).toEqual([]);
    expect(simulate(sampleMatch, first, 2, hit, 'A', 'wide')).toBeNull();
    expect(simulate(sampleMatch, first, 0, hit, 'A', 'line')).toBeNull();
  });
});
