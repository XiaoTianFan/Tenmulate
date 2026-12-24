import type { ViewShot } from '../../collaboration/match/view.mjs';
import { cameraLookAtCourtPoint } from '../domain/camera';
import { COURT } from '../domain/court';
import type { Vec3 } from '../domain/vector';
import type { CameraConfiguration } from '../engine/rendering/TennisScene';
import { defaultEye, playerEye, validFeet, type EyeSettings } from './camera';
import { knotPosition, vec, type Flight } from './flight';

const rad = Math.PI / 180;
const baseFov = (aspect: number) => Math.min(105, Math.max(74, 2 * Math.atan(.53 * aspect) / rad));
const bound = (x: number, limit: number) => Math.max(-limit, Math.min(x, limit));
const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};
type Look = {
  feet: Vec3; opponent: Vec3 | null; ball: Vec3 | null;
  incoming?: ViewShot; contact?: ViewShot; next?: ViewShot; outgoing?: Flight;
  toss?: Vec3 | null;
};

function compose(ms: number, aspect: number, state: Look, settings: EyeSettings) {
  const { feet, opponent, ball, incoming, contact, next, outgoing, toss } = state;
  // A terminal overhead miss or a cut may leave an unbounded airborne
  // track. Do not whip the lens skyward to follow its final sample.
  const inPlay = next && (incoming ?? outgoing)?.samples?.at(-1)?.[0];
  const follow = next && inPlay && inPlay >= next.tMs - 100;
  const eye = playerEye(feet, opponent, aspect, ms, contact, incoming, next?.tMs, toss, follow ? ball : null, settings);
  let { yaw, pitch, fov, eyeHeight } = eye;
  const strike = contact?.samples?.[0];
  if (strike) {
    const age = ms - strike[0];
    const height = knotPosition(strike).y;
    // A mild rise on an overhead and a dip on a low pickup. The planted
    // position and the height of the tracked ball remain untouched.
    eyeHeight += bound((height - 1.1) * .15, .14) * Math.exp(-((age / 245) ** 2));
  }
  const position = { ...eye, eyeHeight };
  const far = cameraLookAtCourtPoint(position, opponent ? { ...opponent, y: 1.35 } : { x: 0, y: 1.35, z: 12 });
  // Gains reweight the existing phase-dependent blend. Equal gains
  // preserve the original arithmetic, including framing around contact.
  const { ballFocus: ballGain = 1, opponentFocus: farGain = 1, targetFocus: targetGain = 1 } = settings;
  // Only the ratios matter. Scaling the three sliders together should
  // leave the path unchanged. Fall back to the demo if all are muted.
  const maximum = Math.max(ballGain, farGain, targetGain);
  const ballFocus = maximum ? ballGain / maximum : 1;
  const opponentFocus = maximum ? farGain / maximum : 1;
  const targetFocus = maximum ? targetGain / maximum : 1;
  let seen = 0;
  if (ball && !toss) {
    // Lead a moving ball with the eyes without swivelling to follow a pass.
    const bearing = cameraLookAtCourtPoint(position, ball);
    const forward = ball.z + COURT.halfLength + eye.behindBaseline;
    const visible = ease(forward / 1.5) * ease((86 - Math.abs(bearing.yaw)) / 19);
    seen = visible * .29;
    const share = (amount: number) => {
      if (ballFocus === opponentFocus && ballFocus > 0) return amount;
      const ball = amount * ballFocus;
      return ball / Math.max(.35, ball + (1 - amount) * opponentFocus);
    };
    yaw += bound(bearing.yaw - yaw, 36) * share(seen);
    pitch += bound(bearing.pitch - pitch, 26) * share(visible * (pitch > 3 ? .095 : .19));
  }
  const bounce = outgoing?.bounce;
  if (contact && bounce?.floor && bounce.floor[2] >= 0 && bounce.tMs > contact.tMs) {
    const target = vec(bounce.floor);
    const gaze = cameraLookAtCourtPoint(position, { ...target, y: .99 });
    // Open the head turn during preparation, settle on the destination
    // before the bounce, then release to the next hitter. With no return
    // recorded, hold the landing through the first part of the rebound.
    const flight = bounce.tMs - contact.tMs;
    const reach = ease((ms - contact.tMs + 350) / (350 + Math.min(530, flight * .82)));
    const nextHit = next && next.tMs > contact.tMs ? next.tMs : Infinity;
    const release = Math.min(bounce.tMs + 820, nextHit);
    const turn = reach * ease((release - ms) / Math.min(520, Math.max(110, nextHit - bounce.tMs)));
    const depth = ease((12 - Math.abs(feet.z)) / 8);
    const base = turn * (.59 + .32 * depth);
    const others = seen * ballFocus + (1 - seen) * opponentFocus;
    const amount = targetFocus === 1 && opponentFocus === 1 && ballFocus === 1 ? base :
      base * targetFocus / Math.max(.35, base * targetFocus + (1 - base) * others);
    let heading = gaze.yaw;
    // Retain the shot line as a running volley carries the head sideways.
    // Following every degree of parallax would pan past the flight path.
    if (!next && ms > contact.tMs && validFeet(contact.viewer, true)) {
      const [x, , z] = contact.viewer;
      const from = { ...position, lateral: x, behindBaseline: position.behindBaseline + feet.z - z };
      const line = cameraLookAtCourtPoint(from, target);
      heading += bound(line.yaw - heading, 13) * ease((Math.abs(x - feet.x) - .62) / .76);
    }
    yaw += bound(heading - yaw, 51) * amount;
    pitch += bound(gaze.pitch - pitch, 24) * amount * .46;
  }
  // With no return planned, a close bounce or a clipped loft can exit
  // the active view. Let the eyes absorb the change in elevation without
  // forcing a last-second zoom or tracking a ball past the shoulder.
  const last = !next && outgoing?.samples?.at(-1);
  if (last && contact && !bounce && last[0] > contact.tMs && last[2] > 2.5) {
    const high = knotPosition(last);
    const lift = cameraLookAtCourtPoint(position, high);
    if (high.z > feet.z && Math.abs(lift.yaw - yaw) < 68) {
      const settle = ease((ms - contact.tMs + 140) / Math.min(600, last[0] - contact.tMs + 90));
      const weight = settle * ease((last[0] + 710 - ms) / 540);
      pitch += weight * (Math.min(22, lift.pitch * .48) - pitch);
    }
  }
  if (!next && incoming?.bounce?.floor) {
    const target = vec(incoming.bounce.floor);
    const glance = cameraLookAtCourtPoint(position, target);
    if (target.z > feet.z && glance.pitch < -34 && Math.abs(glance.yaw - yaw) < 65) {
      const amount = ease((420 - Math.abs(ms - incoming.bounce.tMs)) / 285) * Math.min(1.35, 2 * targetFocus / Math.max(.35, targetFocus + opponentFocus));
      pitch += amount * (Math.max(-28, (glance.pitch + far.pitch) / 2) - pitch);
    }
  }
  // Give the other player more weight as the ball approaches their
  // strings. Never override the behind-the-shoulder and lens constraints.
  const preference = opponentFocus - (ballFocus + targetFocus) / 2;
  if (preference > 0 && opponent) {
    const dwell = next && outgoing ? ease((ms - next.tMs + 490) / 490) : 0;
    const focus = preference * (.38 + .58 * dwell);
    yaw += bound(far.yaw - yaw, 28) * focus;
    pitch += bound(far.pitch - pitch, 15) * focus;
  }
  yaw = bound(far.yaw + bound(yaw - far.yaw, 49), 79);
  fov = Math.max(fov, baseFov(aspect));
  // Reserve overscan for both the opponent and ball. At portrait aspect
  // preserve horizontal context, even during a fast volley at the net.
  const strikeWindow = contact && Math.abs(ms - contact.tMs) < 385;
  const bounceWindow = incoming?.bounce && Math.abs(ms - incoming.bounce.tMs) <= 90;
  const object = follow || strikeWindow || bounceWindow ? ball : toss;
  // The lens samples at fixed times. A fast diagonal shot can already
  // be well off the strings by the next sample, so reserve space for
  // the contact itself on the closest sample, including portrait views.
  const strings = strike && Math.abs(ms - strike[0]) <= 16 ? knotPosition(strike) : null;
  for (const focus of [opponent && { ...opponent, y: 1.6 }, object, strings]) {
    if (!focus) continue;
    const x = focus.x - eye.lateral, z = focus.z + COURT.halfLength + eye.behindBaseline, y = focus.y - eyeHeight;
    const ahead = x * Math.sin(yaw * rad) + z * Math.cos(yaw * rad);
    const depth = ahead * Math.cos(pitch * rad) + y * Math.sin(pitch * rad);
    if (depth < .32 || z < .1) continue;
    const u = Math.abs(x * Math.cos(yaw * rad) - z * Math.sin(yaw * rad));
    const v = Math.abs(y * Math.cos(pitch * rad) - ahead * Math.sin(pitch * rad));
    const inset = focus === strings ? .72 + .05 * ease((aspect - 1) / .75) : .77;
    fov = Math.max(fov, Math.min(132, 2 * Math.atan(Math.max(u, aspect * v) / (inset * depth)) / rad));
  }
  if (!next && (!contact || ms - contact.tMs > 90)) {
    fov = Math.min(fov, baseFov(aspect) + 9);
  }
  return { ...position, yaw, pitch, fov };
}

