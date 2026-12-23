import type { SurfaceId } from '../domain/court';
import {
  DEFAULT_ENVIRONMENT, isOutdoorVenue, normalizeEnvironmentConfiguration, SCENE_DEFINITIONS, VENUE_IDS,
  type EnvironmentConfiguration, type LightingPreset, type VenueId,
} from '../domain/environment';

export type ReplayCourtId = VenueId | 'paris';
export const courtIds: readonly ReplayCourtId[] = ['paris', ...VENUE_IDS];
export const courtId = (env: EnvironmentConfiguration): ReplayCourtId => env.hardCourtStyle === 'paris' ? 'paris' : env.venue;
export const courtMaterial = (env: EnvironmentConfiguration) => SCENE_DEFINITIONS[env.venue].defaultSurface;
const presetHours = { day: 14, 'golden-hour': 18.5, night: 21.5 };
export function lightingPreset(lighting: LightingPreset) {
  return lighting === 'day' || lighting === 'golden-hour' || lighting === 'night'
    ? { lighting, timeOfDay: presetHours[lighting] } : { lighting };
}
export function timePreset(time: number): LightingPreset {
  return time < 6 || time >= 20 ? 'night' : time < 8 || time >= 17 ? 'golden-hour' : 'day';
}
export function clockLabel(hours: number) {
  const m = Math.round(hours * 60);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

// Only the scene and acoustics use this surface. The analysis and alternative
// shot solver keep the match's own surface, even while trying another court.
export function switchCourt(id: ReplayCourtId, previous?: EnvironmentConfiguration): EnvironmentConfiguration {
  const venue = id === 'paris' ? 'timber-hall' : id;
  const outdoor = isOutdoorVenue(venue);
  const sameSetting = previous && isOutdoorVenue(previous.venue) === outdoor;
  const { hardCourtStyle: _style, ...rest } = previous ?? { ...DEFAULT_ENVIRONMENT, audience: 'empty' };
  return {
    ...rest, venue,
    ...(id === 'paris' ? { hardCourtStyle: 'paris', audience: 'empty' } as const : {}),
    ...(sameSetting ? {} : lightingPreset(SCENE_DEFINITIONS[venue].defaultLighting)),
    ...(outdoor ? {} : { weather: 'clear', weatherIntensity: 0, windSpeedMps: 0 } as const),
  };
}
export function defaultCourt(surface: SurfaceId, demo: boolean): ReplayCourtId {
  return surface === 'clay' ? 'clay-stadium' : surface === 'grass' ? 'covered-grass-arena' : demo ? 'paris' : 'timber-hall';
}
export function storedCourt(fallback: ReplayCourtId, json: string | null): EnvironmentConfiguration {
  if (!json) return switchCourt(fallback);
  try {
    const raw = JSON.parse(json);
    if (!raw || !VENUE_IDS.includes(raw.venue)) return switchCourt(fallback);
    const env = normalizeEnvironmentConfiguration(raw);
    const { venue, lighting } = env;
    if (isOutdoorVenue(venue)) {
      const timeOfDay = Math.max(5, Math.min(23, Math.round(env.timeOfDay * 4) / 4));
      return { ...env, timeOfDay, lighting: timePreset(timeOfDay), windSpeedMps: Math.min(15, env.windSpeedMps) };
    }
    return { ...env, lighting: lighting.startsWith('indoor-') ? lighting : SCENE_DEFINITIONS[venue].defaultLighting,
      weather: 'clear', weatherIntensity: 0, windSpeedMps: 0 };
  } catch { return switchCourt(fallback); }
}
export const venueKey = (fallback: ReplayCourtId) => 'tenmulate.replay.venue.' + fallback;
export function readCourt(fallback: ReplayCourtId) {
  try { return storedCourt(fallback, window.localStorage.getItem(venueKey(fallback))); }
  catch { return switchCourt(fallback); }
}
