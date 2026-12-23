import type { Match, Point } from '../../collaboration/match/decode.mjs';
import { pointView, type Position, type ViewShot } from '../../collaboration/match/view.mjs';
import { orbitCamera, type Orbit } from './orbit';
import { validFeet } from './camera';
import { eyePath, planGaze } from './gaze';
import { COURT, type SurfaceId } from '../domain/court';
import type { Vec3 } from '../domain/vector';
import type { CameraConfiguration } from '../engine/rendering/TennisScene';
import { REPLAY_MOTION } from '../engine/session/courtTravel';
import { movementRelease, recoveryTiming } from '../engine/session/opponentRecovery';
import type { IncomingContact } from '../engine/session/bounceContact';
import { motionClip, motionEvent, sampleOpponentTimeline, type MotionEvent, type MotionSample } from '../engine/session/opponentTimeline';
import type { Alternative } from './alternative';
import { ballAt, flightPath, knotPosition, lastAt, originalFlight, vec, type Flight } from './flight';

// Chosen by the replay UI, never inferred from an analysis ID or player name.
export type ReplayPresentation = 'players' | 'ball-study';

export type ReplayFrame = {
  timeSeconds: number;
  estimatedPlayers?: boolean;
  camera: CameraConfiguration;
  motion: MotionSample | null;
  /** Solved in the opposite, far-facing coordinate frame. Only needed in 3D. */
  nearMotion?: MotionSample | null;
  /** First person draws the animated grip and racket, in the same coordinates. */
  viewerSwing?: { sample: MotionSample; lower: number };
  /** Only before a serve with no recorded ball. The renderer has the palm pose. */
  serviceCue?: 'near' | 'far';
  impact?: MotionSample;
  nearImpact?: MotionSample;
  ball: Vec3 | null;
  sourceZ: number;
  path: Float32Array | null;
  mark: { point: Vec3; opacity: number; pulse: number } | null;
};

const shotTime = (s: { tMs: number }) => s.tMs;
export const shotIndex = (point: Point, ms: number) => lastAt(point.shots, ms, shotTime);
export const playableLength = (point: Point) => (point.endMs ?? 0) - (point.startMs ?? 0);
export const courtSurface = (surface: Match['surface']): SurfaceId => surface === 'grass' || surface === 'clay' ? surface : 'hard';

function receiveCue(release: ViewShot, shot: ViewShot, lob: boolean): IncomingContact {
  const bounceMs = release.bounce?.tMs, samples = release.samples;
  const crossed = samples?.findIndex(k => k[3] >= 0) ?? -1;
  let netTime: number | undefined, netPoint: Vec3 | undefined;
  if (samples && crossed > 0) {
    const a = samples[crossed - 1], b = samples[crossed];
    const ms = a[0] - a[3] * (b[0] - a[0]) / (b[3] - a[3]);
    const ball = ballAt(release, ms).ball;
    if (ball) { netTime = ms / 1000; netPoint = ball; }
  }
  const dt = bounceMs ? (shot.tMs - bounceMs) / 1000 : 0;
  const height = shot.samples?.[0][2] ?? 0;
  return {
    releaseTime: release.tMs / 1000, contactTime: shot.tMs / 1000,
    bounceTime: bounceMs && bounceMs / 1000, netTime, netPoint, fromLob: lob,
    phase: !bounceMs ? 'air' : height - .034 > 4.905 * dt * dt ? 'rise' : 'descent',
  };
}

