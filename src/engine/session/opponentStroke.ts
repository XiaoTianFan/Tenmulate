import type { StrokeChoice, StrokeSide } from '../../content/types';
import { motionEvent, withPreparedApproach, type MotionRepetition } from './opponentTimeline';
import { horizontalDistance, movementRelease, planRecovery, receivingBase } from './opponentRecovery';
import { groundedOpponentShot, opponentContactCeiling } from './opponentContact';

/** Choose from the position at which the opponent will read the reply. Using
 * the last contact as the reference rewarded over-running an easy forehand to
 * repeat a backhand (and vice versa) after recovering across the court. */
export function opponentStrokeOptions<T extends MotionRepetition>(previous: MotionRepetition | null, draft: T,
  choice: StrokeChoice = 'auto'): readonly Readonly<{ repetition: T; score: number; feasible: boolean }>[] {
  const sides: readonly StrokeSide[] = choice === 'auto' && draft.shot.family !== 'serve'
    ? ['forehand', 'backhand'] : [choice === 'backhand' ? 'backhand' : 'forehand'];
  const before = previous && motionEvent(previous);
  const fastest = previous && motionEvent({ ...previous, motionRate: 3, movementRate: 3 });
  const incoming = draft.incomingContact;
  const base = before && incoming ? receivingBase(before, incoming.releaseTime).center : before?.root ?? draft.previewOrigin ?? draft.home;
  const lateral = (draft.shot.source.x - (base?.x ?? 0)) * (draft.shot.opponentHand === 'left' ? -1 : 1);
  return sides.map(stroke => {
    const repetition = withPreparedApproach(previous, { ...draft, shot: { ...draft.shot, stroke } });
    const event = motionEvent(repetition);
    const origin = base ?? { x: 0, y: 0, z: event.root.z };
    const travel = horizontalDistance(origin, event.root);
    const b = motionEvent({ ...repetition, motionRate: 3, movementRate: 3 });
    const route = fastest ? planRecovery(fastest, b) : undefined;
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

/** Compare real intercepts in metres of footwork. The racket can be nearly a
 * metre to either side of the hips, so measuring to the ball would mis-rank
 * even a stationary forehand. Use the player's preferred clocks here. The
 * interval solver still has the last word on whether a link is possible. */
export function opponentContactEffort(previous: MotionRepetition | null, next: MotionRepetition): number {
  const event = motionEvent(next);
  const height = opponentContactCeiling({ ...next.shot, stroke: next.shot.stroke ?? 'forehand' });
  // Allow a comfortable strike zone before charging for a deep knee drop.
  const low = Math.max(0, height - event.source.y - .12);
  const posture = 6 * low * low;
  if (!previous) {
    const origin = next.previewOrigin ?? next.home;
    return posture + (origin ? horizontalDistance(origin, event.root) : 0);
  }
  const before = motionEvent(previous);
  const plan = planRecovery(before, event);
  const leg = plan.approach ?? plan.recover;
  const spare = event.start - (movementRelease(before) + plan.requiredDuration);
  // A few more centimetres are worth it to finish the unit turn at normal
  // speed. Extra time beyond a small settling margin carries no reward.
  const pressure = 2.4 * Math.max(0, -spare) + .6 * Math.max(0, .16 - Math.max(0, spare));
  return horizontalDistance(leg.from, event.root) + posture + pressure;
}
