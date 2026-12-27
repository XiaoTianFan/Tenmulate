import {
  arenaStyles,
  arenaVenue,
  DEFAULT_ENVIRONMENT,
  isArenaStyle,
  isOutdoorVenue,
  isPracticeHall,
  practiceHalls,
  VENUE_LABELS,
  type ArenaStyle,
  type PracticeHall,
  SCENE_DEFINITIONS,
  VENUE_IDS,
  type EnvironmentConfiguration,
  type LightingPreset,
  type VenueId
} from './environment';

export type CourtId = VenueId | PracticeHall | ArenaStyle;
export const courtIds: readonly CourtId[] = [...practiceHalls, ...arenaStyles, ...VENUE_IDS];
export const courtId = (env: EnvironmentConfiguration): CourtId => env.arenaStyle ?? env.hardCourtStyle ?? env.venue;
const hallNames: Record<PracticeHall, string> = { paris: 'Practice Hall 1', 'air-hall': 'Practice Hall 2' };
const arenaNames: Record<ArenaStyle, string> = { 'indoor-finals': 'Indoor Finals · Hard', 'desert-arena': 'Desert Arena · Hard' };
export const courtLabel = (id: CourtId) => isPracticeHall(id) ? hallNames[id] : isArenaStyle(id) ? arenaNames[id] : VENUE_LABELS[id];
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
  const venue = isPracticeHall(id) ? 'timber-hall' : isArenaStyle(id) ? arenaVenue(id) : id;
  const outdoor = isOutdoorVenue(venue);
  const sameSetting = previous && isOutdoorVenue(previous.venue) === outdoor;
  const { hardCourtStyle: _style, arenaStyle: _arena, ...rest } = previous ?? { ...DEFAULT_ENVIRONMENT, audience: 'empty' };
  return {
    ...rest,
    venue,
    ...(isPracticeHall(id) ? ({ hardCourtStyle: id, audience: 'empty' } as const) : {}),
    ...(isArenaStyle(id) ? { arenaStyle: id, audience: previous && !previous.hardCourtStyle ? previous.audience : 'full' } : {}),
    ...(sameSetting ? {} : lightingPreset(id === 'indoor-finals' ? 'indoor-bright' : SCENE_DEFINITIONS[venue].defaultLighting)),
    ...(outdoor ? {} : ({ weather: 'clear', weatherIntensity: 0, windSpeedMps: 0 } as const))
  };
}
