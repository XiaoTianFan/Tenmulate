import type { Vec3 } from '../../domain/vector';
import { COURT } from '../../domain/court';
import { crossedCues, type SpatialCue } from './sessionCues';
export { spatialSessionCues, type SpatialCue } from './sessionCues';

/** No wall-clock scheduling ahead of the simulation's capped frame clock. */
export class AudioCueCursor {
  protected previous = 0;
  private first = true;
  reset() { this.previous = 0; this.first = true; }
  seek(time: number) { this.previous = time; this.first = false; }
  advance(cues: readonly SpatialCue[], current: number, running: boolean) {
    const previous = this.previous, initial = this.first;
    this.seek(current);
    return running ? crossedCues(cues, previous, current, initial) : [];
  }
}

export function cueSpatialMix(position: Vec3 | undefined, camera: Readonly<{ lateral: number; behindBaseline: number; eyeHeight: number; yaw: number; pitch?: number }>) {
  if (!position) return { pan: 0, gain: 1, brightness: 1 };
  const dx = position.x - camera.lateral, dy = position.y - camera.eyeHeight, dz = position.z + COURT.halfLength + camera.behindBaseline;
  const distance = Math.hypot(dx, dy, dz);
  // Match the camera's YXZ rotation, including overhead tracking and top-down views.
  const yaw = camera.yaw * Math.PI / 180, pitch = (camera.pitch ?? 0) * Math.PI / 180;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const right = -dx * cos + dz * sin;
  const forward = (dx * sin + dz * cos) * Math.cos(pitch) + dy * Math.sin(pitch);
  const rear = Math.max(0, -forward / Math.max(1, distance));
  const brightness = (1 - .32 * rear) / (1 + .015 * Math.max(0, distance - 2));
  return { brightness, pan: Math.max(-.85, Math.min(.85, right / Math.max(3, distance))), gain: Math.max(.38, 1 / (1 + distance * .035)) };
}
