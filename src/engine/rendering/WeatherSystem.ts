import * as THREE from 'three';
import { windVelocityFromEnvironment, type EnvironmentConfiguration } from '../../domain/environment';
import { roofOpenings } from './venueSections';

const DROP_COUNT = 1800;
export class WeatherSystem {
  readonly rain: THREE.LineSegments;
  private readonly material: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    const count = DROP_COUNT;
    const positions = new Float32Array(count * 2 * 3);
    const tips = new Float32Array(count * 2);
    let state = 0x51f15e;
    const random = () => {
      state = Math.imul(state ^ (state >>> 15), 1 | state);
      state ^= state + Math.imul(state ^ (state >>> 7), 61 | state);
      return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
    };
    for (let index = 0; index < count; index += 1) {
      const x = random(), y = random(), z = random();
      const offset = index * 6;
      // Both ends share a birth time so streaks never span two rain cycles.
      positions.set([x, y, z, x, y, z], offset);
      tips[index * 2] = 0;
      tips[index * 2 + 1] = .012 + random() * .023;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('rainTip', new THREE.BufferAttribute(tips, 1));
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        time: { value: 0 },
        intensity: { value: 0 },
        wind: { value: new THREE.Vector2() },
        opening: { value: new THREE.Vector4() },
      },
      vertexShader: `
        uniform float time;
        uniform float intensity;
        uniform vec2 wind;
        uniform vec4 opening;
        attribute float rainTip;
        varying float vRainAlpha;
        void main() {
          float seed = fract(position.x * 17.67 + position.y * 4.74);
          // Intensity changes density and opacity. Changing speed halfway
          // through a shower would also move every drop's birth time.
          float speed = 6.5 + seed * 3.;
          float cycle = position.y + time * speed / opening.w;
          float age = max(0., fract(cycle) * opening.w / speed - rainTip);
          vec2 site = fract(position.xz + floor(cycle) * vec2(.618034, .414214));
          vec3 p;
          p.y = opening.w - speed * age;
          p.xz = (site - .5) * opening.xy + vec2(0., opening.z);
          // Wind weakens as the drops descend into the sheltered bowl.
          p.xz += wind * age * (.38 - .16 * speed * age / opening.w);
          float range = distance(cameraPosition, p);
          float distanceFade = smoothstep(.55, 2.3, range) * (1. - smoothstep(16., 48., range));
          vRainAlpha = (.095 + .26 * intensity) * (.38 + .62 * seed)
            * distanceFade * (1. - rainTip * 22.);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `varying float vRainAlpha; void main() { gl_FragColor = vec4(0.72, 0.84, 0.92, vRainAlpha); }`,
    });
    this.rain = new THREE.LineSegments(geometry, this.material);
    this.rain.name = 'procedural-wind-driven-rain';
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);
  }

  apply(configuration: EnvironmentConfiguration): void {
    const opening = (configuration.arenaStyle && roofOpenings[configuration.arenaStyle]) ?? roofOpenings[configuration.venue];
    const active = opening && configuration.weather === 'rain' && configuration.weatherIntensity > 0;
    this.rain.visible = !!active;
    this.rain.geometry.setDrawRange(0, active ? 2 * Math.floor(DROP_COUNT * configuration.weatherIntensity) : 0);
    if (!active) return;
    (this.material.uniforms.opening!.value as THREE.Vector4).set(...opening);
    this.material.uniforms.intensity!.value = configuration.weatherIntensity;
    const wind = windVelocityFromEnvironment(configuration);
    (this.material.uniforms.wind!.value as THREE.Vector2).set(wind.x, wind.z);
  }

  update(elapsed: number): void {
    this.material.uniforms.time!.value = elapsed;
  }

  dispose(): void {
    this.rain.geometry.dispose();
    this.material.dispose();
  }
}
