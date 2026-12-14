import library from '../../content/opponent-motion.json';
import type { MotionEvent, MotionSample, MotionLayers, StrokeId } from './opponentTimeline';
import { movementRelease, overheadEntry, type RecoveryPlan } from './opponentRecovery';
import { contactOffset, sampleShotStance } from './opponentStance';
import { ease, mix } from './opponentSteps';
import { pivotSupport, readySupport } from './opponentFootwork';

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
  const read = Math.min(.09, Math.max(0, net - incoming.releaseTime - .1) * .25);
  const start = Math.max(earliest, incoming.releaseTime,
    Math.min(incoming.releaseTime + read, event.start - .24));
  const [takeback, coil] = turnFrames[event.clip];
  const entry = event.entryTime!;
  if (time <= start || start >= event.start) return { weight: 0, localTime: takeback, start };
  const minTurn = event.clip.endsWith('volley') ? .18 : .26;
  const wind = coil - takeback, drop = entry - coil;
  // Reserve enough time for the drop even on a fast body ball. A positive
  // slope on each side of the join prevents a rewind or a frozen racket.
  const share = Math.min(.74, 1.65 * wind / (1.65 * wind + drop));
  const turned = Math.min(mix(start, event.start, share), Math.max(start + minTurn, Math.min(net, start + .52)));
  const span = event.start - turned;
  const ramp = Math.min(.26 / event.rate, span * .65, drop / event.rate);
  const coast = (drop - .5 * ramp * event.rate) / (span - .5 * ramp);
  if (time < turned) {
    // Cubic with the incoming turn speed and the outgoing gather speed.
    const u = (time - start) / (turned - start);
    const localTime = takeback + u * wind + u * u * (u - 1) * (coast * (turned - start) - wind);
    return { weight: ease(u / .78), localTime, start };
  }
  // Integral of a smoothstep velocity change. Match both position and
  // speed at entry, regardless of how long the receiver stayed coiled.
  const u = clamp(1 - (event.start - time) / ramp);
  const localTime = coil + coast * (time - turned) + (event.rate - coast) * ramp * u ** 3 * (1 - .5 * u);
  return { weight: 1, localTime, start };
}

/**
 * Same lower-body handoff for a moving feed and for a live reception.
 * Travel owns its last two shoe placements even after the hands have set.
 * A turn in place uses the stationary stance steps instead.
 */
export function prepareStroke(base: MotionSample, event: MotionEvent, localTime: number,
  weight: number, support: number): MotionSample {
  const steps = base.steps ?? (event.incomingContact ? readySupport(base.root, base.yaw, base.hand) : undefined);
  const layers = weight > 0 ? blend(base.layers, event, localTime, weight)
    : [...base.layers, { clip: event.clip, time: localTime, weight: 0 }];
  return {
    ...base, steps, layers,
    legLayers: weight === support ? layers : blend(base.layers, event, localTime, support),
    upperBody: { event, clip: event.clip, phase: 'prepare', weight, time: localTime, support },
    stance: sampleShotStance(event, localTime, support),
    verticalCorrection: contactOffset(event, localTime, support, steps),
    footTargetWeight: 1 - support,
    travelLean: (base.travelLean ?? 0) * (1 - .7 * weight) * (1 - support),
    lookYaw: (base.lookYaw ?? 0) * (1 - weight),
  };
}

/** A standalone forehand overhead has no incoming flight to cue its turn.
 * Go from ready to pointing up, bypassing the service setup and toss.
 * Join the same elevated strike as a live lob at full source speed. */
export function prepareOverhead(event: MotionEvent, localTime: number): MotionSample {
  const { root, yaw, hand } = event;
  const entry = overheadEntry(event.clip), start = turnFrames.serve[0];
  const u = clamp(1 - (entry - localTime) / (4 * (entry - start)));
  const step = clamp((u - .07) / .93);
  const steps = pivotSupport({ from: root, to: root, fromYaw: yaw, toYaw: yaw, arrival: event }, hand, step);
  const ready: MotionSample = { root, yaw, hand, steps, event, verticalCorrection: 0, toss: null,
    layers: [{ clip: 'ready', time: 0, weight: 1 }] };
  return prepareStroke(ready, event, mix(start, entry, u ** 4), ease(u / .85), ease(step));
}

