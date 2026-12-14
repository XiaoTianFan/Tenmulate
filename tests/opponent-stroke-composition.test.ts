import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SHOTS } from '../src/content/bundled';
import { COURT } from '../src/domain/court';
import { OpponentRig } from '../src/engine/rendering/OpponentRig';
import { strokePhrases } from '../src/engine/rendering/strokePhrases';
import { horizontalDistance, sampleTravel } from '../src/engine/session/opponentMovement';
import { movementRelease } from '../src/engine/session/opponentRecovery';
import {
  motionEvent, OPPONENT_MOTION, receivingFocus, sampleOpponentTimeline, type MotionEvent, type StrokeId,
} from '../src/engine/session/opponentTimeline';

const rig = new OpponentRig();
const clips = Object.keys(strokePhrases) as StrokeId[];
const hands = ['right', 'left'] as const;
const node = (name: string) => rig.group.getObjectByName(name)!;
const position = (name: string) => new THREE.Vector3().setFromMatrixPosition(node(name).matrixWorld);
const local = (name: string) => rig.group.worldToLocal(position(name));
const grip = (name: string) => node('TennisRacket').worldToLocal(position(name));
const ankleHeight = .087 * OPPONENT_MOTION.scale + OPPONENT_MOTION.floorOffset;

function stroke(clip: StrokeId, hand: MotionEvent['hand'] = 'right', rate = 1, height = 0) {
  const m = OPPONENT_MOTION.clips[clip];
  const y = m.contactLocal[1] * OPPONENT_MOTION.scale + OPPONENT_MOTION.floorOffset + height;
  return motionEvent({ index: 0, startTime: 4, motionRate: rate, shot: {
    ...SHOTS[0]!, family: clip.startsWith('serve') ? 'serve' : clip.endsWith('overhead') ? 'overhead'
      : clip.endsWith('volley') ? 'volley' : 'groundstroke',
    stroke: clip.startsWith('backhand') ? 'backhand' : 'forehand',
    opponentHand: hand, spin: clip.endsWith('slice') ? 'slice' : 'topspin',
    serveRhythm: clip === 'serve-compact' ? 'compact' : 'normal',
    source: { x: hand === 'left' ? -1.85 : 1.85, y, z: clip.endsWith('volley') ? 3.3 : 12.36 },
    target: { x: hand === 'left' ? 2.65 : -2.65, z: -9 },
  } });
}

// Sample the actual game mixer, support solver and gaze pass, including
// sub-frame times between the delivered 120 Hz keys.
function pose(event: MotionEvent, relative: number) {
  const time = event.contactTime + relative / event.rate;
  const sample = sampleOpponentTimeline([event], time)!;
  rig.sampleMotion(sample, receivingFocus(sample, time));
  return sample;
}
const racket = (event: MotionEvent, t: number) => {
  pose(event, t);
  return local('RacketContact');
};
const velocity = (event: MotionEvent, t = 0) =>
  racket(event, t + 1 / 120).sub(racket(event, t - 1 / 120)).multiplyScalar(60);

function hash(clips: THREE.AnimationClip[]) {
  const digest = createHash('sha256');
  for (const clip of clips) for (const track of clip.tracks) {
    digest.update(track.name).update(track.times).update(track.values);
  }
  return digest.digest('hex');
}

