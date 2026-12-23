import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { exportPlan } from '../src/match-replay/exportPlan';
import { parisHomeOrbit } from '../src/match-replay/orbit';
import { readMatch } from '../src/match-replay/readMatch';
import { demoFor, parisDemo, volleySample } from '../src/match-replay/sample';
import { reconstruct } from '../src/match-replay/timeline';

const { data } = parisDemo;

it('opens the nine-point Paris pack by default, including existing Paris links', () => {
  expect(demoFor('')).toEqual({ source: 'study', bundle: parisDemo });
  expect(demoFor('#paris')).toBe(demoFor(''));
  expect(demoFor('#unknown')).toBe(demoFor(''));
  expect(demoFor('#volley')).toEqual({ source: 'sample', bundle: volleySample });
});

it('retains the original nine-point file, server order and all 58 contacts', async () => {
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

it('shows only the court and ball at every demo contact in either POV and orbit', () => {
  for (const viewer of data.players) for (const point of data.points) {
    const timeline = reconstruct(data, point, viewer, null, 'ball-study');
    expect(timeline.courtOnly).toBe(true);
    for (const shot of point.shots) for (const orbit of [undefined, parisHomeOrbit]) {
      const frame = timeline.frameAt(shot.tMs, 16 / 9, true, orbit, true)!;
      expect(frame.ball).toBeTruthy();
      expect(frame.motion).toBeNull();
      expect(frame.viewerSwing).toBeUndefined();
      expect(frame.nearMotion).toBeUndefined();
    }
  }
  // Metadata on an imported package must never opt it out of rendering.
  const local = { ...volleySample.data, analysisId: data.analysisId };
  expect(reconstruct(local, local.points[0], 'A').courtOnly).toBe(false);
});
