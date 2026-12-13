import { describe, expect, it } from 'vitest';
import { DRILL_BY_CATEGORY } from '../src/content/bundled';
import { DEFAULT_CAMERA, defaultDrillSettings } from '../src/app/defaults';
import { cameraRotationRadians, wrapCameraAngle } from '../src/domain/camera';
import { COURT } from '../src/domain/court';
import { QUICK_PRACTICE_VIEWS, OVERHEAD_PRACTICE_OPPONENT } from '../src/domain/practiceViews';
import { PerspectiveCamera, Vector3 } from 'three';
import { compileSession, type SessionSettings } from '../src/engine/session/compileSession';
import { sampleCameraTimeline, scaleCameraTimeline } from '../src/engine/session/cameraTimeline';
import { practiceCameraPhase, practiceCameraTimeline } from '../src/engine/session/practiceCamera';
import { TENNIS_CAMERA } from '../src/engine/session/tennisCamera';
import { motionEvent, sampleOpponentTimeline } from '../src/engine/session/opponentTimeline';
import { compilePracticePreview, ContinuousPracticePreview, preparePreviewBatch } from '../src/engine/session/practicePreview';
import { sessionFlights } from '../src/engine/session/sessionFlights';
import { defaultReturnShot } from '../src/engine/session/returnShot';
import { DEFAULT_RETURN_LANDING_ZONE } from '../src/engine/session/returnLandingZone';
import { sampleTrajectoryAt } from '../src/engine/trajectory/physics';
import { PRACTICE_SHOT_PROFILES } from '../src/engine/trajectory/practiceProfiles';

const drill = DRILL_BY_CATEGORY.get('Quick Rally')!;
const anchor = { ...DEFAULT_CAMERA, lateral: -.5, behindBaseline: 2.6, yaw: 1.2, fov: 72 };
const settings: SessionSettings = {
  ...defaultDrillSettings(drill), repetitions: 3, workBlockSize: 3, restSeconds: 0,
  mode: 'quick-practice', shotIntervalSeconds: 4, seed: 'camera-track', camera: anchor,
  practiceShotType: 'groundstroke', opponentPosition: { x: 0, z: 12.9 }, landingDepthM: 9, launchSpeedKmh: 74,
  rally: { landingZone: DEFAULT_RETURN_LANDING_ZONE, shot: defaultReturnShot('groundstroke') },
};
const opponent = { x: 1.48, y: 0, z: 12.2 };

