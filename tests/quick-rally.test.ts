import { describe, expect, it, vi } from 'vitest';
import * as practiceReturns from '../src/engine/session/practiceReturn';
import { DRILL_BY_CATEGORY } from '../src/content/bundled';
import { compileSession, type SessionSettings } from '../src/engine/session/compileSession';
import { preparePreviewBatch } from '../src/engine/session/practicePreview';
import { DEFAULT_RETURN_LANDING_ZONE } from '../src/engine/session/returnLandingZone';
import { defaultReturnShot } from '../src/engine/session/returnShot';
import { bounceContactPhase } from '../src/engine/session/bounceContact';
import type { ContactTiming } from '../src/content/types';
import { trajectoryReadout } from '../src/engine/trajectory/trajectoryReadout';
import { horizontalDistance, receivingBase } from '../src/engine/session/opponentRecovery';
import { motionEvent } from '../src/engine/session/opponentTimeline';
import { groundedOpponentShot } from '../src/engine/session/opponentContact';

const settings: SessionSettings = { mode: 'quick-practice', repetitions: 6, workBlockSize: 6, restSeconds: 0, shotIntervalSeconds: 5,
  rhythmPercent: 100, movementPercent: 100, variationPercent: 8, timingVariationPercent: 0, launchSpeedKmh: 70,
  spin: 'topspin', spinRateRpm: 1103, surface: 'hard', seed: '18427', opponentHand: 'right', serveRhythm: 'normal',
  practiceShotType: 'groundstroke', landingDepthM: 8.5, opponentPosition: { x: 0, z: 12.9 },
  rally: { landingZone: DEFAULT_RETURN_LANDING_ZONE, shot: defaultReturnShot('groundstroke'), opponentContactTiming: 'descent' } };
