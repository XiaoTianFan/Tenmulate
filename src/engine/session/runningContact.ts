import { courtTravel, MAX_OPPONENT_SPEED, MAX_TRAVEL_ACCELERATION, runningTravel } from './courtTravel';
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
  const average = d / seconds;
  const demand = ease((d - 1.65) / 1.45) * ease((average - 1.06) / .95);
  // An open run towards a sideline or short ball can carry the stroke.
  // A deep, fast return after serving can otherwise force a full sprint
  // backwards. Give the receiver an extra step under the swing, with
  // much less carry than in a run out to the sideline.
  const retreat = .43 * ease((z - .52) / .33) * ease((d - 3.15) / 1.27) * ease((average - 1.72) / .66);
  const intent = Math.max(ease((Math.abs(x) - .57) / .24), ease((-z - .22) / .56), retreat);
  const speed = Math.min(2.42, average * .96, tail * 9.6, .49 / tail) * demand * intent;
  if (speed < .32) return;
  const clock = runningTravel(d, seconds, tail, speed, leg.ramp ?? .5);
  if (clock.peakSpeed > MAX_OPPONENT_SPEED || clock.peakAcceleration > MAX_TRAVEL_ACCELERATION) return;
  const stop = { x: leg.to.x + x * clock.carry, y: 0, z: leg.to.z + z * clock.carry };
  // On the outside of a run, open the base towards the net. Leave
  // inside-out footwork and the step into a volley on their original
  // foot line. The upper body retains its calibrated launch bearing.
  const mirror = event.hand === 'right' ? 1 : -1;
  const forehand = event.clip.startsWith('forehand');
  const outward = x * mirror * (forehand ? 1 : -1);
  const open = event.clip.endsWith('volley') ? 0
    : (forehand ? .44 : .31) * ease((outward - .46) / .41) * ease(speed / 1.91);
  const neutral = mirror * Math.atan2(Math.sin(event.yaw), -Math.cos(event.yaw));
  const angle = event.stance.angle + open * (neutral - event.stance.angle);
  const support = open ? { ...event, stance: { ...event.stance, angle } } : event;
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
  if (!flow || !leg.departure) return leg;
  let path = departures.get(leg);
  if (path?.from !== flow.stop) {
    path = { ...leg, from: flow.stop, departure: flow.support };
    // When momentum takes the player farther from the recovery point,
    // spend available ready time on that extra distance. A timed split
    // or a continuous interception still owns its original deadline.
    if (plan.splitStart > leg.end) {
      const distance = horizontalDistance(flow.stop, leg.to);
      const profile = courtTravel(distance, leg.departure.movementRate ?? 1);
      const end = Math.min(plan.splitStart, leg.start + profile.duration);
      if (end > leg.end) path = { ...path, end, ramp: profile.ramp };
    }
    departures.set(leg, path);
  }
  return path;
}
