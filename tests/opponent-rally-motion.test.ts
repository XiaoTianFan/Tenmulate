import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PLAYER_DRILLS } from '../src/content/playerDrills';
import { ballDefaults, farZone, receivingZone } from '../src/content/playerShots';
import { SHOTS } from '../src/content/bundled';
import { OpponentRig } from '../src/engine/rendering/OpponentRig';
import { compileSession, type SessionSettings } from '../src/engine/session/compileSession';
import { courtTravel, reachableDistance, sampleCourtTravel, travelPeaks } from '../src/engine/session/courtTravel';
import { horizontalDistance, movementRelease, planRecovery, receivingBase, sampleTravel,
  MAX_OPPONENT_SPEED, MAX_TRAVEL_ACCELERATION } from '../src/engine/session/opponentMovement';
import { resolveOpponentStroke } from '../src/engine/session/opponentStroke';
import { motionEvent, OPPONENT_MOTION, receivingFocus, sampleOpponentTimeline, type MotionEvent, type MotionRepetition } from '../src/engine/session/opponentTimeline';
import { sessionFlights } from '../src/engine/session/sessionFlights';
import { sampleTrajectoryAt } from '../src/engine/trajectory/physics';

const settings: SessionSettings = { mode: 'drill', repetitions: 3, workBlockSize: 6, restSeconds: 0, shotIntervalSeconds: 5,
  rhythmPercent: 100, movementPercent: 100, variationPercent: 8, timingVariationPercent: 0, launchSpeedKmh: 70,
  spin: 'topspin', spinRateRpm: 1103, surface: 'hard', seed: '18427', opponentHand: 'right', serveRhythm: 'normal' };

const stroke = (index: number, x: number, z = 13): MotionRepetition => ({
  index, startTime: 3 + index * 4, recoveryPolicy: 'auto',
  shot: { ...SHOTS[0]!, family: 'groundstroke', stroke: 'forehand', opponentHand: 'right', spin: 'topspin',
    source: { x, y: 1.1, z }, target: { x: 0, z: -9 } },
  incomingContact: index ? { releaseTime: 4.9, netTime: 5.53, bounceTime: 6.4, contactTime: 7, phase: 'descent' } : undefined,
});

