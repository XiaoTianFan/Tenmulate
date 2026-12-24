// Adapted from Tennis Match Edit's MIT-licensed launch_speed.py, revision
// 2b63d12ad7dfb85c30d4c2e3d38e5c9d873a6b78. See public/licenses/tennis-point-edit-review.txt.
export type Flight = { q: number[]; path: { distance: number; z: number; time: number }[] };
// Newton iterations need only the terminal state. Keep RK4 scalar and emit
// samples once, after convergence, instead of allocating four vectors per tick.
function integrate(
  vx: number,
  vz: number,
  height: number,
  duration: number,
  drag: number,
  lift: number,
  path?: Flight['path']
) {
  const steps = Math.max(100, Math.ceil(duration * 240)),
    dt = duration / steps;
  let x = 0,
    z = height,
    u = vx,
    w = vz;
  for (let i = 0; i < steps; i++) {
    const av = Math.sqrt(u * u + w * w);
    const au = -drag * av * u - lift * av * w,
      aw = -9.81 - drag * av * w + lift * av * u;
    const u2 = u + (dt * au) / 2,
      w2 = w + (dt * aw) / 2;
    const bv = Math.sqrt(u2 * u2 + w2 * w2);
    const bu = -drag * bv * u2 - lift * bv * w2,
      bw = -9.81 - drag * bv * w2 + lift * bv * u2;
    const u3 = u + (dt * bu) / 2,
      w3 = w + (dt * bw) / 2;
    const cv = Math.sqrt(u3 * u3 + w3 * w3);
    const cu = -drag * cv * u3 - lift * cv * w3,
      cw = -9.81 - drag * cv * w3 + lift * cv * u3;
    const u4 = u + dt * cu,
      w4 = w + dt * cw;
    const dv = Math.sqrt(u4 * u4 + w4 * w4);
    const du = -drag * dv * u4 - lift * dv * w4,
      dw = -9.81 - drag * dv * w4 + lift * dv * u4;
    x += (dt * (u + 2 * u2 + 2 * u3 + u4)) / 6;
    z += (dt * (w + 2 * w2 + 2 * w3 + w4)) / 6;
    u += (dt * (au + 2 * bu + 2 * cu + du)) / 6;
    w += (dt * (aw + 2 * bw + 2 * cw + dw)) / 6;
    if (!Number.isFinite(x + z + u + w))
      throw new Error('The flight model did not converge. Check timing and calibration.');
    path?.push({ distance: x, z, time: (i + 1) * dt });
  }
  return [x, z, u, w];
}

export function flight(
  vx: number,
  vz: number,
  height: number,
  duration: number,
  drag = 0.02,
  lift = 0
): Flight {
  const path = [{ distance: 0, z: height, time: 0 }];
  return { q: integrate(vx, vz, height, duration, drag, lift, path), path };
}

export function reconstruct(
  distance: number,
  duration: number,
  height: number,
  endHeight = 0.0335,
  drag = 0.02,
  lift = 0
) {
  if (
    ![distance, duration, height, endHeight, drag, lift].every(Number.isFinite) ||
    distance <= 0 ||
    duration <= 0 ||
    duration > 3 ||
    height < 0 ||
    endHeight < 0 ||
    drag < 0
  )
    throw new Error('Check the physical duration, contact height and drag settings.');
  let vx = distance / duration,
    vz = (endHeight - height) / duration + (9.81 * duration) / 2;
  for (let i = 0; i < 25; i++) {
    const current = integrate(vx, vz, height, duration, drag, lift),
      ex = current[0] - distance,
      ez = current[1] - endHeight;
    if (Math.hypot(ex, ez) < 1e-5 && vx > 0)
      return {
        ...flight(vx, vz, height, duration, drag, lift),
        velocity: [vx, vz],
        kph: 3.6 * Math.hypot(vx, vz)
      };
    const x = integrate(vx + 0.001, vz, height, duration, drag, lift),
      z = integrate(vx, vz + 0.001, height, duration, drag, lift);
    const a = (x[0] - current[0]) / 0.001,
      c = (x[1] - current[1]) / 0.001,
      b = (z[0] - current[0]) / 0.001,
      d = (z[1] - current[1]) / 0.001,
      det = a * d - b * c;
    if (Math.abs(det) < 1e-10) break;
    const dx = (d * ex - b * ez) / det,
      dz = (-c * ex + a * ez) / det;
    let improved = false;
    for (let step = 1; step >= 1 / 32; step /= 2) {
      const u = vx - step * dx,
        w = vz - step * dz;
      if (u <= 0 || Math.hypot(u, w) > 2000) continue;
      const trial = integrate(u, w, height, duration, drag, lift);
      if (Math.hypot(trial[0] - distance, trial[1] - endHeight) < Math.hypot(ex, ez)) {
        vx = u;
        vz = w;
        improved = true;
        break;
      }
    }
    if (!improved) break;
  }
  throw new Error('The flight model did not converge. Check timing and calibration.');
}
