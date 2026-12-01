import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHOTS } from '../src/content/bundled';
import { OpponentRig } from '../src/engine/rendering/OpponentRig';
import { stanceAngle } from '../src/engine/rendering/stanceTargets';
import { motionEvent, OPPONENT_MOTION, sampleOpponentTimeline, type MotionSample, type StrokeId } from '../src/engine/session/opponentTimeline';

const bytes = await readFile(new URL(`../public${OPPONENT_MOTION.url}`, import.meta.url));
const loadRig = async () => {
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const rig = new OpponentRig(); await rig.load(); return rig;
};
const eventFor = (clip: StrokeId, hand: 'left' | 'right', launchX?: number) => motionEvent({ index: 0, startTime: 3,
  shot: { ...SHOTS[0]!, family: clip.startsWith('serve') ? 'serve' : clip.endsWith('overhead') ? 'overhead' : clip.endsWith('volley') ? 'volley' : 'groundstroke',
    stroke: clip.startsWith('backhand') ? 'backhand' : 'forehand', spin: clip.endsWith('slice') ? 'slice' : 'topspin', opponentHand: hand,
    serveRhythm: clip === 'serve-compact' ? 'compact' : 'normal',
    source: { x: 2, y: OPPONENT_MOTION.clips[clip].contactLocal[1] * OPPONENT_MOTION.scale + OPPONENT_MOTION.floorOffset, z: 12 },
    target: { x: -3, z: -8 } },
  ...(launchX === undefined ? {} : { trajectory: { launchVelocity: { x: launchX, y: 2, z: -20 } } }),
});
const strokes = ['forehand', 'backhand', 'forehand-slice', 'backhand-slice', 'forehand-volley', 'backhand-volley'] as const;
const upperNames = ['pelvis', 'spine_01', 'Head', 'hand_l', 'hand_r', 'RacketContact'];
const point = (rig: OpponentRig, name: string) => rig.group.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
const footSupport = (rig: OpponentRig) => ({
  left: rig.group.worldToLocal(point(rig, 'foot_l')),
  right: rig.group.worldToLocal(point(rig, 'foot_r')),
});
const legLengths = (rig: OpponentRig) => ['l', 'r'].flatMap(side => [
  point(rig, `thigh_${side}`).distanceTo(point(rig, `calf_${side}`)),
  point(rig, `calf_${side}`).distanceTo(point(rig, `foot_${side}`)),
]);
afterEach(() => vi.restoreAllMocks());