/** A continuous eye path across observed contacts. Preserve every plant
 * and stop on reversals. A final running volley gets a bounded braking
 * step, never a new measured position or a crossing of the net. */
export function eyePath(shots: readonly ViewShot[], connected: (index: number) => boolean, finalVolley: boolean) {
  // A runner can keep travelling sideways as the shorter forward step
  // brakes toward the net. These durations bound the glide, in ms.
  const sideMs = 1230, forwardMs = 820;
  const slopes = shots.map((hit, i) => {
    const prev = shots[i - 1], a = prev?.viewer, b = hit.viewer;
    if (!validFeet(a, true) || !validFeet(b, true) || !connected(i)) return;
    const dt = hit.tMs - prev.tMs;
    return { x: (b[0] - a[0]) / dt, z: (b[2] - a[2]) / dt };
  });
  const tangent = (p: number, n: number) => p * n <= 0 ? 0 : 2 * p * n / (p + n);
  const speeds = shots.map((hit, i) => {
    const a = slopes[i], b = slopes[i + 1];
    if (a && b) return { x: tangent(a.x, b.x), z: tangent(a.z, b.z) };
    const feet = hit.viewer;
    if (a && finalVolley && i === shots.length - 1 && feet && a.z > .0012 && feet[2] > -6) {
      const previous = slopes[i - 1];
      const diagonal = !previous || previous.x * a.x <= 0;
      // If the approach changed direction the lateral speed at contact
      // can exceed its average. Bound the slope to keep the preceding
      // cubic monotone and stop short of the sideline wall and the net.
      const x = bound(a.x * (diagonal ? 1.95 : 1.08),
        Math.max(0, Math.min(.0035, (9 - Math.sign(a.x) * feet[0]) * 2 / sideMs)));
      const z = Math.max(0, Math.min(.0041, a.z * .91, (-feet[2] - .62) * 2 / forwardMs));
      return { x, z };
    }
    return { x: 0, z: 0 };
  });
  return (ms: number, i: number, feet: Vec3) => {
    if (i < 0 || !shots[i]) return feet;
    const a = speeds[i], b = speeds[i + 1];
    const age = ms - shots[i].tMs;
    if (!b) {
      const brake = (duration: number) => {
        const t = Math.min(1, age / duration);
        return duration * t * (1 - t * .5);
      };
      return { x: feet.x + a.x * brake(sideMs), y: 0, z: feet.z + a.z * brake(forwardMs) };
    }
    if (!slopes[i + 1]) return feet;
    // feetAt supplies the zero-velocity part of this monotone Hermite span.
    const dt = shots[i + 1].tMs - shots[i].tMs, t = age / dt;
    const scale = dt * t * (1 - t);
    return { x: feet.x + scale * ((1 - t) * a.x - t * b.x), y: 0,
      z: feet.z + scale * ((1 - t) * a.z - t * b.z) };
  };
}

