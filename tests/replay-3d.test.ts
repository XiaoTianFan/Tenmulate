import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Scene, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Match, Point } from '../collaboration/match/decode.mjs';
import { COURT } from '../src/domain/court';
import { OpponentRig } from '../src/engine/rendering/OpponentRig';
import { replayBallScale, replayRingScale } from '../src/engine/rendering/TennisScene';
import { ReplayPartner } from '../src/engine/rendering/ReplayPartner';
import { OPPONENT_MOTION, receivingFocus } from '../src/engine/session/opponentTimeline';
import { MAX_OPPONENT_SPEED } from '../src/engine/session/courtTravel';
import { homeOrbit, parisHomeOrbit, orbitCamera, panOrbit, rotateOrbit, zoomOrbit } from '../src/match-replay/orbit';
import { parisDemo } from '../src/match-replay/sample';
import { sampleMatch, volleySample } from './fixtures/replay';
import { reconstruct } from '../src/match-replay/timeline';

it('keeps regulation size at the strings and smoothly restores the distance highlight', () => {
  for (const contrast of [false, true]) {
    expect(replayBallScale(1.5, contrast) * 1.34).toBeCloseTo(1);
    expect(replayBallScale(15, contrast)).toBeCloseTo(contrast ? 1.24 : 1);
    for (let i = 1; i <= 100; i++) {
      const delta = replayBallScale(i/10, contrast) - replayBallScale((i-1)/10, contrast);
      expect(delta).toBeGreaterThanOrEqual(0);
      expect(delta).toBeLessThan(.015);
    }
  }
});

const { data } = sampleMatch;
const [first, gap, changedEnds] = data.points;
afterEach(() => vi.restoreAllMocks());

