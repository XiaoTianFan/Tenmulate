import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { defaultDrillSettings } from '../src/app/defaults';
import { SHOTS } from '../src/content/bundled';
import { PLAYER_DRILLS } from '../src/content/playerDrills';
import type { OpponentBall } from '../src/content/types';
import { OpponentRig } from '../src/engine/rendering/OpponentRig';
import { compileSession } from '../src/engine/session/compileSession';
import { horizontalDistance, planRecovery } from '../src/engine/session/opponentRecovery';
import { motionEvent, OPPONENT_MOTION, receivingFocus, sampleOpponentTimeline } from '../src/engine/session/opponentTimeline';
import { sessionFlights } from '../src/engine/session/sessionFlights';
import { sampleTrajectoryAt } from '../src/engine/trajectory/physics';

function exchange(id: string, bounceFactor: number, reply: Partial<OpponentBall> = {}) {
  const source = PLAYER_DRILLS.find(d => d.id === id)!;
  const first = source.events[0]!;
  const drill = { ...source, events: [
    { ...first, ball: { ...first.ball, bounceFactor }, opponentReturn: {
      ...first.opponentReturn, ball: { ...first.opponentReturn.ball, family: 'groundstroke' as const, ...reply },
    } }, ...source.events.slice(1),
  ] };
  const session = compileSession(drill, { ...defaultDrillSettings(drill), seed: '18427', repetitions: 2 });
  expect(session.planningIssues).toEqual([]);
  const events = session.repetitions.map(motionEvent);
  const hit = events[1]!;
  const at = (dt: number) => sampleOpponentTimeline(events, hit.contactTime + dt)!;
  const incoming = session.scheduledFlights!.find(f => f.owner === 'player')!.trajectory;
  expect(incoming.samples.at(-1)!.position).toEqual(hit.source);
  expect(hit.incomingContact!.netPoint).toEqual(incoming.events.find(e => e.type === 'net-crossing')!.position);
  return { session, at, hit, incoming };
}

