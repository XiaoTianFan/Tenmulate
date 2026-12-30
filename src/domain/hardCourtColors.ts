import type { ArenaStyle, PracticeHall } from './environment.ts';

/** Display-referred sRGB. The renderer converts these to scene-linear reflectance. */
export type HardCourtColors = Readonly<{ court: string; runoff: string }>;
export type HardCourtRole = keyof HardCourtColors;

export const isCourtColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export function normalizeHardCourtColors(value: unknown): HardCourtColors | undefined {
  if (!value || typeof value !== 'object') return;
  const { court, runoff } = value as Partial<HardCourtColors>;
  if (isCourtColor(court) && isCourtColor(runoff)) {
    return { court: court.toLowerCase(), runoff: runoff.toLowerCase() };
  }
}

/** Nominal albedo of the existing slabs. Leaving a channel at its venue
 * default bypasses tinting entirely, even when the other one is custom. */
export function venueHardCourtColors(venue: string, hall?: PracticeHall, arena?: ArenaStyle): HardCourtColors {
  if (arena === 'indoor-finals') return { court: '#354969', runoff: '#156ac2' };
  if (arena === 'london-indoor') return { court: '#3b3b64', runoff: '#526eb4' };
  if (arena === 'basel-indoor') return { court: '#324e70', runoff: '#478dc5' };
  if (arena === 'paris-indoor') return { court: '#36836b', runoff: '#515359' };
  if (arena === 'harbour-arena') return { court: '#326293', runoff: '#327dc8' };
  if (arena === 'vienna-indoor') return { court: '#325e98', runoff: '#85828c' };
  if (arena === 'rotterdam-indoor') return { court: '#55817a', runoff: '#586373' };
  if (arena === 'desert-arena') return { court: '#4d4a7b', runoff: '#647a64' };
  if (arena === 'petal-stadium') return { court: '#4f4f72', runoff: '#829952' };
  if (arena === 'river-arena') return { court: '#285087', runoff: '#567552' };
  if (arena === 'island-arena') return { court: '#61488c', runoff: '#517952' };
  if (arena === 'canopy-arena') return { court: '#155c9c', runoff: '#328cad' };
  if (arena === 'oasis-arena') return { court: '#245294', runoff: '#418253' };
  if (arena === 'maple-arena') return { court: '#37588c', runoff: '#497b5c' };
  if (arena === 'park-arena') return { court: '#414f82', runoff: '#718442' };
  if (arena === 'diamond-stadium') return { court: '#1a4691', runoff: '#2185ba' };
  if (arena === 'dune-arena') return { court: '#2d699e', runoff: '#267dbb' };
  if (arena === 'pacific-arena') return { court: '#244e82', runoff: '#178bd0' };
  if (arena === 'pacific-bowl') return { court: '#354587', runoff: '#6985bb' };
  if (arena === 'nordic-charcoal') return { court: '#413e3c', runoff: '#405335' };
  if (arena === 'nordic-indoor') return { court: '#2c4683', runoff: '#2c5938' };
  if (arena === 'pavilion-indoor') return { court: '#403766', runoff: '#615d89' };
  if (arena === 'valley-indoor') return { court: '#26445a', runoff: '#365336' };
  if (arena === 'bluff-indoor') return { court: '#1e4371', runoff: '#4b643f' };
  if (arena === 'exhibition-black') return { court: '#242426', runoff: '#242425' };
  if (arena === 'neva-indoor') return { court: '#32486d', runoff: '#345079' };
  if (arena === 'antwerp-indoor') return { court: '#1e3658', runoff: '#4386d5' };
  if (arena === 'marseille-indoor') return { court: '#2a4c91', runoff: '#72828a' };
  if (arena === 'metz-indoor') return { court: '#315a97', runoff: '#b36a34' };
  if (arena === 'sofia-indoor') return { court: '#184688', runoff: '#235eac' };
  if (arena === 'cologne-indoor') return { court: '#254880', runoff: '#595c63' };
  if (arena === 'malaga-indoor') return { court: '#12468d', runoff: '#163f80' };
  if (arena === 'belgrade-indoor') return { court: '#3e6383', runoff: '#77aa4e' };
  if (arena === 'nis-indoor') return { court: '#325c98', runoff: '#618358' };
  // The low banks in Trier brighten both floor paints at eye level.
  if (arena === 'trier-indoor') return { court: '#405536', runoff: '#2a271f' };
  if (arena === 'glasgow-indoor') return { court: '#3177ac', runoff: '#2b6ba4' };
  if (arena === 'birmingham-indoor') return { court: '#35476e', runoff: '#858e54' };
  if (arena === 'milan-indoor') return { court: '#344561', runoff: '#2864a8' };
  if (arena === 'lake-indoor') return { court: '#547f62', runoff: '#517c5f' };
  if (arena === 'melbourne-green') return { court: '#618c48', runoff: '#60844c' };
  if (arena === 'sydney-open') return { court: '#3b8777', runoff: '#3b7280' };
  if (arena === 'adelaide-hard') return { court: '#275b8a', runoff: '#3383ba' };
  if (arena === 'los-angeles-hard') return { court: '#365b96', runoff: '#40806d' };
  if (arena === 'houston-hard') return { court: '#71687a', runoff: '#766e7d' };
  if (arena === 'queens-grandstand') return { court: '#3c5f9a', runoff: '#6e906b' };
  if (arena === 'metropolitan-open') return { court: '#395581', runoff: '#6c8c60' };
  if (arena === 'metropolitan-hard') return { court: '#31558e', runoff: '#59815f' };
  if (arena === 'capital-hard') return { court: '#293f72', runoff: '#5d774a' };
  if (arena === 'iberian-indoor') return { court: '#554b63', runoff: '#685987' };
  if (arena === 'riverbank-arena') return { court: '#2b5076', runoff: '#1f60a9' };
  if (arena === 'steppe-indoor') return { court: '#455383', runoff: '#639437' };
  if (arena === 'arch-indoor') return { court: '#416f5c', runoff: '#423f41' };
  if (arena === 'lagoon-arena') return { court: '#27594d', runoff: '#568759' };
  if (arena === 'bay-stadium') return { court: '#344e76', runoff: '#798c5e' };
  if (arena === 'bay-blue') return { court: '#344d81', runoff: '#3266aa' };
  if (arena === 'lotus-stadium') return { court: '#264375', runoff: '#546f30' };
  if (hall === 'air-hall') return { court: '#183756', runoff: '#215181' };
  if (hall === 'paris') return { court: '#488873', runoff: '#52525a' };
  if (venue === 'hard-open-arena') return { court: '#23668d', runoff: '#4c775b' };
  if (venue === 'timber-hall') return { court: '#28637c', runoff: '#537268' };
  return { court: '#3d7aa7', runoff: '#527c56' };
}

export const HARD_COURT_PALETTES = [
  { name: 'Blue & green', court: '#214e94', runoff: '#437846' },
  { name: 'Two-tone blue', court: '#15539b', runoff: '#378cc3' },
  { name: 'Teal & navy', court: '#23827e', runoff: '#234265' },
  { name: 'Green & graphite', court: '#47846b', runoff: '#4c4e56' },
  { name: 'Purple & teal', court: '#634394', runoff: '#2e786d' },
  { name: 'Brick & green', court: '#ab5540', runoff: '#437766' },
  { name: 'Blue & charcoal', court: '#317da3', runoff: '#303d4a' },
  { name: 'Two-tone green', court: '#2e664d', runoff: '#68905c' }
] as const;

export function sameColors(a?: HardCourtColors, b?: HardCourtColors) {
  return a?.court === b?.court && a?.runoff === b?.runoff;
}
