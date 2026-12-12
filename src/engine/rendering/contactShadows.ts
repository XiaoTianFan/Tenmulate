import * as THREE from 'three';
import { COURT } from '../../domain/court';

// Mobile keeps architecture in the shadow map. Project the pose's major
// segments onto the court instead of rendering a new depth pass per frame.
// Use the same batch for local occlusion in halls and under covered roofs.
const segments = [
  ['pelvis', 'spine_03', .20], ['spine_03', 'neck_01', .21], ['neck_01', 'Head', .125],
  ['thigh_l', 'calf_l', .101], ['thigh_r', 'calf_r', .101],
  ['calf_l', 'foot_l', .072], ['calf_r', 'foot_r', .072],
  ['upperarm_l', 'lowerarm_l', .069], ['upperarm_r', 'lowerarm_r', .069],
  ['lowerarm_l', 'hand_l', .052], ['lowerarm_r', 'hand_r', .052],
  ['hand_r', 'RacketContact', .023], ['RacketContact', 'RacketContact', .13],
] as const;

export class ContactShadows {
  private readonly plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly material = new THREE.ShadowMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  readonly mesh = new THREE.InstancedMesh(this.plane, this.material, 64);
  private readonly matrix = new THREE.Matrix4();
  private readonly point = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private feet: THREE.Object3D[] = [];
  private readonly limbs: [THREE.Object3D, THREE.Object3D, number][] = [];
  private slopeX = 0;
  private slopeZ = 0;
  private sunStrength = 0;
  private poseStrength = 0;
  private fixtureStrength = 0;

  constructor() {
    this.mesh.name = 'Court contact and projected shadows';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = -1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    // The unit plane has y=0, so column 1 can also carry instance opacity
    // and the type of light. Sample the existing roof shadow only for sun.
    this.material.customProgramCacheKey = () => 'court-projection-v1';
    this.material.onBeforeCompile = shader => {
      const varyings = 'varying vec2 local; varying float strength; varying float sourceType;\n';
      // The spare matrix column carries metadata. Keep the shadow bias
      // aligned to the court normal instead of transforming it by that column.
      shader.vertexShader = varyings + shader.vertexShader
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
        .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        local = uv * 2.0 - 1.0;
        strength = instanceMatrix[1].y;
        sourceType = instanceMatrix[1].x;`);
      shader.fragmentShader = varyings + shader.fragmentShader.replace(
        'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', `
        float r2 = dot(local,local);
        float f = max(0., 1. - r2);
        float mask = f * f;
        if (sourceType > .5) {
          mask = (1. - smoothstep(.32, 1., r2)) * getShadowMask();
        }
        gl_FragColor = vec4(.003, .006, .012, strength * mask);`);
    };
  }

  setLighting(sun: THREE.DirectionalLight, fixtureScale: number) {
    const p = sun.position;
    const height = p.y / Math.max(1, p.length());
    this.slopeX = -p.x / Math.max(1, p.y);
    this.slopeZ = -p.z / Math.max(1, p.y);
    this.sunStrength = sun.visible && !sun.shadow.autoUpdate
      ? .44 * THREE.MathUtils.smoothstep(height, .18, .42) * Math.min(1, sun.intensity / 3.5) : 0;
    // Overhead sunlight projects the head, trunk and legs into nearly the
    // same footprint. Compensate for overlapping alpha in the single draw.
    this.poseStrength = this.sunStrength * (.74 - .51 * THREE.MathUtils.smoothstep(height, .6, 1));
    this.fixtureStrength = fixtureScale * .105;
  }

  bind(group: THREE.Group) {
    this.feet = ['foot_l', 'foot_r'].flatMap(name => group.getObjectByName(name) ?? []);
    this.limbs.length = 0;
    for (const [from, to, radius] of segments) {
      const a = group.getObjectByName(from), b = group.getObjectByName(to);
      if (a && b) this.limbs.push([a, b, radius]);
    }
  }

  private add(x: number, z: number, w: number, d: number, strength: number, sun = false, cos = 1, sin = 0) {
    if (strength < .012 || this.mesh.count >= this.mesh.instanceMatrix.count) return;
    this.matrix.set(
      w * cos, Number(sun), -d * sin, x,
      0, strength, 0, .004,
      w * sin, 0, d * cos, z,
      0, 0, 0, 1,
    );
    this.mesh.setMatrixAt(this.mesh.count++, this.matrix);
  }

  private project(x: number, z: number, level: number, direct: boolean) {
    for (const [a, b, radius] of this.limbs) {
      const start = this.point.setFromMatrixPosition(a.matrixWorld);
      const end = this.end.setFromMatrixPosition(b.matrixWorld);
      const ax = start.x + start.y * x, az = start.z + start.y * z;
      const dx = end.x + end.y * x - ax, dz = end.z + end.y * z - az;
      const length = Math.sqrt(dx * dx + dz * dz);
      const blur = (direct ? .019 : .09) * (start.y + end.y);
      const diameter = radius * 2.4 + blur;
      this.add(ax + dx * .5, az + dz * .5, length + diameter, diameter,
        level * (a === b ? .38 : 1), direct, length ? dx / length : 1, length ? dz / length : 0);
    }
  }

  update(opponent: THREE.Group, balls: THREE.Mesh[]) {
    this.mesh.count = 0;
    if (opponent.visible) {
      this.add(opponent.position.x, opponent.position.z, 1.55, .95, .12);
      // OpponentRig updates world matrices after IK. Read them directly to
      // avoid repeatedly walking the skeleton from the root on every frame.
      for (const foot of this.feet) {
        this.point.setFromMatrixPosition(foot.matrixWorld);
        const lift = Math.max(0, this.point.y - .09);
        this.add(this.point.x, this.point.z, .34 + lift, .52 + lift, .43 / (1 + 14 * lift));
      }
      if (this.poseStrength > .01) this.project(this.slopeX, this.slopeZ, this.poseStrength, true);
      if (this.fixtureStrength > .01) {
        this.project(.49, .31, this.fixtureStrength, false);
        this.project(-.49, .31, this.fixtureStrength, false);
      }
    }
    for (const ball of balls) {
      if (!ball.visible) continue;
      const {x, y, z} = ball.position;
      const height = Math.max(0, y - COURT.ballRadius);
      const size = .15 * ball.scale.x + .24 * height;
      this.add(x, z, size, size, .56 / (1 + height * 6));
      if (this.sunStrength > .01) {
        const diameter = .11 * ball.scale.x + .014 * height;
        this.add(x + y * this.slopeX, z + y * this.slopeZ, diameter, diameter,
          this.sunStrength / (1 + height * .23), true);
      }
    }
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
