import library from '../../content/opponent-motion.json';
import type { MotionEvent, MotionSample, StrokeId } from './opponentTimeline';
import type { Vec3 } from '../../domain/vector';
import { movementRelease } from './opponentRecovery';

const radians = Math.PI / 180;
const ease = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };

/** A readable directional cue, not a rule that a given stance forces a target.
 * Angles describe the canonical right-handed foot line: left→right is
 * [-cos(angle), 0, sin(angle)]. The rig mirrors this with the entire player.
 * Serves/overheads retain their authored airborne supports and toss mechanics. */
export function planShotStance(clip: StrokeId, source: Vec3, launch: Pick<Vec3, 'x' | 'z'>,
  hand: 'left' | 'right', nominalHeading: number): MotionEvent['stance'] {
  if (clip === 'serve' || clip === 'serve-compact' || clip === 'backhand-overhead') return undefined;
  const forehand = clip.startsWith('forehand');
  const hittingSide = (forehand ? 1 : -1) * (hand === 'left' ? -1 : 1);
  const courtSideWeight = ease(Math.abs(source.x) / .8);
  const side = Math.sign(source.x) * courtSideWeight + hittingSide * (1 - courtSideWeight);
  // Positive means across the court from the contact side. Unlike the target
  // chord this includes the physical launch's compensation for wind/spin.
  const crossAngle = Math.atan2(-side * launch.x, Math.max(1e-6, Math.abs(launch.z)));
  const openWeight = ease((crossAngle / radians + 6) / 32);
  const [open, closed] = clip.endsWith('volley') ? [14, 65] : clip.endsWith('slice') ? [18, 72] : forehand ? [7, 68] : [15, 72];
  const closure = closed! + (open! - closed!) * openWeight;
  return { angle: nominalHeading + (forehand ? -1 : 1) * closure * radians,
    kind: closure < 25 ? 'open' : closure < 50 ? 'semi-open' : 'closed' };
}

/** Use one height envelope from the first preparation frame to the
 * last follow-through frame, including the ball's release during a serve. */
export function contactOffset(event: MotionEvent, localTime: number): number {
  const clip = library.clips[event.clip];
  const height = clip.contactLocal[1] * library.scale + library.floorOffset;
  const offset = event.source.y - height;
  const envelope = ease(localTime / clip.contact) * ease((clip.duration - localTime) / (clip.duration - clip.contact));
  if (event.clip === 'serve' || event.clip === 'serve-compact') {
    // A lower toss primarily shortens the jump. Preserve a natural load
    // and landing, leaving only the excess reach to be taken by the knees.
    const jump = Math.max(-.194, offset);
    const t = localTime - clip.contact;
    // Spread the correction over the drive and landing. A narrow ease
    // centred on impact would pull the pelvis down twice in mid-air.
    const span = t < 0 ? .405 : event.clip === 'serve-compact' ? .282 : .376;
    const flight = Math.max(0, 1 - (t / span) ** 2) ** 2;
    return jump * flight + (offset - jump) * envelope;
  }
  return offset * envelope;
}

/** Shared by the moving preparation and stroke sampler, so entry/exit and
 * arbitrary seeks produce the same planted stance without accumulated state. */
export function sampleShotStance(event: MotionEvent | undefined, localTime: number, blend = 1): MotionSample['stance'] {
  if (!event?.stance) return undefined;
  const clip = library.clips[event.clip];
  const plantedAt = event.entryTime || Math.max(.01, clip.contact - .14);
  const release = movementRelease(event);
  const support = release < event.end ? (release - event.contactTime) * event.rate : 0;
  const releaseAt = Math.min(clip.duration - .01, clip.contact + Math.max(.16, support));
  const weight = ease(localTime / plantedAt) * ease((clip.duration - localTime) / (clip.duration - releaseAt));
  return { angle: event.stance.angle, weight: weight * Math.max(0, Math.min(1, blend)) };
}
