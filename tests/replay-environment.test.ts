import { describe, expect, it } from 'vitest';
import { options, simulate } from '../src/match-replay/alternative';
import { reconstruct } from '../src/match-replay/timeline';
import { sampleMatch } from './fixtures/replay';
import { courtLabel } from '../src/domain/venueSelection';
import { isOutdoorVenue } from '../src/domain/environment';
import {
  clockLabel, courtId, courtIds, courtMaterial, defaultCourt, lightingPreset, renderCourt, storedCourt, switchCourt, timePreset, venueKey,
} from '../src/match-replay/replayEnvironment';

describe('replay courts', () => {
  it('keeps old saves and treats explicit render venues as one-off choices', () => {
    const saved = storedCourt('timber-hall', JSON.stringify(switchCourt('paris')));
    expect(courtLabel(courtId(saved))).toBe('Practice Hall 1');
    const dome = renderCourt(saved, 'practice-hall-2');
    expect(courtLabel(courtId(dome))).toBe('Practice Hall 2');
    expect(storedCourt('paris', JSON.stringify(dome))).toEqual(dome);
    expect(renderCourt(dome, 'practice-hall-1')).toEqual(saved);
    expect(renderCourt(saved)).toBe(saved);
    expect(courtId(saved)).toBe('paris');
  });

  it('uses the match surface by default and keeps demo preferences separate', () => {
    expect(defaultCourt('hard', true)).toBe('paris');
    expect(defaultCourt('hard', false)).toBe('timber-hall');
    expect(venueKey('paris')).not.toBe(venueKey('timber-hall'));
    for (const material of ['grass', 'clay', 'hard'] as const) {
      expect(courtMaterial(switchCourt(defaultCourt(material, false)))).toBe(material);
    }
  });
  it.each(courtIds)('restores %s with valid lighting and material', id => {
    const env = switchCourt(id);
    expect(courtId(env)).toBe(id);
    expect(storedCourt('timber-hall', JSON.stringify(env))).toEqual(env);
    expect(env.lighting.startsWith('indoor-')).toBe(!isOutdoorVenue(env.venue));
  });
  it('keeps time when changing outdoor courts and drops weather, wind and incompatible crowds indoors', () => {
    const night = { ...switchCourt('grass-center-court'), ...lightingPreset('night'), timeOfDay: 21.25,
      audience: 'full', weather: 'rain', windSpeedMps: 4, weatherIntensity: .6 } as const;
    expect(switchCourt('hard-open-arena', night)).toMatchObject({ timeOfDay: 21.25, weather: 'rain' });
    const paris = switchCourt('paris', night);
    expect(paris).toMatchObject({ lighting: 'indoor-warm', weather: 'clear', windSpeedMps: 0, audience: 'empty' });
    expect(switchCourt('covered-grass-arena', paris).hardCourtStyle).toBeUndefined();
    expect(timePreset(night.timeOfDay)).toBe('night');
    expect(timePreset(18.5)).toBe('golden-hour');
    expect(clockLabel(21.25)).toBe('21:15');
    expect(clockLabel(5)).toBe('05:00');
  });
  it('retains the selected hard pair across indoor/outdoor changes and ignores invalid saved colors', () => {
    const colors = { court: '#133c68', runoff: '#257245' };
    const paris = { ...switchCourt('paris'), hardCourtColors: colors };
    const clay = switchCourt('clay-stadium', paris);
    const restored = switchCourt('hard-open-arena', storedCourt('paris', JSON.stringify(clay)));
    expect(courtMaterial(clay)).toBe('clay');
    expect(restored.hardCourtColors).toEqual(colors);
    const invalid = { ...paris, hardCourtColors: { court: '#135', runoff: '#cccccc' } };
    expect(storedCourt('paris', JSON.stringify(invalid))).toEqual(switchCourt('paris'));
  });

  it('preserves tracked and alternative flight samples and the replay clock across visual changes', () => {
    const input = JSON.stringify(sampleMatch);
    const { data } = sampleMatch, point = data.points[0], viewer = point.shots[0].playerId;
    const original = reconstruct(data, point, viewer);
    const hit = original.hits[0], choice = options(point.shots[0], hit, viewer, data.surface)[0];
    const branch = simulate(sampleMatch, point, 0, hit, viewer, choice);
    expect(branch).not.toBeNull();
    for (const timeline of [original, reconstruct(data, point, viewer, branch)]) {
      const moments = [hit.tMs, hit.tMs + 120, hit.tMs + 360];
      const baseline = moments.map(ms => timeline.frameAt(ms, 1.7, true));
      expect(baseline[1]?.ball).toBeTruthy();
      for (const id of courtIds) {
        const view = { ...switchCourt(id), ...lightingPreset('night'), hardCourtColors: { court: '#114477', runoff: '#2f7521' } };
        const env = storedCourt('paris', JSON.stringify(view));
        const now = moments.map(ms => timeline.frameAt(ms, 1.7, true, undefined, courtId(env)));
        expect(now).toEqual(baseline);
        expect(timeline.surface).toBe(data.surface);
      }
    }
    expect(JSON.stringify(sampleMatch)).toBe(input);
  });

  it('sanitizes stale or corrupted local settings without changing defaults', () => {
    for (const value of [null, '{', 'false', '{"venue":"obsolete"}']) {
      expect(storedCourt('paris', value)).toEqual(switchCourt('paris'));
    }
    const env = storedCourt('paris', '{"venue":"hard-open-arena","timeOfDay":100,"windSpeedMps":999,"lighting":"indoor-warm"}');
    expect(env).toMatchObject({ timeOfDay: 23, lighting: 'night', windSpeedMps: 15 });
  });
});
