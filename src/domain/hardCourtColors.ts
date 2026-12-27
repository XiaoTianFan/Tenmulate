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
  if (arena === 'desert-arena') return { court: '#4d4a7b', runoff: '#647a64' };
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