// No handedness field in v1. Infer one grip for the whole recording, in the
// hitter's local orientation. A running forehand across the body should
// never cause the model to swap hands for just that ball.
const preferences = new WeakMap<Match, Map<string, number>>();
function racketHand(data: Match, actor: string) {
  let votes = preferences.get(data);
  if (!votes) {
    votes = new Map();
    for (const point of data.points) for (const hit of point.shots) {
      if (!point.nearId || !hit.feetM || !hit.track || (hit.stroke !== 'forehand' && hit.stroke !== 'backhand')) continue;
      const side = (hit.track.samples[0][1] - hit.feetM[0]) * (point.nearId === hit.playerId ? 1 : -1);
      if (Math.abs(side) < .15 || Math.abs(side) > 2.4) continue;
      const vote = Math.sign(side) * (hit.stroke === 'forehand' ? 1 : -1);
      votes.set(hit.playerId, (votes.get(hit.playerId) ?? 0) + vote);
    }
    preferences.set(data, votes);
  }
  return (votes.get(actor) ?? 0) < 0 ? 'left' : 'right';
}

function linked(point: Point, hits: readonly ViewShot[], i: number) {
  const previous = hits[i - 1], current = hits[i];
  if (!previous || !current || previous.actor === current.actor) return false;
  const result = point.shots[i - 1].result;
  if (result === 'in' && point.coverage === 'complete') return true;
  return (result === 'in' || result === 'unknown') && (previous.samples?.at(-1)?.[0] ?? -Infinity) >= current.tMs - 100;
}

// A common export marks each hitter's feet but omits the receiver. Use
// adjacent contacts only within the same rally. Keep the original view
// unchanged for the evidence panel and alternative-shot eligibility.
function posePositions(data: Match, point: Point, hits: readonly ViewShot[], viewer: string) {
  // Place hitters before interpolating receivers. With a ball-only track,
  // this also gives each avatar a preparation position at the other hit.
  // A strike can place a model, never a first-person camera.
  const anchors = hits.map((hit, i) => {
    if (hit.opponent || hit.actor === viewer || !hit.samples) return hit;
    const shot = point.shots[i], [, x, , z] = hit.samples[0];
    const reach = shot.stroke === 'backhand' ? -.83 : shot.stroke === 'forehand' ? .93 : .18;
    const root: Position = [x - (racketHand(data, hit.actor) === 'right' ? reach : -reach), 0, z + .45];
    return z >= 0 && validFeet(root, false) ? { ...hit, opponent: root } : hit;
  });
  const position = (i: number, role: 'viewer' | 'opponent'): Position | null => {
    const hit = anchors[i], current = hit[role], eye = role === 'viewer';
    if (current) return current;
    const prev = linked(point, hits, i) ? anchors[i - 1] : undefined;
    const next = linked(point, hits, i + 1) ? anchors[i + 1] : undefined;
    const before = prev?.[role] ?? null, after = next?.[role] ?? null;
    if (!validFeet(before, eye)) return validFeet(after, eye) ? after : null;
    if (!validFeet(after, eye)) return before;
    const f = (hit.tMs - prev!.tMs) / (next!.tMs - prev!.tMs);
    return [before[0] + (after[0] - before[0]) * f, 0, before[2] + (after[2] - before[2]) * f];
  };
  return anchors.map((hit, i) => hit.viewer && hit.opponent ? hit :
    { ...hit, viewer: position(i, 'viewer'), opponent: position(i, 'opponent') });
}

