import { COURT, type SurfaceId } from '../domain/court';
import { netHeightAt } from '../engine/trajectory/physics';
import type { Shot } from '../../collaboration/match/decode.mjs';
import { knotPosition, type Flight } from './flight';

const floor = COURT.ballRadius;
const limit = (v: number, max: number) => Math.min(max, Math.max(-max, v));

/** Display only. Never add a sample, hit, bounce event or coverage. The
 * measured flight wins through the last knot. Only continue the last
 * impact in a continuous clip, never a return across a missing stroke. */
export function afterImpact(flight: Flight | undefined, result: Shot['result'], surface: SurfaceId,
  endMs: number, secondBounceMs?: number | null) {
  const a = flight?.samples?.at(-2), b = flight?.samples?.at(-1);
  if (!flight || !a || !b || flight.rebound || b[0] >= endMs || b[0] <= a[0] || b[0] - a[0] > 400) return;
  const p = knotPosition(b);
  const landed = flight.bounce && flight.bounce.tMs <= b[0];
  // A tape strike can finish several centimetres above the nominal net
  // on a calibrated single view. Do not turn a high mid-flight cut into a net.
  const net = !landed && (result === 'net' ||
    (Math.abs(p.z) < .085 && Math.abs(p.x) <= COURT.doublesWidth / 2 + .15 &&
      p.y <= netHeightAt(p.x) + .17));
  const ground = p.y <= floor + .055 && b[2] <= a[2];
  const dt = (b[0] - a[0]) / 1000;
  // A wide miss can leave the image a few frames before landing. Allow
  // only a short, low descent moving away from the net on a dense track.
  // A high or interrupted flight still has no supported finish.
  const descending = p.y <= .5 && dt <= .1 && (a[2] - p.y) / dt >= 1 &&
    (p.y - floor) * dt <= .12 * (a[2] - p.y) && p.z * (p.z - a[3]) > 0 &&
    (result === 'out' || Math.abs(p.x) > COURT.singlesWidth / 2 || Math.abs(p.z) > COURT.halfLength);
  if (!landed && !net && !ground && !descending) return;
  const gravity = 9.81;
  const pace = Math.min(1, 49 * dt / Math.max(.001, Math.hypot(p.x - a[1], p.z - a[3])));
  let vx = pace * (p.x - a[1]) / dt, vz = pace * (p.z - a[3]) / dt;
  let vy = limit((p.y - a[2]) / dt - gravity * dt / 2, 13);
  const spring = surface === 'grass' ? .53 : surface === 'clay' ? .68 : .62;
  if (net) {
    // Lose most of the forward speed to the mesh. Fall back on the
    // striking side rather than carrying the pre-impact velocity through.
    vx *= .085;
    vz = Math.sign(a[3] || p.z || -vz) * Math.min(1.8, .35 + .055 * Math.abs(vz));
    vy = limit(vy * .12, .75);
  } else if (ground) {
    vx *= .69; vz *= .69;
    vy = Math.min(6.2, Math.abs(vy) * spring);
  }
  if (landed && secondBounceMs && secondBounceMs > b[0]) {
    const time = (secondBounceMs - b[0]) / 1000;
    const solved = gravity * time / 2 - (p.y - floor) / time;
    if (Math.abs(solved) < 10 && Math.abs(solved - vy) < 3) vy = solved;
  }
  const side = COURT.doublesWidth / 2 + COURT.internationalSideRunoff;
  const back = COURT.halfLength + COURT.internationalBackRunoff;
  const wall = (x: number, distance: number, extent: number) => {
    const edge = Math.max(extent, Math.abs(x));
    const at = x + distance;
    return Math.abs(at) <= edge ? at : Math.sign(at) * (edge - Math.min(.9, .21 * (Math.abs(at) - edge)));
  };
  return (ms: number) => {
    if (ms <= b[0] || ms > endMs) return null;
    let t = (ms - b[0]) / 1000;
    let height = Math.max(0, p.y - floor), up = vy, travel = 0, speed = 1;
    // Analytic flight, damped successive rebounds and a short final roll.
    // A fixed bound makes a seek into a long dead period constant time.
    for (let i = 0; i < 7; i++) {
      const down = Math.sqrt(up * up + 2 * gravity * height);
      const impact = (up + down) / gravity;
      if (impact <= .055) break;
      const delta = Math.min(t, impact);
      travel += speed * -Math.expm1(-1.15 * delta) / 1.15;
      height += up * delta - gravity * delta * delta / 2;
      t -= delta;
      if (t <= 0) break;
      height = 0; up = down * spring * .87;
      speed *= .68 * Math.exp(-1.15 * delta);
    }
    travel += speed * -Math.expm1(-3.6 * t) / 3.6;
    return { x: wall(p.x, vx * travel, side), y: floor + Math.max(0, height), z: wall(p.z, vz * travel, back) };
  };
}
