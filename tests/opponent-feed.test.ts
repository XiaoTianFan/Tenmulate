import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { defaultDrillSettings } from '../src/app/defaults';
import { DRILL_BY_CATEGORY, SHOTS } from '../src/content/bundled';
import { PLAYER_DRILLS } from '../src/content/playerDrills';
import { COURT } from '../src/domain/court';
import { PreviewAudioCursor } from '../src/engine/audio/previewCues';
import { feedBounceCue, spatialSessionCues } from '../src/engine/audio/sessionCues';
import { OpponentRig } from '../src/engine/rendering/OpponentRig';
import { compileSession, type SessionSettings } from '../src/engine/session/compileSession';
import { feedPosition } from '../src/engine/session/feedBall';
import { motionEvent, OPPONENT_MOTION, receivingFocus, sampleOpponentTimeline } from '../src/engine/session/opponentTimeline';
import { compilePracticePreview, ContinuousPracticePreview } from '../src/engine/session/practicePreview';
import { DEFAULT_RETURN_LANDING_ZONE } from '../src/engine/session/returnLandingZone';
import { defaultReturnShot } from '../src/engine/session/returnShot';
import { sessionFlights } from '../src/engine/session/sessionFlights';
import { resolveCourtBounce, SURFACE_PROFILES } from '../src/engine/trajectory/courtBounce';

const quick = DRILL_BY_CATEGORY.get('Quick Rally')!;
const settings: SessionSettings = {
  ...defaultDrillSettings(quick), mode: 'quick-practice', repetitions: 4, workBlockSize: 2, restSeconds: 5,
  shotIntervalSeconds: 5.8, rhythmPercent: 100, movementPercent: 100, variationPercent: 8, timingVariationPercent: 0,
  launchSpeedKmh: 70, spin: 'topspin', spinRateRpm: 1103, surface: 'hard', seed: '18427', opponentHand: 'right',
  practiceShotType: 'groundstroke', landingDepthM: 8.5, opponentPosition: { x: 0, z: 12.9 },
};
const rally = { landingZone: DEFAULT_RETURN_LANDING_ZONE, shot: defaultReturnShot('groundstroke') };
const v = () => new THREE.Vector3();

describe('fresh balls and live returns', () => {
  it('feeds again after a rest and leaves a connected exchange alone', () => {
    const session = compileSession(quick, { ...settings, rally });
    const events = session.repetitions.map(motionEvent);
    expect(events.map(e => !!e.feed)).toEqual([true, false, true, false]);
    expect(events[2].start).toBeGreaterThanOrEqual(session.restPeriods[0].endTime - 1e-7);
    for (const e of events) {
      expect(!!e.incomingContact).toBe(!e.feed);
      const ball = sampleOpponentTimeline(events, e.contactTime - .1)!;
      expect(!!ball.feedBall).toBe(!!e.feed);
      expect(sessionFlights(session, e.contactTime - .1)).toHaveLength(e.feed ? 0 : 1);
      expect(sessionFlights(session, e.contactTime)[0].time).toBeCloseTo(0, 8);
    }
  });

  it('keeps preview boundaries on the correct side of the feed decision', () => {
    for (const connected of [true, false]) {
      const preview = new ContinuousPracticePreview(compilePracticePreview(quick, {
        ...settings, rally: connected ? rally : undefined,
      }, 2));
      const { nextContact } = preview.frame(0);
      expect(Number.isFinite(nextContact)).toBe(true);
      const frame = preview.frame(nextContact - .18);
      const at = sampleOpponentTimeline(frame.events, nextContact - .18)!;
      expect(!!at.event?.feed).toBe(!connected);
      expect(!!at.feedBall).toBe(!connected);
      const hit = preview.frame(nextContact);
      expect(hit.cycle).toBe(1);
      expect(sampleOpponentTimeline(hit.events, nextContact)!.feedBall).toBeUndefined();
      preview.dispose();
    }
  });

  it('gives a new drill point one quiet bounce without adding a racket contact', () => {
    const drill = PLAYER_DRILLS.find(d => d.id === 'baseline-corner-switch')!;
    const session = compileSession(drill, { ...defaultDrillSettings(drill), seed: '18427', repetitions: 2 });
    const events = session.repetitions.map(motionEvent);
    expect(events.map(e => !!e.feed)).toEqual([true, false]);
    const first = events[0], cue = feedBounceCue(first)!;
    const cues = spatialSessionCues(session);
    expect(cues.filter(c => c.time < first.contactTime)).toEqual([cue]);
    expect(cues.filter(c => c.kind === 'contact')).toHaveLength(session.scheduledFlights!.length);
    expect(cue.time).toBeCloseTo(first.contactTime - first.feed!.rise);
    expect(cue.position!.y).toBe(COURT.ballRadius);
    const cursor = new PreviewAudioCursor();
    const looped = feedBounceCue(first, 7)!;
    cursor.seek(looped.time - .04);
    expect(cursor.advanceFlights(looped.time, [], true, looped)).toEqual([looped]);
    expect(cursor.advanceFlights(looped.time + .03, [], true, looped)).toEqual([]);
    expect(cursor.advanceFlights(looped.time - .04, [], true, looped)).toEqual([]);
    expect(cursor.advanceFlights(looped.time, [], false, looped)).toEqual([]);
  });

  it('retains the service toss and the requested interval for repeated feeds', () => {
    for (const serve of [false, true]) {
      const session = compileSession(DRILL_BY_CATEGORY.get(serve ? 'Return Practice' : 'Serve & Volley')!,
        { ...settings, repetitions: 2, practiceShotType: serve ? 'serve' : 'groundstroke',
          launchSpeedKmh: serve ? 170 : 70, spin: 'flat', serveRhythm: 'compact' });
      const [a, b] = session.repetitions.map(motionEvent);
      expect(b.contactTime - a.contactTime).toBeCloseTo(5.8);
      for (const e of [a, b]) {
        expect(!!e.feed).toBe(!serve);
        expect(!!e.tossEnabled).toBe(serve);
        if (serve) expect(e.clip).toBe('serve-compact');
      }
    }
  });
});

