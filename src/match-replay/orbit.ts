import type { ViewShot } from '../../collaboration/match/view.mjs';
import { cameraLookAtCourtPoint, wrapCameraAngle } from '../domain/camera';
import { airHallOrbitLimit } from '../domain/airHall';
import { COURT } from '../domain/court';
import { isArenaStyle } from '../domain/environment';
import type { CameraConfiguration } from '../engine/rendering/TennisScene';
import { halls } from '../engine/rendering/venueSections';
import type { ReplayCourtId } from './replayEnvironment';

/** World-space target and spherical offset. The camera stays inside the run-off
 * so moving behind a player never puts a stadium wall in front of the lens. */
export type Orbit = Readonly<{ x: number; z: number; azimuth: number; elevation: number; radius: number; fov?: number }>;
export const lensLimits = { min: 35, max: 135 };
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

// Optical zoom is independent of the camera rail. At the back wall a
// dolly move is clipped to zero, but a wider lens still shows more court.
export function zoomLens(o: Orbit, scale: number, visibleFov: number): Orbit {
  const half = (o.fov ?? visibleFov) * rad / 2;
  const fov = 2 * Math.atan(Math.tan(half) * scale) / rad;
  return { ...o, fov: between(fov, lensLimits.min, lensLimits.max) };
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
  const dome = venue === 'air-hall';
  const hall = !paris && !dome && !isArenaStyle(venue) && halls[venue];
  // Keep the lens below the first lights and roof beams. At a high
  // elevation the outdoor limit would put the lens above an indoor roof.
  const ceiling = paris ? 9.17 : dome ? 11.8 : hall ? Math.min(hall.lens - .35, hall.eave - .55) : 13.05;
  // Scale the full ray, preserving the view direction at the walls.
  const targetX = dome ? between(o.x, -7.18, 7.18) : o.x;
  const limit = Math.min(o.radius, ((paris ? 9.23 : dome ? 8.45 : 10.3) - Math.sign(x) * targetX) / Math.max(1e-6, Math.abs(x)),
    ((paris ? 18.42 : dome ? 18.55 : 20.4) - Math.sign(z) * o.z) / Math.max(1e-6, Math.abs(z)), (ceiling - 1.05) / Math.sin(p));
  const radius = dome ? airHallOrbitLimit(o.z, z, Math.sin(p), limit) : limit;
  const lateral = targetX + x * radius;
  const eye = 1.05 + Math.sin(p) * radius;
  const depth = Math.abs(o.z + z * radius);
  // Ease a low sideline lens in front of the umpire chairs and benches.
  // Above the seats the full overhead orbit remains available.
  const clearance = dome ? 8.45 - 1.19 * between(3.5 - eye, 0, 1) * between(5.7 - depth, 0, 1) : 10.3;
  const position = { lateral: between(lateral, -clearance, clearance), behindBaseline: -COURT.halfLength - o.z - z * radius,
    eyeHeight: eye };
  const aim = cameraLookAtCourtPoint(position, { x: targetX, y: 1.05, z: o.z });
  return { ...position, ...aim, fov: o.fov ?? between(2 * Math.atan((paris || dome ? .57 : .49) * aspect) / rad, 57, 123) };
}

/** A receiver can stand several metres behind the baseline. Reserve space
 * for deep or wide strikes in the home view without chasing the ball. The
 * lens is constant for this run, including cold seeks and slow exports. */
export function planOrbit(hits: readonly ViewShot[]) {
  let last: { o: Orbit; aspect: number; venue?: ReplayCourtId; camera: CameraConfiguration } | undefined;
  return (o: Orbit, aspect: number, venue?: ReplayCourtId) => {
    // Any gesture or explicit camera takes control, including a close zoom.
    if (o !== homeOrbit && o !== parisHomeOrbit) return orbitCamera(o, aspect, venue);
    if (last && last.o === o && last.aspect === aspect && last.venue === venue) return last.camera;
    const camera = orbitCamera(o, aspect, venue);
    const a = camera.yaw * rad, p = camera.pitch * rad;
    let width = Math.tan(camera.fov * rad / 2);
    for (const hit of hits) {
      if (!hit.samples || hit.samples.length < 2) continue;
      const [, bx, by, bz] = hit.samples[0];
      const x = bx - camera.lateral, y = by - camera.eyeHeight, z = bz + COURT.halfLength + camera.behindBaseline;
      const forward = x * Math.sin(a) + z * Math.cos(a);
      const depth = forward * Math.cos(p) + y * Math.sin(p);
      if (z <= 0 || depth < .32) continue;
      const u = x * Math.cos(a) - z * Math.sin(a);
      const v = y * Math.cos(p) - forward * Math.sin(p);
      width = Math.max(width, Math.max(Math.abs(u), aspect * Math.abs(v)) / (.88 * depth));
    }
    const fov = Math.min(lensLimits.max, 2 * Math.atan(width) / rad);
    last = { o, aspect, venue, camera: { ...camera, fov } };
    return last.camera;
  };
}
