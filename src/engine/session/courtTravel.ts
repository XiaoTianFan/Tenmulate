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
function accelerating(t: number) {
  const k = 1 / (1 - shoulder);
  if (t < shoulder) return {
    progress: k * t ** 3 / (6 * shoulder),
    velocity: k * t * t / (2 * shoulder),
    acceleration: k * t / shoulder,
  };
  if (t > 1 - shoulder) {
    const s = 1 - t;
    return {
      progress: t - .5 + k * s ** 3 / (6 * shoulder),
      velocity: 1 - k * s * s / (2 * shoulder),
      acceleration: k * s / shoulder,
    };
  }
  return {
    progress: k * (t * (t - shoulder) / 2 + shoulder * shoulder / 6),
    velocity: k * (t - shoulder / 2),
    acceleration: k,
  };
}

export function sampleCourtTravel(u: number, ramp: number) {
  const t = Math.max(0, Math.min(1, u));
  const peak = 1 / (1 - ramp);
  const braking = t > .5;
  const q = braking ? 1 - t : t;
  if (q >= ramp) return { progress: (t - ramp / 2) * peak, velocity: peak, acceleration: 0 };
  const p = accelerating(q / ramp);
  const covered = peak * p.progress * ramp;
  return {
    progress: braking ? 1 - covered : covered,
    velocity: peak * p.velocity,
    acceleration: (braking ? -1 : 1) * peak * p.acceleration / ramp,
  };
}