describe('hand, bounce and lead foot on the rendered player', () => {
  const rig = new OpponentRig();
  const point = (name: string) => rig.group.getObjectByName(name)!.getWorldPosition(v());
  beforeAll(async () => {
    const bytes = await readFile(new URL(`../public${OPPONENT_MOTION.url}`, import.meta.url));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
    await rig.load();
  });
  afterAll(() => { rig.dispose(); vi.restoreAllMocks(); });

  it.each([
    ['right', 'hard', 1, 'forehand', 'groundstroke', 1.11],
    ['left', 'grass', 3, 'forehand', 'groundstroke', 1.11],
    ['left', 'clay', .5, 'forehand', 'groundstroke', .83],
    ['right', 'clay', 1, 'backhand', 'groundstroke', 1.15],
    ['right', 'hard', 1, 'forehand', 'volley', 1.5],
    ['left', 'hard', 1, 'backhand', 'volley', 1.4],
  ] as const)('joins a %s-handed %s feed at %sx to the %s %s', (opponentHand, surface, motionRate, stroke, family, y) => {
    const e = motionEvent({ index: 0, openingFeed: true, motionRate, startTime: 3, shot: {
      ...SHOTS[0]!, source: { x: 1, y, z: 12.7 }, target: { x: -2, z: -9 }, family, stroke, surface, opponentHand, spin: 'flat',
    } });
    const feed = e.feed!, release = -feed.fall - feed.rise;
    function at(age: number) {
      const t = e.contactTime + age;
      const sample = sampleOpponentTimeline([e], t)!;
      rig.sampleMotion(sample, receivingFocus(sample, t));
      return rig.serviceBall(sample);
    }
    const lead = stroke === 'forehand' ? 'foot_l' : 'foot_r';
    const support = stroke === 'forehand' ? 'foot_r' : 'foot_l';
    const held = v().copy(at(release - 1e-6)!);
    expect(held.distanceTo(point('hand_l'))).toBeLessThan(.12);
    const before = point(lead), plant = point(support);
    expect(held.distanceTo(v().copy(at(release + 1e-6)!))).toBeLessThan(.0001);
    expect(v().copy(at(-feed.rise)!).y).toBeCloseTo(COURT.ballRadius, 7);
    const bounced = resolveCourtBounce({ ...feed.velocity, y: feed.velocity.y - 9.81 * feed.fall },
      { x: 0, y: 0, z: 0 }, SURFACE_PROFILES[surface]);
    expect(feed.rebound).toBeCloseTo(bounced.velocity.y, 5);
    expect(point(lead).y - before.y).toBeGreaterThan(.03);
    expect(point(support).distanceTo(plant)).toBeLessThan(.015);
    expect(v().copy(at(-1e-6)!).distanceTo(e.source)).toBeLessThan(.0001);
    expect(at(0)).toBeNull();
    expect(point(lead).distanceTo(before)).toBeGreaterThan(.13);
    expect(rig.getContactPosition()!.distanceTo(e.source)).toBeLessThan(.002);
    expect(v().copy(at(-feed.rise)!).distanceTo(feedPosition(e, -feed.rise))).toBeLessThan(1e-7);
  });
});
