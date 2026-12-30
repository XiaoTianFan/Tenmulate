import { normalizeHardCourtColors, type HardCourtColors } from './hardCourtColors.ts';
import type { SurfaceId } from './court.ts';

export const VENUE_IDS = [
  'hard-open-arena',
  'clay-sunset-arena',
  'grass-center-court',
  'timber-hall',
  'clay-stadium',
  'covered-grass-arena',
] as const;

export type VenueId = (typeof VENUE_IDS)[number];
export type VenueSetting = 'outdoor' | 'indoor';
export type LightingPreset = 'day' | 'golden-hour' | 'night' | 'indoor-neutral' | 'indoor-warm' | 'indoor-bright';
export type WeatherCondition = 'clear' | 'overcast' | 'rain';
export type AudienceOccupancy = 'empty' | 'half' | 'full';
export const normalizeAudienceOccupancy = (value: unknown): AudienceOccupancy =>
  value === 'empty' || value === 'half' || value === 'full' ? value : DEFAULT_ENVIRONMENT.audience;

export type SceneDefinition = Readonly<{
  id: VenueId;
  label: string;
  shortLabel: string;
  setting: VenueSetting;
  defaultSurface: SurfaceId;
  defaultLighting: LightingPreset;
  background: number;
  fogNear: number;
  fogFar: number;
}>;

export const SCENE_DEFINITIONS: Readonly<Record<VenueId, SceneDefinition>> = Object.freeze({
  'hard-open-arena': {
    id: 'hard-open-arena', label: 'Outdoor Arena · Hard', shortLabel: 'Outdoor · Hard', setting: 'outdoor',
    defaultSurface: 'hard', defaultLighting: 'day', background: 0x82bce4, fogNear: 62, fogFar: 150,
  },
  'clay-sunset-arena': {
    id: 'clay-sunset-arena', label: 'Outdoor Arena · Clay', shortLabel: 'Outdoor · Clay', setting: 'outdoor',
    defaultSurface: 'clay', defaultLighting: 'golden-hour', background: 0xd9976f, fogNear: 64, fogFar: 152,
  },
  'grass-center-court': {
    id: 'grass-center-court', label: 'Outdoor Arena · Grass', shortLabel: 'Outdoor · Grass', setting: 'outdoor',
    defaultSurface: 'grass', defaultLighting: 'day', background: 0x8cc5e8, fogNear: 64, fogFar: 154,
  },
  'timber-hall': {
    id: 'timber-hall', label: 'Indoor Court · Hard', shortLabel: 'Indoor · Hard', setting: 'indoor',
    defaultSurface: 'hard', defaultLighting: 'indoor-warm', background: 0x32383a, fogNear: 46, fogFar: 90,
  },
  'clay-stadium': {
    id: 'clay-stadium', label: 'Indoor Court · Clay', shortLabel: 'Indoor · Clay', setting: 'indoor',
    defaultSurface: 'clay', defaultLighting: 'indoor-bright', background: 0x24282d, fogNear: 48, fogFar: 96,
  },
  'covered-grass-arena': {
    id: 'covered-grass-arena', label: 'Indoor Court · Grass', shortLabel: 'Indoor · Grass', setting: 'indoor',
    defaultSurface: 'grass', defaultLighting: 'indoor-neutral', background: 0x8b9da6, fogNear: 52, fogFar: 104,
  },
});

// Keep the original hall ID so saved projects and replay links still load.
export const practiceHalls = ['paris', 'air-hall'] as const;
export type PracticeHall = typeof practiceHalls[number];
export const isPracticeHall = (id: unknown): id is PracticeHall => practiceHalls.some(hall => id === hall);

/** Circuit venues reuse a registered playing surface and lower seat map.
 * The environment venue determines sky, weather, lighting and acoustics. */