describe('movable court camera', () => {
  it.each(['paris', 'timber-hall', 'covered-grass-arena', 'clay-stadium', 'hard-open-arena'] as const)(
    'includes both players behind the baselines on the %s home view', venue => {
    const rad = Math.PI / 180, aspect = 16 / 9;
    const camera = orbitCamera(venue === 'paris' ? parisHomeOrbit : homeOrbit, aspect, venue);
    const yaw = camera.yaw * rad, pitch = camera.pitch * rad;
    expect(camera.behindBaseline + COURT.halfLength).toBeLessThan(venue === 'paris' ? 18.5 : 20.41);
    expect(camera.eyeHeight).toBeLessThan(9.3);
    for (const z of [-13.45, 13.45]) for (const x of [-4, 4]) for (const y of [0, 2.1]) {
      const dx = x - camera.lateral, dz = z + COURT.halfLength + camera.behindBaseline;
      const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const depth = ahead * Math.cos(pitch) + (y - camera.eyeHeight) * Math.sin(pitch);
      const u = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      const v = (y - camera.eyeHeight) * Math.cos(pitch) - ahead * Math.sin(pitch);
      expect(Math.max(Math.abs(u), aspect * Math.abs(v))).toBeLessThan(depth * Math.tan(camera.fov * rad / 2));
    }
  });

  it('clips the camera ray below indoor lamps and roof beams even at steep elevations', () => {
    for (const elevation of [22, 30, 45, 86]) {
      const view = { x: 0, z: -2, azimuth: -24, elevation, radius: 25 };
      expect(orbitCamera(view, 16/9, 'timber-hall').eyeHeight).toBeLessThan(7.9);
      expect(orbitCamera(view, 16/9, 'covered-grass-arena').eyeHeight).toBeLessThan(7.5);
      expect(orbitCamera(view, 16/9, 'clay-stadium').eyeHeight).toBeLessThan(9.7);
      expect(orbitCamera(view, 16/9, 'hard-open-arena').eyeHeight).toBeGreaterThan(8);
    }
  });

  it('looks at the same target while orbiting and keeps the lens inside the playable venue', () => {
    const before = { ...homeOrbit };
    for (let angle = -400; angle < 450; angle += 11) {
      const orbit = panOrbit(zoomOrbit(rotateOrbit(homeOrbit, angle, angle), 10), 55, -50);
      expect(orbit.azimuth).toBeGreaterThanOrEqual(-180);
      expect(orbit.azimuth).toBeLessThanOrEqual(180);
      expect(orbit.elevation).toBeGreaterThan(0);
      expect(orbit.elevation).toBeLessThan(90);
      expect(zoomOrbit(orbit, .001).radius).toBe(1.5);
      const camera = orbitCamera(orbit, 16 / 9);
      expect(Math.abs(camera.lateral)).toBeLessThanOrEqual(10.30001);
      expect(Math.abs(camera.behindBaseline + COURT.halfLength)).toBeLessThanOrEqual(20.40001);
      expect(camera.eyeHeight).toBeGreaterThan(1);
      expect(camera.eyeHeight).toBeLessThanOrEqual(13.05001);
      const targetZ = orbit.z + COURT.halfLength + camera.behindBaseline;
      expect(Math.atan2(orbit.x - camera.lateral, targetZ) * 180 / Math.PI).toBeCloseTo(camera.yaw, 5);
    }
    expect(homeOrbit).toEqual(before);
  });

  it('keeps both players present if only the hitter is marked, without changing the evidence', () => {
    const sparse = { ...first, shots: first.shots.map(s => ({ ...s, opponentM: null })) };
    for (const viewer of data.players) {
      const timeline = reconstruct(data, sparse, viewer);
      for (const [i, hit] of timeline.hits.entries()) {
        expect(hit.actor === viewer ? hit.opponent : hit.viewer).toBeNull();
        const frame = timeline.frameAt(hit.tMs, 1.8, true, homeOrbit)!;
        expect(frame.motion).toBeTruthy();
        expect(frame.nearMotion).toBeTruthy();
        expect((hit.actor === viewer ? frame.nearMotion : frame.motion)?.event?.index).toBe(i);
      }
    }
  });

  it('can pose a far hitter from the strike without inventing an eye, missing ball or result', () => {
    const sparse = { ...first, shots: first.shots.map(s => s.playerId === 'B'
      ? { ...s, feetM: null } : { ...s, opponentM: null }) };
    const t = first.shots[1].tMs;
    const view = reconstruct(data, sparse, 'A');
    expect(view.hits[1].opponent).toBeNull();
    expect(view.frameAt(t, 1.8, false)?.motion?.event?.index).toBe(1);
    expect(reconstruct(data, sparse, 'B').frameAt(t, 1.8, false)).toBeNull();
    const partial = { ...first, coverage: 'partial' as const, shots: first.shots.slice(0, 2).map((s, i) =>
      i ? { ...s, opponentM: null } : { ...s, track: null }) };
    const empty = reconstruct(data, partial, 'A');
    expect(empty.viewAt(t).feet).toBeNull();
    expect(empty.viewAt(t - 1).ball).toBeNull();
  });

  it('shows a stationary receiver on a lone serve with no recorded return position', () => {
    const serve = { ...first.shots[0], opponentM: null };
    const one: Point = { ...first, coverage: 'partial', shots: [serve] };
    const replay = reconstruct(data, one, serve.playerId);
    const frame = replay.frameAt(serve.tMs, 1.8, false)!;
    expect(frame.estimatedPlayers).toBe(true);
    expect(frame.motion?.root).toEqual({ x: 0, y: 0, z: COURT.halfLength + 1 });
    expect(frame.motion?.event).toBeNull();
    expect(replay.frameAt(serve.tMs + 500, 1.8, false)?.motion).toEqual(frame.motion);
    expect(replay.hits[0].opponent).toBeNull();
    const receiver = data.players.find(p => p !== serve.playerId)!;
    expect(reconstruct(data, one, receiver).frameAt(serve.tMs, 1.8, false)).toBeNull();
  });

  it('uses ball-only evidence for both stock strokes in 3D without creating POVs', () => {
    for (const point of [first, changedEnds]) for (const viewer of data.players) {
      const sparse = { ...point, shots: point.shots.map(s => ({ ...s, feetM: null, opponentM: null })) };
      const replay = reconstruct(data, sparse, viewer);
      const observed = reconstruct(data, point, viewer);
      expect(replay.hasTrack).toBe(true);
      for (const [i, hit] of replay.hits.entries()) {
        expect(replay.viewAt(hit.tMs).feet).toBeNull();
        expect(replay.frameAt(hit.tMs, 1.8, false)).toBeNull();
        const frame = replay.frameAt(hit.tMs, 1.8, true, homeOrbit)!;
        expect(frame.estimatedPlayers).toBe(true);
        expect(frame.motion).toBeTruthy();
        expect(frame.nearMotion).toBeTruthy();
        expect(frame.ball).toEqual(observed.viewAt(hit.tMs).ball);
        const hitter = hit.actor === viewer ? frame.nearMotion : frame.motion;
        expect(hitter?.event?.index).toBe(i);
        expect(hitter?.event?.contactTime).toBe(hit.tMs / 1000);
        expect(hit.viewer).toBeNull();
        expect(hit.opponent).toBeNull();
      }
      for (const missing of [{ ...sparse, nearId: null }, gap,
        { ...sparse, shots: sparse.shots.map(s => ({ ...s, track: null })) }]) {
        const timeline = reconstruct(data, missing, viewer);
        expect(timeline.hasTrack).toBe(false);
        expect(timeline.frameAt(point.shots[0].tMs, 1.8, true, homeOrbit)).toBeNull();
      }
    }
  });

  it('preserves the reviewed clock, trajectory and alternate end through 3D and both POVs', () => {
    for (const p of [first, changedEnds]) for (const viewer of data.players) {
      const timeline = reconstruct(data, p, viewer);
      for (const shot of p.shots) {
        const eye = timeline.frameAt(shot.tMs, 1.7, true)!;
        const orbit = timeline.frameAt(shot.tMs, 1.7, true, homeOrbit)!;
        expect(eye.nearMotion).toBeNull();
        expect(orbit.nearMotion).toBeTruthy();
        expect(orbit.camera).not.toEqual(eye.camera);
        expect(orbit.ball).toEqual(eye.ball);
        expect(orbit.motion).toEqual(eye.motion);
        const player = viewer === shot.playerId ? orbit.nearMotion : orbit.motion;
        expect(player?.event?.contactTime).toBe(shot.tMs / 1000);
        expect(player?.event?.index).toBe(p.shots.indexOf(shot));
        expect(timeline.frameAt(shot.tMs, 1.7, true)).toEqual(eye);
      }
    }
    expect(reconstruct(data, gap, 'A').frameAt(10, 1.7, false, homeOrbit)).toBeNull();
  });
});