function actorMotion(point: Point, hits: readonly ViewShot[], index: number, surface: SurfaceId, hand: MotionEvent['hand']): MotionEvent | null {
  const hit = hits[index], shot = point.shots[index], prior = hits[index - 1], next = hits[index + 1];
  if (!hit.samples || !validFeet(hit.opponent, false) || shot.stroke === 'unknown' || shot.stroke === 'tweener') return null;
  const source = knotPosition(hit.samples[0]);
  const offset = source.x - hit.opponent[0];
  // A high put-away needs the overhead reach, without a service toss.
  // This changes the pose only. The reviewed stroke and track stay intact.
  const high = shot.stroke === 'serve' || shot.stroke === 'overhead' || source.y >= 2.05;
  if (source.z < 0 || Math.hypot(offset, source.z - hit.opponent[2]) > 2.4 ||
      (high ? source.y < 1.8 || source.y > 3.45 : source.y < .18 || source.y >= 2.05)) return null;
  const direction = hit.samples.find(k => k[0] >= hit.tMs + 35 && k[3] < source.z);
  const target = direction ? knotPosition(direction) : hit.bounce?.floor ? vec(hit.bounce.floor) : { x: 0, z: -10 };
  const stroke = shot.stroke === 'forehand' || shot.stroke === 'backhand' ? shot.stroke : undefined;
  const family = high ? shot.stroke === 'serve' ? 'serve' : 'overhead'
    : shot.form === 'volley' || shot.form === 'half-volley' ? 'volley' : 'groundstroke';
  // Grip and posture are visual estimates. Preserve the hitter, stroke, time
  // and ball-centre anchor even if the rig's foot offset differs from the review.
  // A partial point can contain a fully observed incoming flight. Use it
  // for footwork only when it runs right up to this contact, never over gaps.
  const receive = family !== 'serve' && linked(point, hits, index);
  const recovery = next?.actor !== hit.actor ? next?.opponent : null;
  const speed = direction ? 1000 * Math.hypot(direction[1] - source.x, direction[2] - source.y,
    direction[3] - source.z) / (direction[0] - hit.tMs) : 0;
  const pace = family === 'serve' ? 44 : family === 'volley' ? 17 : 27;
  // Use early measured travel, when present, as a bounded visual cue.
  // No change to sample timing, spin, or the original ball path.
  const motionRate = 1 + Math.min(family === 'serve' ? .16 : .38, Math.max(0, speed / pace - 1) * .55);
  return { ...motionEvent({
    motionRate, index, startTime: hit.tMs / 1000, preparedApproach: family !== 'serve',
    incomingContact: receive ? receiveCue(prior, hit, point.shots[index - 1].form === 'lob') : undefined,
    previewOrigin: receive && validFeet(prior.opponent, false) ? vec(prior.opponent) : undefined,
    recoveryPolicy: 'auto', home: receive && recovery && validFeet(recovery, false) ? vec(recovery) : undefined,
    shot: {
      schemaVersion: 1, id: shot.shotId, label: '', cue: '', source, target, family, stroke, surface,
      paceKmh: speed ? Math.min(275, speed * 3.6) : 100, spin: shot.form === 'slice' ? 'slice' : 'flat', opponentHand: hand,
      direction: 'Body', depth: 'Deep',
    },
  }), replay: true };
}

function feetAt(hits: readonly ViewShot[], i: number, ms: number, role: 'viewer' | 'opponent'): Vec3 | null {
  const a = hits[Math.max(i, 0)], b = hits[i + 1];
  const start = a?.[role], end = b?.[role];
  if (!validFeet(start, role === 'viewer')) return null;
  if (!validFeet(end, role === 'viewer') || a === b) return vec(start);
  const fraction = (ms - a.tMs) / (b.tMs - a.tMs);
  const t = fraction * fraction * (3 - 2 * fraction);
  return { x: start[0] + t * (end[0] - start[0]), y: 0, z: start[2] + t * (end[2] - start[2]) };
}

// An isolated serve may have no receiver annotation at all. A static
// practice stance belongs to the drawing only. It cannot drive the eye,
// the next hit, a rebound, an alternate shot or the evidence panel.
const ready = (feet: Vec3 | null, hand: MotionEvent['hand']): MotionSample => ({
  root: feet ?? { x: 0, y: 0, z: COURT.halfLength + 1 }, yaw: Math.PI, hand, layers: [{ clip: 'ready', time: 0, weight: 1 }],
  event: null, verticalCorrection: 0, toss: null,
});

