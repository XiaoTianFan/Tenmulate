import { cameraLookAtCourtPoint, wrapCameraAngle, type CameraLook } from '../../domain/camera';
import { COURT } from '../../domain/court';
import type { Vec3 } from '../../domain/vector';
import type { CameraConfiguration } from '../rendering/TennisScene';
import { sampleTrajectoryAt, type ResolvedTrajectory } from '../trajectory/physics';

const degrees = 180 / Math.PI;

type OpponentLook = CameraLook & { above: number; below: number };

export function watchOpponent(view: CameraConfiguration, root?: Vec3): OpponentLook {
  const upperBody = { x: root?.x ?? 0, y: 1.35, z: root?.z ?? COURT.halfLength };
  const aim = cameraLookAtCourtPoint(view, upperBody);
  const distance = Math.hypot(upperBody.x - view.lateral, upperBody.z + COURT.halfLength + view.behindBaseline);
  const angle = (y: number) => Math.atan2(y - view.eyeHeight, distance) * degrees;
  return { ...aim, above: angle(1.94) - aim.pitch, below: aim.pitch - angle(0) };
}

export function blendLook(a: CameraLook, b: CameraLook, fraction: number): CameraLook {
  return { yaw: wrapCameraAngle(a.yaw + wrapCameraAngle(b.yaw - a.yaw) * fraction),
    pitch: a.pitch + (b.pitch - a.pitch) * fraction };
}

// Keep a linear centre and approach the edge with a continuous first derivative.
function framed(turn: number, limit: number) {
  const shoulder = limit * .83;
  if (Math.abs(turn) <= shoulder) return turn;
  const width = limit - shoulder;
  return Math.sign(turn) * (shoulder + width * Math.tanh((Math.abs(turn) - shoulder) / width));
}

/** Aim between the two projected directions. Averaging court coordinates
 * would let the distant opponent drown out a close ball. Reserve space for
 * the opponent above and below the gaze point even on a wide display. */
export function shareFrame(view: CameraConfiguration, watch: OpponentLook, ball: Vec3, aspect: number): CameraLook {
  const halfWidth = view.fov / 2;
  const halfHeight = Math.atan(Math.tan(halfWidth / degrees) / Math.max(.2, aspect)) * degrees;
  const horizontal = Math.max(.35, halfWidth - Math.min(4.5, halfWidth * .23));
  const x = ball.x - view.lateral;
  const depth = ball.z + COURT.halfLength + view.behindBaseline;
  // Ease out the last metre. No change of quadrant if an unreachable ball
  // crosses the eye plane or a lob goes directly over the receiver.
  const z = .5 * (depth + Math.sqrt(depth * depth + 1.44)) + .24;
  const yaw = Math.atan2(x, z) * degrees;
  const pitch = Math.atan2(ball.y - view.eyeHeight, Math.hypot(x, z)) * degrees;
  const span = pitch - watch.pitch;
  // On a high lob, use the extra framing margin above the court before
  // cropping the ball. Keep enough space for the opponent's feet.
  const reserve = span > 0 ? watch.below : watch.above;
  const tight = Math.max(0, Math.min(1, (span + reserve - 1.58 * halfHeight) / (.44 * halfHeight)));
  const padding = 1.1 - .85 * tight * tight * (3 - 2 * tight);
  const vertical = Math.max(.35, halfHeight - Math.min(reserve + padding, halfHeight * .62));
  return {
    yaw: watch.yaw + framed(.52 * wrapCameraAngle(yaw - watch.yaw), horizontal),
    pitch: watch.pitch + framed(.54 * span, vertical),
  };
}

/** A brief window along the resolved path rounds the reversal at the
 * bounce. The caller supplies one flight, so this never reads the next
 * shot or a post-volley bounce beyond the actual interception. */
export function flightFocus(view: CameraConfiguration, watch: OpponentLook, flight: ResolvedTrajectory,
  time: number, end: number, aspect: number): CameraLook {
  const a = sampleTrajectoryAt(flight, Math.min(end, Math.max(0, time - .064)), false);
  const b = sampleTrajectoryAt(flight, Math.min(end, time), false);
  const c = sampleTrajectoryAt(flight, Math.min(end, time + .064), false);
  return shareFrame(view, watch, {
    x: (a.x + b.x * 2 + c.x) * .25,
    y: (a.y + b.y * 2 + c.y) * .25,
    z: (a.z + b.z * 2 + c.z) * .25,
  }, aspect);
}
