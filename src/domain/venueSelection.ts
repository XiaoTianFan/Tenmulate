import {
  DEFAULT_ENVIRONMENT,
  isOutdoorVenue,
  isPracticeHall,
  practiceHalls,
  VENUE_LABELS,
  type PracticeHall,
  SCENE_DEFINITIONS,
  VENUE_IDS,
  type EnvironmentConfiguration,
  type LightingPreset,
  type VenueId
} from './environment';

export type CourtId = VenueId | PracticeHall;
export const courtIds: readonly CourtId[] = [...practiceHalls, ...VENUE_IDS];
export const courtId = (env: EnvironmentConfiguration): CourtId => env.hardCourtStyle ?? env.venue;
const hallNames: Record<PracticeHall, string> = { paris: 'Practice Hall 1', 'air-hall': 'Practice Hall 2' };
export const courtLabel = (id: CourtId) => isPracticeHall(id) ? hallNames[id] : VENUE_LABELS[id];
export const courtMaterial = (env: EnvironmentConfiguration) => SCENE_DEFINITIONS[env.venue].defaultSurface;
const presetHours = { day: 14, 'golden-hour': 18.5, night: 21.5 };
export function lightingPreset(lighting: LightingPreset) {
  return lighting === 'day' || lighting === 'golden-hour' || lighting === 'night'
    ? { lighting, timeOfDay: presetHours[lighting] }
    : { lighting };
}
export function timePreset(time: number): LightingPreset {
  return time < 6 || time >= 20 ? 'night' : time < 8 || time >= 17 ? 'golden-hour' : 'day';
}
export function clockLabel(hours: number) {
  const m = Math.round(hours * 60);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

// Select compatible lighting and weather. The caller decides which surface to simulate.
export function switchCourt(id: CourtId, previous?: EnvironmentConfiguration): EnvironmentConfiguration {
  const venue = isPracticeHall(id) ? 'timber-hall' : id;
  const outdoor = isOutdoorVenue(venue);
  const sameSetting = previous && isOutdoorVenue(previous.venue) === outdoor;
  const { hardCourtStyle: _style, ...rest } = previous ?? { ...DEFAULT_ENVIRONMENT, audience: 'empty' };
  return {
    ...rest,
    venue,
    ...(isPracticeHall(id) ? ({ hardCourtStyle: id, audience: 'empty' } as const) : {}),
    ...(sameSetting ? {} : lightingPreset(SCENE_DEFINITIONS[venue].defaultLighting)),
    ...(outdoor ? {} : ({ weather: 'clear', weatherIntensity: 0, windSpeedMps: 0 } as const))
  };
}
