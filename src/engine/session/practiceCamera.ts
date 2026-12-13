import { cameraLookAtCourtPoint, wrapCameraAngle } from '../../domain/camera';
import { SHOT_CAMERA_RANGES } from '../../domain/cameraRanges';
import { COURT } from '../../domain/court';
import { NATURAL_PITCH, QUICK_PRACTICE_VIEWS } from '../../domain/practiceViews';
import type { Vec3 } from '../../domain/vector';
import type { CameraConfiguration } from '../rendering/TennisScene';
import { sampleTrajectoryAt, type ResolvedTrajectory } from '../trajectory/physics';
import { blendLook, flightFocus, shareFrame, watchOpponent } from './cameraAttention';
import { cameraEase, interpolateCamera } from './cameraMotion';
import type { CameraTimeline } from './cameraTimeline';
import type { CompiledRepetition } from './compileSession';
import { lastStarted } from './sessionFlights';
import { TENNIS_CAMERA, splitHeight, type TennisCameraPhase } from './tennisCamera';

type Stance = Pick<CameraConfiguration, 'lateral' | 'behindBaseline'>;
type Feed = Readonly<{
  startTime: number; reactAt: number; settleAt: number; contactAt: number;
  recoverAt: number; recoveredAt: number; handoff: number;
  ready: Stance; strike: Stance; recovery: Stance; longRetreat: boolean;
  incoming: ResolvedTrajectory; contact: Vec3; outgoing?: ResolvedTrajectory;
}>;
export type PracticeCameraTrack = Readonly<{ feeds: readonly Feed[]; motionScale: number; overhead: boolean }>;

const { compactReaction } = TENNIS_CAMERA;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const distance = (a: Stance, b: Stance) => Math.hypot(a.lateral - b.lateral, a.behindBaseline - b.behindBaseline);
const between = (a: Stance, b: Stance, u: number): Stance => ({
  lateral: a.lateral + (b.lateral - a.lateral) * u,
  behindBaseline: a.behindBaseline + (b.behindBaseline - a.behindBaseline) * u,
});

// Peak first and second derivatives of the two unit travel curves. A long
// retreat can sustain its speed through the middle of the move. Its shorter
// acceleration ramps need a different bound from the usual quintic.
const normalTravel = { velocity: 1.875, acceleration: 5.774 };
const ramp = .26;
const runningTravel = { velocity: 1 / (1 - ramp), acceleration: 1.5 / (ramp * (1 - ramp)) };
const stepLimit = 3.35;

function reachable(from: Stance, to: Stance, seconds: number, speed: number, acceleration: number, curve = normalTravel) {
  const range = Math.min(speed * seconds / curve.velocity, acceleration * seconds * seconds / curve.acceleration);
  const d = distance(from, to);
  return d <= range ? to : between(from, to, range / d);
}

/** A long lob needs space throughout its descent. Test a few points on
 * the solved arc while planning, never a bounce after the smash. */
function lobClearance(flight: ResolvedTrajectory, time: number, contact: Vec3, eyeHeight: number) {
  let depth = 1.38;
  for (const lead of [.2, .45, .7]) {
    const point = sampleTrajectoryAt(flight, time - lead, false);
    depth = Math.max(depth, (point.y - eyeHeight) * 1.74 - (point.z - contact.z));
  }
  return depth;
}

/** Choose viewing room for the strike, separate from the physical receiver
 * used to solve the return. Leave a racket-side offset on a wide feed. */
function receivingStance(anchor: Stance, contact: Vec3, height: number, bounce: Vec3 | undefined, serve: boolean, clearance: number) {
  const side = contact.x - anchor.lateral;
  const landing = bounce ? clamp(bounce.x - contact.x, -1.5, 1.5) : 0;
  const depth = contact.z + COURT.halfLength + anchor.behindBaseline;
  const front = Math.max(clearance, .86 + .61 * Math.min(1.25, Math.abs(contact.y - height)));
  const step = front - depth + (bounce ? .065 * clamp(-bounce.z - (serve ? 5.5 : 9), -2, 2) : 0);
  const goal = {
    lateral: clamp(anchor.lateral + side - .36 * Math.tanh(side / .42) + .08 * landing, ...SHOT_CAMERA_RANGES.lateral),
    behindBaseline: clamp(anchor.behindBaseline + (step > 0 ? step : step * .56), ...SHOT_CAMERA_RANGES.behindBaseline),
  };
  const d = distance(anchor, goal);
  // From the service line, allow the eye to pass just behind the baseline
  // on a deep overhead. The flight clock still limits the actual travel.
  const limit = clearance ? 6.35 : stepLimit;
  return d > limit ? between(anchor, goal, limit / d) : goal;
}