/** A direct run has one continuous shoe path, even in a custom drill
 * that changes hands. Keep the same physical feet while the rig is
 * reflected. Both hands meet on the racket in the ready position. */
function changeGrip(base: MotionSample, previous: MotionEvent, split: number, time: number): MotionSample {
  const weight = 1 - ease(Math.abs(time - split) / .15);
  if (weight) {
    const layers = base.layers.filter(l => l.clip !== 'ready')
      .map(l => ({ ...l, weight: l.weight * (1 - weight) }));
    layers.push({ clip: 'ready', time: 0, weight: 1 - layers.reduce((a, l) => a + l.weight, 0) });
    base = { ...base, layers, gripChange: weight, travelLean: (base.travelLean ?? 0) * (1 - weight) };
  }
  if (time >= split || previous.hand === base.hand) return base;
  const { steps, footTargets } = base;
  const lane = steps?.lane;
  return { ...base, hand: previous.hand,
    steps: steps && { ...steps, routeHand: base.hand, left: steps.right, right: steps.left,
      lane: lane && { ...lane, x: -lane.x, z: -lane.z } },
    footTargets: footTargets && { left: footTargets.right, right: footTargets.left },
  };
}

/** The gait drives the legs and pelvis translation right through the unit
 * turn. Only the last planting steps transfer support to the stroke. */
export function sampleTransition(base: MotionSample, plan: RecoveryPlan, previous: MotionEvent | undefined,
  next: MotionEvent | undefined, time: number): MotionSample {
  const release = previous ? movementRelease(previous) : 0;
  const entry = next?.incomingContact && next.entryTime ? preparation(next, release, time) : null;
  const changing = previous && next?.incomingContact && previous.hand !== next.hand;
  const reset = changing ? Math.min(plan.splitStart, entry?.start ?? Infinity) : entry?.start ?? plan.splitStart;
  if (changing) base = changeGrip(base, previous, reset, time);
  if (entry && next && entry.weight > 0) {
    const { weight, localTime } = entry;
    const plantWindow = Math.min(.36, Math.max(.21, .38 / next.rate), next.start - entry.start);
    const support = ease(1 - (next.start - time) / Math.max(.001, plantWindow));
    return prepareStroke(base, next, localTime, weight, support);
  }
  if (!previous || time >= previous.end || release >= previous.end) return base;
  const clip = library.clips[previous.clip];
  const localTime = clip.contact + (time - previous.contactTime) * previous.rate;
  const finish = Math.min(previous.end, reset, next?.start ?? Infinity,
    previous.contactTime + (clip.recovery - clip.contact + .24) / previous.rate);
  const span = Math.max(.001, finish - release);
  if (time >= finish) return base;
  // An unlinked feed can also change hands during an overlapping finish.
  if (previous.hand !== base.hand) base = changeGrip(base, previous, finish, time);
  const weight = 1 - ease(((time - release) / span - .2) / .8);
  const support = 1 - ease((time - release) / Math.min(span, Math.max(.19, .3 / previous.rate)));
  return {
    ...base,
    steps: base.steps ?? readySupport(base.root, base.yaw, previous.hand),
    layers: blend(base.layers, previous, localTime, weight),
    legLayers: blend(base.layers, previous, localTime, support),
    upperBody: { event: previous, clip: previous.clip, phase: 'finish', weight, time: localTime, support },
    // Let the loaded leg extend with the finish. The shoes can release
    // into recovery sooner without snapping the trunk back to standing.
    verticalCorrection: contactOffset(previous, localTime) * (previous.stance ? weight : support),
    stance: sampleShotStance(previous, localTime, support),
    footTargetWeight: 1 - support,
    travelLean: (base.travelLean ?? 0) * (1 - support),
    lookYaw: (base.lookYaw ?? 0) * (1 - weight),
  };
}
