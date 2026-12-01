import type { ShotDefinitionV1 } from '../../content/types';
import type { Vec3 } from '../../domain/vector';
import type { ResolvedTrajectory } from '../trajectory/physics';
import { motionClip, motionEvent, rotateMotionPoint, strokeForShot } from './opponentTimeline';

/** An opening feed owns a body position; a linked rally owns its incoming ball
 * contact instead. Only use this helper for openings, never for rally returns. */
export function resolveOpponentOpening<T extends { trajectory: ResolvedTrajectory }>(
  initial: ShotDefinitionV1,
  root: Pick<Vec3, 'x' | 'z'>,
  index: number,
  resolve: (shot: ShotDefinitionV1) => T,
): { shot: ShotDefinitionV1; fit: T } {
  let shot = initial;
  const shiftSource = (dx: number, dz: number) => {
    shot = { ...shot, source: { ...shot.source, x: shot.source.x + dx, z: shot.source.z + dz } };
  };
  // Establish the authored contact around the body using the target bearing.
  // These cheap iterations contain no flight solves or additional random draws.
  for (let iteration = 0; iteration < 12; iteration++) {
    const event = motionEvent({ index, shot, startTime: 0 });
    const dx = root.x - event.root.x, dz = root.z - event.root.z;
    if (Math.hypot(dx, dz) < 1e-7) break;
    shiftSource(dx, dz);
  }

  let clip = strokeForShot(shot, index), contact = motionClip(clip).contactLocal!;
  const sourceYaw = () => {
    const anchor = rotateMotionPoint(contact, 0, shot.opponentHand);
    return Math.atan2(shot.source.x - root.x, shot.source.z - root.z) - Math.atan2(anchor.x, anchor.z);
  };
  let yaw = sourceYaw();
  let previous: { yaw: number; residual: number } | undefined;
  let best: { shot: ShotDefinitionV1; fit: T; error: number } | undefined;
  // Wind/spin compensation can make the initial velocity differ from the line
  // to the landing point. Reconcile that solved heading with the body anchor,
  // preserving a matching physical flight and contact at every iteration.
  for (let iteration = 0; iteration < 4; iteration++) {
    const fit = resolve(shot);
    const event = motionEvent({ index, shot, startTime: 0, trajectory: fit.trajectory });
    if (event.clip !== clip) {
      // An automatic side may change while finding a feed contact. Its new
      // contact radius/axis cannot reuse the old clip's secant history.
      clip = event.clip; contact = motionClip(clip).contactLocal!;
      yaw = sourceYaw(); previous = undefined;
    }
    const dx = root.x - event.root.x, dz = root.z - event.root.z;
    const error = Math.hypot(dx, dz);
    if (!best || error < best.error) best = { shot, fit, error };
    // Solver candidate/integration steps are quantized below this scale. Aim
    // for 0.1 mm placement error without moving a solved ball to force false
    // equality; the bounded search retains its closest matching physical fit.
    if (error < 1e-4) break;
    const residual = Math.atan2(Math.sin(event.yaw - yaw), Math.cos(event.yaw - yaw));
    let step = residual;
    // The remaining unknown is one angle: the contact rotates around the
    // placed root. A safeguarded secant step converges faster than repeatedly
    // following the last bearing, without multiplying expensive flight fits.
    if (previous && Math.abs(residual - previous.residual) > 1e-10) {
      const secant = -residual * (yaw - previous.yaw) / (residual - previous.residual);
      if (Number.isFinite(secant) && Math.abs(secant) <= 2 * Math.abs(residual) + 1e-7) step = secant;
    }
    previous = { yaw, residual };
    yaw += step;
    const offset = rotateMotionPoint(contact, yaw, shot.opponentHand);
    shot = { ...shot, source: { ...shot.source, x: root.x + offset.x, z: root.z + offset.z } };
  }
  return { shot: best!.shot, fit: best!.fit };
}