/** Plan once from final absolute contact clocks, including any preview seam
 * adjustments. On a rapid sequence, carry unfinished recovery into the split. */
export function practiceCameraTimeline(repetitions: readonly CompiledRepetition[], anchor: CameraConfiguration,
  motionScale = 1, overhead = false, retained?: PracticeCameraTrack): CameraTimeline {
  const feeds: Feed[] = [];
  const home = { lateral: anchor.lateral, behindBaseline: anchor.behindBaseline };
  let ready = retained?.feeds.find(feed => feed.startTime === repetitions[0]?.startTime)?.ready ?? home;
  for (const [i, rep] of repetitions.entries()) {
    const { startTime, trajectory: incoming, rallyReturn: reply } = rep;
    const bounce = incoming.events.find(event => event.type === 'bounce');
    // A missed feed may continue well beyond the back fence. Observe the
    // receiver plane instead of inventing a hit or following a dead ball.
    const hit = rep.reachability.contact ?? incoming.events.find(event => event.type === 'receiver-plane')
      ?? bounce ?? incoming.samples.at(-1)!;
    const contactAt = startTime + (reply?.contactTime ?? hit.time);
    const contact = reply?.trajectory.intent.source ?? hit.position;
    const serve = rep.shot.family === 'serve';
    const compact = reply?.trajectory.intent.family === 'volley';
    const reaction = serve ? TENNIS_CAMERA.serveReaction : compact ? compactReaction : TENNIS_CAMERA.reaction;
    const reactAt = startTime + reaction;
    // Independent rapid feeds can overlap. Relinquish the older ball smoothly
    // before the next split, even if its physical flight continues.
    const next = repetitions[i + 1];
    const handoff = next ? next.startTime - TENNIS_CAMERA.splitLead : Number.MAX_VALUE;
    const finish = Math.min(contactAt, handoff);
    // On a high lob, make space before the ball descends over the receiver.
    // Use up to 280 ms of the extra hang time to steady the head early.
    const hold = overhead ? .32 + clamp(finish - reactAt - 1.9, 0, .28) : .055;
    const settleAt = Math.max(reactAt, finish - hold);
    const landing = bounce && startTime + bounce.time <= contactAt ? bounce.position : undefined;
    const clearance = overhead ? lobClearance(incoming, contactAt - startTime, contact, anchor.eyeHeight) : 0;
    const goal = receivingStance(anchor, contact, anchor.eyeHeight, landing, serve, clearance);
    const travel = settleAt - reactAt;
    const longRetreat = overhead && travel > 1.45 && goal.behindBaseline > ready.behindBaseline
      && distance(ready, goal) > stepLimit;
    const strike = reachable(ready, goal, travel, 5.7, 17.5, longRetreat ? runningTravel : normalTravel);
    const recoverAt = Math.min(handoff, contactAt + .09);
    const d = distance(strike, anchor);
    const recoveryDuration = Math.max(.72, d * normalTravel.velocity / 3.9, Math.sqrt(d * normalTravel.acceleration / 9));
    const recoveredAt = Math.min(handoff, recoverAt + recoveryDuration);
    const recovery = reachable(strike, home, recoveredAt - recoverAt, 3.9, 9);
    feeds.push({ startTime, reactAt, settleAt, contactAt, recoverAt, recoveredAt, handoff, ready, strike, recovery, longRetreat,
      incoming, contact, outgoing: reply?.trajectory });
    ready = recovery;
  }
  return { initial: anchor, transitions: [], practice: { feeds, overhead, motionScale } };
}

const activeFeed = (track: PracticeCameraTrack, time: number) =>
  lastStarted(track.feeds, time + TENNIS_CAMERA.splitLead) ?? track.feeds[0];

export function practiceCameraPhase(track: PracticeCameraTrack, time: number): TennisCameraPhase {
  const feed = activeFeed(track, time);
  if (!feed || time < feed.startTime - TENNIS_CAMERA.splitLead) return 'watch';
  if (time < feed.reactAt) return 'split';
  if (time < feed.settleAt) return 'receive';
  if (time < feed.recoverAt) return 'settle';
  return time < feed.recoveredAt ? 'recover' : 'watch';
}

function stance(feed: Feed, time: number): Stance {
  if (time <= feed.reactAt) return feed.ready;
  if (time < feed.settleAt) {
    const progress = (time - feed.reactAt) / (feed.settleAt - feed.reactAt);
    return between(feed.ready, feed.strike, feed.longRetreat ? coast(progress) : cameraEase(progress));
  }
  if (time <= feed.recoverAt) return feed.strike;
  if (time < feed.recoveredAt) return between(feed.strike, feed.recovery, cameraEase((time - feed.recoverAt) / (feed.recoveredAt - feed.recoverAt)));
  return feed.recovery;
}

