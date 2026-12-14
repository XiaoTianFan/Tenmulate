import { COURT } from '../../domain/court';

export type LandingZoneSize = Readonly<{ width: number; depth: number }>;
export type LandingZone = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>;

export function pointInLandingZone(zone: LandingZone, point: Readonly<{ x: number; z: number }>, margin = 0): boolean {
  return point.x >= zone.minX - margin && point.x <= zone.maxX + margin
    && point.z >= zone.minZ - margin && point.z <= zone.maxZ + margin;
}

/** The zone and the sampled aim are separate constraints. A bounce can
 * miss the zone even when it is within the solver's 18 cm aim tolerance. */
export function bounceInLandingZone(zone: LandingZone, point: Readonly<{ x: number; z: number }>): boolean {
  return pointInLandingZone(zone, point, .04);
}

export const defaultLandingZone = (family?: string): LandingZoneSize =>
  family === 'serve' ? { width: .9, depth: 1.2 } : { width: 1.6, depth: 2 };

export function normalizeLandingZone(value: unknown, family?: string): LandingZoneSize {
  const size = value as Partial<LandingZoneSize> | null, fallback = defaultLandingZone(family);
  const dimension = (value: unknown, fallback: number, max: number) => typeof value === 'number' && Number.isFinite(value)
    ? Math.max(.2, Math.min(max, value)) : fallback;
  return { width: dimension(size?.width, fallback.width, COURT.singlesWidth),
    depth: dimension(size?.depth, fallback.depth, COURT.halfLength) };
}

/** Intersect the rectangle BEFORE sampling, preserving uniform area density even
 * at court edges. A serve uses the diagonal service box from its authored source. */
export function resolveLandingZone(center: Readonly<{ x: number; z: number }>, size: LandingZoneSize,
  family: string, source: Readonly<{ x: number }>): LandingZone {
  const limits = landingZoneLimits(family, source);
  // A full span stays pinned to both lines even when the saved aim is off-centre.
  const x = size.width >= COURT.singlesWidth && family !== 'serve' ? 0
    : Math.max(limits.minX, Math.min(limits.maxX, center.x));
  const z = size.depth >= COURT.halfLength && family !== 'serve' ? -COURT.halfLength / 2
    : Math.max(limits.minZ, Math.min(limits.maxZ, center.z));
  return { minX: Math.max(limits.minX, x - size.width / 2), maxX: Math.min(limits.maxX, x + size.width / 2),
    minZ: Math.max(limits.minZ, z - size.depth / 2), maxZ: Math.min(limits.maxZ, z + size.depth / 2) };
}

export function landingZoneLimits(family: string, source: Readonly<{ x: number }>): LandingZone {
  const halfWidth = COURT.singlesWidth / 2;
  if (family !== 'serve') return { minX: -halfWidth, maxX: halfWidth, minZ: -COURT.halfLength, maxZ: 0 };
  const margin = .12, side = halfWidth - margin;
  return { minX: source.x < 0 ? margin : -side, maxX: source.x < 0 ? side : -margin,
    minZ: -COURT.serviceLineFromNet + margin, maxZ: -margin };
}

export type ZoneHandle = Readonly<{ x: -1 | 0 | 1; z: -1 | 0 | 1 }>;

/** Opposite edges stay anchored while resizing; translation preserves dimensions. */
export function editLandingZone(zone: LandingZone, handle: ZoneHandle, dx: number, dz: number, limits: LandingZone): LandingZone {
  const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
  if (!handle.x && !handle.z) {
    dx = clamp(dx, limits.minX - zone.minX, limits.maxX - zone.maxX);
    dz = clamp(dz, limits.minZ - zone.minZ, limits.maxZ - zone.maxZ);
    return { minX: zone.minX + dx, maxX: zone.maxX + dx, minZ: zone.minZ + dz, maxZ: zone.maxZ + dz };
  }
  return {
    minX: handle.x === -1 ? clamp(zone.minX + dx, limits.minX, zone.maxX - .2) : zone.minX,
    maxX: handle.x === 1 ? clamp(zone.maxX + dx, zone.minX + .2, limits.maxX) : zone.maxX,
    minZ: handle.z === -1 ? clamp(zone.minZ + dz, limits.minZ, zone.maxZ - .2) : zone.minZ,
    maxZ: handle.z === 1 ? clamp(zone.maxZ + dz, zone.minZ + .2, limits.maxZ) : zone.maxZ,
  };
}

export const landingZoneCenter = (zone: LandingZone) => ({ x: (zone.minX + zone.maxX) / 2, z: (zone.minZ + zone.maxZ) / 2 });
export const sampleLandingZone = (zone: LandingZone, random: () => number) => ({
  x: zone.minX + random() * (zone.maxX - zone.minX), z: zone.minZ + random() * (zone.maxZ - zone.minZ),
});

/** Uniform within the supported parameter interval; no clamped samples at edges. */
export const sampleParameter = (nominal: number, fraction: number, min: number, max: number, random: () => number) => {
  const center = Math.max(min, Math.min(max, nominal));
  const low = Math.max(min, center * (1 - fraction)), high = Math.min(max, center * (1 + fraction));
  return low + random() * (high - low);
};
