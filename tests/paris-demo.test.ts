import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { exportPlan } from '../src/match-replay/exportPlan';
import { parisHomeOrbit } from '../src/match-replay/orbit';
import { readMatch } from '../src/match-replay/readMatch';
import { demoFor, parisDemo, volleySample } from '../src/match-replay/sample';
import { reconstruct } from '../src/match-replay/timeline';

const { data } = parisDemo;

it('starts with the Paris practice demo and keeps the separate approach link', async () => {
  expect(demoFor('')).toBe(parisDemo);
  expect(demoFor('#volley')).toBe(volleySample);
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
    const timeline = reconstruct(data, point, viewer);
    expect(timeline.courtOnly).toBe(true);
    for (const shot of point.shots) for (const orbit of [undefined, parisHomeOrbit]) {
      const frame = timeline.frameAt(shot.tMs, 16 / 9, true, orbit, true)!;
      expect(frame.ball).toBeTruthy();
      expect(frame.motion).toBeNull();
      expect(frame.viewerSwing).toBeUndefined();
      expect(frame.nearMotion).toBeUndefined();
    }
  }
  const local = structuredClone(data);
  expect(reconstruct(local, local.points[0], 'A').courtOnly).toBe(false);
});