describe('direction-adaptive stroke support', () => {
  it('keeps every calibrated launch axis tied to the delivered racket face at contact', async () => {
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    const mixer = new THREE.AnimationMixer(gltf.scene);
    for (const clip of [...strokes, 'serve', 'serve-compact', 'backhand-overhead'] as const) {
      mixer.stopAllAction();
      const metadata = OPPONENT_MOTION.clips[clip];
      const action = mixer.clipAction(gltf.animations.find(animation => animation.name === clip)!).play();
      action.paused = true; action.time = metadata.contact;
      mixer.update(0); gltf.scene.updateMatrixWorld(true);
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(gltf.scene.getObjectByName('TennisRacket')!.matrixWorld);
      if (normal.z < 0) normal.negate();
      normal.y = 0; normal.normalize();
      const calibrated = new THREE.Vector3(...metadata.launchDirectionLocal);
      expect(normal.distanceTo(calibrated)).toBeLessThan(1e-6);
    }
    mixer.stopAllAction();
  });

  it('provides real open, semi-open and closed bases without moving the racket, hands or pelvis', async () => {
    const rig = await loadRig();
    try {
      for (const hand of ['right', 'left'] as const) for (const clip of strokes) {
        const event = eventFor(clip, hand), sample = { ...sampleOpponentTimeline([event], event.contactTime)!, stance: undefined };
        rig.sampleMotion(sample);
        const upper = upperNames.map(name => rig.group.getObjectByName(name)!.matrixWorld.clone());
        const lengths = legLengths(rig), originalWidth = point(rig, 'foot_l').distanceTo(point(rig, 'foot_r'));
        for (const degrees of [0, 35, 70]) {
          const angle = THREE.MathUtils.degToRad(degrees) * (clip.startsWith('backhand') ? 1 : -1);
          rig.sampleMotion({ ...sample, stance: { angle, weight: 1 } });
          expect(stanceAngle(footSupport(rig))).toBeCloseTo(angle, 4);
          expect(point(rig, 'foot_l').distanceTo(point(rig, 'foot_r'))).toBeCloseTo(originalWidth, 5);
          upperNames.forEach((name, i) => expect(rig.group.getObjectByName(name)!.matrixWorld.elements).toEqual(upper[i]!.elements));
          legLengths(rig).forEach((length, i) => expect(length).toBeCloseTo(lengths[i]!, 6));
          expect(point(rig, 'RacketContact').distanceTo(new THREE.Vector3(event.source.x, event.source.y, event.source.z))).toBeLessThan(.002);
        }
      }
    } finally { rig.dispose(); }
  });

  it('renders the planned down-line/cross-court direction and stance with either hand', async () => {
    const rig = await loadRig();
    try {
      for (const hand of ['right', 'left'] as const) for (const clip of [...strokes, 'serve', 'serve-compact', 'backhand-overhead'] as const) {
        const angles: number[] = [];
        for (const launchX of [-10, 0, 10]) {
          const event = eventFor(clip, hand, launchX);
          rig.sampleMotion(sampleOpponentTimeline([event], event.contactTime)!);
          const normal = new THREE.Vector3(0, 0, 1).transformDirection(rig.group.getObjectByName('TennisRacket')!.matrixWorld);
          normal.y = 0; normal.normalize();
          const outgoing = new THREE.Vector3(launchX, 0, -20).normalize();
          expect(Math.abs(normal.dot(outgoing))).toBeGreaterThan(1 - 1e-8);
          expect(point(rig, 'RacketContact').distanceTo(new THREE.Vector3(event.source.x, event.source.y, event.source.z))).toBeLessThan(.002);
          if (event.stance) {
            const actual = stanceAngle(footSupport(rig));
            expect(actual).toBeCloseTo(event.stance.angle, 4);
            angles.push(actual);
          }
        }
        if (angles.length) expect(Math.abs(angles[2]! - angles[0]!)).toBeGreaterThan(THREE.MathUtils.degToRad(35));
      }
    } finally { rig.dispose(); }
  });

  it('plants both feet across impact and reproduces arbitrary backward/forward seeks', async () => {
    const rig = await loadRig();
    try {
      for (const hand of ['right', 'left'] as const) for (const clip of strokes) {
        const event = eventFor(clip, hand), angle = THREE.MathUtils.degToRad(70) * (clip.startsWith('backhand') ? 1 : -1);
        let anchors: THREE.Vector3[] | undefined;
        const poses: MotionSample[] = [];
        for (const offset of [-.14, -.08, 0, .08, .16]) {
          const pose = { ...sampleOpponentTimeline([event], event.contactTime + offset)!, stance: { angle, weight: 1 } };
          poses.push(pose); rig.sampleMotion(pose);
          const feet = [point(rig, 'foot_l'), point(rig, 'foot_r')];
          anchors ??= feet;
          feet.forEach((foot, i) => expect(foot.distanceTo(anchors![i]!)).toBeLessThan(.002));
        }
        rig.sampleMotion(poses[2]!);
        const expected = ['foot_l', 'foot_r', ...upperNames].map(name => rig.group.getObjectByName(name)!.matrixWorld.clone());
        for (const index of [4, 0, 3, 1, 2]) rig.sampleMotion(poses[index]!);
        ['foot_l', 'foot_r', ...upperNames].forEach((name, i) => {
          const actual = rig.group.getObjectByName(name)!.matrixWorld.elements;
          actual.forEach((value, j) => expect(value).toBeCloseTo(expected[i]!.elements[j]!, 10));
        });
      }
    } finally { rig.dispose(); }
  });

  it('places feet with clearance and returns exactly to the authored preparation/recovery endpoints', async () => {
    const rig = await loadRig();
    try {
      for (const clip of strokes) {
        const event = eventFor(clip, 'right'), angle = THREE.MathUtils.degToRad(70) * (clip.startsWith('backhand') ? 1 : -1);
        const contact = sampleOpponentTimeline([event], event.contactTime)!;
        rig.sampleMotion({ ...contact, stance: { angle, weight: 1 } });
        const anchors = [point(rig, 'foot_l'), point(rig, 'foot_r')];
        const raised = [false, false];
        for (let i = 0; i <= 40; i++) {
          rig.sampleMotion({ ...contact, stance: { angle, weight: i / 40 } });
          [point(rig, 'foot_l'), point(rig, 'foot_r')].forEach((foot, index) => {
            if (foot.y > anchors[index]!.y + .045) raised[index] = true;
          });
        }
        expect(raised).toEqual([true, true]);
        for (const time of [event.start, event.end]) {
          const endpoint = { ...sampleOpponentTimeline([event], time)!, stance: undefined };
          rig.sampleMotion(endpoint);
          const expected = ['foot_l', 'foot_r', ...upperNames].map(name => rig.group.getObjectByName(name)!.matrixWorld.clone());
          rig.sampleMotion({ ...contact, stance: { angle, weight: 1 } });
          rig.sampleMotion({ ...endpoint, stance: { angle, weight: 0 } });
          ['foot_l', 'foot_r', ...upperNames].forEach((name, i) => expect(rig.group.getObjectByName(name)!.matrixWorld.elements).toEqual(expected[i]!.elements));
        }
      }
    } finally { rig.dispose(); }
  });
});