describe('anchored Quick Practice camera', () => {
  const session = compileSession(drill, settings);
  const timeline = session.cameraTimeline, track = timeline.practice!;
  const sample = (t: number) => sampleCameraTimeline(timeline, t, opponent, 4 / 3);

  it('uses the resolved player hit, settles and recovers without moving the configured anchor', () => {
    expect(track.feeds).toHaveLength(3);
    expect(sample(0)).toEqual(anchor);
    const positions = new Set<string>();
    for (const [i, feed] of track.feeds.entries()) {
      const rep = session.repetitions[i]!;
      expect(feed.incoming).toBe(rep.trajectory);
      expect(feed.outgoing).toBe(rep.rallyReturn!.trajectory);
      expect(feed.contactAt).toBe(rep.startTime + rep.rallyReturn!.contactTime);
      expect(feed.contact).toEqual(rep.rallyReturn!.trajectory.intent.source);
      expect(practiceCameraPhase(track, feed.startTime)).toBe('split');
      expect(sample(feed.startTime).eyeHeight).toBeLessThan(anchor.eyeHeight);
      expect(sample(feed.reactAt)).toMatchObject(feed.ready);
      expect(practiceCameraPhase(track, feed.reactAt + .01)).toBe('receive');
      expect(practiceCameraPhase(track, feed.contactAt)).toBe('settle');
      expect(sample(feed.contactAt)).toMatchObject(feed.strike);
      expect(sample(feed.contactAt + .05)).toMatchObject(feed.strike);
      expect(practiceCameraPhase(track, feed.recoverAt + .01)).toBe('recover');
      positions.add(JSON.stringify(feed.strike));
    }
    expect(positions.size).toBeGreaterThan(1);
    expect(track.feeds.at(-1)!.recovery).toEqual({ lateral: anchor.lateral, behindBaseline: anchor.behindBaseline });
    expect(timeline.initial).toEqual(anchor);
  });

  it('uses both bounce and strike geometry, revealing neither before reaction', () => {
    const rep = session.repetitions[0]!, reply = rep.rallyReturn!, { startTime, trajectory } = rep;
    const feed = track.feeds[0]!;
    const changedLanding = practiceCameraTimeline([{ ...rep, trajectory: { ...trajectory, events: trajectory.events.map(e =>
      e.type === 'bounce' ? { ...e, position: { ...e.position, x: e.position.x + .7, z: e.position.z + .8 } } : e) } }], anchor);
    const changedStrike = practiceCameraTimeline([{ ...rep, rallyReturn: { ...reply, trajectory: { ...reply.trajectory,
      intent: { ...reply.trajectory.intent, source: { ...feed.contact, x: feed.contact.x + 1 } } } } }], anchor);
    for (const alternative of [changedLanding, changedStrike]) {
      for (const t of [0, startTime - .4, startTime, feed.reactAt]) {
        expect(sampleCameraTimeline(alternative, t, opponent, 4 / 3)).toEqual(sample(t));
      }
      expect(alternative.practice!.feeds[0]!.strike).not.toEqual(feed.strike);
    }
  });

  it('releases an unreturned ball near the receiver plane without following it behind the baseline', () => {
    const rep = session.repetitions[0]!;
    const missed = { ...rep, rallyReturn: undefined,
      reachability: { ...rep.reachability, reachable: false, contact: null, reason: 'outside-coverage' as const } };
    const miss = practiceCameraTimeline([missed], anchor);
    const feed = miss.practice!.feeds[0]!;
    const plane = rep.trajectory.events.find(event => event.type === 'receiver-plane')!;
    expect(feed.contact).toEqual(plane.position);
    expect(feed.contactAt).toBe(rep.startTime + plane.time);
    expect(feed.outgoing).toBeUndefined();
    const watch = sampleCameraTimeline(miss, feed.recoveredAt + .1, opponent);
    expect(watch.lateral).toBe(anchor.lateral);
    expect(watch.behindBaseline).toBe(anchor.behindBaseline);
    for (let t = feed.startTime; t < feed.recoveredAt + .5; t += .02) {
      const view = sampleCameraTimeline(miss, t, opponent);
      expect(Math.abs(wrapCameraAngle(view.yaw - anchor.yaw))).toBeLessThan(anchor.fov / 2);
    }
  });

  it('keeps live zoom and look offsets, seeks deterministically and respects zero and partial motion', () => {
    const t = track.feeds[0]!.contactAt;
    const manual = { ...anchor, yaw: 179, pitch: 5, fov: 83 };
    const view = (scale: number, time: number) => sampleCameraTimeline(timeline, time, opponent, 4 / 3, manual, scale);
    const full = view(1, t);
    const half = view(.5, t);
    expect(full.fov).toBe(manual.fov);
    expect(half.lateral).toBeCloseTo((manual.lateral + full.lateral) / 2, 10);
    expect(wrapCameraAngle(half.yaw - manual.yaw)).toBeCloseTo(wrapCameraAngle(full.yaw - manual.yaw) * .5, 9);
    expect(view(0, t)).toEqual(manual);
    expect(half).toEqual(sampleCameraTimeline(scaleCameraTimeline(timeline, .5), t, opponent, 4 / 3, manual));
    expect(timeline.practice!.motionScale).toBe(1);
    const alt = sampleCameraTimeline(timeline, t, opponent, 4 / 3, { ...manual, yaw: -176, pitch: 2 });
    expect(wrapCameraAngle(alt.yaw - full.yaw)).toBeCloseTo(5, 9);
    expect(alt.pitch - full.pitch).toBeCloseTo(-3, 9);
    for (const time of [0, t - 1, t + 8, session.duration, t - .01]) expect(view(1, time).fov).toBe(manual.fov);
    expect(view(1, t)).toEqual(full);
    expect(sampleCameraTimeline(structuredClone(timeline), t, opponent, 4 / 3)).toEqual(sample(t));
  });
});

