import library from '../../content/opponent-motion.json';
import type { MotionEvent, MotionSample, StrokeId } from './opponentTimeline';
import type { Vec3 } from '../../domain/vector';
import { orientedStance } from './arrivalStance';
import { movementRelease } from './opponentRecovery';
import { contactReach } from './contactHeight';
import type { StepSupport } from './opponentSteps';

const radians = Math.PI / 180;
const ease = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };

/** A readable directional cue, not a rule that a given stance forces a target.
 * Angles describe the canonical right-handed foot line: left→right is
 * [-cos(angle), 0, sin(angle)]. The rig mirrors this with the entire player.
 * Serves/overheads retain their authored airborne supports and toss mechanics. */
export function planShotStance(clip: StrokeId, source: Vec3, launch: Pick<Vec3, 'x' | 'z'>,
  hand: 'left' | 'right', nominalHeading: number, feed = false): MotionEvent['stance'] {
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
  const turn = forehand ? -1 : 1;
  const neutral = nominalHeading + (hand === 'left' ? -1 : 1) * Math.atan2(launch.x, -launch.z);
  const preferredAngle = nominalHeading + turn * closure * radians;
  // A fixed opening has time for both steps. Its directional preference
  // remains available to the timed planner for a moving or linked ball.
  const drive = clip === 'forehand' || clip === 'backhand';
  const through = drive ? ease((closure - 45) / 21) * ease((source.y - .45) / .24) : 0;
  const base = turn * (preferredAngle - neutral) / radians;
  // A self-feed has no chase. Always free the lead foot for a visible step.
  const angle = Math.max(feed ? 49 : 2.5, Math.min(103, base + (98.2 - base) * through));
  return orientedStance(angle, neutral, turn, preferredAngle);
}

/** Vertical work of the legs. The hand and spine have an independent
 * reach clock. Serves keep their authored toss and jump correction. */
export function contactOffset(event: MotionEvent, localTime: number, support = 1, steps?: StepSupport): number {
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
    return (jump * flight + (offset - jump) * envelope) * support;
  }
  if (!event.stance || offset >= 0) return offset * envelope * support;
  const { legs } = contactReach(event.clip, event.source.y);
  let load = support;
  if (!event.entryTime) {
    // On a fixed feed the second foot is stepping through during the
    // last 60% of stance formation.
    const stance = ease(localTime / Math.max(.01, clip.contact - .14));
    load = ease((stance - .34) / .56);
  } else if (localTime < clip.contact && steps?.arrival?.stance) {
    const { left, right } = steps;
    if (steps.arrival.stance.offset) {
      // The braking shoe takes the load while the other is still in
      // flight. Waiting for both would put the lunge *after* impact.
      const catchFoot = Math.max(left.landing, right.landing);
      const through = ease(1 + (localTime - clip.contact) / .34);
      load = ease((.56 * catchFoot + .44 * through - .07) / .83);
    } else {
      const finalStep = Math.min(left.landing, right.landing);
      // Both inputs are already eased. A second ease would concentrate
      // the whole knee drop into a few frames on a short pivot.
      const plant = .7 * support + .3 * finalStep;
      load = plant + .55 * plant * (1 - plant);
    }
  }
  // Keep the support under a low swing as it extends. A volley
  // releases sooner to make room for the next block.
  const t = localTime - clip.contact;
  // A fast swing can finish before a deep leg drive has come up.
  const faster = Math.max(0, Math.min(.6, event.rate - 1));
  const duration = .435 + .32 * faster * ease((legs - .06) / .12);
  const rise = event.clip.endsWith('volley') ? ease(t / .29) : ease((t - .078) / duration);
  return -legs * load * (1 - rise);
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
