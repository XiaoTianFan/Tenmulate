import type { SurfaceId } from '../domain/court';
import {
  arenaStyles, isOutdoorVenue, normalizeEnvironmentConfiguration, SCENE_DEFINITIONS, VENUE_IDS, type EnvironmentConfiguration,
} from '../domain/environment';
import { switchCourt, timePreset, type CourtId as ReplayCourtId } from '../domain/venueSelection';
export {
  clockLabel, courtId, courtIds, courtMaterial, lightingPreset, switchCourt, timePreset, type CourtId as ReplayCourtId,
} from '../domain/venueSelection';

// Stable, human-readable agent choices. Old saved court IDs remain local.
export const renderVenues = ['practice-hall-1', 'practice-hall-2', ...arenaStyles, ...VENUE_IDS] as const;
export type RenderVenue = typeof renderVenues[number];
export function renderVenueId(requested: RenderVenue): ReplayCourtId {
  return requested === 'practice-hall-1' ? 'paris' : requested === 'practice-hall-2' ? 'air-hall' : requested;
}
export function renderCourt(saved: EnvironmentConfiguration, requested?: RenderVenue) {
  return requested === undefined ? saved : switchCourt(renderVenueId(requested));
}

// A match supplies the fallback view. Only the scene and acoustics use the
// chosen venue. Reconstructed and alternative shots retain the match surface.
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