const overhead = DRILL_BY_CATEGORY.get('Net & Overhead')!;
const profile = PRACTICE_SHOT_PROFILES.lob;
const lobs: SessionSettings = {
  ...defaultDrillSettings(overhead), repetitions: 5, workBlockSize: 5, restSeconds: 0, seed: 'rapid-lobs',
  mode: 'quick-practice', shotIntervalSeconds: 1.5, rhythmPercent: 140, movementPercent: 140,
  opponentPosition: OVERHEAD_PRACTICE_OPPONENT, camera: QUICK_PRACTICE_VIEWS.overhead, practiceShotType: 'lob',
  launchSpeedKmh: profile.defaultLaunchSpeedKmh, landingDepthM: profile.defaultLandingDepthM, spin: profile.defaultSpin,
  practiceReturn: { type: 'overhead', landingZone: DEFAULT_RETURN_LANDING_ZONE },
};

it('infers the overhead view with a position-only preview and bounds deliberate pitch offsets', () => {
  const { eyeHeight, lateral, behindBaseline } = QUICK_PRACTICE_VIEWS.overhead;
  const { cameraTimeline: track } = compileSession(overhead, {
    ...lobs, repetitions: 1, camera: { eyeHeight, lateral, behindBaseline },
  });
  expect(track.initial).toEqual(QUICK_PRACTICE_VIEWS.overhead);
  const hit = track.practice!.feeds[0]!.contactAt;
  const camera = { ...track.initial, pitch: 85 };
  expect(sampleCameraTimeline(track, hit, opponent, 4 / 3, camera).pitch).toBeLessThanOrEqual(85);
  expect(sampleCameraTimeline(track, hit, opponent, 4 / 3, camera, 0)).toEqual(camera);
});

it.each([[drill, settings], [overhead, lobs]] as const)('continues the $category camera across fitted batches, eviction and rewind', (definition, config) => {
  const initial = compilePracticePreview(definition, config, 3);
  const previewNext = preparePreviewBatch({ drill: definition, settings: config, last: initial.repetitions.at(-1)!, cycle: 1 }, 3);
  const next = previewNext.next;
  expect(next.cameraTimeline.practice!.feeds.map(f => f.startTime)).toEqual(next.repetitions.map(r => r.startTime));
  const preview = new ContinuousPracticePreview({ ...initial, previewNext });
  const start = preview.frame(0);
  const original = sampleCameraTimeline(start.cameraTimeline, start.nextContact + .6, opponent);
  let before = start;
  for (let i = 0; i < 3; i++) {
    const seam = before.nextContact;
    const after = preview.frame(seam);
    const feeds = after.cameraTimeline.practice!.feeds;
    expect(feeds.length).toBeLessThanOrEqual(18);
    expect(feeds.map(f => f.startTime)).toEqual(after.events.map(e => e.contactTime));
    expect(feeds.find(f => f.startTime === seam)?.incoming).toBe(after.repetition.trajectory);
    for (const offset of [-.17, -.002, 0, .11, .57]) {
      const t = seam + offset;
      const root = sampleOpponentTimeline(after.events, t)?.root;
      expect(sampleCameraTimeline(after.cameraTimeline, t, root)).toEqual(sampleCameraTimeline(before.cameraTimeline, t, root));
    }
    before = after;
  }
  const rewind = preview.frame(0);
  expect(rewind.cycle).toBe(0);
  expect(sampleCameraTimeline(rewind.cameraTimeline, start.nextContact + .6, opponent)).toEqual(original);
  preview.dispose();
});

