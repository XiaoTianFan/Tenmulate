import { COURT } from '../../domain/court';
import type { Vec3 } from '../../domain/vector';
import type { ShotDefinitionV1 } from '../../content/types';
import { resolveCourtBounce, SURFACE_PROFILES } from '../trajectory/courtBounce';
import type { MotionEvent, StrokeId } from './opponentTimeline';

const g = 9.81;
const floor = COURT.ballRadius;
const ease = (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };

/** Distances in the unmirrored player's frame, times in simulation seconds.
 * The free arm and the ball use the same release point and velocity. */
export type FeedBall = Readonly<{
  release: Vec3; velocity: Vec3; fall: number; rise: number; rebound: number;
  speedKmh: number;
}>;

const feeds = new WeakMap<ShotDefinitionV1, FeedBall>();

/** Solve backwards from a rising contact. Over this short throw we neglect
 * air drag. The surface impulse is the same as on a normal, unspun ball.
 * A softer court calls for a firmer downward push, independent of the
 * rebound setting on the subsequent shot. Cache across timing trials. */
export function planFeed(shot: ShotDefinitionV1, clip: StrokeId, contact: Vec3): FeedBall {
  const cached = feeds.get(shot);
  if (cached) return cached;
  const fore = clip.startsWith('forehand');
  const release = clip === 'forehand-volley' ? { x: -.31, y: 1.24, z: .56 }
    : fore ? { x: -.53, y: 1.24, z: .46 }
    : clip.startsWith('backhand') ? { x: .51, y: 1.24, z: .24 }
    : { x: .14, y: 1.21, z: .56 };
  const dx = contact.x - release.x, dz = contact.z - release.z;
  const height = Math.max(.01, shot.source.y - floor);
  const surface = SURFACE_PROFILES[shot.surface];
  // Retain a little upward velocity at impact. A half-volley comes
  // earlier on the rise even with a gentle push from waist height.
  const speed = Math.sqrt(2 * g * height + 1.05 ** 2);
  const minimum = Math.sqrt(2 * g * (release.y - floor) + 1.7 ** 2);
  const spin = { x: 0, y: 0, z: 0 };
  let normal = Math.max(minimum, speed / surface.normalRestitution);
  let x = dx * 2, z = dz * 2;
  for (let i = 0; ; i++) {
    const out = resolveCourtBounce({ x, y: -normal, z }, spin, surface).velocity;
    const push = Math.sqrt(normal * normal - 2 * g * (release.y - floor));
    const fall = (normal - push) / g;
    const rise = 2 * height / (out.y + Math.sqrt(Math.max(0, out.y * out.y - 2 * g * height)));
    if (i === 9) {
      const plan = { release, velocity: { x, y: -push, z }, fall, rise,
        rebound: height / rise + .5 * g * rise, speedKmh: 3.6 * Math.hypot(x, normal, z) };
      feeds.set(shot, plan);
      return plan;
    }
    const retention = Math.hypot(out.x, out.z) / Math.max(.00001, Math.hypot(x, z));
    normal = Math.max(minimum, normal * speed / out.y);
    x = dx / (fall + retention * rise);
    z = dz / (fall + retention * rise);
  }
}

export function feedLead(feed: FeedBall, rate: number) {
  return feed.fall + feed.rise + .78 / Math.sqrt(rate);
}

/** Speed changes affect the gather and swing. Do not time-stretch gravity.
 * Rejoin the source clock before acceleration into the strike. */
export function feedClock(event: MotionEvent, time: number, contact: number) {
  const feed = event.feed!;
  const age = time - event.contactTime;
  if (age >= 0) return contact + age * event.rate;
  const flight = feed.fall + feed.rise;
  const gather = event.contactTime - event.start - flight;
  const elapsed = age + flight;
  const finish = Math.min(.2 / event.rate, flight * .45);
  const span = flight - finish;
  const end = contact - finish * event.rate;
  const release = Math.min(clipRelease(event.clip, contact), end * .8);
  const slope = Math.min(release / gather, (end - release) / span) * .65;
  if (elapsed <= 0) {
    const u = Math.max(0, (time - event.start) / gather);
    return release * ease(u) + u * u * (u - 1) * slope * gather;
  }
  if (age >= -finish) return contact + age * event.rate;
  // Linear coast with a smooth power ramp into the authored racket drop.
  const u = elapsed / span;
  const power = (event.rate - slope) * span / (end - release - slope * span);
  if (power > 1) return release + elapsed * slope + (end - release - slope * span) * u ** power;
  return release + (end - release) * ease(u) + u * (1 - u) * span * ((1 - u) * slope - u * event.rate);
}

function clipRelease(clip: StrokeId, contact: number) {
  if (clip === 'serve') return .65;
  if (clip === 'backhand') return .33;
  if (clip === 'forehand-volley') return .407;
  if (clip === 'forehand-slice') return .53;
  return contact * (clip.startsWith('forehand') ? .46 : .31);
}

/** Both segments share one ground point. End the second segment at the
 * exact launch socket so the outgoing flight takes ownership at contact. */
export function feedPosition(event: MotionEvent, age: number): Vec3 {
  const { release, velocity, fall, rise, rebound } = event.feed!;
  const t = age + rise;
  const d = Math.max(0, fall + Math.min(0, t));
  const x = (release.x + velocity.x * d) * (event.hand === 'left' ? -1 : 1);
  const z = release.z + velocity.z * d;
  const c = Math.cos(event.yaw), s = Math.sin(event.yaw);
  const a = event.root.x + c * x + s * z, b = event.root.z - s * x + c * z;
  if (t < 0) return { x: a, y: release.y + d * (velocity.y - .5 * g * d), z: b };
  return { x: a + (event.source.x - a) * t / rise, y: floor + t * (rebound - .5 * g * t),
    z: b + (event.source.z - b) * t / rise };
}

/** Set the outside foot during the turn. The other foot leaves after
 * release and lands on the rebound, with time to drive off the ground. */
export function feedPlant(feed: FeedBall, age: number, lead: number) {
  const elapsed = age + feed.fall + feed.rise;
  const gather = lead - feed.fall - feed.rise;
  return .4 * ease((age + lead) / (.92 * gather)) +
    .6 * ease((elapsed - .08 * feed.fall) / (.92 * feed.fall + .72 * feed.rise));
}
