import {
  arenaStyles,
  arenaVenue,
  DEFAULT_ENVIRONMENT,
  isArenaStyle,
  isIndoorArenaStyle,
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
const arenaNames: Record<ArenaStyle, string> = {
  'indoor-finals': 'Indoor Finals · Hard',
  'london-indoor': 'London Arena · Hard',
  'basel-indoor': 'Basel Hall · Hard',
  'paris-indoor': 'Paris Arena · Hard',
  'harbour-arena': 'Harbour Arena · Hard',
  'vienna-indoor': 'Vienna Hall · Hard',
  'rotterdam-indoor': 'Rotterdam Hall · Hard',
  'iberian-indoor': 'Iberian Hall · Hard',
  'riverbank-arena': 'Riverbank Arena · Hard',
  'steppe-indoor': 'Steppe Hall · Hard',
  'arch-indoor': 'Arch Arena · Hard',
  'nordic-charcoal': 'Nordic Hall · Graphite',
  'nordic-indoor': 'Nordic Hall · Blue',
  'pavilion-indoor': 'Pavilion Hall · Hard',
  'valley-indoor': 'Valley Arena · Hard',
  'bluff-indoor': 'Bluff Club · Hard',
  'exhibition-black': 'Exhibition Arena · Black',
  'neva-indoor': 'Neva Hall · Hard',
  'antwerp-indoor': 'Antwerp Hall · Hard',
  'marseille-indoor': 'Marseille Hall · Hard',
  'metz-indoor': 'Metz Hall · Hard',
  'sofia-indoor': 'Sofia Arena · Hard',
  'cologne-indoor': 'Cologne Arena · Hard',
  'malaga-indoor': 'Málaga Arena · Hard',
  'belgrade-indoor': 'Belgrade Arena · Hard',
  'nis-indoor': 'Niš Hall · Hard',
  'trier-indoor': 'Arena Trier · Hard',
  'glasgow-indoor': 'Glasgow Hall · Hard',
  'birmingham-indoor': 'Birmingham AL · Hard',
  'milan-indoor': 'Milan Hall · Singles',
  'lake-indoor': 'Lakeside Hall · Hard',
  'lake-clay': 'Lakeside Hall · Clay',
  'seville-04': 'Seville 2004 · Clay',
  'seville-11': 'Seville 2011 · Clay',
  'madrid-ring': 'Madrid Ring · Clay',
  'valencia-ring': 'Valencia Ring · Clay',
  'benidorm-clay': 'Benidorm · Clay',
  'buenos-aires-clay': 'Buenos Aires · Clay',
  'estoril-clay': 'Estoril · Clay',
  'queens-grandstand': 'Queens Grandstand · Hard',
  'los-angeles-hard': 'Los Angeles · Hard',
  'sydney-open': 'Sydney Open · Hard',
  'eastbourne-grass': 'Eastbourne · Grass',
  'adelaide-hard': 'Adelaide · Hard',
  'desert-arena': 'Desert Arena · Hard',
  'petal-stadium': 'Petal Stadium · Hard',
  'river-arena': 'River Arena · Hard',
  'island-arena': 'Island Arena · Hard',
  'canopy-arena': 'Canopy Stadium · Hard',
  'oasis-arena': 'Oasis Arena · Hard',
  'maple-arena': 'Maple Arena · Hard',
  'park-arena': 'Park Arena · Hard',
  'diamond-stadium': 'Diamond Stadium · Hard',
  'dune-arena': 'Dune Arena · Hard',
  'pacific-arena': 'Pacific Arena · Hard',
  'pacific-bowl': 'Pacific Bowl · Hard',
  'metropolitan-open': 'Metropolitan Bowl · Hard',
  'metropolitan-hard': 'Metropolitan Stadium · Hard',
  'capital-hard': 'Capital Park · Hard',
  'lagoon-arena': 'Lagoon Arena · Hard',
  'bay-stadium': 'Bay Stadium · Hard',
  'bay-blue': 'Bay Stadium · Blue Hard',
  'lotus-stadium': 'Lotus Court · Hard',
  'melbourne-green': 'Melbourne · Green Hard',
  'houston-hard': 'Houston Club · Hard',
  'classic-clay': 'Paris Centre · Classic Clay',
  'hill-clay': 'Hill Club · Clay',
  'riviera-clay': 'Riviera Club · Clay',
  'roman-clay': 'Roman Forum · Clay',
  'coastal-clay': 'Coastal Terrace · Clay',
  'metal-clay': 'Steel Court · Clay',
  'blue-clay': 'Steel Court · Blue Clay',
  'garden-clay': 'Garden Club · Clay',
  'bavarian-clay': 'Bavarian Park · Clay',
  'adriatic-clay': 'Adriatic Bay · Clay',
  'canopy-clay': 'Cable Canopy · Clay',
  'westphalia-grass': 'Westphalia Arena · Grass',
  'club-grass': 'London Club · Grass',
  'hill-grass': 'Hill Club · Grass',
};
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
  const lighting = isIndoorArenaStyle(id) ? 'indoor-bright' : id === 'pacific-arena' || id === 'pacific-bowl' ? 'night'
    : isArenaStyle(id) ? 'day' : SCENE_DEFINITIONS[venue].defaultLighting;
  const { hardCourtStyle: _style, arenaStyle: _arena, ...rest } = previous ?? { ...DEFAULT_ENVIRONMENT, audience: 'empty' };
  // Start closed-door layouts without spectators. Preserve the user's choice when switching venues.
  const closed = id === 'cologne-indoor' || id === 'queens-grandstand';
  const audience = previous && !previous.hardCourtStyle ? previous.audience : closed ? 'empty' : 'full';
  return {
    ...rest,
    venue,
    ...(isPracticeHall(id) ? ({ hardCourtStyle: id, audience: 'empty' } as const) : {}),
    ...(isArenaStyle(id) ? { arenaStyle: id, audience } : {}),
    ...(sameSetting ? {} : lightingPreset(lighting)),
    ...(outdoor ? {} : ({ weather: 'clear', weatherIntensity: 0, windSpeedMps: 0 } as const))
  };
}
