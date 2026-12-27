import type { Match, Point } from '../../collaboration/match/decode.mjs';
import { pointView, type Position, type ViewShot } from '../../collaboration/match/view.mjs';
import { afterImpact } from './afterImpact';
import { planOrbit, type Orbit } from './orbit';
import type { ReplayCourtId } from './replayEnvironment';
import { defaultMovement, validFeet, type EyeSettings } from './camera';
import type { ReviewCues, ReviewPoint } from './reviewCues';
import { headMotion, reviewedMovement } from './movement';
import { breaksBefore, breakTime, linked } from './projection';
import { assisted, hasFlight, type Repair } from './continuity';
import { eyePath, planGaze } from './gaze';
import { COURT, type SurfaceId } from '../domain/court';
import type { Vec3 } from '../domain/vector';
import type { CameraConfiguration } from '../engine/rendering/TennisScene';
import { REPLAY_MOTION } from '../engine/session/courtTravel';
import { movementRelease, recoveryTiming } from '../engine/session/opponentRecovery';
import type { IncomingContact } from '../engine/session/bounceContact';
import { motionEvent, sampleOpponentTimeline, type MotionEvent, type MotionSample } from '../engine/session/opponentTimeline';
import type { Alternative } from './alternative';
import { ballAt, flightPath, knotPosition, lastAt, originalFlight, vec, type Flight } from './flight';

export type ReplayFrame = {
  timeSeconds: number;
  /** Confirmed radar reading for this frame only. Never derived from the reconstructed flight. */
  radarKph?: number;
  projection?: boolean;
  repair?: Repair;
  postImpact?: boolean;
  /** Coverage belongs to this flight, even when another shot in the
   * same sequence uses an estimated pose or arc. */
  hasFlight?: boolean;
  beforeHit?: boolean;
  estimatedPlayers?: boolean;
  camera: CameraConfiguration;
  motion: MotionSample | null;
  /** Solved in the opposite, far-facing coordinate frame. Only needed in 3D. */
  nearMotion?: MotionSample | null;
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
  const tail = samples?.at(-1), before = samples?.at(-2);
  const measuredSlope = bounceMs && tail && before && before[0] >= bounceMs &&
    shot.tMs - tail[0] <= 100 && tail[0] - before[0] <= 100 ?
    (tail[2] - before[2]) * 1000 / (tail[0] - before[0]) : undefined;
  return {
    releaseTime: release.tMs / 1000, contactTime: shot.tMs / 1000,
    bounceTime: bounceMs && bounceMs / 1000, netTime, netPoint, fromLob: lob,
    phase: !bounceMs ? 'air' : measuredSlope !== undefined ?
      Math.abs(measuredSlope) < .4 ? 'apex' : measuredSlope > 0 ? 'rise' : 'descent' :
      height - .034 > 4.905 * dt * dt ? 'rise' : 'descent',
  };
}

// Prefer a reviewed hand. Otherwise infer one grip for the whole recording, in the
// hitter's local orientation. A running forehand across the body should
// never cause the model to swap hands for just that ball.
const preferences = new WeakMap<Match, Map<string, number>>();
function racketHand(data: Match, actor: string, hands?: ReviewCues['hands']) {
  const hand = hands?.[actor];
  if (hand === 'left' || hand === 'right') return hand;
  let votes = preferences.get(data);
  if (!votes) {
    votes = new Map();
    for (const point of data.points) for (const hit of point.shots) {
      if (!point.nearId || !hit.feetM || !hit.track || (hit.stroke !== 'forehand' && hit.stroke !== 'backhand')) continue;
      const side = (hit.track.samples[0][1] - hit.feetM[0]) * (point.nearId === hit.playerId ? 1 : -1);
      if (Math.abs(side) < .15 || Math.abs(side) > 2.4) continue;
      const vote = Math.sign(side) * (hit.stroke === 'forehand' ? 1 : -1);
      const weight = hit.confidence === 'low' ? .25 : hit.confidence === 'high' ? 2 : 1;
      votes.set(hit.playerId, (votes.get(hit.playerId) ?? 0) + vote * weight);
    }
    preferences.set(data, votes);
  }
  return (votes.get(actor) ?? 0) < 0 ? 'left' : 'right';
}

