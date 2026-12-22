import type { Position, ViewShot } from '../../collaboration/match/view.mjs';
import { cameraLookAtCourtPoint } from '../domain/camera';
import { COURT } from '../domain/court';
import type { Vec3 } from '../domain/vector';
import type { CameraConfiguration } from '../engine/rendering/TennisScene';
import { knotPosition } from './flight';

const deg = Math.PI / 180;
const setback = .86;
const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));

/** Keep both player positions inside the renderable half of the venue. */
export function validFeet(p: Position | null, near: boolean): p is Position {
  return !!p && (near ? p[2] <= 0 : p[2] >= 0) && Math.abs(p[0]) <= 10 && Math.abs(p[2]) <= 20;
}

/** Compose the contact and far player in the same frustum. Animate toward a
 * fixed contact anchor so the eye never chases a fast ball past the shoulder.
 * No integration state is required for seeking or for playing at another speed. */
export function playerEye(feet: Vec3, opponent: Vec3 | null, aspect: number, ms: number,
  contact?: ViewShot, incoming?: ViewShot, until?: number): CameraConfiguration {
  const position = { lateral: feet.x, behindBaseline: -COURT.halfLength - feet.z + setback, eyeHeight: 1.64 };
  const aim = cameraLookAtCourtPoint(position, { x: opponent?.x ?? 0, y: 1.1, z: opponent?.z ?? 12 });
  let yaw = aim.yaw * .82, pitch = Math.max(-12, aim.pitch - 4);
  const fov = Math.min(108, Math.max(60, 2 * Math.atan(.48 * aspect) / deg));
  const horizontal = Math.tan(fov * deg / 2);
  // Glance down at a short incoming bounce, then ease into the next contact.
  // Never whip the view around to chase an out ball passing the player.
  const bounce = incoming?.bounce;
  if (incoming && bounce?.floor && bounce.floor[2] < 0) {
    const age = ms - bounce.tMs;
    const width = Math.min(390, age < 0 ? bounce.tMs - incoming.tMs : (until ?? Infinity) - bounce.tMs);
    if (Math.abs(age) < width) {
      const t = 1 - Math.abs(age) / width, weight = t * t * (3 - 2 * t);
      const look = cameraLookAtCourtPoint(position, { x: bounce.floor[0], y: 0, z: bounce.floor[2] });
      const dip = pitch - look.pitch - Math.atan(.73 * horizontal / aspect) / deg;
      const pan = look.yaw - yaw;
      pitch -= Math.min(10, Math.max(0, dip)) * weight;
      yaw += clamp(pan - clamp(pan, Math.atan(.62 * horizontal) / deg), 9) * weight;
    }
  }
  const baseline = { ...position, yaw, pitch, fov };
  if (!contact?.viewer || !contact.samples) return baseline;
  const ball = knotPosition(contact.samples[0]);
  const delta = ms - contact.tMs;
  const phase = 1 - Math.abs(delta) / (delta < 0 ? 480 : 550);
  if (phase <= 0) return baseline;
  const dx = ball.x - contact.viewer[0], dz = ball.z - contact.viewer[2] + setback;
  if (dz <= 0 || Math.hypot(dx, dz) > 3.5) return baseline;
  const weight = phase * phase * (3 - 2 * phase);
  const lateralLimit = Math.atan(.69 * horizontal) / deg;
  const strikeYaw = Math.atan2(dx, dz) / deg;
  const targetYaw = yaw + clamp(strikeYaw - yaw - clamp(strikeYaw - yaw, lateralLimit), 24);
  const forward = dx * Math.sin(targetYaw * deg) + dz * Math.cos(targetYaw * deg);
  const strikePitch = Math.atan2(ball.y - position.eyeHeight, forward) / deg;
  // On a high serve a small widening keeps the opposite baseline in shot
  // while the view rises. The same constraint applies to low volleys.
  const span = Math.abs(strikePitch - aim.pitch) / 2;
  const margin = aspect < 1 && strikePitch > 0 ? .6 : .78;
  const vertical = Math.max(horizontal / aspect, Math.tan((span + 1) * deg) / margin);
  const targetFov = Math.min(126, 2 * Math.atan(vertical * aspect) / deg);
  const limit = Math.atan(margin * vertical) / deg;
  const targetPitch = strikePitch - clamp(strikePitch - pitch, limit);
  return {
    ...position, yaw: yaw + (targetYaw - yaw) * weight, pitch: pitch + (targetPitch - pitch) * weight,
    fov: fov + (targetFov - fov) * weight,
  };
}