const deepLob: SessionSettings = {
  ...lobs, seed: '123702', shotIntervalSeconds: 5, rhythmPercent: 100, movementPercent: 100,
  variationPercent: 13, timingVariationPercent: 0, landingZone: { width: 6.1, depth: 4.1 },
  landingDepthM: 9.3, launchSpeedKmh: 52, spin: 'topspin', spinRateRpm: 1199, bounceFactor: 1,
  opponentHand: 'right', trajectoryMode: 'natural', aimDirectionDeg: 0, practiceStroke: 'auto', surface: 'hard',
};

it.each([[drill, settings], [overhead, lobs], [overhead, deepLob]] as const)('frames the ball and opponent with bounded travel in $category (case %#)', (definition, config) => {
  const session = compileSession(definition, config);
  const motion = session.repetitions.map(motionEvent);
  const timeline = session.cameraTimeline;
  if (config === deepLob) {
    // A lob over ten metres high used to disappear above the scoreboard.
    const feed = timeline.practice!.feeds[0]!;
    expect(Math.max(...feed.incoming.samples.map(p => p.position.y))).toBeGreaterThan(10);
    expect(feed.settleAt).toBeLessThan(feed.contactAt - .5);
    expect(feed.strike.behindBaseline).toBeGreaterThan(0);
  }
  const camera = new PerspectiveCamera(), point = new Vector3();
  const visible = (p: { x: number; y: number; z: number }) => {
    point.copy(p).project(camera);
    return Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) < 1;
  };
  const dt = 1 / 120;
  for (const aspect of [3 / 4, 4 / 3, 1180 / 820, 16 / 9]) {
    let previous = sampleCameraTimeline(timeline, 0), vx = 0, vz = 0;
    let count = 0, both = 0, speed = 0, acceleration = 0, turn = 0, tilt = 0;
    camera.aspect = aspect;
    camera.fov = 360 / Math.PI * Math.atan(Math.tan(previous.fov * Math.PI / 360) / aspect);
    camera.updateProjectionMatrix();
    for (let t = dt; t < session.duration; t += dt) {
      const root = sampleOpponentTimeline(motion, t)!.root;
      const view = sampleCameraTimeline(timeline, t, root, aspect);
      const dx = (view.lateral - previous.lateral) / dt, dz = (view.behindBaseline - previous.behindBaseline) / dt;
      speed = Math.max(speed, Math.hypot(dx, dz));
      acceleration = Math.max(acceleration, Math.hypot(dx - vx, dz - vz) / dt);
      turn = Math.max(turn, Math.abs(wrapCameraAngle(view.yaw - previous.yaw)) / dt);
      tilt = Math.max(tilt, Math.abs(view.pitch - previous.pitch) / dt);
      previous = view; vx = dx; vz = dz;
      const flight = sessionFlights(session, t)[0];
      if (!flight) continue;
      camera.position.set(view.lateral, view.eyeHeight, -(COURT.halfLength + view.behindBaseline));
      const rotation = cameraRotationRadians(view);
      camera.rotation.set(rotation.pitch, rotation.yaw, 0, 'YXZ');
      camera.updateMatrixWorld();
      count++;
      if (visible({ ...root, y: 1.88 }) && visible({ ...root, y: .02 }) &&
        visible(sampleTrajectoryAt(flight.trajectory, flight.time, false))) both++;
    }
    expect(speed).toBeLessThanOrEqual(TENNIS_CAMERA.maxSpeed);
    expect(acceleration).toBeLessThanOrEqual(TENNIS_CAMERA.maxAcceleration);
    expect(turn).toBeLessThan(TENNIS_CAMERA.turnSpeed);
    expect(tilt).toBeLessThan(TENNIS_CAMERA.turnSpeed);
    const minimum = aspect > 1.6 ? .88 : config === deepLob ? .99 : .94;
    expect(both / count, `frame coverage at aspect ${aspect}`).toBeGreaterThan(minimum);
  }
});
