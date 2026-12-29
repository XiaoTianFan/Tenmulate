import * as THREE from 'three';
import { readRoomMap } from './roomMap';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { isIndoorArenaStyle, windVelocityFromEnvironment, type EnvironmentConfiguration, type IndoorArenaStyle, type SceneDefinition } from '../../domain/environment';
import { resolveVenueLighting } from './venueLighting';
import { configureSky, createCloudField, installClouds } from './skyClouds';

const indoorWash = {
  'indoor-finals': { fog: 0x0a1340, distance: 115, upper: 0x93baff, lower: 0x52669c },
  'london-indoor': { fog: 0x050a19, distance: 99, upper: 0x859bc5, lower: 0x444764 },
  'basel-indoor': { fog: 0x0a0a11, distance: 92, upper: 0x9297a6, lower: 0x555461 },
  'paris-indoor': { fog: 0x090b14, distance: 103, upper: 0xa5b6c0, lower: 0x454454 },
  'harbour-arena': { fog: 0x6b849a, distance: 152, upper: 0xe1ebf7, lower: 0x8f92a6 },
  'vienna-indoor': { fog: 0x090e2d, distance: 106, upper: 0xa2baf8, lower: 0x475581 },
  'rotterdam-indoor': { fog: 0x050c11, distance: 99, upper: 0xa0bcba, lower: 0x655863 },
  'iberian-indoor': { fog: 0x5c5364, distance: 132, upper: 0xe6e5ef, lower: 0x937587 },
  'adelaide-hard': { fog: 0x8a9eba, distance: 165, upper: 0xe4edf5, lower: 0x959baa },
  'riverbank-arena': { fog: 0x809ab4, distance: 166, upper: 0xe6e9f3, lower: 0xa39da6 },
  'steppe-indoor': { fog: 0x101226, distance: 104, upper: 0xb8c2ee, lower: 0x868592 },
  'arch-indoor': { fog: 0x03081a, distance: 112, upper: 0x7193cb, lower: 0x545163 },
  'nordic-indoor': { fog: 0x19221b, distance: 113, upper: 0xfff3dd, lower: 0x857b60 },
  'nordic-charcoal': { fog: 0x19221b, distance: 113, upper: 0xfff3dd, lower: 0x857b60 },
  'bluff-indoor': { fog: 0x1e2f3a, distance: 123, upper: 0xe8edf8, lower: 0x918d83 },
  'valley-indoor': { fog: 0x09141c, distance: 113, upper: 0x7196ab, lower: 0x474039 },
  'pavilion-indoor': { fog: 0x12121c, distance: 105, upper: 0xb2b8ce, lower: 0x735843 },
  'exhibition-black': { fog: 0x08090f, distance: 105, upper: 0xaaa6b0, lower: 0x50505c },
  'neva-indoor': { fog: 0x121d32, distance: 124, upper: 0xc6d0ef, lower: 0x76778d },
  'milan-indoor': { fog: 0x060f2b, distance: 106, upper: 0x90acf7, lower: 0x505a75 },
  'lake-indoor': { fog: 0x241617, distance: 117, upper: 0xe6ded4, lower: 0x827466 },
  'lake-clay': { fog: 0x281817, distance: 115, upper: 0xe8dfda, lower: 0x816358 },
  'antwerp-indoor': { fog: 0x111726, distance: 111, upper: 0xd8e6f9, lower: 0x7d8390 },
  'marseille-indoor': { fog: 0x13131d, distance: 107, upper: 0xe4ebf7, lower: 0x867f77 },
  'metz-indoor': { fog: 0x0e1032, distance: 103, upper: 0xdde4fd, lower: 0x8a7d86 },
  'sofia-indoor': { fog: 0x15162a, distance: 133, upper: 0xd9e8ff, lower: 0x6b7796 },
  'cologne-indoor': { fog: 0x060920, distance: 113, upper: 0xe0ebfb, lower: 0x66738a },
  'malaga-indoor': { fog: 0x0c151e, distance: 126, upper: 0xdaeefa, lower: 0x687f88 },
  'belgrade-indoor': { fog: 0x251e24, distance: 134, upper: 0xf7f5ed, lower: 0x927d74 },
  'nis-indoor': { fog: 0x242438, distance: 128, upper: 0xf0efff, lower: 0x848293 },
  'trier-indoor': { fog: 0x201f20, distance: 125, upper: 0xf7f3ed, lower: 0x827e75 },
  'glasgow-indoor': { fog: 0x162338, distance: 126, upper: 0xe7f2ff, lower: 0x6f838c },
  'birmingham-indoor': { fog: 0x251d1a, distance: 126, upper: 0xffefdf, lower: 0x887870 },
  'seville-04': { fog: 0xa7a39e, distance: 223, upper: 0xf3e9dd, lower: 0xa28670 },
  'seville-11': { fog: 0xa5aba7, distance: 220, upper: 0xebecee, lower: 0x917868 },
} satisfies Record<IndoorArenaStyle, { fog: number; distance: number; upper: number; lower: number }>;