// Keep the current stroke's known landing visible independently of the
// guide. A marked bounce may have a tracked floor sample but no xyM.
function landing(flight: Flight) {
  const bounce = flight.bounce;
  if (!bounce) return null;
  if (bounce.floor) return { point: vec(bounce.floor), tMs: bounce.tMs };
  const sample = flight.samples?.find(k => k[0] === bounce.tMs);
  return sample && sample[2] <= .1
    ? { point: { x: sample[1], y: 0, z: sample[3] }, tMs: bounce.tMs } : null;
}

function marker(target: ReturnType<typeof landing> | undefined, ms: number) {
  if (!target) return null;
  const age = ms - target.tMs;
  const pulse = age >= 0 && age < 340 ? Math.sin(Math.PI * age / 340) : 0;
  return { point: target.point, opacity: age < 0 ? .77 : 1, pulse };
}

function planActor(data: Match, point: Point, hits: readonly ViewShot[], viewer: string, surface: SurfaceId) {
  const events: MotionEvent[] = [];
  hits.forEach((hit, i) => {
    if (hit.actor === viewer) return;
    const event = actorMotion(point, hits, i, surface, racketHand(data, hit.actor));
    if (!event) return;
    const previous = events.at(-1);
    let next = event;
    if (previous && recoveryTiming(previous, next).end > next.start + 1e-6) {
      // Spend only the extra effort needed. Time-scale around the authored
      // impact so both the entry and finish remain on the reviewed clock.
      for (const effort of [1.4, 1.75, REPLAY_MOTION.maxEffort]) {
        const rate = Math.max(event.rate, 1 + (REPLAY_MOTION.maxStrokeRate - 1) * (effort - 1) / (REPLAY_MOTION.maxEffort - 1));
        next = { ...event, movementRate: effort, rate,
          start: event.contactTime - (event.contactTime - event.start) * event.rate / rate,
          end: event.contactTime + (event.end - event.contactTime) * event.rate / rate };
        if (recoveryTiming(previous, next).end <= next.start + 1e-6) break;
      }
      const earliest = previous.contactTime + Math.min(.16, (event.contactTime - previous.contactTime) * .4);
      if (earliest > next.start) {
        next = { ...next, entryTime: (next.entryTime ?? 0) + (earliest - next.start) * next.rate, start: earliest };
      }
      // Take a direct approach if there is no time to recover and split again.
      if (recoveryTiming(previous, next).end > next.start + 1e-6) {
        const direct: MotionEvent = { ...previous, home: undefined, recoveryPolicy: 'direct' };
        next = { ...next, incomingContact: undefined };
        const late = recoveryTiming(direct, next).end - next.start;
        // A serve-and-volley can need the first running step while the
        // serving arm is still finishing. Preserve the full upper-body clip.
        events[events.length - 1] = late <= 0 ? direct : {
          ...direct, releaseBy: Math.max(previous.contactTime + .09, movementRelease(direct) - late),
        };
      }
    }
    events.push(next);
  });
  return events;
}

/** Materialize one point only. All sampling is a function of source time and
 * viewpoint, so a seek never depends on which frames have been played. */