const drill = DRILL_BY_CATEGORY.get('Quick Rally')!;
describe('physical Quick Rally returns', () => {
  it('solves standalone returns only at set endings, keeping the final ball before rest', () => {
    const solve = vi.spyOn(practiceReturns, 'resolvePracticeReturn');
    try {
      const session = compileSession(drill, { ...settings, repetitions: 4, workBlockSize: 2, restSeconds: 5 });
      expect(session.planningIssues ?? []).toEqual([]);
      expect(solve).toHaveBeenCalledTimes(2);
      expect(session.repetitions.map(rep => rep.returnStatus)).toEqual(['linked', 'rest', 'linked', 'quick-practice']);
      expect(session.restPeriods).toHaveLength(1);
      const ending = session.repetitions[1]!, final = session.repetitions[3]!;
      expect(session.restPeriods[0]!.startTime).toBeGreaterThanOrEqual(ending.startTime + ending.rallyReturn!.contactTime + ending.rallyReturn!.duration);
      expect(session.duration).toBeGreaterThanOrEqual(final.startTime + final.rallyReturn!.contactTime + final.rallyReturn!.duration);
    } finally { solve.mockRestore(); }
  });
  it.each([50, 60, 70])('keeps %s km/h intentions connected and low at short and long intervals', pace => {
    for (const interval of [2.5, 5]) {
      const session = compileSession(drill, { ...settings, repetitions: 4, shotIntervalSeconds: interval,
        launchSpeedKmh: pace, landingDepthM: 10, rally: { ...settings.rally!, shot: { ...settings.rally!.shot, paceKmh: pace } } });
      expect(session.planningIssues ?? []).toEqual([]);
      expect(session.repetitions).toHaveLength(4);
      for (const rep of session.repetitions.slice(0, -1)) {
        expect(rep.returnStatus).toBe('linked');
        for (const flight of [rep.trajectory, rep.rallyReturn!.trajectory]) {
          expect(trajectoryReadout(flight).netClearance).toBeLessThan(1.9);
          expect(flight.solution!.targetErrorM).toBeLessThan(.18);
        }
        expect(bounceContactPhase(rep.reachability.contact!)).toBe('descent');
        expect(bounceContactPhase(rep.rallyReturn!.trajectory.samples.at(-1)!)).toBe('descent');
      }
    }
  });
  it.each([[7.7, 'descent', 'rise'], [10.75, 'rise', 'descent']] as const)(
    'uses the nearer supported stance at %s m without changing the player timing', (z, expected, forced) => {
      const landingZone = { minX: .98, maxX: 1, minZ: z, maxZ: z + .02 };
      const link = (opponentContactTiming: 'auto' | ContactTiming) => {
        const session = compileSession(drill, { ...settings, repetitions: 2, practiceStroke: 'auto',
          rally: { ...settings.rally!, landingZone, opponentContactTiming } });
        expect(session.planningIssues ?? []).toEqual([]);
        const [previous, next] = session.repetitions.map(motionEvent);
        const incoming = next!.incomingContact!;
        const flight = session.repetitions[0]!.rallyReturn!.trajectory;
        expect(bounceContactPhase(session.repetitions[0]!.reachability.contact!)).toBe('descent');
        expect(flight.samples.at(-1)!.position).toEqual(next!.source);
        expect(groundedOpponentShot(session.repetitions[1]!.shot)).toBe(true);
        const { center } = receivingBase(previous!, incoming.releaseTime);
        return { phase: incoming.phase, distance: horizontalDistance(center, next!.root), rate: next!.rate, movement: next!.movementRate };
      };
      const automatic = link('auto'), manual = link(forced);
      expect(manual.phase).toBe(forced);
      expect(automatic).toMatchObject({ phase: expected, rate: 1, movement: 1 });
      expect(automatic.distance).toBeLessThan(.35);
      expect(automatic.distance).toBeLessThan(manual.distance - 1.5);
    });

  it('uses a defensive slice for a skid and resumes the configured drive on the next higher bounce', () => {
    const landingZone = { minX: -1.45, maxX: 1.45, minZ: 7, maxZ: 9 };
    const session = compileSession(drill, { ...settings, seed: '22552', repetitions: 4, surface: 'grass',
      trajectoryMode: 'natural', bounceFactor: .68, practiceStroke: 'auto',
      rally: { ...settings.rally!, landingZone, opponentContactTiming: 'auto' } });
    expect(session.planningIssues ?? []).toEqual([]);
    expect(session.repetitions).toHaveLength(4);
    const [, first, skid, next] = session.repetitions;
    expect(first!.shot.source.y).toBeGreaterThanOrEqual(.65);
    expect(skid!.shot.source.y).toBeLessThan(.45);
    expect(motionEvent(skid!).clip).toBe('backhand-slice');
    expect(skid!.trajectory.intent).toMatchObject({ spin: 'slice', spinRateRpm: 1100 });
    expect(next!.shot.source.y).toBeGreaterThanOrEqual(.65);
    expect(next!.shot.spin).toBe('topspin');
    for (const [i, rep] of session.repetitions.entries()) {
      expect(rep.shot.spin).toBe(rep.trajectory.intent.spin);
      if (i) expect(session.repetitions[i - 1]!.rallyReturn!.trajectory.samples.at(-1)!.position).toEqual(rep.shot.source);
    }
  });

  it('connects real incoming and return contacts, including streamed batch seams', () => {
    const session = compileSession(drill, settings);
    expect(session.planningIssues ?? []).toEqual([]);
    const batch = preparePreviewBatch({ drill, settings, last: session.repetitions.at(-1)!, cycle: 1 });
    const reps = [...session.repetitions.slice(0, -1), batch.last, ...batch.next.repetitions];
    for (let i = 0; i < reps.length - 1; i++) {
      const a = reps[i]!, b = reps[i + 1]!, r = a.rallyReturn!;
      expect(a.returnStatus).toBe('linked');
      expect(r.trajectory.intent.source).toEqual(a.reachability.contact!.position);
      expect(r.trajectory.samples.at(-1)!.position).toEqual(b.shot.source);
      expect(a.startTime + r.contactTime + r.duration).toBeCloseTo(b.startTime, 8);
      expect(a.recoveryPolicy).not.toBe('home');
    }
    const phases = new Set(reps.flatMap(r => r.rallyReturn && r.returnStatus === 'linked' ? [bounceContactPhase(r.rallyReturn.trajectory.samples.at(-1)!)] : []));
    expect([...phases]).toEqual(['descent']);
    for (const rep of reps) if (rep.rallyReturn) expect(bounceContactPhase(rep.reachability.contact!)).toBe('descent');
  });
  it.each((['rise', 'apex', 'descent'] as ContactTiming[]).flatMap(player =>
    (['rise', 'apex', 'descent'] as ContactTiming[]).map(opponent => [player, opponent] as const)))
  ('honors player %s and supported opponent %s contacts at a faster requested interval', (player, opponent) => {
    const session = compileSession(drill, { ...settings, repetitions: 3, shotIntervalSeconds: 2.5,
      rally: { ...settings.rally!, shot: { ...settings.rally!.shot, contactTiming: player }, opponentContactTiming: opponent } });
    expect(session.planningIssues ?? []).toEqual([]);
    expect(session.repetitions).toHaveLength(3);
    for (const rep of session.repetitions.slice(0, -1)) {
      expect(rep.returnStatus).toBe('linked');
      expect(bounceContactPhase(rep.reachability.contact!)).toBe(player);
      const contact = rep.rallyReturn!.trajectory.samples.at(-1)!;
      const actualPhase = bounceContactPhase(contact);
      expect(opponent === 'apex' ? ['apex', 'descent'] : [opponent]).toContain(actualPhase);
      const next = session.repetitions[rep.index + 1]!;
      expect(groundedOpponentShot(next.shot)).toBe(true);
      if (actualPhase !== opponent) expect(next.incomingContact!.contactTime).toBeGreaterThan(next.incomingContact!.apexTime!);
    }
  });
  it('keeps other Quick Practice modes as independent feeds', () => {
    const other = compileSession(DRILL_BY_CATEGORY.get('Return Practice')!, { ...settings, practiceShotType: 'serve' });
    expect(other.repetitions.every(r => r.rallyReturn && r.returnStatus === 'quick-practice')).toBe(true);
  });
  it('uses a serve only to open a rally, then returns from the player ball', () => {
    const session = compileSession(drill, { ...settings, practiceShotType: 'serve', spin: 'flat', launchSpeedKmh: 150, landingDepthM: 5.2, opponentPosition: { x: -1, z: 12.4 }, repetitions: 3 });
    expect(session.planningIssues ?? []).toEqual([]);
    expect(session.repetitions.map(r => r.shot.family)).toEqual(['serve', 'groundstroke', 'groundstroke']);
    expect(session.repetitions[0]!.rallyReturn).toBeDefined();
  });
});
