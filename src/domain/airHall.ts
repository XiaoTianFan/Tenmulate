/** Practice Hall 2 in court metres. One continuous air-supported barrel
 * across three courts. Z is the direction of play, X runs along the hall. */
export const airHall = {
  bay: 17.8,
  halfDepth: 19.2,
  skirt: 5.4,
  rise: 9.8,
  // Illuminated rows are specified by angle around the elliptical vault.
  lightAngles: [.44, 1.09],
} as const;

/** Leave the pendant lights and some headroom above a movable camera.
 * Intersect the actual orbit ray with the inside of the ellipse. */
export function airHallOrbitLimit(targetZ: number, rayZ: number, rayY: number, radius: number) {
  const z = targetZ / (airHall.halfDepth - .32), dz = rayZ / (airHall.halfDepth - .32);
  const y = (1.05 - airHall.skirt + .9) / airHall.rise, dy = rayY / airHall.rise;
  if (y + radius * dy <= 0) return radius;
  const a = dy * dy + dz * dz, b = y * dy + z * dz, c = y * y + z * z - 1;
  return a < 1e-12 ? radius : Math.min(radius, (Math.sqrt(Math.max(0, b * b - a * c)) - b) / a);
}