export function reconstruct(data: Match, point: Point, viewer: string, branch: Alternative | null = null,
  presentation: ReplayPresentation = 'players') {
  const courtOnly = presentation === 'ball-study';
  const hits = pointView(data, point, viewer) ?? [];
  const surface = courtSurface(data.surface);
  const positions = posePositions(data, point, hits, viewer);
  const events = branch ? [] : planActor(data, point, positions, viewer, surface);
  // The same far-side IK and movement constraints work for both players.
  // Delay the second plan until an own stroke approaches or the user orbits.
  const hasTrack = hits.some(hit => hit.samples?.length);
  const opposite = data.players.find(id => id !== viewer)!;
  let nearActor: { positions: readonly ViewShot[]; events: MotionEvent[] } | undefined;
  const partner = () => {
    if (!nearActor) {
      let roots = posePositions(data, point, pointView(data, point, opposite) ?? [], opposite);
      if (branch) {
        // The near rig works in the other player's coordinates. It still
        // strikes the alternative, with no invented reply or future motion.
        const i = shotIndex(point, branch.anchor.tMs);
        roots = roots.slice(0, i + 1);
        if (roots[i]) {
          const bounce = branch.flight.bounce;
          const floor = bounce?.floor;
          roots[i] = {
            ...roots[i], samples: branch.flight.samples?.map(([t, x, y, z]) => [t, -x, y, -z]) ?? null,
            bounce: bounce && { tMs: bounce.tMs, floor: floor ? [-floor[0], floor[1], -floor[2]] : null },
          };
        }
      }
      nearActor = { positions: roots, events: planActor(data, point, roots, opposite, surface) };
    }
    return nearActor;
  };
  // Keep just one reference pose per sampled strike. A high reviewed ball
  // cannot wait for a more comfortable height as a simulated rally can.
  const anchors = new Map<MotionEvent, MotionSample>();
  const impact = (pose: MotionSample | null, plan: MotionEvent[], time: number) => {
    const event = pose?.event;
    if (!event || Math.abs(event.contactTime - time) > .44 || event.tossEnabled) return;
    const key = plan.find(e => e.index === event.index);
    if (!key) return;
    let anchor = anchors.get(key);
    if (!anchor) {
      anchor = sampleOpponentTimeline(plan, key.contactTime) ?? undefined;
      if (anchor?.event) anchors.set(key, anchor);
    }
    return anchor;
  };
  const flights = hits.map((hit, i) => {
    const connects = point.coverage === 'complete' && point.shots[i].result === 'in';
    return originalFlight(hit, connects ? hits[i + 1] : undefined);
  });
  const landings = flights.map(landing);
  const alternativeLanding = branch ? landing(branch.flight) : null;
  const indexAt = (ms: number) => shotIndex(point, branch?.anchor.tMs ?? ms);
  const viewAt = (ms: number) => {
    const i = indexAt(ms);
    const flight = branch?.flight ?? flights[i];
    const time = branch?.anchor.tMs ?? ms;
    const feet = feetAt(positions, i, time, 'viewer');
    const source = hits[Math.max(i, 0)];
    const estimatedPlayers = !!source && (!validFeet(source.viewer, true) || !validFeet(source.opponent, false));
    return { i, feet, flight, estimatedPlayers, ...ballAt(flight, ms) };
  };
  const followFeet = eyePath(positions, i => !branch && linked(point, hits, i),
    hits.at(-1)?.actor === viewer && point.shots.at(-1)?.form === 'volley');
  const gaze = planGaze(branch?.anchor.tMs ?? point.startMs ?? 0,
    branch ? branch.anchor.tMs + branch.durationMs : point.endMs ?? 0, readGaze);
  function readGaze(ms: number) {
    const { i, feet, ball } = viewAt(ms);
    if (!feet) return null;
    const opponent = feetAt(positions, i, branch?.anchor.tMs ?? ms, 'opponent');
    const current = positions[i], next = branch ? undefined : positions[i + 1];
    const contact = next?.actor === viewer && (current?.actor !== viewer || next.tMs - ms < ms - current.tMs)
      ? next : current?.actor === viewer ? current : undefined;
    const incoming = current?.actor !== viewer ? current : undefined;
    const outgoing = contact && (branch?.flight ?? flights[contact === next ? i + 1 : i]);
    const serve = !ball && next?.actor === viewer && point.shots[i + 1]?.stroke === 'serve';
    const cue = serve ? sampleOpponentTimeline(partner().events, ms / 1000)?.toss : null;
    const toss = cue && { x: -cue.x, y: cue.y, z: -cue.z };
    return { feet: followFeet(ms, i, feet), opponent, ball, incoming, contact, outgoing, next, toss };
  }
  let cached: Flight | undefined, path: Float32Array | null = null;
  const frameAt = (ms: number, aspect: number, guide: boolean, orbit?: Orbit, paris = false): ReplayFrame | null => {
    const { i, feet, flight, ball, estimatedPlayers } = viewAt(ms);
    if (!feet && !(orbit && hasTrack && !branch)) return null;
    const timeSeconds = ms / 1000;
    if (guide && cached !== flight) {
      cached = flight;
      path = flight ? flightPath(flight) : null;
    }
    const current = positions[i], next = branch ? undefined : positions[i + 1];
    const preparing = !branch && !ball && !!next && point.shots[i + 1]?.stroke === 'serve';
    const base = {
      timeSeconds, estimatedPlayers, camera: orbit ? orbitCamera(orbit, aspect, paris) : gaze(ms, aspect, followFeet(ms, i, feet!)),
      sourceZ: flight?.samples?.[0]?.[3] ?? 0,
      path: guide && (ball || branch) ? path : null,
      mark: marker(branch ? alternativeLanding : landings[preparing ? i + 1 : i], ms),
    };
    const serving = preparing && next.actor === viewer;
    if (courtOnly) {
      // Keep the service toss and gaze timing, without handing a pose to
      // either scene rig. The same frames feed interactive and video views.
      const cue = preparing ? sampleOpponentTimeline(serving ? partner().events : events, timeSeconds)?.toss : null;
      const toss = cue && serving ? { x: -cue.x, y: cue.y, z: -cue.z } : cue;
      return { ...base, motion: null, ball: ball ?? toss ?? null };
    }
    const other = feetAt(positions, i, branch?.anchor.tMs ?? ms, 'opponent');
    const pose = other && sampleOpponentTimeline(events, timeSeconds);
    const motion = pose ?? ready(other, racketHand(data, opposite));
    const before = next?.actor === viewer ? next.tMs - ms : Infinity;
    const after = current?.actor === viewer ? ms - current.tMs : Infinity;
    const ownIndex = before < after ? i + 1 : i;
    const age = Math.min(before / 520, after / 590);
    const actor = orbit || serving || age < 1 ? partner() : null;
    const nearFeet = actor && feetAt(actor.positions, i, ms, 'opponent');
    const near = actor && nearFeet && sampleOpponentTimeline(actor.events, timeSeconds);
    const nearMotion = orbit && actor ? near ?? ready(nearFeet, racketHand(data, viewer)) : null;
    // Use the same planted stroke as the orbit view. Ease the racket
    // below the lens at the edges of the swing instead of popping it in.
    // A server begins the toss well before the normal racket window.
    // Follow the authored release clock for a compact or accelerated serve.
    const server = serving ? near : motion;
    const release = preparing && server?.event?.index === i + 1 && server.event.tossEnabled
      ? motionClip(server.event.clip).tossRelease : undefined;
    const serviceCue = release === undefined ? undefined : serving ? 'near' : 'far';
    const lifting = serving && release !== undefined;
    const own = !orbit && near && (lifting || (age < 1 && actor?.events.some(event => event.index === ownIndex)));
    const t = lifting && near ? Math.max(0, Math.min(1, (release - near.layers[0].time) / .38))
      : Math.max(0, (age - .42) / .58);
    const viewerSwing = own ? { sample: near, lower: t * t * (3 - 2 * t) } : undefined;
    // A rig's toss is an illustrative cue, never added to the analysis or used
    // to bridge unknown flight data. A tracked ball always takes precedence.
    const toss = near?.toss ? { x: -near.toss.x, y: near.toss.y, z: -near.toss.z } : motion?.toss;
    return {
      ...base,
      impact: impact(motion, events, timeSeconds),
      viewerSwing, serviceCue, nearImpact: actor && near ? impact(near, actor.events, timeSeconds) : undefined,
      motion, nearMotion, ball: ball ?? toss ?? null,
    };
  };
  return { hits, hasTrack, surface, courtOnly, viewAt, frameAt };
}