// A common export marks each hitter's feet but omits the receiver. Use
// adjacent contacts only within the same rally. Keep the original view
// unchanged for the evidence panel and alternative-shot eligibility.
export type ViewSettings = { camera?: EyeSettings; hands?: ReviewCues['hands']; row?: ReviewPoint; projections?: boolean; continuity?: boolean };
function posePositions(data: Match, point: Point, hits: readonly ViewShot[], viewer: string, options: ViewSettings) {
  // Place hitters before interpolating receivers. With a ball-only track,
  // this also gives each avatar a preparation position at the other hit.
  // A strike can place a model, never a first-person camera.
  const anchors = hits.map((hit, i) => {
    if (hit.opponent || hit.actor === viewer || !hit.samples) return hit;
    const shot = point.shots[i], [, x, , z] = hit.samples[0];
    const reach = shot.stroke === 'backhand' ? -.83 : shot.stroke === 'forehand' ? .93 : .18;
    const root: Position = [x - (racketHand(data, hit.actor, options.hands) === 'right' ? reach : -reach), 0, z + .45];
    return z >= 0 && validFeet(root, false) ? { ...hit, opponent: root } : hit;
  });
  const position = (i: number, role: 'viewer' | 'opponent'): Position | null => {
    const hit = anchors[i], current = hit[role], eye = role === 'viewer';
    if (current) return current;
    const prev = linked(point, i, options.row) ? anchors[i - 1] : undefined;
    const next = linked(point, i + 1, options.row) ? anchors[i + 1] : undefined;
    const before = prev?.[role] ?? null, after = next?.[role] ?? null;
    if (!validFeet(before, eye)) return validFeet(after, eye) ? after : null;
    if (!validFeet(after, eye)) return before;
    const f = (hit.tMs - prev!.tMs) / (next!.tMs - prev!.tMs);
    return [before[0] + (after[0] - before[0]) * f, 0, before[2] + (after[2] - before[2]) * f];
  };
  return anchors.map((hit, i) => hit.viewer && hit.opponent ? hit :
    { ...hit, viewer: position(i, 'viewer'), opponent: position(i, 'opponent') });
}

