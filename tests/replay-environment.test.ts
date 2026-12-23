import { describe, expect, it } from 'vitest';
import { isOutdoorVenue } from '../src/domain/environment';
import {
  clockLabel, courtId, courtIds, courtMaterial, defaultCourt, lightingPreset, storedCourt, switchCourt, timePreset, venueKey,
} from '../src/match-replay/replayEnvironment';

describe('replay courts', () => {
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
  it('sanitizes stale or corrupted local settings without changing defaults', () => {
    for (const value of [null, '{', 'false', '{"venue":"obsolete"}']) {
      expect(storedCourt('paris', value)).toEqual(switchCourt('paris'));
    }
    const env = storedCourt('paris', '{"venue":"hard-open-arena","timeOfDay":100,"windSpeedMps":999,"lighting":"indoor-warm"}');
    expect(env).toMatchObject({ timeOfDay: 23, lighting: 'night', windSpeedMps: 15 });
  });
});
