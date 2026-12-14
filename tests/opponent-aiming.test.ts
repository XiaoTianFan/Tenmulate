import { describe, expect, it } from 'vitest';
import { SHOTS } from '../src/content/bundled';
import { motionClip, motionEvent, rotateMotionPoint, sampleOpponentTimeline, withPreparedApproach,
  type MotionRepetition, type StrokeId } from '../src/engine/session/opponentTimeline';
import { planShotStance } from '../src/engine/session/opponentStance';
import { resolveTrajectory } from '../src/engine/trajectory/physics';

const base = SHOTS.find(shot => shot.family === 'groundstroke')!;
const strokes: StrokeId[] = ['forehand', 'backhand', 'forehand-slice', 'backhand-slice', 'forehand-volley', 'backhand-volley', 'serve', 'serve-compact', 'backhand-overhead'];
const repetition = (clip: StrokeId, hand: 'left' | 'right', crossCourt = false): MotionRepetition => {
  const mirror = hand === 'left' ? -1 : 1;
  return { index: 0, startTime: 5, shot: { ...base, opponentHand: hand,
    source: { x: 3 * mirror, y: 1.1, z: 12 }, target: { x: (crossCourt ? -4 : 3) * mirror, z: -6 },
    family: clip.startsWith('serve') ? 'serve' : clip.endsWith('overhead') ? 'overhead' : clip.endsWith('volley') ? 'volley' : 'groundstroke',
    stroke: clip.startsWith('backhand') ? 'backhand' : 'forehand', spin: clip.endsWith('slice') ? 'slice' : 'topspin',
    serveRhythm: clip === 'serve-compact' ? 'compact' : 'normal' } };
};
const angularError = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('shared opponent direction and stance planning', () => {
  it.each(strokes)('aims the calibrated %s launch axis at physical velocity for either hand', clip => {
    for (const hand of ['right', 'left'] as const) for (const x of [-12, 0, 12]) {
      const rep = { ...repetition(clip, hand), trajectory: { launchVelocity: { x, y: 4, z: -25 } } };
      const event = motionEvent(rep), metadata = motionClip(event.clip);
      const direction = rotateMotionPoint(metadata.launchDirectionLocal!, event.yaw, hand);
      expect(angularError(Math.atan2(direction.x, direction.z), Math.atan2(x, -25))).toBeLessThan(1e-10);
      const anchor = rotateMotionPoint(metadata.contactLocal!, event.yaw, hand);
      expect(event.root.x + anchor.x).toBeCloseTo(rep.shot.source.x, 10);
      expect(event.root.z + anchor.z).toBeCloseTo(rep.shot.source.z, 10);
    }
  });

  it('uses the solved initial heading when wind makes it differ from the landing bearing', () => {
    const rep = repetition('forehand-slice', 'right', true);
    const trajectory = resolveTrajectory({ ...rep.shot, trajectoryMode: 'natural', launchSpeedKmh: 78,
      spinRateRpm: 1700, windVelocity: { x: 3, y: 0, z: 0 } });
    const event = motionEvent({ ...rep, trajectory }), chord = motionEvent(rep);
    expect(angularError(event.yaw, chord.yaw)).toBeGreaterThan(.0001);
    const direction = rotateMotionPoint(motionClip(event.clip).launchDirectionLocal!, event.yaw, event.hand);
    expect(angularError(Math.atan2(direction.x, direction.z), Math.atan2(trajectory.launchVelocity.x, trajectory.launchVelocity.z))).toBeLessThan(1e-10);
  });

  it('keeps unsolved and invalid velocity drafts finite and uses their target bearing', () => {
    const rep = repetition('forehand', 'right'), expected = motionEvent(rep);
    for (const velocity of [{ x: 0, y: 0, z: 0 }, { x: NaN, y: 1, z: -2 }, { x: 1, y: 0, z: Infinity }]) {
      expect(motionEvent({ ...rep, trajectory: { launchVelocity: velocity } })).toEqual(expected);
    }
  });

  it('selects a continuous range of closed, semi-open and open supports with mirror symmetry', () => {
    for (const clip of strokes.slice(0, 6)) {
      // Test the same court directions from the natural side of each
      // stroke. A backhand from the forehand corner is an inside-out ball.
      const fromWing = (hand: 'left' | 'right', targetX: number) => {
        const sign = (clip.startsWith('forehand') ? 1 : -1) * (hand === 'left' ? -1 : 1);
        const rep = repetition(clip, hand);
        return motionEvent({ ...rep, shot: { ...rep.shot, source: { ...rep.shot.source, x: 3 * sign },
          target: { x: targetX * sign, z: -6 } } });
      };
      const line = fromWing('right', 3), cross = fromWing('right', -4);
      const drive = clip === 'forehand' || clip === 'backhand';
      expect(line.stance!.kind).toBe(drive ? 'closed' : 'step-in');
      expect(cross.stance!.kind).toBe('open');
      expect(Math.abs(line.stance!.angle - cross.stance!.angle)).toBeGreaterThan(.5);
      const semi = fromWing('right', -.2);
      expect(semi.stance!.kind).toBe('semi-open');
      for (const x of [3, -.2, -4]) {
        const right = fromWing('right', x), left = fromWing('left', x);
        expect(left.stance).toEqual(right.stance);
        expect(left.root.x).toBeCloseTo(-right.root.x, 10);
        expect(left.root.z).toBeCloseTo(right.root.z, 10);
      }
    }
    for (const x of [-.8, -.4, 0, .4, .8]) {
      const at = (offset: number) => planShotStance('forehand', { x: x + offset, y: 1, z: 12 }, { x: 12, z: -20 }, 'right', .2)!;
      expect(Math.abs(at(-.00001).angle - at(.00001).angle)).toBeLessThan(.001);
    }
  });

  it('uses one source-time stance phase across rhythm, prepared arrival, contact and recovery', () => {
    for (const motionRate of [.5, 1, 2.25]) {
      const rep = withPreparedApproach(null, { ...repetition('forehand', 'right'), motionRate,
        home: { x: -3, y: 0, z: 13 }, startTime: 12 });
      const event = motionEvent(rep);
      expect(event.entryTime).toBeGreaterThan(0);
      const before = sampleOpponentTimeline([event], event.start - 1e-6)!, start = sampleOpponentTimeline([event], event.start)!;
      expect(before.stance!.angle).toBe(start.stance!.angle);
      expect(before.stance!.weight).toBeCloseTo(start.stance!.weight, 4);
      for (const offset of [-.14, 0, .16]) expect(sampleOpponentTimeline([event], event.contactTime + offset / motionRate)!.stance!.weight).toBeCloseTo(1, 8);
      expect(sampleOpponentTimeline([event], event.end)!.stance!.weight).toBeCloseTo(0, 8);
      expect(sampleOpponentTimeline([event], event.end + 1e-6)!.stance).toBeUndefined();
    }
    for (const clip of ['serve', 'serve-compact', 'backhand-overhead'] as const) expect(motionEvent(repetition(clip, 'right')).stance).toBeUndefined();
  });
});
