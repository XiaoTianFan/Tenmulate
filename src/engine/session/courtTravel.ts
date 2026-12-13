/** Scalar distance clock for tennis footwork, in metres and seconds.
 * A short move has one push and one brake. Only long sprints reach cruise.
 * Round each end of the acceleration pulse so neither ankle gets an impulse
 * on the frame the player changes direction. */
export const MAX_OPPONENT_SPEED = 7.2;
export const MAX_TRAVEL_ACCELERATION = 12;
const shoulder = .15;

export type TravelProfile = Readonly<{
  duration: number;
  /** Fraction of the move spent gaining speed (also spent braking). */
  ramp: number;
}>;

function limits(rate: number) {
  const effort = Math.min(3, Math.max(.5, rate));
  return {
    speed: Math.min(MAX_OPPONENT_SPEED, effort < 1 ? 1 + 6.4 * (effort - .5) : 4.2 * effort),
    acceleration: Math.min(MAX_TRAVEL_ACCELERATION, 7.8 * effort) * (1 - shoulder),
  };
}

export function courtTravel(distance: number, rate: number): TravelProfile {
  const { speed, acceleration } = limits(rate);
  const rampSeconds = Math.min(speed / acceleration, Math.sqrt(distance / acceleration));
  const duration = rampSeconds + Math.max(rampSeconds, distance / speed);
  return { duration: distance < .001 ? 0 : Math.max(.25, duration), ramp: duration > 0 ? rampSeconds / duration : .5 };
}

/** Exact inverse of courtTravel for the time available to recover. */
export function reachableDistance(seconds: number, rate: number): number {
  if (seconds < .25) return 0;
  const { speed, acceleration } = limits(rate);
  const ramp = Math.min(seconds / 2, speed / acceleration);
  return (seconds - ramp) * (ramp * acceleration);
}

export function travelPeaks(distance: number, duration: number, ramp: number) {
  const peakSpeed = distance / ((1 - ramp) * duration);
  return { peakSpeed, peakAcceleration: peakSpeed / (ramp * duration * (1 - shoulder)) };
}

// Integral of a unit acceleration pulse, and the integral of that velocity.
function accelerating(t: number, rise = shoulder) {
  const k = 1 / (1 - rise);
  if (t < rise) return {
    progress: k * t ** 3 / (6 * rise),
    velocity: k * t * t / (2 * rise),
    acceleration: k * t / rise,
  };
  if (t > 1 - rise) {
    const s = 1 - t;
    return {
      progress: t - .5 + k * s ** 3 / (6 * rise),
      velocity: 1 - k * s * s / (2 * rise),
      acceleration: k * s / rise,
    };
  }
  return {
    progress: k * (t * (t - rise) / 2 + rise * rise / 6),
    velocity: k * (t - rise / 2),
    acceleration: k,
  };
}

export function sampleCourtTravel(u: number, ramp: number, launch = false) {
  const t = Math.max(0, Math.min(1, u));
  const peak = 1 / (1 - ramp);
  const braking = t > .5;
  const q = braking ? 1 - t : t;
  if (q >= ramp) return { progress: (t - ramp / 2) * peak, velocity: peak, acceleration: 0 };
  // Already loaded on landing. Apply pressure over the first few tens
  // of milliseconds, with a shorter rise and the same area and distance.
  const p = accelerating(q / ramp, launch && !braking ? .054 : shoulder);
  const covered = peak * p.progress * ramp;
  return {
    progress: braking ? 1 - covered : covered,
    velocity: peak * p.velocity,
    acceleration: (braking ? -1 : 1) * peak * p.acceleration / ramp,
  };
}

/** Integrate three speed changes through a running strike. Distance to
 * impact is fixed, so only the peak speed is unknown. Keeping the last
 * braking pulse after contact avoids a second start during the wrap. */
export function runningTravel(distance: number, seconds: number, tail: number, impactSpeed: number, ramp: number) {
  const drive = seconds * ramp;
  const brake = drive * (1 - .45 * impactSpeed / (distance / seconds));
  const peakSpeed = (distance - .5 * impactSpeed * brake) / (seconds - .5 * (drive + brake));
  const carry = .5 * impactSpeed * tail;
  const duration = seconds + tail;
  const path = distance + carry;
  const k = duration / path;
  const peakAcceleration = Math.max(peakSpeed / drive, (peakSpeed - impactSpeed) / brake, impactSpeed / tail) / (1 - shoulder);
  const curve = (u: number) => {
    const t = Math.max(0, Math.min(1, u)) * duration;
    const sample = (d: number, v: number, a: number) => ({
      progress: d / path, velocity: k * v, acceleration: k * duration * a,
    });
    if (t < drive) {
      const p = accelerating(t / drive, .054);
      return sample(peakSpeed * drive * p.progress, peakSpeed * p.velocity, peakSpeed / drive * p.acceleration);
    }
    if (t <= seconds - brake) return sample((t - drive / 2) * peakSpeed, peakSpeed, 0);
    if (t < seconds) {
      const p = accelerating((seconds - t) / brake);
      const dv = peakSpeed - impactSpeed;
      return sample(distance - (seconds - t) * impactSpeed - brake * dv * p.progress,
        impactSpeed + dv * p.velocity, -dv / brake * p.acceleration);
    }
    const p = accelerating((duration - t) / tail);
    return sample(path - tail * impactSpeed * p.progress, impactSpeed * p.velocity, -impactSpeed / tail * p.acceleration);
  };
  return { carry, duration, impactSpeed, peakSpeed, peakAcceleration, curve };
}

/** With time in hand, take most of the ground off the split and use a
 * shorter second push to adjust. Both pulses are integrals of the same
 * velocity profile. The small shared component keeps progress monotone. */
export function gatherTravel(u: number, ramp: number, lead: number) {
  const settle = lead * .67;
  const a = sampleCourtTravel(u / lead, ramp, true);
  const b = sampleCourtTravel((u - settle) / (1 - settle), ramp);
  const c = sampleCourtTravel(u, ramp, true);
  return {
    progress: .63 * a.progress + .27 * b.progress + .1 * c.progress,
    velocity: .63 * a.velocity / lead + .27 * b.velocity / (1 - settle) + .1 * c.velocity,
    acceleration: .63 * a.acceleration / lead ** 2 + .27 * b.acceleration / (1 - settle) ** 2 + .1 * c.acceleration,
  };
}