/** Symmetric look-ahead in source time. Cache a bounded neighbourhood of the
 * current playhead, so a cold seek, slow motion, and 30/60 fps export agree.
 * Never integrate from the previous displayed frame or across a point cut. */
export function planGaze(start: number, end: number, read: (ms: number) => Look | null, settings = defaultEye) {
  const cache = new Map<number, CameraConfiguration | null>();
  const lenses = new Map<number, number>();
  const step = 32;
  // The original 100% response has a 113 ms standard deviation.
  // Shorten the turn window above 100% without amplifying yaw or lens zoom.
  const sigma = 3.52 - 4.4 * Math.max(0, settings.tracking - 1);
  let ratio = 0;
  function pose(i: number) {
    const sample = Math.min(end, Math.max(start, start + i * step));
    let item = cache.get(sample);
    if (item === undefined) {
      const state = read(sample);
      item = state && compose(sample, ratio, state, settings);
      if (cache.size >= 128) cache.delete(cache.keys().next().value!);
      cache.set(sample, item);
    }
    return item;
  }
  // Widen in advance of a serve or a passing shot. Hold through contact
  // and settle gradually to avoid a one-frame zoom on fast moving balls.
  function lens(i: number) {
    const saved = lenses.get(i);
    if (saved !== undefined) return saved;
    const min = baseFov(ratio);
    let high = min;
    for (let d = -24; d <= 24; d++) {
      const candidate = pose(i + d);
      if (!candidate || candidate.fov <= high) continue;
      const mix = ease((25 - Math.abs(d)) / 21);
      high = Math.max(high, min + (candidate.fov - min) * mix);
    }
    if (lenses.size >= 64) lenses.delete(lenses.keys().next().value!);
    lenses.set(i, high);
    return high;
  }
  return (ms: number, aspect: number, feet: Vec3) => {
    if (ratio !== aspect) { ratio = aspect; cache.clear(); lenses.clear(); }
    // Time relative to the point keeps trimmed recordings in sync.
    const at = (ms - start) / step;
    let yaw = 0, pitch = 0, height = 0, fov = 0, weight = 0, turnWeight = 0;
    for (let i = Math.ceil(at - 13); i <= at + 13; ++i) {
      const sample = pose(i);
      if (!sample) continue;
      const w = Math.exp(-.5 * ((i - at) / 3.52) ** 2) * ease((13 - Math.abs(i - at)) / 3);
      const turn = sigma === 3.52 ? w : Math.exp(-.5 * ((i - at) / sigma) ** 2) * ease((13 - Math.abs(i - at)) / 3);
      turnWeight += turn;
      yaw += turn * sample.yaw; pitch += turn * sample.pitch; height += w * sample.eyeHeight;
      fov += w * lens(i);
      weight += w;
    }
    const base = playerEye(feet, null, aspect, ms, undefined, undefined, undefined, null, null, settings);
    const stable = (v: number) => Math.round(v * 1e8) * 1e-8;
    // Stabilize the head independently of footwork. A fixed lens also
    // disables automatic widening near the racket.
    const track = (rest: number, total: number, sum = weight) => !sum ? rest :
      stable(rest + Math.min(settings.tracking, 1) * (total / sum - rest));
    return { ...base, eyeHeight: track(base.eyeHeight, height), yaw: track(base.yaw, yaw, turnWeight),
      pitch: track(base.pitch, pitch, turnWeight), fov: settings.fov || track(baseFov(aspect), fov) };
  };
}