export class DynamicSkySystem {
  readonly sky = new Sky();
  private clouds: THREE.DataTexture | null = null;
  private readonly cloudOffset = new THREE.Vector2();
  private readonly drift = new THREE.Vector2();
  private lastTime: number | null = null;
  private readonly environmentScene = new THREE.Scene();
  private readonly environmentSky = new Sky();
  private pmrem: THREE.PMREMGenerator | null;
  private environmentTarget: THREE.WebGLRenderTarget | null = null;
  private indoorEnvironment: THREE.WebGLRenderTarget | Awaited<ReturnType<typeof readRoomMap>> | null = null;
  private roomRequest?: AbortController;
  private changedAt = 0;
  private dirty = false;
  private size: 128 | 256 = 256;
  private skyKey = '';

  releaseTargets() {
    this.cancelRoomRequest();
    this.pmrem?.dispose();
    this.pmrem = null;
    // Detach the buffers from both passes before WebGL restores a context.
    this.sky.geometry.dispose();
    this.environmentSky.geometry.dispose();
    this.clouds?.dispose();
    this.indoorEnvironment?.dispose();
    this.indoorEnvironment = null;
    this.environmentTarget?.dispose();
    this.environmentTarget = null;
    this.scene.environment = null;
    this.dirty = true;
  }

  restore(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    if (this.clouds) this.clouds.needsUpdate = true;
    if (!this.sky.visible) this.applyRoom();
  }

  setCompact(compact: boolean) {
    const size = compact ? 128 : 256;
    if (this.size === size) return;
    this.cancelRoomRequest();
    this.size = size;
    this.dirty = true;
    if (this.indoorEnvironment && !this.sky.visible) {
      this.applyRoom();
    }
  }

  private cancelRoomRequest() {
    this.roomRequest?.abort();
    this.roomRequest = undefined;
  }

  // Opportunistic only. Never wait for this fetch after the court and
  // model are ready. Offline clients retain the exact local GPU path.
  warmRoom() {
    if (this.sky.visible || this.roomRequest || this.indoorEnvironment?.width === this.size * 3 ||
      !this.pmrem || typeof DecompressionStream === 'undefined' || THREE.REVISION !== '185') return;
    const request = new AbortController();
    this.roomRequest = request;
    void readRoomMap(this.size, request.signal).then(map => {
      if (request !== this.roomRequest || this.sky.visible) return map.dispose();
      this.indoorEnvironment?.dispose();
      this.indoorEnvironment = map;
      this.scene.environment = map.texture;
    }).catch(() => {
      // update() builds the same probe with Three if the map is unavailable.
    }).finally(() => {
      if (this.roomRequest === request) this.roomRequest = undefined;
    });
  }

  private applyRoom() {
    this.cancelRoomRequest();
    // A venue can change while the context is lost. Wait for restore
    // before caching the result of a GPU pass.
    if (!this.pmrem) return;
    if (!this.indoorEnvironment || this.indoorEnvironment.width !== this.size * 3) {
      this.indoorEnvironment?.dispose();
      const room = new RoomEnvironment();
      this.indoorEnvironment = this.pmrem.fromScene(room, .035, .1, 100, { size: this.size });
      room.dispose();
    }
    this.scene.environment = this.indoorEnvironment.texture;
  }