describe('committed court movement', () => {
  it('decides at the recovered base and makes space on the chosen side before swinging', () => {
    const first = stroke(0, 4);
    const a = motionEvent(first), base = receivingBase(a, 4.9).center;
    expect(a.root.x - base.x).toBeGreaterThan(1.8);
    // On the backhand side of the old position, forehand side after recovery.
    const easy = resolveOpponentStroke(first, stroke(1, base.x + 1));
    expect(easy.shot.stroke).toBe('forehand');
    expect(resolveOpponentStroke(first, stroke(1, base.x - 1)).shot.stroke).toBe('backhand');
    const around = resolveOpponentStroke(first, stroke(1, base.x - .08));
    const b = motionEvent(around), plan = planRecovery(a, b);
    expect(b.clip).toBe('forehand');
    expect(b.root.x).toBeLessThan(b.source.x - .7);
    expect(plan.center).toEqual(base);
    const other = motionEvent(resolveOpponentStroke(first, stroke(1, base.x + 1), 'backhand'));
    // A different next shot cannot change the recovery before the player hits.
    expect(planRecovery(a, other).recover).toEqual(plan.recover);
    let last = Infinity;
    for (let t = b.incomingContact!.netTime!; t < b.start; t += 1 / 60) {
      const pose = sampleOpponentTimeline([a, b], t)!;
      expect(pose.upperBody?.clip).toBe('forehand');
      expect(pose.root.x).toBeLessThanOrEqual(last);
      expect(pose.root.x).toBeGreaterThanOrEqual(b.root.x - 1e-7);
      last = pose.root.x;
    }
    expect(other.clip).toBe('backhand');
  });

  it('finishes the unit turn even on a stationary body ball and in the single-shot editor preview', () => {
    const a = motionEvent(stroke(0, 1)), b = motionEvent(stroke(1, 1));
    const base = receivingBase(a, 4.9).center, reply = { ...b, root: base };
    const plan = planRecovery(a, reply);
    expect(plan.approach!.from).toEqual(plan.approach!.to);
    for (const events of [[a, reply], [b]]) {
      const turn = sampleOpponentTimeline(events, b.incomingContact!.netTime!)!;
      expect(turn.upperBody).toMatchObject({ phase: 'prepare', clip: 'forehand', weight: 1, support: 0 });
      expect(turn.layers[0]!.time).toBeGreaterThan(.25);
      expect(turn.layers[0]!.time).toBeLessThan(b.entryTime!);
      expect(turn.legLayers!.some(l => l.clip === 'forehand')).toBe(false);
      expect(sampleOpponentTimeline(events, b.start - 1e-6)!.layers[0]!.time).toBeCloseTo(b.entryTime!, 5);
    }
  });

  it('respects an inherited movement pace when waiting on a near ball', () => {
    const first = motionEvent({ ...stroke(0, 1), movementRate: .5 });
    const next = motionEvent(stroke(1, 1)), base = receivingBase(first, 4.9).center;
    const reply = { ...next, root: { ...base, x: base.x + .7 } };
    const inherited = planRecovery(first, reply).approach!;
    const explicit = planRecovery(first, { ...reply, movementRate: .5 }).approach!;
    for (let i = 0; i <= 40; ++i) {
      const time = inherited.start + (inherited.end - inherited.start) * i / 40;
      const sample = sampleTravel(inherited, time, 'right');
      expect(sample.movement!.speed).toBeLessThanOrEqual(1 + 1e-7);
      expect(sample.root).toEqual(sampleTravel(explicit, time, 'right').root);
    }
  });

  it('backpedals on retreats and allows a turn away only to chase a deep lob from the forecourt', () => {
    const incoming = motionEvent(stroke(1, 1, 13));
    for (const fromNet of [true, false]) for (const fromLob of [true, false]) {
      const a = motionEvent(stroke(0, 1, fromNet ? 4 : 11));
      const b = { ...incoming, root: { x: 0, y: 0, z: 16 }, start: 8.9, contactTime: 9.16,
        incomingContact: { ...incoming.incomingContact!, fromLob, contactTime: 9.16 } };
      const route = planRecovery(a, b), leg = route.approach ?? route.recover;
      const pose = sampleTravel(leg, (leg.start + leg.end) / 2, 'right');
      if (fromLob && fromNet) {
        expect(pose.movement!.pattern).toBe('lob-chase');
        expect(Math.cos(pose.yaw)).toBeGreaterThan(0);
      } else {
        expect(pose.movement!.pattern).toBe('backpedal');
        expect(Math.cos(pose.yaw)).toBeLessThan(-.9);
        expect(pose.layers.some(l => l.clip === 'run-forward')).toBe(false);
      }
    }
  });

  it('splits on the move when a serve is followed by an approach volley', () => {
    const serve = stroke(0, 2);
    const a = motionEvent({ ...serve, shot: { ...serve.shot, family: 'serve' } });
    const reply = stroke(1, -1, 4);
    const b = motionEvent({ ...reply, shot: { ...reply.shot, family: 'volley', stroke: 'backhand' } });
    const plan = planRecovery(a, b);
    expect(plan.reception).toBe('continue');
    const split = sampleOpponentTimeline([a, b], b.incomingContact!.releaseTime)!;
    expect(split.movement?.stage).toBe('split');
    expect(split.movement?.speed).toBeGreaterThan(1);
    expect(Math.min(split.steps!.left.point.y, split.steps!.right.point.y)).toBeGreaterThan(.13);
    expect(split.upperBody?.phase).not.toBe('prepare');
    const read = sampleOpponentTimeline([a, b], b.incomingContact!.netTime!)!;
    expect(read.upperBody?.clip).toBe('backhand-volley');
    expect(read.toss).toBeNull();
  });

  it('integrates bounded acceleration and braking and inverts the same clock for partial recovery', () => {
    for (const rate of [.5, 1, 1.7, 3]) for (const d of [.25, .8, 2.2, 6, 12]) {
      const { duration, ramp } = courtTravel(d, rate);
      const peak = travelPeaks(d, duration, ramp);
      expect(peak.peakAcceleration).toBeLessThanOrEqual(MAX_TRAVEL_ACCELERATION + 1e-8);
      expect(peak.peakSpeed).toBeLessThanOrEqual(MAX_OPPONENT_SPEED + 1e-8);
      expect(reachableDistance(duration, rate)).toBeCloseTo(d, 7);
      expect(sampleCourtTravel(0, ramp).velocity).toBe(0);
      expect(sampleCourtTravel(1, ramp).velocity).toBe(0);
      expect(sampleCourtTravel(ramp / 2, ramp).acceleration).toBeGreaterThan(0);
      expect(sampleCourtTravel(1 - ramp / 2, ramp).acceleration).toBeLessThan(0);
      for (const t of [.07, .2, .4, .5, .7, .95]) {
        const velocity = (sampleCourtTravel(t + 1e-5, ramp).progress - sampleCourtTravel(t - 1e-5, ramp).progress) / 2e-5;
        expect(sampleCourtTravel(t, ramp).velocity).toBeCloseTo(velocity, 6);
      }
    }
  });
});

