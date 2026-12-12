import * as THREE from 'three';
import { resolveCourtBounce, SURFACE_PROFILES } from '../trajectory/courtBounce';
import { spinVector, type ResolvedTrajectory } from '../trajectory/physics';

// Rasterize the spherical tennis-ball curve (cos³ t, sin³ t, √3/2 sin 2t)
// in a narrow band. Longitude stretches towards the poles, so measure the
// channel width on the sphere, not in texture pixels.
function seamDistances(w: number, h: number) {
  const field = new Float32Array(w * h).fill(1);
  const pixels = h / Math.PI;
  for (let step = 0; step < 4 * w; step++) {
    const t = step * Math.PI / (2 * w);
    const latitude = Math.asin(.5 * Math.sqrt(3) * Math.sin(2 * t));
    const longitude = Math.atan2(Math.sin(t) ** 3, Math.cos(t) ** 3) + Math.PI / 4;
    const cx = longitude * pixels - .5, cy = (latitude + Math.PI / 2) * pixels - .5;
    const cos = Math.cos(latitude);
    for (let y = Math.ceil(cy - 6); y <= cy + 6; y++) {
      for (let x = Math.ceil(cx - 12); x <= cx + 12; x++) {
        const index = y * w + ((x + w) % w);
        field[index] = Math.min(field[index], (((x - cx) * cos) ** 2 + (y - cy) ** 2) / pixels ** 2);
      }
    }
  }
  return field;
}

// An original two-stripe T press mark on each panel, in local radians.
function imprint(x: number, y: number) {
  if (Math.abs(x) > .22 || Math.abs(y) > .2) return 0;
  x -= .24 * y;
  const bar = Math.max(Math.abs(x) - .17, Math.abs(y - .09) - .025);
  const stem = Math.max(Math.abs(x) - .036, Math.abs(y + .035) - .115);
  const stripe = Math.max(Math.abs(x) - .17, Math.abs(y - .15) - .011);
  const dot = Math.hypot(x - .105, y + .116) - .03;
  return 1 - THREE.MathUtils.smoothstep(Math.min(bar, stem, stripe, dot), -.012, .012);
}

// Pack height, rubber seam, ink and felt variation in a single linear RGBA
// texture. Trilinear filtering integrates individual fibres at playing distance.
export function feltMap() {
  const w = 512, h = 256;
  const distances = seamDistances(w, h);
  const bytes = new Uint8Array(w * h * 4);
  let state = 913;
  for (let y = 0; y < h; y++) {
    const latitude = ((y + .5) / h - .5) * Math.PI;
    for (let x = 0; x < w; x++) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      const fibre = (state >>> 24) / 255 - .5;
      const distance = Math.sqrt(distances[y * w + x]) + .009 * fibre;
      const channel = 1 - THREE.MathUtils.smoothstep(distance, .020, .044);
      const longitude = (((x + .5) / (w / 2)) % 1 - .5) * Math.PI;
      const i = (y * w + x) * 4;
      bytes[i] = 193 + 86 * fibre - 132 * channel;
      bytes[i + 1] = 255 * channel;
      bytes[i + 2] = imprint(longitude, latitude) * (235 - 36 * fibre);
      bytes[i + 3] = 208 + 88 * fibre;
    }
  }
  const map = new THREE.DataTexture(bytes, w, h);
  map.wrapS = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function finishBall(ball: THREE.Mesh) {
  const material = ball.material as THREE.MeshStandardMaterial;
  material.bumpScale = .31;
  material.customProgramCacheKey = () => 'felt-rubber-ink-v2';
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 felt = texture2D(map, vMapUv);
        float channel = smoothstep(.13, .87, felt.g);
        float ink = smoothstep(.15, .92, felt.b);
        diffuseColor.rgb *= .42 + .70 * felt.a;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.79,.79,.65), channel);
        // Darken the edges of the recessed seam where felt meets rubber.
        diffuseColor.rgb *= 1. - .54 * channel * (1. - channel);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.023,.043,.03), ink);
        totalEmissiveRadiance *= 1. - .95 * ink;
      `)
      .replace('#include <opaque_fragment>', `
        float grazing = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        float fuzz = grazing * grazing * (1. - channel) * felt.a;
        outgoingLight += fuzz * (totalDiffuse * .32 + vec3(.14,.15,.072));
        #include <opaque_fragment>
      `);
  };
}

type SpinPhase = {
  start: number; axis: THREE.Vector3; speed: number; orientation: THREE.Quaternion;
};

function poseAt(target: THREE.Quaternion, phase: SpinPhase, time: number) {
  target.setFromAxisAngle(phase.axis, (time - phase.start) * phase.speed).multiply(phase.orientation);
}

// Flight samples are less frequent than collision events. Estimate incidence
// from the last incoming sample and recorded impact speed, then reuse the
// surface impulse model. Preserve the seam orientation at each change of axis.
function spinPhases(trajectory: ResolvedTrajectory) {
  const { intent, resolved, launchVelocity, samples } = trajectory;
  let omega = spinVector({ ...intent, spinRateRpm: resolved.spinRateRpm }, launchVelocity);
  const phases: SpinPhase[] = [];
  let orientation = new THREE.Quaternion();
  const append = (start: number) => {
    const axis = new THREE.Vector3(omega.x, omega.y, omega.z);
    phases.push({ start, speed: axis.length(), axis: axis.normalize(), orientation });
  };
  append(0);
  let index = 0;
  for (const event of trajectory.events ?? []) {
    if (event.type !== 'bounce' && event.type !== 'second-bounce') continue;
    while (index + 1 < samples.length && samples[index + 1].time < event.time) index++;
    const incoming = samples[index];
    if (!incoming || incoming.time >= event.time) continue;
    const velocity = new THREE.Vector3().copy(incoming.velocity);
    velocity.y -= 9.81 * (event.time - incoming.time);
    velocity.setLength(event.speedKmh / 3.6);
    orientation = new THREE.Quaternion();
    poseAt(orientation, phases[phases.length - 1], event.time);
    omega = resolveCourtBounce(velocity, omega, SURFACE_PROFILES[intent.surface]).spin;
    append(event.time);
  }
  return phases;
}

const spins = new WeakMap<ResolvedTrajectory, SpinPhase[]>();
export function orientBall(ball: THREE.Mesh, trajectory: ResolvedTrajectory, time: number) {
  let phases = spins.get(trajectory);
  if (!phases) {
    phases = spinPhases(trajectory);
    spins.set(trajectory, phases);
  }
  let index = phases.length - 1;
  while (index > 0 && phases[index].start > time) index--;
  poseAt(ball.quaternion, phases[index], time);
}