  constructor(
    private readonly scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    private readonly sun: THREE.DirectionalLight,
    private readonly hemisphere: THREE.HemisphereLight,
  ) {
    this.sky.name = 'dynamic-physical-sky';
    // Sky vertices sit at the far depth. Opaque court/stadium depth can reject
    // their expensive cloud shading; transparent nets/weather still follow it.
    this.sky.renderOrder = 10_000;
    this.sky.scale.setScalar(380);
    this.sky.visible = false;
    this.environmentSky.scale.setScalar(120);
    this.environmentScene.add(this.environmentSky);
    this.scene.add(this.sky);
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  apply(configuration: EnvironmentConfiguration, definition: SceneDefinition): void {
    const state = resolveVenueLighting(configuration);
    const { outdoor, cloud, rain, golden, daylight } = state;
    this.sky.visible = outdoor;
    this.sun.visible = state.sunIntensity > 0;
    this.sun.intensity = state.sunIntensity;
    // Three keeps inactive lights' render targets alive. Free the outdoor
    // colour and depth textures before allocating a hall or a night probe.
    // In cached-shadow mode the first daylight frame needs an explicit bake.
    const shadow = this.sun.shadow;
    if (!this.sun.visible && shadow.map) {
      shadow.map.dispose();
      shadow.map = null;
      shadow.needsUpdate = true;
    }
    this.hemisphere.visible = true;
    this.hemisphere.intensity = state.hemisphereIntensity;
    this.scene.environmentIntensity = state.environmentIntensity * configuration.lightIntensity;
    if (!outdoor) {
      // Defer the first GPU convolution until the first visible draw.
      // Doing this during setup stalls both player and venue downloads.
      this.scene.environment = this.indoorEnvironment?.width === this.size * 3 ? this.indoorEnvironment.texture : null;
      this.scene.background = new THREE.Color(definition.background);
      const warm = configuration.lighting === 'indoor-warm';
      this.scene.fog = new THREE.Fog(warm ? 0x8f826d : 0x788995, 15, definition.fogFar * 2.35);
      this.hemisphere.color.setHex(0xe4edfa);
      this.hemisphere.groundColor.setHex(warm ? 0x826f57 : 0x717578);
      if (isIndoorArenaStyle(configuration.arenaStyle)) {
        const wash = indoorWash[configuration.arenaStyle];
        const openSides = configuration.arenaStyle === 'riverbank-arena' || configuration.arenaStyle === 'adelaide-hard'
          || configuration.arenaStyle === 'seville-04' || configuration.arenaStyle === 'seville-11';
        this.scene.background = new THREE.Color(openSides ? 0xb4c9dc : 0x050920);
        this.scene.fog = new THREE.Fog(wash.fog, 28, wash.distance);
        this.hemisphere.color.setHex(wash.upper);
        this.hemisphere.groundColor.setHex(wash.lower);
      }
      return;
    }

    this.cancelRoomRequest();
    this.scene.background = null;
    // Restore the outdoor cache immediately when leaving a hall. Wind and
    // audience changes do not require a costly sky convolution.
    this.scene.environment = this.environmentTarget?.texture ?? null;
    const elevation = state.elevation;
    const azimuth = configuration.lightDirection;
    const sunPosition = new THREE.Vector3().setFromSphericalCoords(
      1,
      THREE.MathUtils.degToRad(90 - elevation),
      THREE.MathUtils.degToRad(azimuth),
    );
    if (!this.clouds) {
      this.clouds = createCloudField();
      installClouds(this.sky, this.clouds, this.cloudOffset, false);
      installClouds(this.environmentSky, this.clouds, this.cloudOffset, true);
    }
    configureSky(this.sky, sunPosition, state);
    const probeGain = configureSky(this.environmentSky, sunPosition, state);
    this.scene.environmentIntensity *= probeGain;
    // ~10 km per tile. Light high-altitude drift persists above still courts.
    const wind = windVelocityFromEnvironment(configuration);
    this.drift.set((wind.x + 1.8) * .0001, (wind.z - .8) * .0001);
    // Keep the complete stadium in front of the shadow camera at low angles.
    this.sun.position.copy(sunPosition).multiplyScalar(150);
    this.sun.target.position.set(0, 0, 0);
    this.sun.color.setHex(0xfff5e8).lerp(new THREE.Color(0xffb477), golden * (1 - cloud))
      .lerp(new THREE.Color(0xd6e3f4), cloud);
    this.hemisphere.color.setHex(0xe0efff).lerp(new THREE.Color(0xe8eef3), cloud)
      .lerp(new THREE.Color(0xbacedf), 1 - daylight);
    const ground = configuration.arenaStyle === 'blue-clay' ? 0x7292b8
      : configuration.venue === 'clay-sunset-arena' ? 0xc59278
      : configuration.venue === 'grass-center-court' ? 0x99a378 : 0x8b9fb3;
    this.hemisphere.groundColor.setHex(ground).lerp(new THREE.Color(0x89909c), 1 - daylight);
    const fogColor = new THREE.Color(0x9fb6c3)
      .lerp(new THREE.Color(0xe4af80), golden * .78)
      .lerp(new THREE.Color(0xacb8bf), cloud)
      .lerp(new THREE.Color(0x7a8892), rain)
      .lerp(new THREE.Color(0x485b77), 1 - daylight);
    // Clear air contributes about 5% at a 90 m sightline across the bowl.
    // At night, scattered light from the banks lifts the darkest upper tier.
    const haze = cloud * (.44 + .56 * rain);
    const visibility = THREE.MathUtils.lerp(1.84 + 1.76 * daylight, 1.55, haze);
    this.scene.fog = new THREE.Fog(fogColor, definition.fogNear * (.28 - .15 * haze), definition.fogFar * visibility);
    const key = [cloud, rain, elevation, daylight ? azimuth : 0].join('/');
    if (this.skyKey !== key) {
      this.skyKey = key;
      this.dirty = true;
      this.changedAt = performance.now();
    }
  }

  update(now: number): void {
    const elapsed = Math.max(0, now - (this.lastTime ?? now)) * .001;
    this.lastTime = now;
    if (!this.sky.visible) {
      if (this.indoorEnvironment?.width !== this.size * 3) this.applyRoom();
      return;
    }
    // Integrating displacement avoids cloud jumps when wind controls change.
    this.cloudOffset.addScaledVector(this.drift, elapsed);
    // Debounce slider edits only when the previous reflection is usable.
    if (!this.pmrem || !this.dirty || (this.environmentTarget && now - this.changedAt < 120)) return;
    this.environmentTarget?.dispose();
    this.environmentTarget = this.pmrem.fromScene(this.environmentScene, 0, 0.1, 200, { size: this.size });
    this.scene.environment = this.environmentTarget.texture;
    this.dirty = false;
  }

  dispose(): void {
    this.releaseTargets();
    this.clouds = null;
    this.sky.material.dispose();
    this.environmentSky.material.dispose();
  }
}