describe('contact selection through the last plant', () => {
  const rig = new OpponentRig();
  const object = (name: string) => rig.group.getObjectByName(name)!;
  const point = (name: string) => object(name).getWorldPosition(new THREE.Vector3());
  const headForward = new THREE.Vector3(0, 0, 1);
  const up = new THREE.Vector3(0, 1, 0);
  beforeAll(async () => {
    const bytes = await readFile(new URL(`../public${OPPONENT_MOTION.url}`, import.meta.url));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    // Recover forward from the skin's bind frame, independent of the
    // animated neck or the world rotation of the player's root.
    let found = false;
    gltf.scene.traverse(mesh => {
      if (found || !(mesh instanceof THREE.SkinnedMesh)) return;
      const i = mesh.skeleton.bones.findIndex(b => b.name === 'Head');
      if (i >= 0) { headForward.transformDirection(mesh.skeleton.boneInverses[i]!); found = true; }
    });
    expect(found).toBe(true);
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
    await rig.load();
  });
  afterAll(() => { rig.dispose(); vi.restoreAllMocks(); });

  it.each([
    { bounce: .7, clock: 'auto' as const, clip: 'backhand', minimum: .65 },
    { bounce: .6, clock: 'auto' as const, clip: 'backhand-slice', minimum: .34 },
    { bounce: .6, clock: 'apex' as const, clip: 'backhand', minimum: .34 },
  ])('balances the $clip at $bounce restitution on the $clock clock', ({ bounce, clock, clip, minimum }) => {
    const { hit, session, at, incoming } = exchange('net-half-volley', bounce, { contactTiming: clock });
    const outgoing = session.repetitions[1]!;
    expect(hit.clip).toBe(clip);
    expect(hit.source.y).toBeGreaterThanOrEqual(minimum);
    if (bounce === .6) expect(hit.source.y).toBeLessThan(.39);
    expect(outgoing.shot.spin).toBe(clip === 'backhand-slice' ? 'slice' : 'flat');
    expect(outgoing.trajectory.intent.spin).toBe(outgoing.shot.spin);
    expect(outgoing.trajectory.intent.source).toEqual(hit.source);
    expect(incoming.intent.bounceFactor).toBeCloseTo(bounce);
    const tilt = (dt: number) => {
      const pose = at(dt);
      rig.sampleMotion(pose, receivingFocus(pose, hit.contactTime + dt));
      const hips = point('pelvis');
      const shoulders = point('upperarm_l').lerp(point('upperarm_r'), .5);
      const axis = shoulders.clone().sub(hips);
      const feet = [point('foot_l').x, point('foot_r').x];
      const centre = hips.lerp(shoulders, .37).x;
      expect(centre).toBeGreaterThan(Math.min(...feet) - .055);
      expect(centre).toBeLessThan(Math.max(...feet) + .055);
      return THREE.MathUtils.radToDeg(axis.angleTo(up));
    };
    const atHit = tilt(0);
    expect(point('RacketContact').distanceTo(hit.source)).toBeLessThan(.002);
    const height = point('Head').y;
    for (let i = -18; i <= 22; ++i) {
      const angle = tilt(i / 100);
      expect(angle).toBeLessThan(27);
      if (i >= 0) {
        expect(angle).toBeGreaterThan(atHit - 5);
        expect(point('Head').y - height).toBeLessThan(.19);
      }
    }
    if (minimum === .65) {
      // Carry the lean into the wrap. Release the front foot before
      // the next push, so recovery does not force a second squat.
      expect(tilt(.25)).toBeGreaterThan(atHit - 3);
      const wrap = point('Head').y;
      expect(wrap - height).toBeLessThan(.08);
      let last = wrap;
      for (let i = 26; i <= 52; ++i) {
        rig.sampleMotion(at(i / 100));
        const y = point('Head').y;
        expect(y).toBeGreaterThan(wrap - .015);
        expect(Math.abs(y - last)).toBeLessThan(.01);
        last = y;
      }
    }
    rig.sampleMotion(at(.48));
    expect(point('Head').y).toBeGreaterThan(height + .03);
  });

  it('prepares a wide forehand on the correct wing while watching the incoming ball', () => {
    const { hit, session, at } = exchange('quick-rally', .6);
    const incoming = hit.incomingContact!;
    const leg = at(0).approach!;
    expect(incoming.practiceLaneX).toBeUndefined();
    expect(hit.clip).toBe('forehand');
    expect(hit.source.x - leg.from.x).toBeGreaterThan(2);
    expect(horizontalDistance(leg.to, leg.from)).toBeLessThan(1.4);
    const head = object('Head');
    for (let t = incoming.netTime!; t < hit.contactTime - .24; t += 1 / 50) {
      const pose = at(t - hit.contactTime);
      expect((pose.event ?? pose.upperBody?.event)?.clip).toBe('forehand');
      const flight = sessionFlights(session, t)[0]!;
      const ball = sampleTrajectoryAt(flight.trajectory, flight.time, false);
      rig.sampleMotion(pose, receivingFocus(pose, t, ball));
      const chest = point('upperarm_l').lerp(point('upperarm_r'), .5);
      const line = point('upperarm_r').sub(point('upperarm_l'));
      const front = up.clone().cross(line).normalize();
      expect(front.x).toBeGreaterThan(.88);
      expect(point('RacketContact').sub(chest).dot(front)).toBeGreaterThan(.28);
      const gaze = headForward.clone().transformDirection(head.matrixWorld);
      const sight = new THREE.Vector3().copy(ball).sub(point('Head'));
      expect(gaze.angleTo(sight)).toBeLessThan(THREE.MathUtils.degToRad(10));
    }
    rig.sampleMotion(at(0));
    expect(point('RacketContact').distanceTo(hit.source)).toBeLessThan(.002);
    expect(point('foot_l').z).toBeLessThan(point('foot_r').z - .6);
    expect(point('foot_l').x).toBeGreaterThan(point('foot_r').x + .06);
  });

  it.each([
    { move: 'back out of a closed plant', stroke: 'backhand', spin: 'topspin',
      origin: [-.68, 13.51], ball: [-1.54, .86, 10.77], target: [-3.31, -10.1], duration: 3.09, rate: 1, pace: .58 },
    { move: 'close on a forehand with fast feet', stroke: 'forehand', spin: 'topspin',
      origin: [0, 13.26], ball: [-2.58, .825, 11.27], target: [-2, -5.8], duration: 1.53, rate: .78, pace: 1.98 },
    { move: 'reach a running diagonal slice', stroke: 'backhand', spin: 'slice',
      origin: [-.93, 13.44], ball: [-1.545, .7265, 10.04], target: [-.06, -8.07], duration: 2.275, rate: .78, pace: 1 },
  ] as const)('keeps both legs aligned when asked to $move for either hand', scene => {
    for (const hand of ['left', 'right'] as const) {
      const sign = hand === 'left' ? 1 : -1;
      const { origin, ball, target, stroke, spin, rate, pace, duration } = scene;
      const event = motionEvent({ index: 0, startTime: 4, motionRate: rate, movementRate: pace,
        previewOrigin: { x: sign * origin[0], y: 0, z: origin[1] },
        incomingContact: { releaseTime: 4 - duration, netTime: 4 - .6 * duration, contactTime: 4, phase: 'descent' },
        shot: { ...SHOTS[0]!, family: 'groundstroke', stroke, spin, opponentHand: hand,
          source: { x: sign * ball[0], y: ball[1], z: ball[2] }, target: { x: sign * target[0], z: target[1] } } });
      const events = [event];
      let minStance = Infinity, minKnees = Infinity;
      for (let i = -70; i <= 88; ++i) {
        const pose = sampleOpponentTimeline(events, event.contactTime + i / 100)!;
        rig.sampleMotion(pose);
        const belt = point('thigh_r').sub(point('thigh_l')).setY(0).normalize();
        minStance = Math.min(minStance, point('foot_r').sub(point('foot_l')).setY(0).length());
        minKnees = Math.min(minKnees, point('calf_r').sub(point('calf_l')).dot(belt));
        if (!i) {
          expect(point('RacketContact').distanceTo(event.source)).toBeLessThan(.002);
          if (spin === 'slice') expect(pose.movement!.speed).toBeGreaterThan(1);
          if (pace < 1) expect(pose.event!.stance!.kind).toBe('closed');
        }
      }
      expect(minStance).toBeGreaterThan(.39);
      expect(minKnees).toBeGreaterThan(.1);
    }
  });

  it.each(['right', 'left'] as const)('keeps the same shoes planted through a switch from the %s hand', hand => {
    const sign = hand === 'left' ? -1 : 1;
    const pace = { motionRate: 1.52, movementRate: 1.2 };
    const base = { ...SHOTS[0]!, family: 'groundstroke' as const, stroke: 'forehand' as const };
    const feed = motionEvent({ ...pace, index: 0, startTime: 3, recoveryPolicy: 'direct',
      shot: { ...base, opponentHand: hand, spin: 'topspin',
        source: { x: 1.09 * sign, y: 1.05, z: 12.06 }, target: { x: -1.48 * sign, z: -2.8 } } });
    // The first return continues directly from the feed. With more
    // time the second case uses a separate recovery and split.
    for (const contact of [5.88, 6.7]) {
      const hit = motionEvent({ ...pace, index: 1, startTime: contact, recoveryPolicy: 'recover',
        incomingContact: { releaseTime: 4.55, netTime: 4.99, contactTime: contact, phase: 'rise' },
        shot: { ...base, spin: 'flat', opponentHand: hand === 'right' ? 'left' : 'right',
          source: { x: -2.96 * sign, y: .685, z: 10.65 }, target: { x: -2.26 * sign, z: -8.36 } } });
      const events = [feed, hit];
      const plan = planRecovery(feed, hit);
      expect(plan.reception).toBe(contact < 6 ? 'continue' : 'react');
      const read = (time: number) => {
        const sample = sampleOpponentTimeline(events, time)!;
        rig.sampleMotion(sample);
        // Reflection changes bone names. Compare the same physical shoe.
        const [left, right] = sample.hand === 'left' ? ['r', 'l'] : ['l', 'r'];
        return { left: point('foot_' + left), right: point('foot_' + right), racket: point('RacketContact') };
      };
      let last = read(feed.contactTime);
      for (let i = 1; i <= 200; i++) {
        const pose = read(feed.contactTime + i / 100);
        expect(pose.left.distanceTo(last.left)).toBeLessThan(.105);
        expect(pose.right.distanceTo(last.right)).toBeLessThan(.105);
        expect(pose.left.clone().sub(pose.right).setY(0).length()).toBeGreaterThan(.39);
        last = pose;
      }
      const from = read(plan.splitStart - .001), to = read(plan.splitStart);
      expect(from.racket.distanceTo(to.racket)).toBeLessThan(.025);
      expect(read(contact).racket.distanceTo(hit.source)).toBeLessThan(.002);
    }
  });

  it('sets up for a prescribed backhand in the known feed lane before the split', () => {
    const { hit, at } = exchange('quick-rally', .6, { stroke: 'backhand' });
    const incoming = hit.incomingContact!, leg = at(0).approach!;
    expect(hit.clip).toBe('backhand');
    // The split is due before the full reset. Cover the known feed lane
    // in the available time without waiting for a sampled bounce.
    expect(incoming.practiceLaneX).toBeCloseTo(2.6, 5);
    expect(leg.from.x).toBeGreaterThan(incoming.practiceLaneX!);
    expect(leg.from.x).toBeGreaterThan(hit.source.x);
    expect(horizontalDistance(leg.to, leg.from)).toBeLessThan(1);
    expect(at(incoming.netTime! - hit.contactTime).upperBody?.clip).toBe(hit.clip);
  });
});