function actorMotion(point: Point, hits: readonly ViewShot[], index: number, surface: SurfaceId,
  hand: MotionEvent['hand'], row?: ReviewPoint): MotionEvent | null {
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
  const receive = family !== 'serve' && linked(point, index, row);
  const recovery = linked(point, index + 1, row) ? next?.opponent : null;
  const cue = row?.shots[index];
  const speed = cue?.launch ? cue.launch.kph / 3.6 : direction && direction[0] - hit.tMs <= 400 ?
    1000 * Math.hypot(direction[1] - source.x, direction[2] - source.y, direction[3] - source.z) /
    (direction[0] - hit.tMs) : 0;
  const pace = family === 'serve' ? 44 : family === 'volley' ? 17 : 27;
  // Use early measured travel, when present, as a bounded visual cue.
  // No change to sample timing, spin, or the original ball path.
  const rate = speed > 0 ? (speed / pace - 1) * .55 : 0;
  const motionRate = 1 + Math.min(family === 'serve' ? .16 : .38, Math.max(family === 'serve' ? -.06 : -.12, rate));
  return { ...motionEvent({
    motionRate, index, startTime: hit.tMs / 1000, preparedApproach: family !== 'serve',
    incomingContact: receive ? receiveCue(prior, hit, point.shots[index - 1].form === 'lob') : undefined,
    previewOrigin: receive && validFeet(prior.opponent, false) ? vec(prior.opponent) : undefined,
    recoveryPolicy: 'auto', home: receive && recovery && validFeet(recovery, false) ? vec(recovery) : undefined,
    shot: {
      schemaVersion: 1, id: shot.shotId, label: '', cue: '', source, target, family, stroke, surface,
      paceKmh: speed ? Math.min(275, speed * 3.6) : 100, opponentHand: hand,
      spin: cue && cue.spin !== 'unknown' ? cue.spin : shot.form === 'slice' ? 'slice' : 'flat',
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

function planActor(data: Match, point: Point, hits: readonly ViewShot[], viewer: string, surface: SurfaceId, options: ViewSettings) {
  const events: MotionEvent[] = [];
  hits.forEach((hit, i) => {
    if (hit.actor === viewer) return;
    const event = actorMotion(point, hits, i, surface, racketHand(data, hit.actor, options.hands), options.row);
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
function reconstructRun(data: Match, point: Point, viewer: string, branch: Alternative | null, options: ViewSettings) {
  const hits = pointView(data, point, viewer) ?? [];
  const surface = courtSurface(data.surface);
  const positions = posePositions(data, point, hits, viewer, options);
  const events = branch ? [] : planActor(data, point, positions, viewer, surface, options);
  // The same far-side IK and movement constraints work for both players.
  // Only an orbit view or the untracked service toss needs the second plan.
  const hasTrack = hits.some(hit => hit.samples?.length);
  const opposite = data.players.find(id => id !== viewer)!;
  let nearActor: { positions: readonly ViewShot[]; events: MotionEvent[] } | undefined;
  const partner = () => {
    if (!nearActor) {
      let roots = posePositions(data, point, pointView(data, point, opposite) ?? [], opposite, options);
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
      nearActor = { positions: roots, events: planActor(data, point, roots, opposite, surface, options) };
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
  const connected = (i: number) => !branch && linked(point, i, options.row);
  const projection = !!options.projections && !!options.row?.shots.some(s => s.projection);
  const flights = hits.map((hit, i) => {
    const connects = connected(i + 1) && point.shots[i].result === 'in' &&
      (!projection || (!options.row?.shots[i].projection?.arc && !options.row?.shots[i + 1].projection?.arc)) &&
      (point.coverage === 'complete' || options.row?.shots[i + 1]?.linked);
    return originalFlight(hit, connects ? hits[i + 1] : undefined);
  });
  const landings = flights.map(landing);
  const final = branch?.flight ?? flights.at(-1);
  const last = point.shots.at(-1);
  const cut = last && options.row?.cuts.find(([from, to]) => from <= last.tMs && last.tMs < to);
  const continuation = afterImpact(final, branch ? 'in' : last?.result ?? 'unknown', surface,
    branch ? branch.anchor.tMs + branch.durationMs : Math.min(point.endMs ?? 0, cut?.[1] ?? Infinity),
    branch ? undefined : options.row?.shots.at(-1)?.secondBounceMs);
  const alternativeLanding = branch ? landing(branch.flight) : null;
  const indexAt = (ms: number) => shotIndex(point, branch?.anchor.tMs ?? ms);
  const viewAt = (ms: number) => {
    const i = indexAt(ms);
    const flight = branch?.flight ?? flights[i];
    const time = branch?.anchor.tMs ?? ms;
    const feet = feetAt(positions, i, time, 'viewer');
    const source = hits[Math.max(i, 0)];
    const estimatedPlayers = !!source && (!validFeet(source.viewer, true) || !validFeet(source.opponent, false));
    return { i, feet, flight, estimatedPlayers, projection, ...ballAt(flight, ms),
      postImpact: flight === final ? continuation?.(ms) : null };
  };
  const stepPath = eyePath(positions, connected,
    hits.at(-1)?.actor === viewer && point.shots.at(-1)?.form === 'volley' &&
    !['net', 'out', 'fault', 'let'].includes(point.shots.at(-1)!.result));
  const observed = reviewedMovement(point, viewer, positions, options.row, connected);
  const split = options.camera?.splitStep ?? defaultMovement.splitStep;
  const travel = options.camera?.footwork ?? defaultMovement.footwork;
  const walking = !branch && (split || travel)
    ? headMotion(positions, viewer, options.row, connected, split, travel) : null;
  const courtCamera = planOrbit(hits);
  const followFeet = (ms: number, i: number, feet: Vec3) => observed(ms, i, stepPath(ms, i, feet));
  const gaze = planGaze(branch?.anchor.tMs ?? point.startMs ?? 0,
    branch ? branch.anchor.tMs + branch.durationMs : point.endMs ?? 0, readGaze, options.camera);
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
  const frameAt = (ms: number, aspect: number, guide: boolean, orbit?: Orbit, venue?: ReplayCourtId): ReplayFrame | null => {
    const { i, feet, flight, ball, estimatedPlayers, postImpact } = viewAt(ms);
    if (!feet && !(orbit && hasTrack && !branch)) return null;
    const timeSeconds = ms / 1000;
    if (guide && cached !== flight) {
      cached = flight;
      path = flight ? flightPath(flight) : null;
    }
    const next = branch ? undefined : positions[i + 1];
    const preparing = !branch && !ball && !!next && point.shots[i + 1]?.stroke === 'serve';
    let camera = orbit ? courtCamera(orbit, aspect, venue) : gaze(ms, aspect, followFeet(ms, i, feet!));
    if (!orbit && walking) {
      const shift = walking(ms, i);
      camera = { ...camera, eyeHeight: camera.eyeHeight + shift.y, lateral: camera.lateral + shift.x,
        behindBaseline: camera.behindBaseline - shift.z, pitch: camera.pitch + shift.pitch, yaw: camera.yaw + shift.yaw };
    }
    const base = {
      projection, beforeHit: i < 0, hasFlight: !!flight?.samples && flight.samples.length >= 2 &&
        flight.samples[1][0] - flight.samples[0][0] <= 400,
      timeSeconds, estimatedPlayers, camera,
      sourceZ: flight?.samples?.[0]?.[3] ?? 0,
      path: guide && (ball || branch) ? path : null,
      mark: marker(branch ? alternativeLanding : landings[preparing ? i + 1 : i], ms),
    };
    const serving = preparing && next.actor === viewer;
    const other = feetAt(positions, i, branch?.anchor.tMs ?? ms, 'opponent');
    const pose = other && sampleOpponentTimeline(events, timeSeconds);
    const motion = pose ?? ready(other, racketHand(data, opposite, options.hands));
    // The near body, grip and contact solve belong to the orbit view only.
    // In first person a serving viewer still sees the ball leave the hand.
    const actor = orbit ? partner() : null;
    const nearFeet = actor && feetAt(actor.positions, i, ms, 'opponent');
    const near = actor && nearFeet && sampleOpponentTimeline(actor.events, timeSeconds);
    const nearMotion = actor ? near ?? ready(nearFeet, racketHand(data, viewer, options.hands)) : null;
    const server = preparing ? (serving ? near ?? sampleOpponentTimeline(partner().events, timeSeconds) : motion) : null;
    const toss = server?.toss;
    const cue = server?.event?.index === i + 1 && server.event.tossEnabled;
    return {
      ...base,
      impact: impact(motion, events, timeSeconds),
      serviceCue: cue ? (serving ? (orbit ? 'near' : undefined) : 'far') : undefined,
      nearImpact: near && actor ? impact(near, actor.events, timeSeconds) : undefined,
      motion, nearMotion,
      postImpact: !!postImpact,
      ball: ball ?? postImpact ?? (toss && serving ? { x: -toss.x, y: toss.y, z: -toss.z } : toss ?? null),
    };
  };
  return { hits, hasTrack, surface, viewAt, frameAt };
}

// Reset movement, recovery and gaze together across actual splices. A
// cut must never move either player on the other side of the edit.
export function reconstruct(data: Match, source: Point, viewer: string, branch: Alternative | null = null, options: ViewSettings = {}) {
  const { row } = options;
  const projections = !branch && options.projections;
  const { point, repairs } = assisted(source, row, projections, !branch && options.continuity !== false);
  const repairAt = (i: number, ms: number) => {
    const mark = repairs[i];
    if (!mark || ms < mark.fromMs || ms > mark.toMs) return;
    const knots = source.shots[i].track?.samples;
    if (knots) {
      const ix = lastAt(knots, ms, k => k[0]);
      if (ix >= 0 && (knots[ix][0] === ms ||
          (knots[ix+1] && knots[ix+1][0] - knots[ix][0] <= 400))) return;
    }
    return mark;
  };
  const hits = pointView(data, source, viewer) ?? [];
  const display = point === source ? hits : pointView(data, point, viewer) ?? [];
  const hasTrack = display.some(hit => hit.samples?.length);
  const hasEye = display.some(hit => validFeet(hit.viewer, true));
  const inferred = (i: number) => {
    const hit = source.shots[Math.max(0,i)];
    return point !== source && hit && (!hit.feetM || !hit.opponentM);
  };
  const starts = [0], times = [point.startMs ?? 0];
  for (let i = 1; !branch && i < point.shots.length; i++) {
    if (breaksBefore(point, i, row)) { starts.push(i); times.push(breakTime(point, i, row)); }
  }
  const cache = new Map<number, ReturnType<typeof reconstructRun>>();
  const find = (ms: number) => {
    const n = Math.max(0, lastAt(times, ms, t => t));
    const start = starts[n], end = starts[n + 1] ?? point.shots.length;
    let run = cache.get(n);
    if (!run) {
      const until = times[n + 1] ?? point.endMs ?? times[n];
      const cut = row?.cuts.find(w => times[n] >= w[0] && times[n] < w[1]);
      const p = starts.length === 1 ? point : { ...point, startMs: times[n], endMs: Math.min(until, cut?.[1] ?? until),
        shots: point.shots.slice(start, end) };
      const subset = row && { ...row, shots: row.shots.slice(start, end) };
      run = reconstructRun(data, p, viewer, branch, { ...options, projections, row: subset });
      if (cache.size > 3) cache.delete(cache.keys().next().value!);
      cache.set(n, run);
    }
    return { start, run };
  };
  function viewAt(ms: number) {
    const { start, run } = find(ms);
    const view = run.viewAt(ms);
    const i = view.i + start;
    const repair = view.i >= 0 && view.ball ? repairAt(i, ms) : undefined;
    const original = source.shots[i]?.track;
    const measured = view.i >= 0 && view.ball && original?.basis === 'measured' &&
      repairs[i] && original.samples[lastAt(original.samples, ms, k => k[0])]?.[0] === ms;
    return { ...view, i, repair, estimatedPlayers: view.estimatedPlayers || !!inferred(i), evidence: measured ? 'sample' as const : view.evidence };
  }
  function frameAt(ms: number, aspect: number, guide: boolean, orbit?: Orbit, venue?: ReplayCourtId) {
    const { start, run } = find(ms);
    const frame = run.frameAt(ms, aspect, guide, orbit, venue);
    if (!frame) return frame;
    if (point !== source) {
      const i = shotIndex(point, ms);
      if (frame.ball && !frame.postImpact && repairs.length) frame.repair = repairAt(i,ms);
      if (inferred(i)) frame.estimatedPlayers = true;
      if (i >= 0 && frame.mark && !hits[i]?.bounce?.floor && repairs[i] &&
          !hits[i]?.samples?.some(k => k[0] === hits[i].bounce?.tMs)) frame.mark = null;
    }
    if (!start) return frame;
    const offset = (m?: MotionSample | null) => m?.event ? { ...m, event: { ...m.event, index: m.event.index + start } } : m;
    return { ...frame, motion: offset(frame.motion) ?? null, nearMotion: offset(frame.nearMotion),
      impact: offset(frame.impact) ?? undefined, nearImpact: offset(frame.nearImpact) ?? undefined };
  }
  // The contact strip must describe the active drawing. Keep the
  // original samples separate for details and alternative shots.
  const paths = point.shots.map((shot,i) => !hasFlight(shot) ? 'timing' as const :
    repairs[i]?.kind ?? (!hasFlight(source.shots[i]) ? 'projection' as const : undefined));
  return { hits, paths, hasTrack, hasEye, surface: courtSurface(data.surface), viewAt, frameAt };
}
