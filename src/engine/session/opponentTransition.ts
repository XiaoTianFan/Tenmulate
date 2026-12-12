import library from '../../content/opponent-motion.json';
import type { MotionEvent, MotionSample, MotionLayers, StrokeId } from './opponentTimeline';
import { movementRelease, type RecoveryPlan } from './opponentRecovery';
import { contactOffset, sampleShotStance } from './opponentStance';
import { ease, mix, readySupport } from './opponentFootwork';

const clamp = (t: number) => Math.max(0, Math.min(1, t));
// Calibrated on the delivered clips' shoulder lines. Skip the backhand's
// initial idle step. For a smash, bypass the service ball-bounce and toss.
const turnFrames: Record<StrokeId, readonly [number, number]> = {
  forehand: [.015, .29], backhand: [.21, .55],
  'forehand-slice': [.045, .38], 'backhand-slice': [.06, .42],
  'forehand-volley': [.09, .34], 'backhand-volley': [.02, .28],
  'backhand-overhead': [.16, .61], serve: [1.22, 1.36], 'serve-compact': [.75, .92],
};

function blend(base: MotionLayers, stroke: MotionEvent, time: number, weight: number): MotionLayers {
  const layer = { clip: stroke.clip, time, weight };
  if (weight >= 1) return [layer];
  if (weight <= 0) return base;
  return [...base.map(l => ({ ...l, weight: l.weight * (1 - weight) })), layer];
}

/** The turn is read from the incoming flight, never the direction of a run.
 * Let the racket keep moving between coil and drop, rejoining the original
 * source clock before the forward swing, even on a slow, high bounce. */
function preparation(event: MotionEvent, earliest: number, time: number) {
  const incoming = event.incomingContact!;
  const net = incoming.netTime ?? mix(incoming.releaseTime, event.contactTime, .4);
  // A ball hit from the net can cross in a tenth of a second. Take the
  // visual cue promptly, but never cram a full turn into those few frames.
  const read = Math.min(.09, Math.max(0, net - incoming.releaseTime) * .2);
  const start = Math.max(earliest, incoming.releaseTime,
    Math.min(incoming.releaseTime + read, event.start - .24));
  const minTurn = event.clip.endsWith('volley') ? .18 : .26;
  const turned = Math.min(mix(start, event.start, .74), Math.max(start + minTurn, Math.min(net, start + .52)));
  const [takeback, coil] = turnFrames[event.clip];
  const entry = event.entryTime!;
  const turn = clamp((time - start) / Math.max(.001, turned - start));
  const weight = ease(turn / .78);
  const reserve = Math.min(.135, (entry - coil) * .5, (event.start - turned) * event.rate * .32);
  const join = event.start - reserve / event.rate;
  let localTime: number;
  if (time < turned) localTime = mix(takeback, coil, turn);
  else if (time >= join) localTime = entry - (event.start - time) * event.rate;
  else {
    const t = (time - turned) / (join - turned);
    localTime = mix(coil, entry - reserve, .46 * t + .54 * t * t);
  }
  return { weight, localTime, start };
}

/** The gait drives the legs and pelvis translation right through the unit
 * turn. Only the last planting steps transfer support to the stroke. */
export function sampleTransition(base: MotionSample, plan: RecoveryPlan, previous: MotionEvent | undefined,
  next: MotionEvent | undefined, time: number): MotionSample {
  const release = previous ? movementRelease(previous) : 0;
  const entry = next?.incomingContact && next.entryTime ? preparation(next, release, time) : null;
  if (entry && next && entry.weight > 0) {
    const { weight, localTime } = entry;
    const plantWindow = Math.min(.36, Math.max(.21, .38 / next.rate), next.start - entry.start);
    const support = ease(1 - (next.start - time) / Math.max(.001, plantWindow));
    return {
      ...base,
      steps: base.steps ?? readySupport(base.root, base.yaw, base.hand),
      layers: blend(base.layers, next, localTime, weight),
      legLayers: blend(base.layers, next, localTime, support),
      upperBody: { event: next, clip: next.clip, phase: 'prepare', weight, time: localTime, support },
      stance: sampleShotStance(next, localTime, support),
      verticalCorrection: contactOffset(next, localTime) * support,
      footTargetWeight: 1 - support,
      travelLean: (base.travelLean ?? 0) * (1 - .7 * weight) * (1 - support),
      lookYaw: (base.lookYaw ?? 0) * (1 - weight),
    };
  }
  if (!previous || time >= previous.end || release >= previous.end) return base;
  const clip = library.clips[previous.clip];
  const localTime = clip.contact + (time - previous.contactTime) * previous.rate;
  const finish = Math.min(previous.end, entry?.start ?? plan.splitStart, next?.start ?? Infinity,
    previous.contactTime + (clip.recovery - clip.contact + .24) / previous.rate);
  const span = Math.max(.001, finish - release);
  if (time >= finish) return base;
  const weight = 1 - ease(((time - release) / span - .2) / .8);
  const support = 1 - ease((time - release) / Math.min(span, Math.max(.19, .3 / previous.rate)));
  return {
    ...base, hand: previous.hand,
    steps: base.steps ?? readySupport(base.root, base.yaw, previous.hand),
    layers: blend(base.layers, previous, localTime, weight),
    legLayers: blend(base.layers, previous, localTime, support),
    upperBody: { event: previous, clip: previous.clip, phase: 'finish', weight, time: localTime, support },
    verticalCorrection: contactOffset(previous, localTime) * support,
    stance: sampleShotStance(previous, localTime, support),
    footTargetWeight: 1 - support,
    travelLean: (base.travelLean ?? 0) * (1 - support),
    lookYaw: (base.lookYaw ?? 0) * (1 - weight),
  };
}