describe('rendered receiving and recovery poses', () => {
  const rig = new OpponentRig();
  const point = (name: string) => new THREE.Vector3().setFromMatrixPosition(rig.group.getObjectByName(name)!.matrixWorld);
  const poseAt = (events: MotionEvent[], time: number) => {
    const pose = sampleOpponentTimeline(events, time)!;
    rig.sampleMotion(pose);
    return pose;
  };

  beforeAll(async () => {
    const bytes = await readFile(new URL(`../public${OPPONENT_MOTION.url}`, import.meta.url));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
    await rig.load();
  });
  afterAll(() => { rig.dispose(); vi.restoreAllMocks(); });

  it.each(['right', 'left'] as const)('opens at the hip then gathers over a wide base on both sides (%s)', hand => {
    for (const direction of [-1, 1]) {
      const leg = { from: { x: 0, y: 0, z: 13 }, to: { x: direction * 1.45, y: 0, z: 13 },
        fromYaw: Math.PI, toYaw: Math.PI, stage: 'approach' as const, start: 0, end: 1.12,
        ramp: courtTravel(1.45, 1).ramp, launch: true };
      const mirror = hand === 'right' ? 1 : -1;
      let flexion = 0, width = 0, frames = 0, narrowest = Infinity, widest = 0;
      let minOut = 1, maxOut = 0;
      for (let i = 0; i <= 80; i++) {
        const pose = sampleTravel(leg, leg.end * i / 80, hand);
        rig.sampleMotion(pose);
        const gap = (point('foot_r').x - point('foot_l').x) * mirror;
        narrowest = Math.min(narrowest, gap);
        widest = Math.max(widest, gap);
        if (pose.movement!.speed <= .3) continue;
        frames++;
        width += gap;
        for (const s of ['l', 'r']) {
          const knee = point('calf_' + s);
          const thigh = point('thigh_' + s).sub(knee);
          flexion += thigh.angleTo(knee.sub(point('foot_' + s))) * 180 / Math.PI;
          if ((s === 'r' ? 1 : -1) * mirror === direction) {
            const outward = -direction * thigh.x / thigh.length();
            minOut = Math.min(minOut, outward);
            maxOut = Math.max(maxOut, outward);
          }
        }
      }
      expect(narrowest).toBeGreaterThan(.45);
      expect(widest).toBeGreaterThan(.94);
      expect(width / frames).toBeGreaterThan(.73);
      expect(maxOut - minOut).toBeGreaterThan(.26);
      expect(flexion / (2 * frames)).toBeGreaterThan(28);
      expect(flexion / (2 * frames)).toBeLessThan(51);
    }
  });

  it.each(['right', 'left'] as const)('splits, coils at the net, adjusts and starts recovering under the follow-through (%s)', hand => {
    const source = PLAYER_DRILLS.find(d => d.id === 'baseline-corner-switch')!;
    // This fixture exercises a wide running save. Automatic timing can now
    // intercept the same ball earlier, before a full sprint is necessary.
    const drill = { ...source, launch: { ...source.launch, ball: { ...source.launch.ball, hand } },
      events: source.events.map(event => ({ ...event, opponentReturn: { ...event.opponentReturn,
        ball: { ...event.opponentReturn.ball, hand, contactTiming: 'descent' as const } } })) };
    const session = compileSession(drill, { ...settings, opponentHand: hand });
    expect(session.planningIssues).toEqual([]);
    const events = session.repetitions.map(motionEvent);
    expect(events).toHaveLength(3);
    const mirror = hand === 'right' ? 1 : -1;
    for (let i = 1; i < events.length; i++) {
      const a = events[i - 1]!, b = events[i]!, incoming = b.incomingContact!, plan = planRecovery(a, b);
      expect(plan.reception).toBe('react');
      expect(plan.recover.start).toBe(movementRelease(a));
      expect(plan.recover.start).toBeLessThan(a.end - .4);
      const moving = poseAt(events, plan.recover.start + .19);
      expect(moving.upperBody?.phase).toBe('finish');
      expect(moving.movement!.speed).toBeGreaterThan(.3);
      // A mirror reverses rotation sense. The world-space push-off
      // must still tilt the shoulders in the direction of acceleration.
      const heading = moving.movement!.heading;
      const axis = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
      const trunk = () => point('neck_01').sub(point('spine_01'));
      rig.sampleMotion({ ...moving, travelLean: 0 });
      const upright = trunk();
      for (const angle of [.14, -.11]) {
        rig.sampleMotion({ ...moving, travelLean: angle });
        expect(trunk().distanceTo(upright.clone().applyAxisAngle(axis, angle))).toBeLessThan(1e-6);
      }
      expect(horizontalDistance(moving.root, a.root)).toBeGreaterThan(.03);
      expect(poseAt(events, incoming.releaseTime).movement!.stage).toBe('split');
      expect(Math.min(point('foot_l').y, point('foot_r').y)).toBeGreaterThan(.14);
      expect(plan.splitEnd - incoming.releaseTime).toBeCloseTo(.125, 6);
      expect(plan.approach!.start).toBe(plan.splitEnd);
      poseAt(events, plan.splitEnd);
      expect(point('foot_l').distanceTo(point('foot_r'))).toBeGreaterThan(.67);
      expect(point('calf_l').distanceTo(point('calf_r'))).toBeGreaterThan(.48);
      expect(poseAt(events, plan.splitEnd + .1).movement!.speed).toBeGreaterThan(.22);
      // Inspect the shoulder line of the real skinned character, not a clip label.
      for (const time of [incoming.netTime!, incoming.bounceTime!, b.start - 1e-5]) {
        const pose = poseAt(events, time);
        const line = point('upperarm_r').sub(point('upperarm_l'));
        const coil = Math.atan2(-line.z, line.x * mirror) * (b.clip === 'forehand' ? -1 : 1);
        expect(coil).toBeGreaterThan(.95);
        expect(pose.upperBody?.clip).toBe(b.clip);
        if (time === incoming.netTime) {
          expect(pose.movement!.speed).toBeGreaterThan(.1);
          expect(pose.upperBody?.support).toBe(0);
          const flight = sessionFlights(session, time)[0]!;
          const ball = sampleTrajectoryAt(flight.trajectory, flight.time, false);
          const head = rig.group.getObjectByName('Head')!;
          const lookError = () => new THREE.Vector3(0, 0, 1).transformDirection(head.matrixWorld)
            .angleTo(new THREE.Vector3().copy(ball).sub(point('Head')));
          const before = lookError(), racket = point('RacketContact');
          const focus = receivingFocus(pose, time, ball);
          rig.sampleMotion(pose, focus);
          expect(lookError()).toBeLessThan(before * .8);
          expect(point('RacketContact').distanceTo(racket)).toBeLessThan(1e-7);
          const headWorld = head.matrixWorld.clone();
          poseAt(events, b.contactTime);
          rig.sampleMotion(pose, focus);
          expect(head.matrixWorld.elements).toEqual(headWorld.elements);
        }
      }
      const hit = poseAt(events, b.contactTime);
      expect(receivingFocus(hit, b.contactTime)).toEqual({ target: b.source, weight: 1 });
      expect(receivingFocus(poseAt(events, b.contactTime + .27), b.contactTime + .27)).toBeUndefined();
      rig.sampleMotion(hit, receivingFocus(hit, b.contactTime));
      expect(point('RacketContact').distanceTo(b.source)).toBeLessThan(.002);
      if (i === 1) {
        expect(hit.movement).toBeUndefined();
        expect(poseAt(events, b.contactTime + .15).root).toEqual(b.root);
        continue;
      }
      // A push from the first shot, a moving split, then a running save.
      // Check the rendered hips and shoes as well as the scalar route.
      expect(plan.recover.splitLanding).toBe(plan.splitEnd);
      expect(poseAt(events, incoming.releaseTime).movement!.speed).toBeGreaterThan(.15);
      const mid = poseAt(events, (plan.splitEnd + b.start) / 2);
      expect(mid.movement?.pattern).toBe('run');
      const hips = point('thigh_r').sub(point('thigh_l'));
      expect(Math.abs(hips.z)).toBeGreaterThan(1.4 * Math.abs(hips.x));
      const front = poseAt(events, b.start);
      expect(front.movement!.speed).toBeGreaterThan(1.5);
      expect(horizontalDistance(front.root, b.root)).toBeGreaterThan(.3);
      expect(hit.root).toEqual(b.root);
      expect(hit.movement!.speed).toBeGreaterThan(1.4);
      poseAt(events, b.contactTime);
      expect(point('foot_l').distanceTo(point('foot_r'))).toBeGreaterThan(.8);
      const after = poseAt(events, b.contactTime + .14);
      expect(after.movement!.speed).toBeLessThan(hit.movement!.speed);
      expect(after.movement!.speed).toBeGreaterThan(.4);
      expect(horizontalDistance(after.root, b.root)).toBeGreaterThan(.14);
      const stop = poseAt(events, movementRelease(b));
      expect(stop.movement!.speed).toBeCloseTo(0, 6);
      const push = poseAt(events, movementRelease(b) + .15);
      expect(push.movement!.stage).toBe('recover');
      expect(horizontalDistance(push.root, b.root)).toBeLessThan(horizontalDistance(stop.root, b.root));
      // Recovery covers the extra carry. Keep it within the same physical
      // limits as the outward run even at the fastest movement setting.
      const fast = [...events.slice(0, i), { ...b, movementRate: 3 }];
      for (let t = movementRelease(b) + .01; t < movementRelease(b) + 1.5; t += .0125) {
        const motion = sampleOpponentTimeline(fast, t)!.movement!;
        expect(motion.speed).toBeLessThanOrEqual(MAX_OPPONENT_SPEED + 1e-7);
        expect(Math.abs(motion.acceleration ?? 0)).toBeLessThanOrEqual(MAX_TRAVEL_ACCELERATION + 1e-7);
      }
    }

    const names = ['pelvis', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'hand_r', 'RacketContact'];
    const snapshot = (time: number) => { poseAt(events, time); return names.map(point); };
    let contacts = 0, maxSlip = 0, clearance = Infinity, kneeGap = Infinity;
    let previous = snapshot(events[0]!.contactTime);
    for (let time = events[0]!.contactTime + 1 / 120; time < events[2]!.contactTime + .8; time += 1 / 120) {
      const pose = poseAt(events, time), frame = names.map(point);
      if (pose.movement) {
        expect(Math.cos(pose.yaw)).toBeLessThan(0);
        clearance = Math.min(clearance, frame[3]!.distanceTo(frame[4]!));
        kneeGap = Math.min(kneeGap, frame[1]!.distanceTo(frame[2]!));
        for (const index of [3, 4]) {
          const a = previous[index]!, b = frame[index]!;
          if (a.y < .104 && b.y < .104) {
            contacts++;
            maxSlip = Math.max(maxSlip, horizontalDistance(a, b));
          }
        }
      }
      previous = frame;
    }
    expect(contacts).toBeGreaterThan(100);
    expect(maxSlip).toBeLessThan(.001);
    expect(clearance).toBeGreaterThan(.16);
    expect(kneeGap).toBeGreaterThan(.105);
    for (let i = 0; i < events.length - 1; i++) {
      const a = events[i]!, b = events[i + 1]!, p = planRecovery(a, b);
      for (const t of [movementRelease(a), p.recover.end, p.splitStart, p.splitEnd, b.start, b.contactTime, movementRelease(b)]) {
        const before = snapshot(t - 1e-6), after = snapshot(t + 1e-6);
        expect(Math.max(...before.map((v, j) => v.distanceTo(after[j]!)))).toBeLessThan(.0005);
      }
      const coil = snapshot(b.incomingContact!.netTime!);
      snapshot(b.contactTime); snapshot(a.start);
      snapshot(b.incomingContact!.netTime!).forEach((v, j) => expect(v.distanceTo(coil[j]!)).toBeLessThan(1e-7));
    }
  });

  it.each(['right', 'left'] as const)('opens and unwinds a lob chase without crossing the legs or snapping the hips (%s)', hand => {
    const x = hand === 'right' ? 1 : -1;
    const near = stroke(0, x, 4);
    const a = motionEvent({ ...near, shot: { ...near.shot, opponentHand: hand } });
    for (const side of ['backhand', 'forehand'] as const) {
      const far = stroke(1, x);
      const meta = OPPONENT_MOTION.clips[side === 'backhand' ? 'backhand-overhead' : 'serve'];
      const y = meta.contactLocal[1] * OPPONENT_MOTION.scale + OPPONENT_MOTION.floorOffset;
      const reply: MotionRepetition = {
        ...far, startTime: 9.16, incomingContact: { ...far.incomingContact!, fromLob: true, contactTime: 9.16 },
        shot: { ...far.shot, family: 'overhead', stroke: side, opponentHand: hand, source: { ...far.shot.source, y } },
      };
      // Translate the shot as a whole, preserving the authored face and contact.
      const { root } = motionEvent(reply);
      const place = <T extends { x: number; z: number }>(p: T) => ({ ...p, x: p.x - root.x, z: p.z + 16 - root.z });
      const b = motionEvent({ ...reply, shot: { ...reply.shot, source: place(reply.shot.source), target: place(reply.shot.target) } });
      const events = [a, b];
      const approach = planRecovery(a, b).approach!;
      const midway = poseAt(events, (approach.start + approach.end) / 2);
      expect(midway.movement?.pattern).toBe('lob-chase');
      expect(Math.cos(midway.yaw)).toBeGreaterThan(0);
      const hz = 120;
      let gap = Infinity, kneeGap = Infinity, speed = 0, turn = 0;
      let last: { l: THREE.Vector3; r: THREE.Vector3; yaw: number } | undefined;
      for (let i = Math.ceil((approach.start - b.contactTime) * hz); i <= 0; i++) {
        poseAt(events, b.contactTime + i / hz);
        const l = point('foot_l'), r = point('foot_r'), hips = point('thigh_r').sub(point('thigh_l'));
        const yaw = Math.atan2(-hips.z, hips.x);
        gap = Math.min(gap, l.distanceTo(r));
        kneeGap = Math.min(kneeGap, point('calf_l').distanceTo(point('calf_r')));
        if (last) {
          speed = Math.max(speed, hz * l.distanceTo(last.l), hz * r.distanceTo(last.r));
          const delta = yaw - last.yaw;
          turn = Math.max(turn, hz * Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))));
        }
        last = { l, r, yaw };
      }
      expect(point('RacketContact').distanceTo(b.source)).toBeLessThan(.002);
      expect(gap).toBeGreaterThan(.2);
      expect(kneeGap).toBeGreaterThan(.16);
      expect(speed).toBeLessThan(16);
      expect(turn).toBeLessThan(THREE.MathUtils.degToRad(550));
    }
  });

  it.each([[-2, 9], [0, 10]])('turns through a short overhead without a knee flip (lob to %i, %i)', (x, z) => {
    const drill = PLAYER_DRILLS.find(d => d.id === 'custom-starter')!;
    const body = drill.events[0]!, position = { x: 1, z: 4 };
    const next = { ...body, id: 'next', ball: { ...body.ball, variationPercent: 0 } };
    const lob = { ...body, ball: { ...ballDefaults('lob'), variationPercent: 0 }, landingZone: farZone(x, z, .6, .6),
      opponentReturn: { ball: { ...ballDefaults('overhead'), variationPercent: 0 },
      landingZone: receivingZone(next.camera, next.ball.family, next.ball, { x, z: z + 3 }) } };
    const launch = { ...drill.launch, position, landingZone: receivingZone(lob.camera, 'lob', lob.ball, position) };
    const session = compileSession({ ...drill, launch, events: [lob, next] }, { ...settings, repetitions: 2, variationPercent: 0 });
    expect(session.planningIssues).toEqual([]);
    const events = session.repetitions.map(motionEvent), reply = events[1]!;
    const route = planRecovery(events[0]!, reply);
    // A faster lob can require a direct chase with no separate recovery.
    const leg = route.approach ?? route.recover;
    expect(leg.chaseLob).toBe(true);
    expect(leg.to.z - leg.from.z).toBeLessThan(7);
    const hz = 480;
    let gap = Infinity, shoeGap = Infinity, kneeSpeed = 0;
    let previous: THREE.Vector3[] | undefined;
    for (let i = Math.ceil((leg.start - reply.contactTime) * hz); i <= 0; ++i) {
      poseAt(events, reply.contactTime + i / hz);
      const knees = [point('calf_l'), point('calf_r')];
      gap = Math.min(gap, knees[0].distanceTo(knees[1]));
      shoeGap = Math.min(shoeGap, point('foot_l').distanceTo(point('foot_r')));
      if (previous) {
        for (const j of [0, 1]) kneeSpeed = Math.max(kneeSpeed, hz * knees[j].distanceTo(previous[j]));
      }
      previous = knees;
    }
    expect(gap).toBeGreaterThan(.16);
    expect(shoeGap).toBeGreaterThan(.20);
    expect(kneeSpeed).toBeLessThan(17);
    expect(point('RacketContact').distanceTo(reply.source)).toBeLessThan(.002);
  });

  it('reaches a low ball with rigid legs, a stable grip and the same contact normal', () => {
    for (const hand of ['left', 'right'] as const) for (const side of ['forehand', 'backhand'] as const) {
      const a = stroke(0, 2);
      const event = motionEvent({ ...a, shot: { ...a.shot, opponentHand: hand, stroke: side, source: { ...a.shot.source, y: .65 } } });
      poseAt([event], event.contactTime);
      expect(point('pelvis').y).toBeGreaterThan(.56);
      expect(point('RacketContact').distanceTo(event.source)).toBeLessThan(.002);
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(rig.group.getObjectByName('TennisRacket')!.matrixWorld);
      normal.y = 0;
      const launch = new THREE.Vector3(event.target.x - event.source.x, 0, event.target.z - event.source.z);
      expect(Math.abs(normal.normalize().dot(launch.normalize()))).toBeGreaterThan(1 - 1e-7);
    }
  });
});