describe('composed strokes on the delivered skeleton', () => {
  let assets: THREE.AnimationClip[], before: string;
  beforeAll(async () => {
    const bytes = await readFile(new URL('../public' + OPPONENT_MOTION.url, import.meta.url));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    assets = gltf.animations;
    before = hash(assets);
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
    await rig.load();
  });
  afterAll(() => { rig.dispose(); vi.restoreAllMocks(); });

  it('composes separate playback tracks without editing the imported animations', () => {
    expect(hash(assets)).toBe(before);
    for (const [name, phrase] of Object.entries(strokePhrases)) {
      const meta = OPPONENT_MOTION.clips[name as StrokeId];
      for (const beats of [phrase.base, phrase.body, phrase.swing, phrase.balance, phrase.together, phrase.wrist]) {
        if (!beats) continue;
        expect(beats[0][0]).toBeGreaterThanOrEqual(-meta.contact);
        expect(beats.at(-1)![0]).toBeLessThan(meta.duration - meta.contact);
        expect(beats.every(([at], i) => !i || at > beats[i - 1][0])).toBe(true);
        if (beats !== phrase.balance) expect(beats).toContainEqual([0, 0]);
      }
    }
  });

  it.each(clips)('keeps %s calibrated and repeatable through changes of hand, rhythm and height', clip => {
    for (const hand of hands) for (const rate of [.5, 3]) {
      const e = stroke(clip, hand, rate, clip.startsWith('serve') ? -.17 : -.22);
      pose(e, 0);
      expect(position('RacketContact').distanceTo(new THREE.Vector3().copy(e.source))).toBeLessThan(.002);
      pose(e, -.153);
      const joints = ['pelvis', 'spine_03', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'Head', 'TennisRacket'];
      const saved = joints.map(name => node(name).matrixWorld.clone());
      pose(e, .295);
      pose(stroke('serve-compact', hand === 'left' ? 'right' : 'left'), -.365);
      pose(e, -.153);
      joints.forEach((name, i) => expect(node(name).matrixWorld.elements).toEqual(saved[i].elements));
    }
  });

  it.each(hands)('rests on edge, then changes grip without lifting the face skyward (%s)', hand => {
    const face = () => new THREE.Vector3(0, 0, 1).transformDirection(node('TennisRacket').matrixWorld);
    for (const clip of clips) {
      const e = stroke(clip, hand);
      pose(e, e.start - e.contactTime - .1);
      expect(Math.abs(face().y)).toBeLessThan(.01);
      const guide = grip('index_01_l');
      expect(Math.hypot(guide.x, guide.z)).toBeLessThan(.045);
      expect(guide.y).toBeGreaterThan(.17);
      if (!e.stance) continue;
      let upward = 0, drift = 0;
      for (let f = 0; f < 35; f++) {
        pose(e, e.start - e.contactTime + f / 120);
        upward = Math.max(upward, face().y);
        const finger = grip('index_01_l');
        if (clip === 'backhand-slice') drift = Math.max(drift, Math.hypot(finger.x, finger.z));
      }
      expect(upward).toBeLessThan(.38);
      expect(drift).toBeLessThan(.05);
    }
  });

  it.each(hands)('keeps each knee over its own toe as a stationary feed turns (%s)', hand => {
    for (const clip of clips) {
      const e = stroke(clip, hand);
      if (!e.stance) continue;
      let worst = 0;
      for (let f = 0; f < 48; ++f) {
        pose(e, e.start - e.contactTime + f / 120);
        for (const side of ['l', 'r']) {
          const hip = position('thigh_' + side), foot = position('foot_' + side);
          const axis = foot.clone().sub(hip).normalize();
          const bend = position('calf_' + side).sub(hip).projectOnPlane(axis).setY(0);
          const toe = position('ball_' + side).sub(foot).setY(0);
          worst = Math.max(worst, bend.angleTo(toe));
        }
      }
      expect(worst).toBeLessThan(THREE.MathUtils.degToRad(25));
    }
  });

  it.each(hands)('moves the contact down the body and adapts the finish with a rigid grip (%s)', hand => {
    for (const clip of ['forehand', 'backhand', 'forehand-slice', 'backhand-slice', 'forehand-volley', 'backhand-volley'] as const) {
      const high = stroke(clip, hand);
      const low = stroke(clip, hand, 1, (clip.endsWith('volley') ? .65 : .35) - high.source.y);
      const face = () => new THREE.Vector3(0, 0, 1).transformDirection(node('TennisRacket').matrixWorld);
      pose(high, 0);
      const normal = face(), held = grip('hand_l');
      const finish = (e: MotionEvent) => {
        pose(e, clip.endsWith('volley') ? .23 : .34);
        return position('hand_r').y - position('Head').y;
      };
      const highFinish = finish(high);
      pose(low, 0);
      expect(position('RacketContact').distanceTo(low.source)).toBeLessThan(.001);
      expect(normal.angleTo(face())).toBeLessThan(.0001);
      if (!clip.endsWith('volley')) expect(position('pelvis').y - low.source.y).toBeGreaterThan(.2);
      if (clip === 'backhand') {
        for (const t of [-.25, -.084, 0, .133, .334]) {
          pose(low, t);
          expect(grip('hand_l').distanceTo(held)).toBeLessThan(.0015);
        }
      }
      expect(finish(low)).toBeLessThan(highFinish - .05);
    }
  });

  it('opens the shoulders progressively on a fast drive without moving the strike', () => {
    // A rushed connection can more than double the preferred clock.
    // Inspect the whole forward turn, including the last two video frames.
    for (const clip of ['forehand', 'backhand'] as const) {
      const e = stroke(clip, 'right', 2.4, .68 - stroke(clip).source.y);
      const shoulders = () => position('upperarm_r').sub(position('upperarm_l')).setY(0).normalize();
      pose(e, -.18);
      let last = shoulders(), peak = 0;
      for (let tick = -17; tick <= 16; tick++) {
        pose(e, tick * e.rate / 240);
        const current = shoulders();
        peak = Math.max(peak, THREE.MathUtils.radToDeg(current.angleTo(last)) * 240);
        if (!tick) expect(position('RacketContact').distanceTo(e.source)).toBeLessThan(.002);
        last = current;
      }
      expect(peak).toBeLessThan(1300);
    }
  });

  it.each([1, 3])('keeps the rim above court through an ankle-height pickup at %d× speed', rate => {
    for (const clip of ['forehand', 'backhand', 'forehand-slice', 'backhand-slice'] as const) {
      const e = stroke(clip, 'right', rate, .25 - stroke(clip).source.y);
      let lowest = Infinity;
      for (let tick = -32; tick <= 32; tick++) {
        pose(e, tick / 240);
        // Project the outer ellipse and bumper onto the court normal.
        const frame = node('TennisRacket').matrixWorld;
        const along = new THREE.Vector3(0, 1, 0).transformDirection(frame);
        const across = new THREE.Vector3(1, 0, 0).transformDirection(frame);
        const rim = Math.hypot(.166 * along.y, .128 * across.y) + .013;
        lowest = Math.min(lowest, position('RacketContact').y - rim);
      }
      expect(lowest).toBeGreaterThan(.015);
      expect(velocity(e).y * (clip.endsWith('slice') ? -1 : 1)).toBeGreaterThan(1);
    }
  });

  it.each(hands)('clears the outside knee with the handle through a low pickup (%s)', hand => {
    for (const clip of ['forehand-slice', 'backhand-slice', 'backhand'] as const) {
      const leg = clip.startsWith('forehand') ? 'r' : 'l';
      for (const height of [.25, .35]) {
        const shot = stroke(clip, hand, 1, height - stroke(clip).source.y);
        const event = { ...shot, stance: { ...shot.stance!, angle: 0 } };
        let closest = Infinity;
        for (let tick = -25; tick <= 20; tick++) {
          pose(event, tick / 144);
          // Work in grip space so the handle lies on the local Y axis.
          const knee = grip('calf_' + leg), hip = grip('thigh_' + leg);
          for (const u of [0, .15, .30]) {
            const p = knee.clone().lerp(hip, u);
            const along = THREE.MathUtils.clamp(p.y, -.07, .15);
            closest = Math.min(closest, Math.hypot(p.x, p.y - along, p.z));
          }
        }
        expect(closest).toBeGreaterThan(.09);
        pose(event, 0);
        expect(position('RacketContact').distanceTo(event.source)).toBeLessThan(.001);
      }
    }
  });

  it.each(hands)('holds the second hand rigidly through a drive and releases it on a slice (%s)', hand => {
    const drive = stroke('backhand', hand);
    pose(drive, 0);
    const wrist = grip('hand_l'), finger = grip('index_01_l');
    let drift = 0;
    for (let frame = -124; frame < 83; frame++) {
      pose(drive, frame / 240);
      drift = Math.max(drift, grip('hand_l').distanceTo(wrist), grip('index_01_l').distanceTo(finger));
    }
    expect(drift).toBeLessThan(.0015);
    const slice = stroke('backhand-slice', hand);
    pose(slice, -.555);
    const guide = grip('index_01_l');
    expect(Math.hypot(guide.x, guide.z)).toBeLessThan(.047);
    expect(guide.y).toBeGreaterThan(.1);
    pose(slice, 0);
    expect(position('hand_l').distanceTo(position('hand_r'))).toBeGreaterThan(.72);
  });

  it('accelerates into the ball, brushing up on drives and cutting down on both slices', () => {
    for (const clip of ['forehand', 'backhand', 'forehand-slice', 'backhand-slice'] as const) {
      const e = stroke(clip), v = velocity(e), cut = clip.endsWith('slice');
      expect(v.z).toBeGreaterThan(cut ? 5 : 12);
      expect(v.y * (cut ? -1 : 1)).toBeGreaterThan(cut ? 2 : 4);
      let peak = 0;
      for (let f = -32; f <= 24; f++) peak = Math.max(peak, velocity(e, f / 120).length());
      expect(v.length()).toBeGreaterThan(peak * .89);
    }
  });

  it.each(['forehand-volley', 'backhand-volley'] as const)('sets a firm face for %s', clip => {
    const e = stroke(clip);
    const face = (t: number) => {
      pose(e, t);
      return new THREE.Vector3(0, 0, 1).transformDirection(node('TennisRacket').matrixWorld);
    };
    const normal = face(0);
    expect(velocity(e).z).toBeGreaterThan(2.75);
    for (let f = -10; f <= 10; f++) {
      expect(normal.angleTo(face(f / 240))).toBeLessThan(THREE.MathUtils.degToRad(9));
    }
  });

  it('shortens a rising forehand and flattens the finish without displacing impact', () => {
    const e = stroke('forehand');
    const incoming = { contactTime: e.contactTime, releaseTime: 2.3, netTime: 2.92 };
    const entryTime = OPPONENT_MOTION.clips.forehand.preparedEntry.time;
    const common = { ...e, entryTime, start: e.start + entryTime };
    const deep = { ...common, incomingContact: { ...incoming, phase: 'descent' as const, bounceTime: 3.28 } };
    const rise = { ...common, incomingContact: { ...incoming, phase: 'rise' as const, bounceTime: 3.89 } };
    expect(racket(rise, -.2).z - racket(deep, -.2).z).toBeGreaterThan(.12);
    const flat = { ...rise, spin: 'flat' as const };
    expect(racket(rise, .16).distanceTo(racket(flat, .16))).toBeGreaterThan(.04);
    expect(racket(deep, 0).distanceTo(racket(flat, 0))).toBeLessThan(1e-6);
  });

  it.each(hands)('leads a moving drive with the hips, without rewinding on the finish (%s)', hand => {
    for (const clip of ['forehand', 'backhand'] as const) {
      const e = stroke(clip, hand);
      const entryTime = OPPONENT_MOTION.clips[clip].preparedEntry.time;
      const event = { ...e, entryTime, start: e.start + entryTime,
        incomingContact: { releaseTime: 2.4, netTime: 3, contactTime: e.contactTime, phase: 'descent' as const } };
      const line = (joint: string) => local(joint + '_r').sub(local(joint + '_l')).setY(0);
      const peak = (angles: number[]) => angles.indexOf(Math.max(...angles));
      const hipSpeed: number[] = [], chestSpeed: number[] = [];
      pose(event, -.2);
      let hips = line('thigh'), chest = line('upperarm');
      for (let i = -47; i <= 54; i++) {
        pose(event, i / 240);
        const h = line('thigh'), c = line('upperarm');
        hipSpeed.push(h.angleTo(hips));
        chestSpeed.push(c.angleTo(chest));
        if (i > -32) expect(Math.sign(hips.cross(h).y)).toBe(clip === 'forehand' ? 1 : -1);
        hips = h;
        chest = c;
      }
      expect(peak(hipSpeed)).toBeLessThan(peak(chestSpeed) - 4);
      expect(peak(chestSpeed)).toBeLessThan(47);
      expect(racket(event, 0).distanceTo(racket(e, 0))).toBeLessThan(1e-6);
    }
  });

  it.each(hands)('settles the head on the intercept through impact, even on standalone feeds (%s)', hand => {
    const body = node('NeutralOpponentBody') as THREE.SkinnedMesh;
    const index = body.skeleton.bones.indexOf(node('Head') as THREE.Bone);
    const forward = new THREE.Vector3(0, 0, 1).transformDirection(body.skeleton.boneInverses[index]);
    const look = () => forward.clone().transformDirection(node('Head').matrixWorld);
    for (const clip of ['forehand', 'backhand', 'forehand-slice', 'backhand-slice', 'forehand-volley', 'backhand-volley'] as const) {
      const e = stroke(clip, hand);
      pose(e, -.025);
      const before = look();
      pose(e, 0);
      const aim = new THREE.Vector3().copy(e.source).sub(position('Head'));
      expect(look().angleTo(aim)).toBeLessThan(THREE.MathUtils.degToRad(32));
      pose(e, .025);
      expect(look().angleTo(before)).toBeLessThan(THREE.MathUtils.degToRad(8));
    }
  });

  it.each(hands)('absorbs a long run in its actual direction while keeping both shoes planted (%s)', hand => {
    const e = stroke('forehand', hand);
    const entryTime = OPPONENT_MOTION.clips.forehand.preparedEntry.time;
    const event = { ...e, entryTime, start: e.start + entryTime,
      incomingContact: { releaseTime: 2.1, netTime: 2.87, contactTime: e.contactTime, phase: 'descent' as const } };
    const frame = pose(event, -.096);
    expect(frame.approach).toBeDefined();
    expect(pose(event, .09).approach).toBe(frame.approach);
    const run = (x: number, z: number, dt: number) => {
      const from = { x: e.root.x - x, y: 0, z: e.root.z - z };
      const start = event.start - 1.1;
      const s = sampleOpponentTimeline([event], event.contactTime + dt)!;
      rig.sampleMotion({ ...s, approach: { from, to: e.root, start, end: event.start } });
      return ['pelvis', 'foot_l', 'foot_r', 'RacketContact'].map(position);
    };
    const still = run(.22, 0, -.096);
    for (const [x, z] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
      const moving = run(x, z, -.096);
      const shift = moving[0].sub(still[0]);
      expect(shift.y).toBeLessThan(-.015);
      expect((shift.x * x + shift.z * z) / 4).toBeGreaterThan(.025);
      for (const foot of [1, 2]) expect(moving[foot].distanceTo(still[foot])).toBeLessThan(.0001);
      expect(run(x, z, 0)[3].distanceTo(e.source)).toBeLessThan(.002);
    }
  });

  it.each(['serve', 'serve-compact'] as const)('carries and releases the %s toss on one clock', clip => {
    const m = OPPONENT_MOTION.clips[clip], release = m.tossRelease - m.contact;
    for (const hand of hands) {
      const slow = stroke(clip, hand, .5, -.17), fast = stroke(clip, hand, 3, -.17);
      const ball = (e: MotionEvent, t: number) => new THREE.Vector3().copy(rig.serviceBall(pose(e, t))!);
      const before = ball(slow, release - .00001);
      const palm = node('hand_l').localToWorld(new THREE.Vector3(.054, .103, .012));
      expect(before.distanceTo(palm)).toBeLessThan(.0001);
      expect(before.distanceTo(ball(slow, release + .00001))).toBeLessThan(.0003);
      for (const t of [release - .214, release * .75, release * .4, -.04]) {
        expect(ball(fast, t).distanceTo(ball(slow, t))).toBeLessThan(.0001);
      }
      expect(ball(fast, -.00001).distanceTo(new THREE.Vector3().copy(fast.source))).toBeLessThan(.001);
      expect(rig.serviceBall(pose(fast, 0))).toBeNull();
      expect(velocity(slow).z).toBeGreaterThan(18);
    }
  });

  it.each(['serve', 'serve-compact'] as const)('drives %s off the toes and folds the rear leg before contact', clip => {
    for (const hand of hands) {
      const e = stroke(clip, hand);
      const flex = (side: 'l' | 'r') => {
        const knee = local('calf_' + side);
        return local('thigh_' + side).sub(knee).angleTo(knee.sub(local('foot_' + side)));
      };
      const pitch = (side: 'l' | 'r') => local('foot_' + side).y - local('ball_' + side).y;
      pose(e, -.018);
      expect(flex('r')).toBeGreaterThan(flex('l') + .07);
      pose(e, 0);
      expect(pitch('l')).toBeGreaterThan(.11);
      expect(pitch('r')).toBeGreaterThan(pitch('l') + .008);
      expect(position('RacketContact').distanceTo(new THREE.Vector3().copy(e.source))).toBeLessThan(.002);
      pose(e, .18);
      expect(pitch('l')).toBeLessThan(.09);
      expect(local('foot_r').y - local('foot_l').y).toBeGreaterThan(.15);
    }
  });

  it.each(['serve', 'serve-compact'] as const)('sets the %s shoes behind the baseline up to takeoff', clip => {
    const body = node('NeutralOpponentBody') as THREE.SkinnedMesh;
    const skin = body.geometry.getAttribute('skinIndex'), weights = body.geometry.getAttribute('skinWeight');
    const toes = [];
    for (let i = 0; i < skin.count; i++) {
      for (let j = 0; j < 4; j++) {
        if (weights.getComponent(i, j) > .5 && /^(foot|ball)_[lr]$/.test(body.skeleton.bones[skin.getComponent(i, j)].name)) {
          toes.push(i);
          break;
        }
      }
    }
    // Use the skinned shoe edge. The ankle can be well behind the line
    // even when the toe box is touching it during the last push.
    expect(toes.length).toBeGreaterThan(24);
    const point = new THREE.Vector3();
    for (const hand of hands) for (const height of [0, -.17]) {
      const shot = stroke(clip, hand, 1, height);
      const dz = COURT.halfLength + COURT.defaultServeRunback - shot.root.z;
      const e = { ...shot, root: { ...shot.root, z: shot.root.z + dz }, source: { ...shot.source, z: shot.source.z + dz } };
      let margin = Infinity, floor = Infinity;
      for (let i = -65; i < 0; i++) {
        pose(e, i / 120);
        for (const index of toes) {
          body.getVertexPosition(index, point).applyMatrix4(body.matrixWorld);
          floor = Math.min(floor, point.y);
          if (point.y < .013) margin = Math.min(margin, point.z - COURT.halfLength);
        }
      }
      expect(margin).toBeGreaterThan(.009);
      expect(floor).toBeGreaterThan(-.002);
      expect(floor).toBeLessThan(.01);
    }
  });

  it.each(['serve', 'serve-compact'] as const)('lands %s once with a forward knee and a planted shoe', clip => {
    for (const height of [0, -.17]) {
      const e = stroke(clip, 'right', 1, height);
      let previous: THREE.Vector3 | undefined, lastKnee: THREE.Vector3 | undefined;
      let peak = 0, apex = -1, ground = 10, drift = 0, maxStep = 0;
      for (let i = -66; i <= 118; i++) {
        const t = i / 240;
        pose(e, t);
        const shoe = local('foot_l'), hip = local('pelvis'), knee = local('calf_l');
        ground = Math.min(ground, local('ball_l').y, local('ball_r').y);
        if (hip.y > peak) { peak = hip.y; apex = t; }
        if (previous && shoe.y <= ankleHeight + .0001 && previous.y <= ankleHeight + .0001) {
          drift = Math.max(drift, horizontalDistance(previous, shoe));
        }
        if (lastKnee) maxStep = Math.max(maxStep, lastKnee.distanceTo(knee));
        previous = shoe;
        lastKnee = knee;
      }
      expect(ground).toBeGreaterThan(.012);
      expect(Math.abs(apex)).toBeLessThan(.04);
      expect(maxStep).toBeLessThan(.026);
      expect(drift).toBeLessThan(.0004);
    }
  });

  it('shares the high strike without playing a service windup on a standalone overhead', () => {
    const e = { ...stroke('serve'), tossEnabled: false };
    expect(pose(e, -1.31).layers[0].clip).toBe('ready');
    for (let i = -120; i <= 0; i++) expect(rig.serviceBall(pose(e, i / 120))).toBeNull();
    expect(racket(e, 0).distanceTo(racket(stroke('serve'), 0))).toBeLessThan(1e-6);
  });

  it.each(hands)('keeps knee direction and extension continuous when support changes (%s)', hand => {
    const drive = stroke('backhand', hand);
    const closed = { ...drive, source: { ...drive.source, y: 1.15 }, recoveryPolicy: 'recover' as const,
      stance: { angle: .895, kind: 'closed' as const } };
    const smash = { ...stroke('serve', hand), tossEnabled: false };
    const feed = { ...smash, home: smash.root };
    const joints = ['pelvis', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
    for (const [e, time] of [[closed, movementRelease(closed)], [feed, feed.start]] as const) {
      pose(e, time - e.contactTime - 1e-6);
      const previous = joints.map(position);
      pose(e, time - e.contactTime + 1e-6);
      joints.forEach((name, i) => expect(position(name).distanceTo(previous[i])).toBeLessThan(.0001));
    }
  });

  it('joins the incoming turn to the drive at the selected rhythm, even on short flights', () => {
    for (const clip of ['forehand', 'backhand', 'forehand-slice', 'backhand-volley'] as const) {
      for (const [length, net, rate] of [[2.55, .81, .5], [1.62, .56, 1], [.83, .14, 3]]) {
        const e = stroke(clip, 'right', rate);
        const entryTime = OPPONENT_MOTION.clips[clip].preparedEntry.time;
        const releaseTime = e.contactTime - length;
        const flight = { releaseTime, netTime: releaseTime + net, contactTime: e.contactTime, phase: 'rise' as const };
        const event = { ...e, incomingContact: flight, start: e.start + entryTime / rate, entryTime };
        const read = (time: number) => sampleOpponentTimeline([event], time)!;
        expect(read(releaseTime).upperBody?.phase).not.toBe('prepare');
        expect(read(flight.netTime).upperBody?.clip).toBe(clip);
        let clock = 0;
        for (let t = releaseTime; t < event.start; t += 1 / 120) {
          const arm = read(t).upperBody;
          if (!arm) continue;
          expect(arm.time).toBeGreaterThan(clock);
          expect(arm.time).toBeLessThanOrEqual(entryTime);
          clock = arm.time;
        }
        const before = read(event.start - 1e-5).upperBody!.time;
        expect((entryTime - before) / 1e-5).toBeCloseTo(rate, 3);
      }
    }
  });

  it('moves into a prepared feed without dropping the racket or moving the final plants', () => {
    const e = stroke('forehand', 'left');
    const entryTime = OPPONENT_MOTION.clips.forehand.preparedEntry.time;
    const event = { ...e, start: e.start + entryTime, entryTime, home: { ...e.root, x: e.root.x - 2.3 } };
    const t = event.start - event.contactTime;
    const turn = pose(event, t - .32).upperBody!;
    expect(turn.weight).toBeGreaterThan(turn.support);
    pose(event, t - 1e-6);
    const names = ['foot_l', 'foot_r', 'RacketContact', 'pelvis'];
    const before = names.map(position);
    pose(event, t + 1e-6);
    names.forEach((name, i) => expect(position(name).distanceTo(before[i])).toBeLessThan(.0001));
  });

  it('unweights each shoe before pivoting at a fixed feed position', () => {
    const root = { x: 0, y: 0, z: 12.4 };
    for (const hand of hands) {
      const leg = { from: root, to: root, fromYaw: Math.PI, toYaw: Math.PI - .25,
        start: 0, end: .28, stage: 'approach' as const };
      let last: THREE.Vector3[] | undefined;
      let drift = 0, lifted = 0;
      for (let i = 0; i <= 80; i++) {
        rig.sampleMotion(sampleTravel(leg, leg.end * i / 80, hand));
        const feet = [position('foot_l'), position('foot_r')];
        for (const [j, shoe] of feet.entries()) {
          if (last && last[j].y < ankleHeight + .001 && shoe.y < ankleHeight + .001) {
            drift = Math.max(drift, horizontalDistance(shoe, last[j]));
          }
          lifted = Math.max(lifted, shoe.y - ankleHeight);
        }
        last = feet;
      }
      expect(lifted).toBeGreaterThan(.016);
      expect(drift).toBeLessThan(.0001);
    }
  });
});
