import { BufferAttribute, BufferGeometry } from 'three';
import { magnitude, scale, type Vec3 } from '../../domain/vector';
import type { FlightSample, ResolvedTrajectory } from '../trajectory/physics';

export type PathSample = FlightSample & Readonly<{ incomingVelocity?: Vec3 }>;

function atSpeed(velocity: Vec3, kmh: number | undefined) {
  const speed = magnitude(velocity);
  return kmh === undefined || !speed ? velocity : scale(velocity, kmh / (3.6 * speed));
}

/** The guide and pointer share the ball's exact contact points. Keep the two
 * velocities at a bounce separate so hover speed never blends through zero. */
export function trajectoryPath(trajectory: ResolvedTrajectory): readonly PathSample[] {
  let path: PathSample[] | undefined;
  for (const impact of trajectory.events) {
    if (impact.type !== 'bounce' && impact.type !== 'second-bounce') continue;
    const samples = path ?? trajectory.samples;
    const index = samples.findIndex(sample => sample.time >= impact.time);
    if (index <= 0) continue;
    const left = samples[index - 1]!, right = samples[index]!;
    const exact = impact.time === right.time;
    const point: PathSample = {
      time: impact.time, position: exact ? right.position : impact.position,
      incomingVelocity: atSpeed(left.velocity, impact.speedKmh),
      velocity: exact ? right.velocity : atSpeed(right.velocity, impact.postSpeedKmh),
      bounced: exact ? right.bounced : true,
    };
    path ??= trajectory.samples.slice();
    path.splice(index, exact ? 1 : 0, point);
  }
  return path ?? trajectory.samples;
}

export function trajectoryGeometry(path: readonly PathSample[]) {
  const positions = new Float32Array(path.length * 3);
  let offset = 0;
  for (const { position } of path) {
    positions[offset++] = position.x;
    positions[offset++] = position.y;
    positions[offset++] = position.z;
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3));
}

/** Undo perspective foreshortening before interpolating time or velocity. */
export function samplePathSegment(left: PathSample, right: PathSample, screenAlpha: number, leftW: number, rightW: number): FlightSample {
  const alpha = screenAlpha * leftW / (screenAlpha * leftW + (1 - screenAlpha) * rightW);
  const mix = (a: number, b: number) => a + (b - a) * alpha;
  const vector = (a: Vec3, b: Vec3) => ({ x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z) });
  return {
    time: mix(left.time, right.time), position: vector(left.position, right.position),
    velocity: vector(left.velocity, right.incomingVelocity ?? right.velocity),
    bounced: alpha < 1 ? left.bounced : right.bounced,
  };
}
