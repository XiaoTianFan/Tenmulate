import { describe, expect, it } from 'vitest';
import { DRILLS, SHOTS } from '../src/content/bundled';
import { PLAYER_DRILLS } from '../src/content/playerDrills';
import type { ShotDefinitionV1 } from '../src/content/types';
import { compileSession, type SessionSettings } from '../src/engine/session/compileSession';
import { resolveOpponentOpening } from '../src/engine/session/opponentOpening';
import { motionEvent } from '../src/engine/session/opponentTimeline';
import { aimDirectionToCourtPoint, resolveTrajectory } from '../src/engine/trajectory/physics';

const settings: SessionSettings = { repetitions: 1, mode: 'quick-practice', launchSpeedKmh: 78, surface: 'hard',
  seed: 'directional-opening', variationPercent: 0, timingVariationPercent: 0, spin: 'preset', opponentHand: 'right',
  workBlockSize: 50, restSeconds: 0, serveRhythm: 'normal' };
const groundstroke = SHOTS.find(shot => shot.family === 'groundstroke')!;

describe('root-anchored opening contacts', () => {
  it.each(['left', 'right'] as const)('keeps the %s-handed body at its anchor when a target changes after fitting', hand => {
    const root = { x: 1.2, z: 12.8 };
    let shot: ShotDefinitionV1 = { ...groundstroke, source: { ...root, y: 1.05 }, opponentHand: hand, stroke: 'forehand' };
    const sources: number[] = [];
    for (const x of [-3.8, 3.8, -2.4]) {
      let solves = 0;
      const result = resolveOpponentOpening({ ...shot, target: { x, z: -8.5 } }, root, 0, next => {
        solves++;
        // Natural mode compensates the launch bearing for spin/wind. Exact
        // mode pins aim to the target chord and would not exercise refitting.
        return { trajectory: resolveTrajectory({ ...next, launchSpeedKmh: 78, trajectoryMode: 'natural',
          spin: 'slice', spinRateRpm: 1700, windVelocity: { x: 3, y: 0, z: 0 } }) };
      });
      shot = result.shot;
      const event = motionEvent({ index: 0, startTime: 3, shot, trajectory: result.fit.trajectory });
      const chordEvent = motionEvent({ index: 0, startTime: 3, shot });
      const headingDifference = Math.atan2(Math.sin(event.yaw - chordEvent.yaw), Math.cos(event.yaw - chordEvent.yaw));
      expect(Math.abs(headingDifference)).toBeGreaterThan(1e-4);
      expect(solves).toBeGreaterThan(1);
      expect(solves).toBeLessThanOrEqual(4);
      expect(Math.hypot(event.root.x - root.x, event.root.z - root.z)).toBeLessThan(.001);
      expect(shot.source.y).toBe(1.05);
      expect(result.fit.trajectory.intent.source).toEqual(shot.source);
      expect(result.fit.trajectory.samples[0]!.position).toEqual(shot.source);
      sources.push(shot.source.x);
    }
    expect(Math.max(...sources) - Math.min(...sources)).toBeGreaterThan(.03);
  });

  it('does not repeat a full solve when target and launch bearings already agree', () => {
    let solves = 0;
    const shot = { ...groundstroke, source: { x: 0, y: 1.05, z: 12.8 }, target: { x: -2.4, z: -8.5 } };
    resolveOpponentOpening(shot, { x: 0, z: 12.8 }, 0, next => {
      solves++;
      return { trajectory: resolveTrajectory({ ...next, launchSpeedKmh: 78,
        aimDirectionDeg: aimDirectionToCourtPoint(next.source, next.target), trajectoryMode: 'natural' }) };
    });
    expect(solves).toBe(1);
  });

  it.each(['groundstroke', 'slice', 'volley', 'serve'] as const)('anchors Quick Practice %s feeds while the contact follows direction', type => {
    const root = { x: 1.2, z: type === 'volley' ? 4 : 12.8 };
    const reps = [-12, 12].map(aimDirectionDeg => compileSession(DRILLS[0]!, {
      ...settings, practiceShotType: type === 'slice' ? 'groundstroke' : type,
      spin: type === 'slice' ? 'slice' : 'flat', launchSpeedKmh: type === 'serve' ? 135 : 78,
      landingDepthM: type === 'serve' ? 5.05 : 8.5, aimDirectionDeg, opponentPosition: root,
    }).repetitions[0]!);
    for (const rep of reps) {
      const event = motionEvent(rep);
      expect(Math.hypot(event.root.x - root.x, event.root.z - root.z)).toBeLessThan(.001);
      expect(rep.trajectory.samples[0]!.position).toEqual(rep.shot.source);
    }
    expect(Math.hypot(reps[0]!.shot.source.x - reps[1]!.shot.source.x,
      reps[0]!.shot.source.z - reps[1]!.shot.source.z)).toBeGreaterThan(.01);
  });

  it.each(['baseline-corner-switch', 'return-practice'])('shares opening contact placement with the %s drill', id => {
    const drill = PLAYER_DRILLS.find(entry => entry.id === id)!;
    const session = compileSession(drill, { ...settings, mode: 'drill', windVelocity: { x: 2, y: 0, z: 0 } });
    const opening = session.repetitions[0]!;
    const event = motionEvent(opening);
    expect(Math.hypot(event.root.x - drill.launch.position.x, event.root.z - drill.launch.position.z)).toBeLessThan(.001);
    expect(opening.trajectory.samples[0]!.position).toEqual(opening.shot.source);
  });

  it.each(['left', 'right'] as const)('keeps repeated compensated %s-handed serves on their precise body anchor', opponentHand => {
    const root = { x: 0, z: 12.885 };
    const session = compileSession(DRILLS[0]!, { ...settings, repetitions: 3, opponentHand, seed: 'refinement',
      practiceShotType: 'serve', practiceStroke: 'alternate', opponentPosition: root, trajectoryMode: 'natural',
      shotIntervalSeconds: 8, rhythmPercent: 100, movementPercent: 80, launchSpeedKmh: 70,
      spin: 'topspin', spinRateRpm: 1103, landingDepthM: 8.5, aimDirectionDeg: 0 });
    for (const rep of session.repetitions) {
      const event = motionEvent(rep);
      expect(Math.hypot(event.root.x - root.x, event.root.z - root.z)).toBeLessThan(1e-4);
      expect(rep.trajectory.intent.source).toEqual(rep.shot.source);
      expect(rep.trajectory.samples[0]!.position).toEqual(rep.shot.source);
    }
  });
});
