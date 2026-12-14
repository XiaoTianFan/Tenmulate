import type { OpponentContactTiming, OpponentBall, ShotDefinitionV1, ShotFamily } from '../../content/types';
import type { FlightSample, ResolvedTrajectory } from '../trajectory/physics';
import { bounceContactPreference, contactsForTiming } from './bounceContact';
import { motionClip, rotateMotionPoint, strokeForShot } from './opponentTimeline';

type ContactBall = Pick<OpponentBall, 'family' | 'spin' | 'stroke'>;

/** A drive needs room for the racket to come up through the ball.
 * Prefer a contact just above the knee. Short blocks, drops and slices
 * keep their own contact windows. Heights are ball centres above court. */
export function driveHeight(ball: Pick<OpponentBall, 'family' | 'spin'>) {
  return (ball.family === 'groundstroke' || ball.family === 'approach') && ball.spin !== 'slice' ? .65 : 0;
}

/** A skidding ball can stay below the drive window on its entire arc.
 * Only an automatic, natural reply can change spin. Pass this through
 * the outgoing physics solve as well as the stroke and timing solves. */
export function defensiveSpin(height: number, drive: number, timing: OpponentContactTiming | undefined,
  mode?: OpponentBall['trajectoryMode']) {
  return timing === 'auto' && mode !== 'exact' && height < drive
    ? { spin: 'slice' as const, spinRateRpm: 1100 } : undefined;
}

/** Keep the same target, phase and bounce physics. A natural solve
 * can find a higher arc. If none works, retain the playable low ball. */
export function fitDriveFlight(floor: number, solve: (minimum: number) => ResolvedTrajectory,
  playable: (flight: ResolvedTrajectory, minimum: number) => boolean): ResolvedTrajectory {
  const preferred = solve(floor);
  if (floor && !playable(preferred, 0)) return solve(0);
  return preferred;
}

export function opponentClips(ball: ContactBall) {
  const sides = ball.stroke === 'auto' ? ['forehand', 'backhand'] as const : [ball.stroke];
  return sides.map(stroke => strokeForShot({ ...ball, stroke, source: { x: 0, y: 0, z: 0 }, opponentHand: 'right' }, 0));
}

/** Lower contacts use the arm, trunk and final plant. Higher contacts must wait. */
export function opponentContactCeiling(ball: ContactBall): number {
  // Automatic keeps its choice based on footwork. Wait until either side can
  // reach rather than forcing an awkward side solely for a taller racket anchor.
  return Math.min(...opponentClips(ball).map(clip => rotateMotionPoint(motionClip(clip).contactLocal!, 0, 'right').y));
}

export const groundedOpponentShot = (shot: ShotDefinitionV1): boolean =>
  shot.source.y <= opponentContactCeiling({ ...shot, stroke: shot.stroke ?? 'forehand' }) + 1e-7;

/** Preserve the requested phase when it has a supported contact. If its ball is
 * too high, wait along the same physical flight for a descending contact instead
 * of lifting the model. The caller still enforces family, court and bounce limits. */
export function groundedOpponentContacts(flight: ResolvedTrajectory, family: ShotFamily,
  contacts: readonly FlightSample[], timing: OpponentContactTiming | undefined, ceiling: number): FlightSample[] {
  const requested = contactsForTiming(flight, family, contacts, timing);
  const grounded = requested.filter(sample => sample.position.y <= ceiling + 1e-7);
  if (grounded.length || timing === 'auto') return grounded;
  // A half-volley remains a rising, post-bounce shot.
  if (family === 'half-volley') return [];
  const after = requested[0]?.time ?? bounceContactPreference(flight, family, timing)?.time;
  if (after === undefined) return [];
  return contacts.filter(sample => sample.time > after && sample.velocity.y < 0 && sample.position.y <= ceiling + 1e-7);
}