// A synthetic wide recovery with a high ball. Two contacts constrain the
// arrival clock. The engine cannot delay a real point to wait for the feet.
const wide: Point = { ...first, coverage: 'partial', startMs: 0, endMs: 5100, shots: [
  { ...first.shots[2], tMs: 800, feetM: [-3, -12], stroke: 'backhand', bounce: null,
    track: { basis: 'estimated', samples: [[800, -3.86, -12, 1.55], [842, -3.65, -11, 1.57]] } },
  { ...first.shots[1], tMs: 2200, opponentM: [-1.9, -12], bounce: null,
    track: { basis: 'estimated', samples: [[2200, -1.1, 12, 1.3], [2250, -.9, 11, 1.4], [3410, 3.7, -11.9, 1.9]] } },
  { ...first.shots[2], tMs: 3420, feetM: [2.9, -12], bounce: null,
    track: { basis: 'estimated', samples: [[3420, 3.8, -12, 1.91], [3480, 3.6, -11, 1.92]] } },
] };
const wideMatch: Match = { ...data, points: [wide] };

it('takes a continuous route across court without flipping hands or sliding into the next hit', () => {
  const track = reconstruct(wideMatch, wide, 'B');
  let previous = track.frameAt(800, 1.7, false)!.motion!;
  for (let ms = 810; ms <= 3420; ms += 10) {
    const next = track.frameAt(ms, 1.7, false)!.motion!;
    expect(next.hand).toBe(previous.hand);
    expect(Math.hypot(previous.root.x - next.root.x, previous.root.z - next.root.z)).toBeLessThanOrEqual(MAX_OPPONENT_SPEED * .01 + .00001);
    previous = next;
  }
  expect(previous.event?.index).toBe(2);
});