/** Smooth acceleration, constant speed, then smooth braking. */
function coast(t: number): number {
  if (t < 0) return 0;
  if (t > 1 - ramp) return 1 - coast(1 - t);
  if (t >= ramp) return (t - ramp / 2) / (1 - ramp);
  const u = t / ramp;
  return ramp * u * u * u * (1 - .5 * u) / (1 - ramp);
}

function practiceLook(view: CameraConfiguration, opponent: Vec3 | undefined, feed: Feed, time: number, aspect: number) {
  const watch = watchOpponent(view, opponent);
  const stop = Math.min(feed.handoff + TENNIS_CAMERA.splitLead + compactReaction,
    feed.contactAt + Math.max(.68, feed.outgoing?.samples.at(-1)?.time ?? 0));
  if (time <= feed.reactAt || time >= stop) return watch;
  const incoming = time <= feed.contactAt;
  const flight = incoming ? feed.incoming : feed.outgoing;
  const elapsed = time - (incoming ? feed.startTime : feed.contactAt);
  const age = time - feed.contactAt;
  const duration = incoming ? feed.contactAt - feed.startTime : flight?.samples.at(-1)?.time ?? 0;
  const lead = feed.contact.y > view.eyeHeight + .43 ? .28 : .414;
  const hold = incoming ? coast((age + lead) / (lead - .016)) : coast((.51 - age) / .49);
  const path = hold < 1 && flight ? flightFocus(view, watch, flight, elapsed, duration, aspect) : watch;
  // Settle on the strike area before contact, then release gradually onto the
  // outgoing path. Both sides of the handoff use the very same contact point.
  let follow = path;
  if (hold > 0) {
    const strikeView = { ...view, ...feed.strike };
    const strike = shareFrame(strikeView, watchOpponent(strikeView, opponent), feed.contact, aspect);
    follow = blendLook(path, strike, hold);
  }
  return blendLook(watch, follow, cameraEase((time - feed.reactAt) / .33) * cameraEase((stop - time) / .43));
}

export function samplePracticeCamera(anchor: CameraConfiguration, track: PracticeCameraTrack, time: number,
  opponent: Vec3 | undefined, aspect: number): CameraConfiguration {
  const first = track.feeds[0];
  if (!first || track.motionScale <= 0 || time <= first.startTime - 1.35) return anchor;
  const feed = activeFeed(track, time)!;
  const view = { ...anchor, ...stance(feed, time), eyeHeight: anchor.eyeHeight - splitHeight(feed.startTime, feed.reactAt, time) };
  // A tall lob can still be descending when the next feed is launched.
  // Keep the old ball in the frame through the split and fade it out before
  // the new feed can pull the gaze in a different direction.
  const tracking = time < feed.reactAt ? lastStarted(track.feeds, time - compactReaction) ?? first : feed;
  const focus = practiceLook(view, opponent, tracking, time, aspect);
  // A manual look remains an offset from court centre and zoom stays fixed.
  const centre = cameraLookAtCourtPoint(anchor, { x: 0, y: 1.35, z: COURT.halfLength });
  const yaw = wrapCameraAngle(focus.yaw + wrapCameraAngle(anchor.yaw - centre.yaw));
  // The old overhead preset looks up at the lob. It and a normal level
  // perspective should both work at the net. Keep deliberate tilts beyond
  // that range, with finer trim between the two standard viewpoints.
  const reference = track.overhead ? QUICK_PRACTICE_VIEWS.overhead.pitch : NATURAL_PITCH;
  const tilt = anchor.pitch - reference;
  const trim = tilt - .88 * clamp(tilt, NATURAL_PITCH - reference, 0);
  const pitch = clamp(focus.pitch + trim, ...SHOT_CAMERA_RANGES.pitch);
  const engage = cameraEase((time - first.startTime + 1.35) / 1.1);
  const release = feed.contactAt + Math.max(1.6, feed.outgoing?.samples.at(-1)?.time ?? 0);
  const rest = feed.handoff - release > 2.4
    ? Math.max(cameraEase(release + 1 - time), cameraEase((time - feed.handoff + 1.2) / 1.1)) : 1;
  const look = blendLook(anchor, { yaw, pitch }, engage * rest);
  const pose = { ...view, ...look };
  return track.motionScale === 1 ? pose : interpolateCamera(anchor, pose, track.motionScale);
}
