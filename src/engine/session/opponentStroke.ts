import type { OpponentBall, StrokeChoice, StrokeSide } from '../../content/types';
import type { Vec3 } from '../../domain/vector';
import { motionEvent, strokeOffset, withPreparedApproach, type MotionRepetition, type StrokeId } from './opponentTimeline';
import { horizontalDistance, movementRelease, recoveryTiming, receivingBase } from './opponentRecovery';
import { groundedOpponentShot, opponentClips } from './opponentContact';
import { contactReach } from './contactHeight';
import { courtTravel } from './courtTravel';
import { RHYTHM_RANGE } from './rhythm';

/** Choose from the position at which the opponent will read the reply. Using
 * the last contact as the reference rewarded over-running an easy forehand to
 * repeat a backhand (and vice versa) after recovering across the court. */
export function opponentStrokeOptions<T extends MotionRepetition>(previous: MotionRepetition | null, draft: T,
  choice: StrokeChoice = 'auto'): readonly Readonly<{ repetition: T; score: number; feasible: boolean }>[] {
  const before = previous && motionEvent(previous);
  const fastest = previous && motionEvent({ ...previous, motionRate: 3, movementRate: 3 });
  const incoming = draft.incomingContact;
  const base = before && incoming ? receivingBase(before, incoming.releaseTime).center : before?.root ?? draft.previewOrigin ?? draft.home;
  const lateral = (draft.shot.source.x - (base?.x ?? 0)) * (draft.shot.opponentHand === 'left' ? -1 : 1);
  // Only the body lane leaves a genuine choice. Across a clear wing
  // keep the same side even when the other clip has a shorter entry.
  // A tight deadline should change the route or intercept, never send
  // the player past the ball to prepare on the opposite side.
  const drive = incoming && (draft.shot.family === 'groundstroke' || draft.shot.family === 'approach');
  const sides: readonly StrokeSide[] = choice !== 'auto' || draft.shot.family === 'serve'
    ? [choice === 'backhand' ? 'backhand' : 'forehand']
    : drive && lateral > .32 ? ['forehand']
    : drive && lateral < -.5 ? ['backhand'] : ['forehand', 'backhand'];
  return sides.map(stroke => {
    const repetition = withPreparedApproach(previous, { ...draft, shot: { ...draft.shot, stroke } });
    const event = motionEvent(repetition);
    const origin = base ?? { x: 0, y: 0, z: event.root.z };
    const travel = horizontalDistance(origin, event.root);
    const b = motionEvent({ ...repetition, motionRate: 3, movementRate: 3 });
    const route = fastest ? recoveryTiming(fastest, b) : undefined;
    const deficit = route ? Math.max(0, route.end - b.start) : 0;
    // A forehand run-around is useful on a body ball with time to spare.
    // Crossing the entire contact lane, especially to hit a backhand, is
    // expensive. Force neither side when a drill explicitly prescribes one.
    const forehand = stroke === 'forehand';
    const margin = incoming ? event.start - incoming.releaseTime : 0;
    const timeToCircle = margin > 1.05 && travel < 1.6 && draft.shot.family === 'groundstroke';
    const crossing = Math.max(0, (forehand ? -lateral : lateral) - (forehand && timeToCircle ? .28 : .08));
    const preference = forehand && timeToCircle ? .85 * Math.min(1, (margin - 1.05) / .65) : 0;
    const switchCost = previous?.shot.stroke && previous.shot.stroke !== stroke ? .06 : 0;
    const anticipation = route?.reception === 'continue' ? .8 : 0;
    const score = travel + 1.8 * crossing + switchCost + anticipation - preference + deficit * 1000;
    return { repetition, score, feasible: groundedOpponentShot(repetition.shot) && deficit < 1e-7 };
  }).sort((a, b) => Number(b.feasible) - Number(a.feasible) || a.score - b.score);
}

export function resolveOpponentStroke<T extends MotionRepetition>(previous: MotionRepetition | null, draft: T,
  choice: StrokeChoice = 'auto'): T {
  return opponentStrokeOptions(previous, draft, choice)[0]!.repetition;
}

function postureCost(clip: StrokeId, height: number) {
  const { legs, swing } = contactReach(clip, height);
  if (clip.startsWith('serve') || clip === 'backhand-overhead') return 6 * Math.max(0, legs + swing - .12) ** 2;
  return 1.35 * legs + 6 * legs ** 2 + 4.25 * Math.max(0, swing - .24) ** 2;
}

/** A launch can rotate the racket offset, but cannot change its length.
 * Bound the price from below for either hand and either recovery route
 * before fitting a second full ball flight. All timing costs are nonnegative. */
export function minimumContactEffort(previous: MotionRepetition, releaseTime: number, ball: OpponentBall) {
  const before = motionEvent(previous);
  const base = receivingBase(before, releaseTime).center;
  const strokes = opponentClips(ball);
  return (source: Vec3) => {
    const direct = horizontalDistance(before.root, source), recovered = horizontalDistance(base, source);
    let bound = Infinity;
    for (const clip of strokes) {
      const local = strokeOffset(clip, 0, 'right', source.y);
      const reach = Math.hypot(local.x, local.z);
      // A prescribed stroke can recover to a different feeding lane.
      // The ordinary recovery distance is no longer a lower bound.
      const travel = ball.stroke === 'auto' ? Math.min(Math.abs(direct - reach), Math.abs(recovered - reach)) : 0;
      bound = Math.min(bound, travel + postureCost(clip, source.y));
    }
    return bound;
  };
}

/** Compare real intercepts in metres of footwork. The racket can be nearly a
 * metre to either side of the hips, so measuring to the ball would mis-rank
 * even a stationary forehand. Use the player's preferred clocks here. The
 * interval solver still has the last word on whether a link is possible. */
export function opponentContactEffort(previous: MotionRepetition | null, next: MotionRepetition): number {
  const event = motionEvent(next);
  // Price the flexion the character will actually need. Lowering the
  // swing to hip height costs little. A deep lunge or reaching the end
  // of the arm's comfortable range can justify another spacing step.
  const posture = postureCost(event.clip, event.source.y);
  if (!previous) {
    const origin = next.previewOrigin ?? next.home;
    return posture + (origin ? horizontalDistance(origin, event.root) : 0);
  }
  const before = motionEvent(previous);
  const plan = recoveryTiming(before, event);
  const leg = plan.approach ?? plan.recover;
  const spare = event.start - (movementRelease(before) + plan.requiredDuration);
  // A few more centimetres are worth it to finish the unit turn at normal
  // speed. Extra time beyond a small settling margin carries no reward.
  const pressure = 2.4 * Math.max(0, -spare) + .6 * Math.max(0, .16 - Math.max(0, spare));
  const distance = horizontalDistance(leg.from, event.root);
  // Even the quickest legal footwork can leave too little time for the
  // selected swing. Estimate the same log-rate change as the interval
  // solver without running a full search for each point on the bounce.
  const window = event.contactTime - event.start;
  let tempoCost = 0;
  if (spare < 0 && event.stance && window > 0) {
    const fastest = RHYTHM_RANGE.max / 100;
    const left = event.contactTime - leg.start - courtTravel(distance, fastest).duration;
    const tempo = Math.max(1, Math.min(fastest / event.rate, window / Math.max(.001, left)));
    tempoCost = 3.5 * Math.log(tempo) ** 2;
  }
  return distance + posture + pressure + tempoCost;
}