export const clayArenaStyles = [
  'roman-clay', 'coastal-clay', 'metal-clay', 'blue-clay', 'garden-clay', 'canopy-clay', 'bavarian-clay', 'adriatic-clay',
  'classic-clay', 'lake-clay', 'seville-04', 'seville-11', 'hill-clay', 'riviera-clay',
  'madrid-ring', 'valencia-ring', 'benidorm-clay', 'buenos-aires-clay', 'estoril-clay',
] as const;
export const grassArenaStyles = ['westphalia-grass', 'club-grass', 'hill-grass', 'eastbourne-grass'] as const;
const indoorHardArenaStyles = [
  'indoor-finals', 'london-indoor', 'basel-indoor', 'paris-indoor',
  'harbour-arena', 'vienna-indoor', 'rotterdam-indoor', 'iberian-indoor',
  'riverbank-arena', 'adelaide-hard', 'steppe-indoor', 'arch-indoor',
  'nordic-charcoal', 'nordic-indoor', 'pavilion-indoor', 'valley-indoor', 'bluff-indoor',
  'exhibition-black', 'neva-indoor', 'milan-indoor', 'lake-indoor', 'antwerp-indoor',
  'marseille-indoor', 'metz-indoor', 'sofia-indoor', 'cologne-indoor', 'malaga-indoor',
  'belgrade-indoor', 'nis-indoor', 'trier-indoor', 'glasgow-indoor', 'birmingham-indoor',
] as const;
// The temporary roofs in the open stadium cover the entire playing area.
// Use the covered clay lighting and weather model beneath both of them.
const indoorArenaStyles = [...indoorHardArenaStyles, 'lake-clay', 'seville-04', 'seville-11'] as const;
export const arenaStyles = [
  ...indoorHardArenaStyles, 'desert-arena', 'petal-stadium', 'river-arena',
  'island-arena', 'canopy-arena', 'oasis-arena', 'maple-arena', 'park-arena',
  'diamond-stadium', 'dune-arena', 'pacific-arena', 'metropolitan-open', 'metropolitan-hard', 'queens-grandstand', 'capital-hard',
  'lagoon-arena', 'bay-stadium', 'bay-blue', 'lotus-stadium', 'pacific-bowl',
  'melbourne-green', 'houston-hard', 'los-angeles-hard', 'sydney-open',
  ...clayArenaStyles, ...grassArenaStyles,
] as const;
export type ClayArenaStyle = typeof clayArenaStyles[number];
export type GrassArenaStyle = typeof grassArenaStyles[number];
export type IndoorArenaStyle = typeof indoorArenaStyles[number];
export type ArenaStyle = typeof arenaStyles[number];
export const isArenaStyle = (id: unknown): id is ArenaStyle => arenaStyles.some(style => id === style);
export const isIndoorArenaStyle = (id: unknown): id is IndoorArenaStyle => indoorArenaStyles.some(style => id === style);
export const isClayArenaStyle = (id: unknown): id is ClayArenaStyle => clayArenaStyles.some(style => id === style);
export const isGrassArenaStyle = (id: unknown): id is GrassArenaStyle => grassArenaStyles.some(style => id === style);
export const arenaModel = (style: ArenaStyle) => isClayArenaStyle(style) ? 'clay-sunset-arena'
  : isGrassArenaStyle(style) ? 'grass-center-court' : 'hard-open-arena';
export const arenaVenue = (style: ArenaStyle): VenueId => !isIndoorArenaStyle(style) ? arenaModel(style)
  : isClayArenaStyle(style) ? 'clay-stadium' : 'timber-hall';

export type EnvironmentConfiguration = Readonly<{
  audience: AudienceOccupancy;
  venue: VenueId;
  /** A fabric practice enclosure using the registered indoor hard court. */
  hardCourtStyle?: PracticeHall;
  arenaStyle?: ArenaStyle;
  /** Optional appearance only. Ignored while the active surface is clay or grass. */
  hardCourtColors?: HardCourtColors;
  lighting: LightingPreset;
  lightDirection: number;
  lightIntensity: number;
  timeOfDay: number;
  weather: WeatherCondition;
  weatherIntensity: number;
  windDirection: number;
  windSpeedMps: number;
}>;

