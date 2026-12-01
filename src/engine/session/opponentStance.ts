import library from '../../content/opponent-motion.json';
import type { MotionEvent, MotionSample, StrokeId } from './opponentTimeline';
import type { Vec3 } from '../../domain/vector';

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

/** Shared by the moving preparation and stroke sampler, so entry/exit and
 * arbitrary seeks produce the same planted stance without accumulated state. */
export function sampleShotStance(event: MotionEvent | undefined, localTime: number, blend = 1): MotionSample['stance'] {
  if (!event?.stance) return undefined;
  const clip = library.clips[event.clip];
  const plantedAt = Math.max(.01, clip.contact - .14), releaseAt = Math.min(clip.duration - .01, clip.contact + .16);
  const weight = ease(localTime / plantedAt) * ease((clip.duration - localTime) / (clip.duration - releaseAt));
  return { angle: event.stance.angle, weight: weight * Math.max(0, Math.min(1, blend)) };
}
