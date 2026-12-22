import type { Match, Point } from '../../collaboration/match/decode.mjs';
import { pointView, type Position, type ViewShot } from '../../collaboration/match/view.mjs';
import { playerEye } from './camera';
import type { SurfaceId } from '../domain/court';
import type { Vec3 } from '../domain/vector';
import type { CameraConfiguration } from '../engine/rendering/TennisScene';
import type { IncomingContact } from '../engine/session/bounceContact';
import { motionEvent, sampleOpponentTimeline, type MotionEvent, type MotionSample } from '../engine/session/opponentTimeline';
import type { Alternative } from './alternative';
import { ballAt, flightPath, knotPosition, lastAt, originalFlight, vec, type Flight } from './flight';

export type ReplayFrame = {
  timeSeconds: number;
  camera: CameraConfiguration;
  motion: MotionSample | null;
  ball: Vec3 | null;
  sourceZ: number;
  path: Float32Array | null;
  mark: { point: Vec3; opacity: number } | null;
};

const shotTime = (s: { tMs: number }) => s.tMs;
export const shotIndex = (point: Point, ms: number) => lastAt(point.shots, ms, shotTime);
export const playableLength = (point: Point) => (point.endMs ?? 0) - (point.startMs ?? 0);
export const courtSurface = (surface: Match['surface']): SurfaceId => surface === 'grass' || surface === 'clay' ? surface : 'hard';

function validFeet(p: Position | null, near: boolean): p is Position {
  return !!p && (near ? p[2] <= 0 : p[2] >= 0) && Math.abs(p[0]) <= 10 && Math.abs(p[2]) <= 20;
}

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

function actorMotion(point: Point, hits: readonly ViewShot[], index: number, surface: SurfaceId): MotionEvent | null {
  const hit = hits[index], shot = point.shots[index], prior = hits[index - 1], next = hits[index + 1];
  if (!hit.samples || !validFeet(hit.opponent, false) || shot.stroke === 'unknown' || shot.stroke === 'tweener') return null;
  const source = knotPosition(hit.samples[0]);
  const offset = source.x - hit.opponent[0];
  const high = shot.stroke === 'serve' || shot.stroke === 'overhead';
  if (source.z < 0 || Math.hypot(offset, source.z - hit.opponent[2]) > 2.4 ||
      (high ? source.y < 1.8 || source.y > 3.45 : source.y < .18 || source.y > 2.15)) return null;
  const direction = hit.samples.find(k => k[0] >= hit.tMs + 35 && k[3] < source.z);
  const target = direction ? knotPosition(direction) : hit.bounce?.floor ? vec(hit.bounce.floor) : { x: 0, z: -10 };
  const stroke = shot.stroke === 'forehand' || shot.stroke === 'backhand' ? shot.stroke : undefined;
  const family = high ? shot.stroke === 'serve' ? 'serve' : 'overhead'
    : shot.form === 'volley' || shot.form === 'half-volley' ? 'volley' : 'groundstroke';
  // Grip and posture are visual estimates. Preserve the hitter, stroke, time
  // and ball-centre anchor even if the rig's foot offset differs from the review.
  const left = stroke ? (stroke === 'forehand' ? offset < -.08 : offset > .08) : offset < -.08;
  const receive = point.coverage === 'complete' && family !== 'serve' && prior && prior.actor !== hit.actor;
  const recovery = next?.actor !== hit.actor ? next?.opponent : null;
  return motionEvent({
    index, startTime: hit.tMs / 1000, preparedApproach: family !== 'serve',
    incomingContact: receive ? receiveCue(prior, hit, point.shots[index - 1].form === 'lob') : undefined,
    previewOrigin: receive && validFeet(prior.opponent, false) ? vec(prior.opponent) : undefined,
    recoveryPolicy: 'auto', home: receive && recovery && validFeet(recovery, false) ? vec(recovery) : undefined,
    shot: {
      schemaVersion: 1, id: shot.shotId, label: '', cue: '', source, target, family, stroke, surface,
      paceKmh: 100, spin: shot.form === 'slice' ? 'slice' : 'flat', opponentHand: left ? 'left' : 'right',
      direction: 'Body', depth: 'Deep',
    },
  });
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

const ready = (root: Vec3): MotionSample => ({
  root, yaw: Math.PI, hand: 'right', layers: [{ clip: 'ready', time: 0, weight: 1 }],
  event: null, verticalCorrection: 0, toss: null,
});

function marker(flight: Flight | undefined, ms: number) {
  const bounce = flight?.bounce;
  if (!bounce?.floor) return null;
  const age = ms - bounce.tMs;
  return age >= 0 && age < 620 ? { point: vec(bounce.floor), opacity: Math.min(1, (620 - age) / 220) } : null;
}

/** Materialize one point only. All sampling is a function of source time and
 * viewpoint, so a seek never depends on which frames have been played. */
export function reconstruct(data: Match, point: Point, viewer: string, branch: Alternative | null = null) {
  const hits = pointView(data, point, viewer) ?? [];
  const surface = courtSurface(data.surface);
  const events: MotionEvent[] = [];
  const flights = hits.map((hit, i) => {
    if (hit.actor !== viewer && !branch) {
      const event = actorMotion(point, hits, i, surface);
      if (event) {
        // A rapid second attempt or volley can start inside the preceding
        // strike. Trim the preparation, never replace a confirmed contact.
        const previous = events.at(-1);
        const earliest = previous ? previous.contactTime + Math.min(.16, (event.contactTime - previous.contactTime) * .4) : event.start;
        events.push(earliest <= event.start ? event : {
          ...event, start: earliest, entryTime: (event.entryTime ?? 0) + (earliest - event.start) * event.rate,
        });
      }
    }
    const connects = point.coverage === 'complete' && point.shots[i].result === 'in';
    return originalFlight(hit, connects ? hits[i + 1] : undefined);
  });
  const indexAt = (ms: number) => shotIndex(point, branch?.anchor.tMs ?? ms);
  const viewAt = (ms: number) => {
    const i = indexAt(ms);
    const flight = branch?.flight ?? flights[i];
    const time = branch?.anchor.tMs ?? ms;
    const feet = feetAt(hits, i, time, 'viewer');
    return { i, feet, flight, ...ballAt(flight, ms) };
  };
  let cached: Flight | undefined, path: Float32Array | null = null;
  const frameAt = (ms: number, aspect: number, guide: boolean): ReplayFrame | null => {
    const { i, feet, flight, ball } = viewAt(ms);
    if (!feet) return null;
    const other = feetAt(hits, i, branch?.anchor.tMs ?? ms, 'opponent');
    const timeSeconds = ms / 1000;
    const pose = other && sampleOpponentTimeline(events, timeSeconds);
    const motion = pose ?? (other && ready(other));
    if (guide && cached !== flight) {
      cached = flight;
      path = flight ? flightPath(flight) : null;
    }
    const current = hits[i], next = branch ? undefined : hits[i + 1];
    const contact = next?.actor === viewer && (current?.actor !== viewer || next.tMs - ms < ms - current.tMs)
      ? next : current?.actor === viewer ? current : undefined;
    const incoming = current?.actor !== viewer ? current : undefined;
    return {
      timeSeconds, camera: playerEye(feet, other, aspect, ms, contact, incoming, next?.tMs), motion, ball, sourceZ: flight?.samples?.[0]?.[3] ?? 0,
      path: guide && (ball || branch) ? path : null, mark: marker(flight, ms),
    };
  };
  return { hits, surface, viewAt, frameAt };
}
