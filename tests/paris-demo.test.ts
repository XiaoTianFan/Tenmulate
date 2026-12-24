import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { demoSource } from '../src/match-replay/demoSource';
import { exportPlan } from '../src/match-replay/exportPlan';
import { parisHomeOrbit } from '../src/match-replay/orbit';
import { readMatch } from '../src/match-replay/readMatch';
import { parisDemo, parisVisit } from '../src/match-replay/sample';
import { reconstruct } from '../src/match-replay/timeline';

const { data } = parisDemo;

it('recognizes the opt-in sample even when the analysis file has been relabelled', () => {
  expect(demoSource({ ...data, analysisId: 'my-match' })).toBe(true);
  expect(demoSource({ ...data, analysisId: 'my-match', recording: { ...data.recording, sha256: 'b'.repeat(64) } })).toBe(false);
  expect(parisVisit).toEqual({ source: 'demo', bundle: parisDemo });
  expect(data.recording).toEqual({
    durationMs: 112033, size: 10552855, sha256: '65be17ba5ac2bbdc722d7d513d129626e71784289732d06cbdbb2285ee731d93',
  });
});

it('validates the nine-point package, server order and all 58 contacts', async () => {
  const bytes = readFileSync('src/match-replay/paris.json', 'utf8');
  const file = new File([bytes], 'paris.json');
  expect(await readMatch({ source: { kind: 'editor' }, file })).toEqual({ match: parisDemo });
  expect(data.points).toHaveLength(9);
  expect(data.points.flatMap(p => p.shots)).toHaveLength(58);
  expect(data.points.map(p => p.serverId).join('')).toBe('AAAAABBBB');
});

it('retains the second-point volley, bounce and 60 fps export timing', () => {
  const volley = data.points[1].shots.at(-1)!;
  expect(volley).toMatchObject({ stroke: 'forehand', form: 'volley', playerId: 'A', tMs: 17675, bounce: { tMs: 18327 } });
  for (const viewer of data.players) {
    const plan = exportPlan(data, { viewer, width: 1280, fps: 60, first: 0, last: 8, stacked: false, audio: false, guide: true });
    expect(plan.count).toBe(5288);
    expect(plan.at(627)).toMatchObject({ point: 1, timeMs: volley.tMs });
    expect(plan.skipped).toBe(0);
  }
});

it('uses the same opponent for first person, orbit and export across all 58 contacts', () => {
  for (const viewer of data.players) {
    const plan = exportPlan(data, { viewer, width: 1280, fps: 60, first: 0, last: 8, stacked: true, audio: true, guide: false });
    let sampled = 0;
    for (const segment of plan.segments) {
      const point = data.points[segment.point];
      const timeline = reconstruct(data, point, viewer);
      for (const [i, shot] of point.shots.entries()) {
        const tick = Math.round((shot.tMs - segment.startMs) * plan.fps / 1000);
        const { timeMs } = plan.at(segment.firstFrame + tick);
        expect(timeMs).toBe(shot.tMs);
        const eye = timeline.frameAt(timeMs, 16 / 9, false)!;
        const orbit = timeline.frameAt(timeMs, 16 / 9, true, parisHomeOrbit, 'paris')!;
        expect(eye.ball).toBeTruthy();
        expect(eye.path).toBeNull();
        expect(eye.nearMotion).toBeNull();
        expect(eye.nearImpact).toBeUndefined();
        expect(eye.motion).toBeTruthy();
        expect(orbit.motion).toEqual(eye.motion);
        expect(orbit.nearMotion).toBeTruthy();
        const hitter = shot.playerId === viewer ? orbit.nearMotion : eye.motion;
        expect(hitter?.event?.index, shot.shotId).toBe(i);
        expect(hitter?.event?.contactTime, shot.shotId).toBe(timeMs / 1000);
        sampled++;
      }
    }
    expect(sampled).toBe(58);
  }
});
