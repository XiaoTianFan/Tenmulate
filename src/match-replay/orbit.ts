import { cameraLookAtCourtPoint, wrapCameraAngle } from '../domain/camera';
import { COURT } from '../domain/court';
import type { CameraConfiguration } from '../engine/rendering/TennisScene';
import { halls } from '../engine/rendering/venueSections';
import type { ReplayCourtId } from './replayEnvironment';

/** World-space target and spherical offset. The camera stays inside the run-off
 * so moving behind a player never puts a stadium wall in front of the lens. */
export type Orbit = Readonly<{ x: number; z: number; azimuth: number; elevation: number; radius: number }>;
// Frame the near baseline as well as the far one at a safe hall height.
export const homeOrbit: Orbit = { x: 0, z: -7.6, azimuth: -2, elevation: 24, radius: 15.5 };
// In the compact hall, aim a little closer and higher to include the
// player behind the near baseline without putting the lens outside.
export const parisHomeOrbit: Orbit = { x: 0, z: -7.7, azimuth: -5, elevation: 33, radius: 13 };
const rad = Math.PI / 180;
const between = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function rotateOrbit(o: Orbit, x: number, y: number): Orbit {
  return { ...o, azimuth: wrapCameraAngle(o.azimuth + x), elevation: between(o.elevation + y, 1, 86) };
}

export function zoomOrbit(o: Orbit, scale: number): Orbit {
  return { ...o, radius: between(o.radius * scale, 1.5, 29) };
}

/** Pan relative to the current camera, including from the far sideline. */
export function panOrbit(o: Orbit, right: number, forward: number): Orbit {
  const a = o.azimuth * rad;
  return { ...o, x: between(o.x - right * Math.cos(a) + forward * Math.sin(a), -9, 9),
    z: between(o.z + right * Math.sin(a) + forward * Math.cos(a), -18, 18) };
}

export function orbitCamera(o: Orbit, aspect: number, venue: ReplayCourtId = 'timber-hall'): CameraConfiguration {
  const a = o.azimuth * rad, p = o.elevation * rad;
  const x = -Math.sin(a) * Math.cos(p), z = -Math.cos(a) * Math.cos(p);
  const paris = venue === 'paris';
  const hall = !paris && halls[venue];
  // Keep the lens below the first lights and roof beams. At a high
  // elevation the outdoor limit would put the lens above an indoor roof.
  const ceiling = paris ? 9.17 : hall ? Math.min(hall.lens - .35, hall.eave - .55) : 13.05;
  // Scale the full ray, preserving the view direction at the walls.
  const radius = Math.min(o.radius, ((paris ? 9.23 : 10.3) - Math.sign(x) * o.x) / Math.max(1e-6, Math.abs(x)),
    ((paris ? 18.42 : 20.4) - Math.sign(z) * o.z) / Math.max(1e-6, Math.abs(z)), (ceiling - 1.05) / Math.sin(p));
  const position = { lateral: o.x + x * radius, behindBaseline: -COURT.halfLength - o.z - z * radius,
    eyeHeight: 1.05 + Math.sin(p) * radius };
  const aim = cameraLookAtCourtPoint(position, { x: o.x, y: 1.05, z: o.z });
  return { ...position, ...aim, fov: between(2 * Math.atan((paris ? .57 : .49) * aspect) / rad, 57, 123) };
}
