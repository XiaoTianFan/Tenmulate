import type { Position, ViewShot } from '../../collaboration/match/view.mjs';
import { cameraLookAtCourtPoint } from '../domain/camera';
import { COURT } from '../domain/court';
import type { Vec3 } from '../domain/vector';
import type { CameraConfiguration } from '../engine/rendering/TennisScene';
import { knotPosition } from './flight';

const deg = Math.PI / 180;
export const attentionKeys = ['ballFocus', 'opponentFocus', 'targetFocus'] as const;
export const movementKeys = ['splitStep', 'footwork'] as const;
export const trackingMax = 1.25;
export type EyeSettings = { height: number; setback: number; fov: number; tracking: number } &
  Partial<Record<typeof attentionKeys[number] | typeof movementKeys[number], number>>;
export const defaultMovement = { splitStep: .25, footwork: .25 } as const;
export const defaultEye: EyeSettings = { height: 1.64, setback: .86, fov: 0, tracking: 1, ...defaultMovement };
const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));

/** Keep both player positions inside the renderable half of the venue. */
export function validFeet(p: Position | null, near: boolean): p is Position {
  return !!p && (near ? p[2] <= 0 : p[2] >= 0) && Math.abs(p[0]) <= 10 && Math.abs(p[2]) <= 20;
}

/** Compose the contact and far player in the same frustum. Animate toward a
 * fixed contact anchor so the eye never chases a fast ball past the shoulder.
 * No integration state is required for seeking or for playing at another speed. */
export function playerEye(feet: Vec3, opponent: Vec3 | null, aspect: number, ms: number,
  contact?: ViewShot, incoming?: ViewShot, until?: number, toss?: Vec3 | null, airborne?: Vec3 | null,
  settings: EyeSettings = defaultEye): CameraConfiguration {
  const eye = contactView(feet, opponent, aspect, ms, settings, contact, incoming, until);
  const high = toss ?? (airborne && airborne.y > 2.05 ? airborne : null);
  if (!high) return eye;

  // A high lob or a service toss can leave the view before the normal
  // swing window. Compose the apex and far baseline together without
  // turning toward a ball behind us.
  const forward = (high.x - eye.lateral) * Math.sin(eye.yaw * deg)
    + (high.z + COURT.halfLength + eye.behindBaseline) * Math.cos(eye.yaw * deg);
  if (forward < .15) return eye;
  const up = Math.atan2(high.y - eye.eyeHeight, forward) / deg;
  const low = cameraLookAtCourtPoint(eye, { x: opponent?.x ?? 0, y: 1.1, z: opponent?.z ?? 12 }).pitch;
  const vertical = Math.max(Math.tan(eye.fov * deg / 2) / aspect, Math.tan((up - low + 2) * deg / 2) / .78);
  const pitch = Math.max(eye.pitch, up - Math.atan(.78 * vertical) / deg);
  return { ...eye, pitch, fov: Math.min(135, 2 * Math.atan(vertical * aspect) / deg) };
}

function contactView(feet: Vec3, opponent: Vec3 | null, aspect: number, ms: number, { setback, height }: EyeSettings,
  contact?: ViewShot, incoming?: ViewShot, until?: number): CameraConfiguration {
  const position = { lateral: feet.x, behindBaseline: -COURT.halfLength - feet.z + setback, eyeHeight: height };
  const aim = cameraLookAtCourtPoint(position, { x: opponent?.x ?? 0, y: 1.1, z: opponent?.z ?? 12 });
  let yaw = aim.yaw * .82, pitch = Math.max(-12, aim.pitch - 4);
  let fov = Math.min(108, Math.max(60, 2 * Math.atan(.4 * aspect) / deg));
  let horizontal = Math.tan(fov * deg / 2);
  // Glance down at a short incoming bounce, then ease into the next contact.
  // Never whip the view around to chase an out ball passing the player.
  const bounce = incoming?.bounce;
  if (incoming && bounce?.floor && bounce.floor[2] < 0) {
    const age = ms - bounce.tMs;
    const width = Math.min(390, age < 0 ? bounce.tMs - incoming.tMs : (until ?? Infinity) - bounce.tMs);
    if (Math.abs(age) < width) {
      const t = 1 - Math.abs(age) / width, weight = t * t * (3 - 2 * t);
      const look = cameraLookAtCourtPoint(position, { x: bounce.floor[0], y: 0, z: bounce.floor[2] });
      const pan = look.yaw - yaw;
      if (Math.abs(pan) < 86) {
        const vertical = Math.tan(Math.min(36, Math.abs(look.pitch - aim.pitch) / 2 + 1) * deg) / .8;
        const target = Math.min(121, Math.max(fov, 2 * Math.atan(vertical * aspect) / deg));
        const dip = pitch - look.pitch - Math.atan(.8 * Math.tan(target * deg / 2) / aspect) / deg;
        fov += (target - fov) * weight;
        horizontal = Math.tan(fov * deg / 2);
        pitch -= Math.min(25, Math.max(0, dip)) * weight;
        yaw += clamp(pan - clamp(pan, Math.atan(.62 * horizontal) / deg), 12) * weight;
      }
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