it('anchors the actual rigid racket on each side, including high contacts and reverse seeks', async () => {
  const bytes = readFileSync('public' + OPPONENT_MOTION.url);
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(() =>
    new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), ''));
  const far = new OpponentRig(), scene = new Scene();
  await far.load();
  let near!: ReplayPartner;
  await new Promise<void>(resolve => { near = new ReplayPartner(scene, resolve); });
  try {
    expect(near.state).toBe('ready');
    const player = scene.getObjectByName('Near replay player')!;
    expect(scene.getObjectByName('First-person racket')).toBeUndefined();
    expect(scene.getObjectByName('First-person grip')).toBeUndefined();
    expect(player.visible).toBe(false);
    const demo = volleySample.data, serve = demo.points[0];
    const serving = reconstruct(demo, serve, 'A');
    const receiving = reconstruct(demo, serve, 'B');
    // The viewer sees the toss without a second rig. Orbit still follows
    // the modeled palm, and the receiver sees the server's hand.
    const release = serving.frameAt(0, 16 / 9, false)!;
    expect(release.nearMotion).toBeNull();
    expect(release.serviceCue).toBeUndefined();
    expect(receiving.frameAt(0, 16 / 9, false)?.serviceCue).toBe('far');
    expect(near.draw(release)).toBeUndefined();
    expect(release.ball!.y).toBeGreaterThan(1);
    expect(serving.frameAt(160, 16 / 9, false)!.ball!.y).toBeGreaterThan(release.ball!.y);
    const orbit = serving.frameAt(0, 16 / 9, false, homeOrbit)!;
    expect(orbit.serviceCue).toBe('near');
    expect(near.draw(orbit)!.y).toBeGreaterThan(1);
    expect(near.draw(release)).toBeUndefined();
    expect(player.visible).toBe(false);
    expect(serving.frameAt(serve.shots[0].tMs, 16 / 9, false)?.serviceCue).toBeUndefined();
    near.hide();
    for (const match of [data, wideMatch, volleySample.data, parisDemo.data]) for (const point of match.points) for (const viewer of match.players) {
      const timeline = reconstruct(match, point, viewer);
      for (const shot of [...point.shots].reverse()) {
        if (!shot.track) continue;
        const f = timeline.frameAt(shot.tMs, 16 / 9, false, homeOrbit)!;
        far.sampleReplayMotion(f.motion!, f.impact, f.timeSeconds,
          receivingFocus(f.motion!, f.timeSeconds, f.sourceZ < 0 && f.ball || undefined));
        near.draw(f);
        const rig = viewer === shot.playerId ? player : far.group;
        const contact = rig.getObjectByName('RacketContact')!.getWorldPosition(new Vector3());
        expect(contact.distanceTo(new Vector3().copy(f.ball!)), shot.shotId).toBeLessThan(.001);
        expect(player.visible).toBe(true);
        const eye = timeline.frameAt(shot.tMs, 16 / 9, false)!;
        near.draw(eye);
        expect(player.visible).toBe(false);
        expect(eye.nearMotion).toBeNull();
        expect(eye.nearImpact).toBeUndefined();
        expect(eye.motion).toEqual(f.motion);
        expect(eye.ball).toEqual(f.ball);
      }
    }
  } finally { near.dispose(); far.dispose(); }
}, 30_000);

it('keeps the near ball true to size and bounds the distant ball and landing pulse', () => {
  expect(replayBallScale(1, true, 200) * 1.34).toBeCloseTo(1);
  expect(replayBallScale(20, true, 35)).toBeGreaterThan(1.24);
  expect(replayBallScale(20, true, 1000)).toBe(3);
  expect(replayRingScale(1, 0)).toBe(1.25);
  expect(replayRingScale(20, 0, .8)).toBeGreaterThan(replayRingScale(20, 0, 1.78));
  expect(replayRingScale(1000, 0)).toBe(5.5);
  expect(replayRingScale(30, 1) / replayRingScale(30, 0)).toBeCloseTo(1.35);
});
