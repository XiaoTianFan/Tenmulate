import { courtTravel } from './courtTravel';
import type { TravelLeg } from './opponentRecovery';
import type { MotionEvent } from './opponentTimeline';

const degree = Math.PI / 180;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const ease = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Direction of the net in the handed, racket-aligned frame. */
export function netHeading(event: MotionEvent) {
  return (event.hand === 'right' ? 1 : -1) * Math.atan2(Math.sin(event.yaw), -Math.cos(event.yaw));
}

/** Fit the directional preference to the *scheduled* intercept. The final
 * step costs time unless an advancing stride already goes that way. Never
 * postpone contact or recalculate the choice part way through the swing. */
export function arriveInStance(leg: TravelLeg, spare: number): TravelLeg {
  const event = leg.arrival;
  if (!event?.stance) return leg;
  const { hand, clip, stance, incomingContact: incoming } = event;
  const dx = leg.to.x - leg.from.x, forward = leg.from.z - leg.to.z;
  const d = Math.hypot(dx, forward);
  const pace = leg.movementRate ?? 1;
  const flight = incoming ? event.contactTime - incoming.releaseTime : Infinity;
  const approach = event.start - Math.max(leg.start, incoming?.releaseTime ?? leg.start);
  const budget = Math.max(0, approach) - Math.max(.28 / pace, courtTravel(d, pace).duration);
  // Closing from a split asks the off foot to come through after the
  // outside one. A spent or abbreviated approach leaves an open base.
  const time = ease(Math.max(budget, spare) * Math.sqrt(pace), .025, .39);
  const moving = ease(d, .12, .83);
  const toward = forward / Math.max(.001, d);
  const advance = moving * ease(toward, .16, .9);
  const retreat = moving * ease(-toward, .06, .82);
  const speed = d / Math.max(.08, event.contactTime - leg.start);
  const wide = moving * ease(Math.abs(dx), .34, 2.43) * ease(speed, .69, 2.05);
  const volley = clip.endsWith('volley');
  const read = ease(flight, volley ? .36 : .72, volley ? .78 : 1.23);
  const room = time * read * (1 - .78 * retreat) * (1 - .66 * wide);
  // A diagonal step into the court can be the plant even with no spare
  // beat. A sprinting pass buys less rotation than a controlled approach.
  const step = advance * (1 - .38 * ease(speed, 1.2, 2.9)) * (.72 + .28 * read);
  // A run around a body ball goes *against* the unit turn. A step
  // down the court is only a credit if we can still get behind it.
  // Otherwise brake on an open base and let the trunk finish the turn.
  const hittingSide = (hand === 'right' ? 1 : -1) * (clip.startsWith('forehand') ? 1 : -1);
  const around = ease(-dx * hittingSide, .34, 1.58) * ease(speed, .84, 1.85);
  const available = (room + (1 - room) * step) * (1 - .88 * around);

  // Measure the foot line against the net, independent of the calibrated
  // racket heading, then express the chosen angle back in the rig frame.
  const side = clip.startsWith('forehand') ? -1 : 1;
  const neutral = netHeading(event);
  const preferredAngle = stance.preferredAngle ?? stance.angle;
  const direction = clamp(side * (preferredAngle - neutral) / degree, 0, 76);
  const low = 1 - ease(event.source.y, .62, 1.07);
  const open = (side > 0 ? 12 : 8) + .12 * direction + 4 * low - 5 * wide;
  const closed = Math.min(66, 23 + .54 * direction + 12 * advance + 6 * low
    + (volley || clip.endsWith('slice') ? 6 : 0));
  const closure = open + (closed - open) * available;
  const angle = clamp(neutral + side * closure * degree, -75 * degree, 75 * degree);
  const actual = side * (angle - neutral) / degree;
  const fitted: MotionEvent['stance'] = {
    angle, kind: actual < 25 ? 'open' : actual < 50 ? 'semi-open' : 'closed',
    preferredAngle, stepIn: ease(actual, 23, 66),
  };
  return { ...leg, arrival: { ...event, stance: fitted } };
}

/** Heading of a shoe relative to the racket-aligned rig. The outside
 * foot opens toward the ball. The other forefoot points more down the
 * court. Use this same turn for the braking step and the planted shot. */
export function plantHeading(event: MotionEvent, side: 'left' | 'right', angle: number) {
  const neutral = netHeading(event);
  const turn = (event.clip.startsWith('forehand') ? -1 : 1);
  const toe = (side === 'left' ? 1 : -1);
  return neutral + .66 * (angle - neutral) + (.22 * turn + .26 * toe);
}