export const DEFAULT_ENVIRONMENT: EnvironmentConfiguration = Object.freeze({
  audience: 'half',
  venue: 'hard-open-arena',
  lighting: 'day',
  lightDirection: 145,
  lightIntensity: 1,
  timeOfDay: 14,
  weather: 'clear',
  weatherIntensity: 0,
  windDirection: 0,
  windSpeedMps: 0,
});

export const VENUE_LABELS: Readonly<Record<VenueId, string>> = Object.freeze(
  Object.fromEntries(VENUE_IDS.map((id) => [id, SCENE_DEFINITIONS[id].label])) as Record<VenueId, string>,
);

export const isOutdoorVenue = (venue: VenueId): boolean => SCENE_DEFINITIONS[venue].setting === 'outdoor';

export const normalizeVenueId = (value: unknown): VenueId => {
  if (typeof value === 'string' && (VENUE_IDS as readonly string[]).includes(value)) return value as VenueId;
  if (value === 'outdoor' || value === 'outdoor-club') return 'hard-open-arena';
  if (value === 'clay-terrace') return 'clay-sunset-arena';
  if (value === 'grass-park-night') return 'grass-center-court';
  if (value === 'club-hall') return 'timber-hall';
  if (value === 'stadium') return 'clay-stadium';
  return DEFAULT_ENVIRONMENT.venue;
};

const clampNumber = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export const normalizeEnvironmentConfiguration = (value: unknown): EnvironmentConfiguration => {
  const candidate = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
  const weather = candidate.weather === 'overcast' || candidate.weather === 'rain' ? candidate.weather : 'clear';
  const colors = normalizeHardCourtColors(candidate.hardCourtColors);
  const hall = candidate.venue === 'timber-hall' && isPracticeHall(candidate.hardCourtStyle)
    ? candidate.hardCourtStyle : undefined;
  const style = !hall && isArenaStyle(candidate.arenaStyle) && candidate.venue === arenaVenue(candidate.arenaStyle)
    ? candidate.arenaStyle : undefined;
  return {
    ...(style ? { arenaStyle: style } : {}),
    ...(colors ? { hardCourtColors: colors } : {}),
    audience: hall ? 'empty' : normalizeAudienceOccupancy(candidate.audience),
    ...(hall ? { hardCourtStyle: hall } : {}),
    venue: normalizeVenueId(candidate.venue),
    lighting: candidate.lighting === 'day' || candidate.lighting === 'golden-hour' || candidate.lighting === 'night'
      || candidate.lighting === 'indoor-neutral' || candidate.lighting === 'indoor-warm' || candidate.lighting === 'indoor-bright'
      ? candidate.lighting
      : DEFAULT_ENVIRONMENT.lighting,
    lightDirection: clampNumber(candidate.lightDirection, DEFAULT_ENVIRONMENT.lightDirection, -180, 180),
    lightIntensity: clampNumber(candidate.lightIntensity, DEFAULT_ENVIRONMENT.lightIntensity, 0.35, 1.5),
    timeOfDay: clampNumber(candidate.timeOfDay, DEFAULT_ENVIRONMENT.timeOfDay, 0, 24),
    weather,
    weatherIntensity: clampNumber(candidate.weatherIntensity, weather === 'clear' ? 0 : 0.6, 0, 1),
    windDirection: clampNumber(candidate.windDirection, DEFAULT_ENVIRONMENT.windDirection, -180, 180),
    windSpeedMps: clampNumber(candidate.windSpeedMps, DEFAULT_ENVIRONMENT.windSpeedMps, 0, 20),
  };
};

export const windVelocityFromEnvironment = (configuration: Pick<EnvironmentConfiguration, 'windDirection' | 'windSpeedMps'>) => {
  const radians = configuration.windDirection * Math.PI / 180;
  return Object.freeze({
    x: Math.sin(radians) * configuration.windSpeedMps,
    y: 0,
    z: Math.cos(radians) * configuration.windSpeedMps,
  });
};
