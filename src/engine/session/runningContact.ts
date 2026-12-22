import { courtTravel, MAX_OPPONENT_SPEED, MAX_TRAVEL_ACCELERATION, REPLAY_MOTION, runningTravel } from './courtTravel';
import { horizontalDistance, movementRelease, type RecoveryPlan, type TravelLeg } from './opponentRecovery';

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The interception planner still reserves enough time to stop. When a
 * stretched return would need a hard stop, spend some of that brake on
 * the far side of impact instead. This never changes the shot or its time. */
function planThrough(leg: TravelLeg) {
  const event = leg.arrival;
  if (!leg.launch || !event?.incomingContact || !event.stance || event.home || leg.chaseLob) return;
  const d = horizontalDistance(leg.from, leg.to);
  const seconds = event.contactTime - leg.start;
  const tail = movementRelease(event) - event.contactTime;
  if (d < 1.65 || seconds < .25 || tail < .06) return;
  const x = (leg.to.x - leg.from.x) / d, z = (leg.to.z - leg.from.z) / d;
  const outward = x * (event.hand === 'right' ? 1 : -1) * (event.clip.startsWith('forehand') ? 1 : -1);
  const average = d / seconds;
  const demand = ease((d - 1.65) / 1.45) * ease((average - 1.06) / .95);
  // An open run towards a sideline or short ball can carry the stroke.
  // A deep, fast return after serving can otherwise force a full sprint
  // backwards. Give the receiver an extra step under the swing, with
  // much less carry than in a run out to the sideline.
  const retreat = .43 * ease((z - .52) / .33) * ease((d - 3.15) / 1.27) * ease((average - 1.72) / .66);
  // Running around the ball needs a braking plant before the arms
  // swing across the line of travel. Only carry that stroke through
  // contact when the run also takes us forward into the court.
  const intent = Math.max(ease((outward - .57) / .24), ease((-z - .22) / .56), retreat);
  // The guide hand passes close to the braking knee on a skidding
  // two-handed pickup. Absorb more speed before the racket passes it.
  const carry = event.clip === 'backhand' ? ease((event.source.y - .275) / .264) : 1;
  const speed = carry * Math.min(2.42, average * .96, tail * 9.6, .49 / tail) * demand * intent;
  if (speed < .32) return;
  const clock = runningTravel(d, seconds, tail, speed, leg.ramp ?? .5);
  if (clock.peakSpeed > (event.replay ? REPLAY_MOTION.maxSpeed : MAX_OPPONENT_SPEED) ||
    clock.peakAcceleration > (event.replay ? REPLAY_MOTION.maxAcceleration : MAX_TRAVEL_ACCELERATION)) return;
  const stop = { x: leg.to.x + x * clock.carry, y: 0, z: leg.to.z + z * clock.carry };
  // Put the catching shoe between impact and the stop. Using the
  // end of the coast as the foot target overextends the braking leg,
  // which would force the hips and racket down at impact. Keep this
  // world anchor for the first step *out* of the shot as well.
  // An outward push can reach a little farther. When stepping in or
  // running around a ball the receiving shoe has less room to extend.
  const allowance = event.clip.endsWith('volley') ? 0 : .35 * ease((outward - .35) / .45);
  // A reaching slice across a diagonal stride needs the trailing
  // shoe closer at contact to leave room for the downward cut.
  const inside = event.clip === 'backhand-slice' ? ease(-outward / .35) : 0;
  const brake = (allowance - .84 - .24 * inside) * clock.carry;
  const support = { ...event, stance: { ...event.stance, offset: { x: x * brake, z: z * brake } } };
  return { ...clock, stop, support };
}

const arrivals = new WeakMap<TravelLeg, ReturnType<typeof planThrough>>();
const departures = new WeakMap<TravelLeg, TravelLeg>();

/** Cache on the immutable route, never on the last frame or a shot index.
 * Both sides of impact, scrubs and jump cuts use exactly the same clock. */
export function runningContact(leg?: TravelLeg) {
  if (!leg?.launch) return;
  if (!arrivals.has(leg)) arrivals.set(leg, planThrough(leg));
  return arrivals.get(leg);
}

/** Start recovery at the actual stop. The strike itself remains at the
 * calibrated root, and the next split still covers the outgoing angle. */
export function afterContact(plan: RecoveryPlan, previous?: TravelLeg) {
  const leg = plan.recover;
  const flow = runningContact(previous);
  const departure = flow?.support ?? previous?.arrival;
  if (!leg.departure || !departure || departure === leg.departure) return leg;
  let path = departures.get(leg);
  if (path?.departure !== departure) {
    path = { ...leg, from: flow?.stop ?? leg.from, departure };
    // When momentum takes the player farther from the recovery point,
    // spend available ready time on that extra distance. A timed split
    // or a continuous interception still owns its original deadline.
    if (flow && plan.splitStart > leg.end) {
      const distance = horizontalDistance(flow.stop, leg.to);
      const profile = courtTravel(distance, leg.departure.movementRate ?? 1, leg.departure.replay);
      const end = Math.min(plan.splitStart, leg.start + profile.duration);
      if (end > leg.end) path = { ...path, end, ramp: profile.ramp };
    }
    departures.set(leg, path);
  }
  return path;
}
