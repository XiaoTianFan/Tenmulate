import * as THREE from 'three';
import { COURT } from '../../domain/court';

// Mobile keeps architecture in the shadow map. Project the pose's major
// segments onto the court instead of rendering a new depth pass per frame.
// Use the same batch for local occlusion in halls and under covered roofs.
const segments = [
  ['pelvis', 'spine_03', .169], ['spine_03', 'neck_01', .195], ['neck_01', 'Head', .114],
  ['thigh_l', 'calf_l', .101], ['thigh_r', 'calf_r', .101],
  ['calf_l', 'foot_l', .072], ['calf_r', 'foot_r', .072],
  ['foot_l', 'ball_leaf_l', .066], ['foot_r', 'ball_leaf_r', .066],
  ['upperarm_l', 'lowerarm_l', .069], ['upperarm_r', 'lowerarm_r', .069],
  ['lowerarm_l', 'hand_l', .052], ['lowerarm_r', 'hand_r', .052],
  ['upperarm_l', 'upperarm_r', .11], ['thigh_l', 'thigh_r', .113],
  ['hand_l', 'index_01_l', .047], ['hand_r', 'TennisRacket', .045],
] as const;

type Fixture = {
  source: THREE.Vector3;
  axis: THREE.Vector3;
  outer: number;
  inner: number;
  inverseRangeSquared: number;
  power: number;
  weight: number;
};

