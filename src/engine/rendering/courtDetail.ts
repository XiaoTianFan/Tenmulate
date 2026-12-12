import * as THREE from 'three';
import { COURT } from '../../domain/court';
import { spinVector, type ResolvedTrajectory } from '../trajectory/physics';

export function mobileAuto(width: number, touches: number, coarse: boolean) {
  return width < 650 || (touches > 0 && coarse);
}

export function courtRatio(width: number, height: number, preferred: number, compact: boolean) {
  return compact ? Math.min(preferred, Math.sqrt(1_250_000 / Math.max(1, width * height))) : preferred;
}

// One continuous lobed seam on the sphere. Mip filtering keeps the distant
// ball solid. The same height field gives the channel and felt a tactile edge.
export function feltMap() {
  const w = 256, h = 128;
  const bytes = new Uint8Array(w * h * 4);
  let state = 913;
  for (let y = 0; y < h; y++) {
    const latitude = ((y + .5) / h - .5) * Math.PI;
    for (let x = 0; x < w; x++) {
      const angle = (x + .5) / w * Math.PI * 2;
      const slope = 1.72 * Math.cos(2 * angle);
      const distance = Math.abs(latitude - .86 * Math.sin(2 * angle))
        / Math.sqrt(1 + slope * slope / Math.max(.1, Math.cos(latitude) ** 2));
      const channel = 1 - THREE.MathUtils.smoothstep(distance, .026, .063);
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      const fiber = 232 + (state >>> 28);
      const i = (y * w + x) * 4;
      bytes[i] = fiber - 55 * channel;
      bytes[i + 1] = fiber - 42 * channel;
      bytes[i + 2] = fiber;
      bytes[i + 3] = 255;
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

const spins = new WeakMap<ResolvedTrajectory, { axis: THREE.Vector3; speed: number }>();
export function orientBall(ball: THREE.Mesh, trajectory: ResolvedTrajectory, time: number) {
  let spin = spins.get(trajectory);
  if (!spin) {
    const omega = spinVector({ ...trajectory.intent, spinRateRpm: trajectory.resolved.spinRateRpm }, trajectory.launchVelocity);
    const axis = new THREE.Vector3(omega.x, omega.y, omega.z);
    spin = { speed: axis.length(), axis: axis.normalize() };
    spins.set(trajectory, spin);
  }
  ball.quaternion.setFromAxisAngle(spin.axis, time * spin.speed);
}

// One transparent batch for local occlusion, including halls without a sun.
export class ContactShadows {
  private readonly plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: `
      varying vec2 local;
      varying float strength;
      void main() {
        local = uv * 2.0 - 1.0;
        strength = instanceMatrix[1][1];
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 local;
      varying float strength;
      void main() {
        float falloff = max(0., 1. - dot(local, local));
        gl_FragColor = vec4(.015,.022,.035, strength * falloff * falloff);
      }`,
  });
  readonly mesh = new THREE.InstancedMesh(this.plane, this.material, 32);
  private readonly matrix = new THREE.Matrix4();
  private readonly point = new THREE.Vector3();
  private feet: THREE.Object3D[] = [];

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
  }

  bind(group: THREE.Group) {
    this.feet = ['foot_l', 'foot_r'].flatMap(name => group.getObjectByName(name) ?? []);
  }

  private add(p: THREE.Vector3, w: number, d: number, strength: number) {
    if (strength < .012 || this.mesh.count >= this.mesh.instanceMatrix.count) return;
    this.matrix.makeScale(w, strength, d).setPosition(p.x, .004, p.z);
    this.mesh.setMatrixAt(this.mesh.count++, this.matrix);
  }

  update(opponent: THREE.Group, balls: THREE.Mesh[]) {
    this.mesh.count = 0;
    if (opponent.visible) {
      this.add(opponent.position, 1.55, .95, .17);
      for (const foot of this.feet) {
        foot.getWorldPosition(this.point);
        const lift = Math.max(0, this.point.y - .09);
        this.add(this.point, .34 + lift, .52 + lift, .43 / (1 + 14 * lift));
      }
    }
    for (const ball of balls) {
      if (!ball.visible) continue;
      const height = Math.max(0, ball.position.y - COURT.ballRadius);
      const size = .15 * ball.scale.x + .24 * height;
      this.add(ball.position, size, size, .56 / (1 + height * 6));
    }
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// World-space wear spans the separate apron and court meshes. The mip chain
// removes subpixel grit at grazing angles without a screen-space post pass.
export function dressSurface(material: THREE.MeshStandardMaterial, surface: 'grass' | 'clay' | 'hard') {
  if (material.userData.courtDetail) return;
  material.userData.courtDetail = true;
  if (material.map) material.map.anisotropy = 4;
  const bytes = new Uint8Array(128 * 128);
  let state = 955;
  for (let i = 0; i < bytes.length; i++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    bytes[i] = state >>> 24;
  }
  const noise = new THREE.DataTexture(bytes, 128, 128, THREE.RedFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.generateMipmaps = true;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.magFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  material.addEventListener('dispose', () => noise.dispose());
  const tint = surface === 'grass' ? 'vec3(.40,.235,.078)' : surface === 'clay'
    ? 'diffuseColor.rgb * vec3(1.38,1.51,1.62)' : 'diffuseColor.rgb * vec3(1.34,1.21,1.12)';
  material.customProgramCacheKey = () => 'court-detail-' + surface;
  material.onBeforeCompile = shader => {
    shader.uniforms.courtNoise = { value: noise };
    shader.vertexShader = 'varying vec2 courtPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncourtPoint = (modelMatrix * vec4(position, 1.)).xz;');
    shader.fragmentShader = 'varying vec2 courtPoint; uniform sampler2D courtNoise;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float grain = texture2D(courtNoise, courtPoint * .68).r - .5;
        float scuff = texture2D(courtNoise, courtPoint * vec2(.031,.13)).r;
        float mottle = texture2D(courtNoise, courtPoint * .012).r;
        vec2 offset = vec2(courtPoint.x * .21, (abs(courtPoint.y) - 12.12) * .86);
        float wear = (1. - smoothstep(.0, 1.48, dot(offset,offset))) * (.12 + .46 * scuff + .32 * mottle);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${tint}, wear);
        diffuseColor.rgb *= 1. + .26 * grain + .09 * (mottle - .5);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + .12 * grain - .16 * wear + .09 * (mottle - .5), .25, 1.);`);
  };
}