export class ContactShadows {
  private readonly plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly material = new THREE.ShadowMaterial({
    transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  // The largest pose uses the sun, four lamp banks and three sole contacts
  // per shoe. Reserve space for overlapping practice balls in the same draw.
  readonly mesh = new THREE.InstancedMesh(this.plane, this.material, 128);
  private readonly matrix = new THREE.Matrix4();
  private readonly bodyBounds = { value: new THREE.Vector4() };
  private readonly bodyLines = { value: new Float32Array(segments.length * 4) };
  private readonly bodyScale = { value: new Float32Array(segments.length * 2) };
  private readonly upload = { start: 0, count: 0 };
  private readonly point = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly edge = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly radii = new THREE.Vector3();
  private hoop?: THREE.Mesh;
  private head?: THREE.Object3D;
  private readonly feet: [THREE.Object3D, THREE.Object3D | undefined][] = [];
  private pelvis?: THREE.Object3D;
  private readonly limbs: [THREE.Object3D, THREE.Object3D, number][] = [];
  private fixtures: Fixture[] = [];
  private slopeX = 0;
  private slopeZ = 0;
  private sunStrength = 0;
  private fixtureStrength = 0;
  private stretch = 1;
  private cos = 1;
  private sin = 0;

  constructor() {
    this.mesh.name = 'Court contact and projected shadows';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = -1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    // The unit plane has y=0, so column 1 can also carry instance opacity
    // and the type of light. Sample the existing roof shadow only for sun.
    this.material.customProgramCacheKey = () => 'court-projection-v2';
    this.material.onBeforeCompile = shader => {
      const varyings = 'varying vec2 local; varying vec3 profile;\n';
      // The spare matrix column carries metadata. Keep the shadow bias
      // aligned to the court normal instead of transforming it by that column.
      shader.vertexShader = varyings + shader.vertexShader
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
        .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        local = uv * 2.0 - 1.0;
        profile = instanceMatrix[1].xyz;`);
      // Evaluate one continuous silhouette within its tight bounds. The
      // minimum distance to the bones prevents elbows and knees from
      // darkening twice. UV.y runs opposite +Z on the rotated plane.
      shader.uniforms.bodyBounds = this.bodyBounds;
      shader.uniforms.bodyLines = this.bodyLines;
      shader.uniforms.bodyScale = this.bodyScale;
      shader.fragmentShader = varyings + `
        uniform vec4 bodyBounds;
        uniform vec4 bodyLines[${segments.length}];
        uniform vec2 bodyScale[${segments.length}];

        float projectedBody() {
          vec2 p = bodyBounds.xy + bodyBounds.zw * vec2(local.x, -local.y);
          float d2 = 1.;
          for (int i = 0; i < ${segments.length}; i++) {
            if (float(i) + .5 > profile.z) break;
            vec4 span = bodyLines[i];
            vec2 scale = bodyScale[i];
            vec2 delta = p - span.xy;
            delta -= span.zw * clamp(dot(delta, span.zw) * scale.x, 0., 1.);
            d2 = min(d2, dot(delta, delta) * scale.y);
          }
          return 1. - smoothstep(.42, 1., d2);
        }
      ` + shader.fragmentShader.replace(
        'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', `
        // Rounded capsule ends stay connected at elbows and knees.
        float joint = 1. - (1. - abs(local.x)) * profile.z;
        float u = max(0., joint);
        float r2 = u * u + local.y * local.y;
        float f = max(0., 1. - r2);
        float mask = f * f;
        if (profile.x > .5) {
          if (profile.x > 2.5) {
            mask = projectedBody();
          } else if (profile.x > 1.5) {
            // A dense rim and translucent string bed share the same quad.
            mask = mix(.13, 1., smoothstep(.44, .72, r2)) * (1. - smoothstep(.78, 1., r2));
          } else {
            mask = 1. - smoothstep(.32, 1., r2);
          }
          if (mask > 0.) mask *= getShadowMask();
        } else if (profile.z > 1.5) {
          mask *= 1. - .42 * smoothstep(-.68, .07, joint);
        }
        vec3 tint = profile.x > .5 ? vec3(.001, .014, .083) : vec3(.004, .008, .016);
        gl_FragColor = vec4(tint, profile.y * mask);`);
    };
  }

  setFixtures(lights: readonly THREE.SpotLight[]) {
    // Capture world-space axes only on a lighting/venue change. No scene
    // traversal or references to retired venue assets during playback.
    this.fixtures = lights.map(light => {
      const source = light.getWorldPosition(new THREE.Vector3());
      return {
        source,
        axis: light.target.getWorldPosition(new THREE.Vector3()).sub(source).normalize(),
        outer: Math.cos(light.angle), inner: Math.cos(light.angle * (1 - light.penumbra)),
        inverseRangeSquared: light.distance > 0 ? 1 / (light.distance * light.distance) : 0,
        power: light.intensity, weight: 0,
      };
    });
  }

  setLighting(sun: THREE.DirectionalLight, fixtureScale: number) {
    const p = sun.position;
    const height = p.y / Math.max(1, p.length());
    this.slopeX = -p.x / Math.max(1, p.y);
    this.slopeZ = -p.z / Math.max(1, p.y);
    const slope = Math.hypot(this.slopeX, this.slopeZ);
    this.stretch = Math.min(3, 1 / Math.max(.1, height));
    this.cos = slope ? this.slopeX / slope : 1;
    this.sin = slope ? this.slopeZ / slope : 0;
    // Cross-lighting fills the solar shadow in the evening.
    this.sunStrength = sun.visible && !sun.shadow.autoUpdate
      ? .67 * THREE.MathUtils.smoothstep(height, .18, .42) * Math.min(1, sun.intensity / 3.5) / (1 + 1.4 * fixtureScale)
      : 0;
    this.fixtureStrength = fixtureScale;
  }

  bind(group: THREE.Group) {
    this.pelvis = group.getObjectByName('pelvis');
    this.head = group.getObjectByName('Head');
    const hoop = group.getObjectByName('RacketHoop');
    this.hoop = hoop instanceof THREE.Mesh ? hoop : undefined;
    if (this.hoop) {
      this.hoop.geometry.computeBoundingBox();
      const box = this.hoop.geometry.boundingBox!;
      box.getCenter(this.center);
      box.getSize(this.radii).multiplyScalar(.5);
    }
    this.feet.length = 0;
    for (const side of ['l', 'r']) {
      const ankle = group.getObjectByName('foot_' + side);
      if (ankle) this.feet.push([ankle, group.getObjectByName('ball_' + side)]);
    }
    this.limbs.length = 0;
    for (const [from, to, radius] of segments) {
      const a = group.getObjectByName(from), b = group.getObjectByName(to);
      if (a && b) this.limbs.push([a, b, radius]);
    }
  }

  private stamp(x: number, z: number, ax: number, az: number, bx: number, bz: number,
    strength: number, type: number, aspect = 1) {
    if (strength < .012 || this.mesh.count >= this.mesh.instanceMatrix.count) return;
    this.matrix.set(
      ax, type, bx, x,
      0, strength, 0, .004,
      az, aspect, bz, z,
      0, 0, 0, 1,
    );
    this.mesh.setMatrixAt(this.mesh.count++, this.matrix);
  }

  private add(x: number, z: number, w: number, d: number, strength: number, sun = false, cos = 1, sin = 0, aspect = 1) {
    this.stamp(x, z, w * cos, w * sin, -d * sin, d * cos, strength, Number(sun), aspect);
  }

  private flatten(point: THREE.Vector3, lamp?: THREE.Vector3) {
    // A finite hall light casts a longer, diverging shadow as the athlete
    // leaves the pool directly below it. Solar rays stay parallel.
    if (lamp) point.lerp(lamp, -point.y / Math.max(.1, lamp.y - point.y));
    else {
      point.x += point.y * this.slopeX;
      point.z += point.y * this.slopeZ;
    }
  }

  private segment(start: THREE.Vector3, end: THREE.Vector3, radius: number, level: number, lamp?: THREE.Vector3) {
    const blur = (lamp ? .068 : .011) * Math.max(0, start.y + end.y);
    this.flatten(start, lamp);
    this.flatten(end, lamp);
    const dx = end.x - start.x, dz = end.z - start.z;
    const length = Math.sqrt(dx * dx + dz * dz);
    const diameter = radius * 2.20 + blur;
    const density = Math.min(1, 3.2 * radius / diameter);
    this.add(start.x + dx * .5, start.z + dz * .5, length + diameter, diameter,
      level * density, !lamp, length ? dx / length : 1, length ? dz / length : 0, 1 + length / diameter);
  }

  private project(level: number, lamp?: THREE.Vector3) {
    if (level < .012) return;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    let index = 0;
    const lines = this.bodyLines.value, scale = this.bodyScale.value;
    for (const [a, b, radius] of this.limbs) {
      const start = this.point.setFromMatrixPosition(a.matrixWorld);
      const end = b === this.head
        ? this.end.set(0, .12, 0).applyMatrix4(b.matrixWorld)
        : this.end.setFromMatrixPosition(b.matrixWorld);
      // A broad lamp produces soft shadows with separate limb falloffs.
      if (lamp) {
        this.segment(start, end, radius, level, lamp);
        continue;
      }
      // In sun-aligned coordinates each projected limb is a capsule. Scale
      // along the ray to account for the ellipse cast by an oblique sun.
      this.flatten(start);
      this.flatten(end);
      const u = (start.x * this.cos + start.z * this.sin) / this.stretch;
      const v = start.z * this.cos - start.x * this.sin;
      const s = (end.x * this.cos + end.z * this.sin) / this.stretch;
      const t = end.z * this.cos - end.x * this.sin;
      const width = radius * 1.04 + .006 * (start.y + end.y);
      u0 = Math.min(u0, u - width, s - width);
      v0 = Math.min(v0, v - width, t - width);
      u1 = Math.max(u1, u + width, s + width);
      v1 = Math.max(v1, v + width, t + width);
      lines[4 * index] = u;
      lines[4 * index + 1] = v;
      lines[4 * index + 2] = s - u;
      lines[4 * index + 3] = t - v;
      scale[2 * index] = 1 / Math.max(.00001, (s - u) ** 2 + (t - v) ** 2);
      scale[2 * index + 1] = 1 / (width * width);
      index++;
    }
    if (index) {
      const u = .5 * (u0 + u1), v = .5 * (v0 + v1);
      const w = (u1 - u0) * this.stretch, h = v1 - v0;
      this.bodyBounds.value.set(u, v, .5 * (u1 - u0), .5 * h);
      this.stamp(u * this.stretch * this.cos - v * this.sin, u * this.stretch * this.sin + v * this.cos,
        w * this.cos, w * this.sin, -h * this.sin, h * this.cos, level, 3, index);
    }
    this.projectRacket(level, lamp);
  }

  private projectRacket(level: number, lamp?: THREE.Vector3) {
    if (!this.hoop) return;
    // The grip-to-center line would extend straight through the strings.
    // End the shaft at the throat, then project the two actual hoop axes.
    const world = this.hoop.matrixWorld;
    const center = this.center;
    const grip = this.point.setFromMatrixPosition(world);
    const base = center.y - 2 * this.radii.y;
    const neck = this.end.set(center.x, base, center.z).applyMatrix4(world);
    this.segment(grip, neck, .016, level * .68, lamp);
    if (lamp) return;
    for (let side = -1; side <= 1; side += 2) {
      const start = this.point.set(center.x, base, center.z).applyMatrix4(world);
      const fork = this.end.set(center.x + side * .62 * this.radii.x, center.y - .79 * this.radii.y, center.z);
      this.segment(start, fork.applyMatrix4(world), .009, level * .68);
    }
    const throat = this.end.set(center.x, center.y - this.radii.y, center.z).applyMatrix4(world);
    this.flatten(throat);
    const c = this.point.copy(center).applyMatrix4(world);
    const edge = this.edge.set(center.x + this.radii.x, center.y, center.z).applyMatrix4(world);
    this.flatten(c);
    this.flatten(edge);
    const ax = 2 * (edge.x - c.x), az = 2 * (edge.z - c.z);
    const bx = 2 * (c.x - throat.x), bz = 2 * (c.z - throat.z);
    const side = ax * bz < az * bx ? -1 : 1;
    this.stamp(c.x, c.z, ax, az, bx * side, bz * side, level * .52, 2);
  }

  private fixtureWeights(x: number, z: number) {
    // Cosine response, inverse square falloff and soft cone as in Three's
    // spot lights. Keep a diffuse floor so fading banks cannot leave ink marks.
    let sum = .85;
    for (const fixture of this.fixtures) {
      const { source, axis, outer, inner, power } = fixture;
      const dx = x - source.x, dz = z - source.z;
      const r2 = Math.max(.01, dx * dx + dz * dz + source.y * source.y);
      const inverse = 1 / Math.sqrt(r2);
      const cone = (dx * axis.x - source.y * axis.y + dz * axis.z) * inverse;
      const range = r2 * fixture.inverseRangeSquared;
      const falloff = Math.max(0, 1 - range * range);
      fixture.weight = power * THREE.MathUtils.smoothstep(cone, outer, inner)
        * source.y * inverse ** 3 * falloff * falloff;
      sum += fixture.weight;
    }
    return this.fixtureStrength / sum;
  }

  update(opponent: THREE.Group, balls: THREE.Mesh[]) {
    this.mesh.count = 0;
    if (opponent.visible) {
      const center = this.pelvis ? this.point.setFromMatrixPosition(this.pelvis.matrixWorld) : opponent.position;
      this.add(center.x, center.z, 1.45, 1.1, .115 / (1 + 3 * Math.max(0, center.y - .9)));
      // OpponentRig updates world matrices after IK. Read them directly to
      // avoid repeatedly walking the skeleton from the root on every frame.
      for (const [ankle, ball] of this.feet) {
        const heel = this.point.setFromMatrixPosition(ankle.matrixWorld);
        const lift = Math.max(0, heel.y - .10);
        const toe = ball ? this.end.setFromMatrixPosition(ball.matrixWorld) : heel;
        const dx = toe.x - heel.x, dz = toe.z - heel.z;
        const length = Math.sqrt(dx * dx + dz * dz);
        const cos = length ? dx / length : 0, sin = length ? dz / length : 1;
        this.add(heel.x, heel.z, .25 + lift, .18 + lift, .56 / (1 + 24 * lift), false, cos, sin, 1.36);
        if (ball) {
          // Ankle and forefoot lift independently on split steps and toe-off.
          const front = Math.max(0, toe.y - .034);
          this.add(toe.x, toe.z, .27 + front, .19 + front, .61 / (1 + 24 * front), false, cos, sin, 1.32);
          this.add(heel.x + dx * .5, heel.z + dz * .5, .48, .30, .19 / (1 + 8 * (front + lift)), false, cos, sin);
        }
      }
      this.project(this.sunStrength);
      if (this.fixtureStrength > .01) {
        const level = .305 * this.fixtureWeights(opponent.position.x, opponent.position.z);
        for (const fixture of this.fixtures) this.project(level * fixture.weight, fixture.source);
      }
    }
    for (const ball of balls) {
      if (!ball.visible) continue;
      const {x, y, z} = ball.position;
      const height = Math.max(0, y - COURT.ballRadius);
      const size = .15 * ball.scale.x + .24 * height;
      this.add(x, z, size, size, .56 / (1 + height * (8 + 9 * height)));
      if (this.sunStrength > .01) {
        const diameter = .093 * ball.scale.x + .016 * height;
        this.add(x + y * this.slopeX, z + y * this.slopeZ, diameter * this.stretch, diameter,
          this.sunStrength * .865 / (1 + height * .23), true, this.cos, this.sin);
      }
      if (this.fixtureStrength > .01 && height < 4) {
        const level = .51 * this.fixtureWeights(x, z) / (1 + 2.8 * height * height);
        const diameter = .13 * ball.scale.x + .13 * height;
        for (const { source, weight } of this.fixtures) {
          if (source.y <= y) continue;
          const scale = y / (source.y - y);
          this.add(x + (x - source.x) * scale, z + (z - source.z) * scale, diameter, diameter, level * weight);
        }
      }
    }
    this.mesh.visible = this.mesh.count > 0;
    if (this.mesh.visible) {
      this.mesh.instanceMatrix.clearUpdateRanges();
      this.upload.count = this.mesh.count * 16;
      this.mesh.instanceMatrix.updateRanges.push(this.upload);
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
