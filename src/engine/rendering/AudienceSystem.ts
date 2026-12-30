import * as THREE from 'three';
import type { ArenaStyle, AudienceOccupancy, VenueId } from '../../domain/environment';
import type { AudienceManifest, VenueVariant } from './VenueAssetManager';
import type { UpperDeck } from './upperDeck';
import { occupiedSeatIndices, seatCoordinateLimit, spectatorPoses, spectatorSection, type SeatPlacement } from './seatedSpectators';

export { occupiedSeatIndices, seatHash, type SeatPlacement } from './seatedSpectators';
export type AudienceState = Readonly<{ status: 'empty' | 'loading' | 'ready' | 'error'; count: number; message?: string }>;
const sectionsPerTier = 12;
const standTint: Record<ArenaStyle, number> = {
  'indoor-finals': 0x284ac0, 'london-indoor': 0x182543, 'petal-stadium': 0xbcc9e3,
  'desert-arena': 0xffffff, 'river-arena': 0xc6d6f5, 'metal-clay': 0x91acbd,
  'roman-clay': 0xb8cbee, 'coastal-clay': 0xe2e8eb,
  'basel-indoor': 0x4f4b54, 'paris-indoor': 0x394358, 'island-arena': 0xfff6e5,
  'canopy-arena': 0xb4d8e8, 'oasis-arena': 0xffeccc,
  'maple-arena': 0xe0ecfa, 'park-arena': 0xf4e6dc, 'diamond-stadium': 0xbdccdf, 'dune-arena': 0xf3e6d7,
  'harbour-arena': 0xd1e3ff, 'vienna-indoor': 0x395ca8, 'rotterdam-indoor': 0x6a8487,
  'pacific-arena': 0xffe5d4, 'garden-clay': 0xf6f2ec, 'canopy-clay': 0xadbcca,
  'metropolitan-open': 0xf3f4f6, 'metropolitan-hard': 0xdce6fc, 'capital-hard': 0xf9eed8,
  'iberian-indoor': 0xc6c4d9, 'blue-clay': 0xa1b4cb,
  'westphalia-grass': 0xdbe2db, 'club-grass': 0xf6f4eb,
  'riverbank-arena': 0xdde3ec, 'steppe-indoor': 0x65678e, 'arch-indoor': 0x335aae,
  'lagoon-arena': 0xffe9d5, 'bay-stadium': 0xf6eee0, 'bay-blue': 0xdce7f2,
  'lotus-stadium': 0xe1e7ec, 'hill-grass': 0xfaf4ec,
  'nordic-indoor': 0x978b78, 'nordic-charcoal': 0x978b78, 'bluff-indoor': 0xbbcbd6,
  'valley-indoor': 0x546f82, 'pavilion-indoor': 0x958381, 'pacific-bowl': 0xf4e3db,
  'adriatic-clay': 0xedeeef, 'bavarian-clay': 0xe6e6e8,
  'exhibition-black': 0x685f6a, 'neva-indoor': 0x9bb5c9, 'milan-indoor': 0x7993ca,
  'lake-indoor': 0xb5a294, 'lake-clay': 0xb4a097,
  'classic-clay': 0xfff5e9, 'melbourne-green': 0xe3eaf1, 'houston-hard': 0xf6ede1,
  'antwerp-indoor': 0xa3b9d7, 'seville-04': 0xe7cbad, 'seville-11': 0xdcc3ac,
  'marseille-indoor': 0xc4c4cb, 'metz-indoor': 0xa8b4f3, 'sofia-indoor': 0xb9bee7,
  'cologne-indoor': 0x899cbd, 'malaga-indoor': 0x9bb5c1,
  'belgrade-indoor': 0xd0c4bd, 'nis-indoor': 0xc7c9e6, 'trier-indoor': 0xcecbc2,
  'glasgow-indoor': 0xaabbdb,
  'birmingham-indoor': 0xd7b8a3, 'madrid-ring': 0xfff1e0, 'valencia-ring': 0xfff3e2,
  'benidorm-clay': 0xfff0dc,
  'buenos-aires-clay': 0xfef6ea, 'estoril-clay': 0xfbf5ee, 'eastbourne-grass': 0xfff6e7,
  'queens-grandstand': 0xe2e8ec,
  'los-angeles-hard': 0xf1f0de, 'sydney-open': 0xf5f1e4, 'adelaide-hard': 0xe7eef6,
  'hill-clay': 0xfaf3e8, 'riviera-clay': 0xfff6ef,
};

export function validateSeatPlacements(value: unknown, expectedCount: number): asserts value is { seats: SeatPlacement[] } {
  const data = value as { version?: number; stride?: number; count?: number; seats?: unknown[] } | null;
  if (!data || data.version !== 1 || data.stride !== 4 || data.count !== expectedCount || !Array.isArray(data.seats)
    || data.seats.length !== expectedCount || expectedCount < 1 || expectedCount > 20000
    || data.seats.some(s => !Array.isArray(s) || s.length !== 4 || s.some(v => typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > seatCoordinateLimit))) {
    throw new Error('Invalid audience seat registration');
  }
}

/** One shared pair of sprite textures for the active venue, instanced in spatial
 * chunks. No Sprite objects, skeletons, per-seat updates or blended sorting. */
export class AudienceSystem {
  readonly group = new THREE.Group();
  state: AudienceState = { status: 'empty', count: 0 };
  private key = '';
  private generation = 0;
  private controller: AbortController | null = null;
  private seats: SeatPlacement[] = [];
  private poses: Uint8Array = new Uint8Array();
  private material: THREE.MeshLambertMaterial | null = null;
  private textures: THREE.Texture[] = [];
  private occupancy: AudienceOccupancy = 'empty';
  private time = { value: 0 };
  private motion = { value: 1 };
  private daylight = { value: 0 };
  private readonly wash = new THREE.Color();
  private shadeStyle?: ArenaStyle;
  private reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  private variant: VenueVariant = 'quality';

  constructor() { this.group.name = 'instanced-seated-audience'; }

  setDaylight(amount: number): void {
    this.daylight.value = amount;
  }

  setStandTint(style?: ArenaStyle): void {
    this.shadeStyle = style;
    this.wash.setHex(style ? standTint[style] : 0xffffff);
    this.material?.color.copy(this.wash);
  }

  releaseTextureUploads(): void {
    for (const texture of this.textures) texture.dispose();
  }

  apply(venue: VenueId, descriptor: AudienceManifest | undefined, occupancy: AudienceOccupancy, variant: VenueVariant,
    ceiling?: number, deck?: UpperDeck): void {
    this.occupancy = occupancy;
    this.variant = variant;
    if (occupancy === 'empty' || !descriptor) {
      if (this.key) this.clear();
      return;
    }
    const shade = deck?.style ?? (this.shadeStyle === 'diamond-stadium' ? this.shadeStyle : '');
    const key = `${venue}:${descriptor.sha256}:${variant}:${ceiling ?? 0}:${shade}`;
    if (key === this.key) {
      if (this.state.status === 'ready' && this.state.count !== occupiedCount(this.seats.length, occupancy)) this.rebuild(venue);
      return;
    }
    this.clear();
    this.key = key;
    this.state = { status: 'loading', count: 0 };
    void this.load(venue, descriptor, variant, ceiling, deck);
  }

  update(elapsed: number): void {
    this.time.value = elapsed;
    this.motion.value = this.variant === 'performance' || this.reducedMotion?.matches ? 0 : 1;
  }

  retry(): void { if (this.state.status === 'error') this.key = ''; }

  private async load(venue: VenueId, descriptor: AudienceManifest, variant: VenueVariant, ceiling?: number, deck?: UpperDeck): Promise<void> {
    const generation = ++this.generation;
    const controller = new AbortController();
    this.controller = controller;
    const bitmaps: ImageBitmap[] = [];
    try {
      if (!Number.isInteger(descriptor.bytes) || descriptor.bytes <= 0 || descriptor.bytes > 2*1024*1024
        || !/^[a-f0-9]{64}$/.test(descriptor.sha256)
        || descriptor.url !== `/assets/venues/${venue}/audience-seats.${descriptor.sha256.slice(0,12)}.json`) throw new Error('Invalid audience manifest');
      const response = await fetch(descriptor.url, { signal: controller.signal });
      if (!response.ok) throw new Error(`Audience seats HTTP ${response.status}`);
      const bytes = await response.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      if (bytes.byteLength !== descriptor.bytes || Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('') !== descriptor.sha256) throw new Error('Audience seats integrity mismatch');
      const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
      validateSeatPlacements(data, descriptor.count);
      // Sequential bitmap ownership ensures abort/error cleanup also covers the
      // first decoded image if the second request fails.
      for (const view of ['front','back']) {
        const image = await fetch(`/assets/audience/spectators-${view}-${variant === 'performance' ? '512' : '1024'}.webp`, { signal: controller.signal });
        if (!image.ok) throw new Error(`Audience artwork HTTP ${image.status}`);
        bitmaps.push(await createImageBitmap(await image.blob(), { imageOrientation: 'flipY' }));
      }
      if (generation !== this.generation) { bitmaps.forEach(b => b.close()); return; }
      this.seats = ceiling === undefined ? data.seats : data.seats.filter(([, y]) => y < ceiling);
      if (deck) this.seats = this.seats.concat(deck.seats);
      this.poses = spectatorPoses(this.seats);
      this.textures = bitmaps.map(bitmap => {
        const texture = new THREE.Texture(bitmap);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = false;
        texture.needsUpdate = true;
        return texture;
      });
      // The artwork already includes skin and fabric shading. Diffuse lighting
      // keeps the venue shadow pass without adding specular glints on flat cards.
      const material = new THREE.MeshLambertMaterial({
        map: this.textures[0], side: THREE.DoubleSide, alphaToCoverage: true,
      });
      material.color.copy(this.wash);
      material.forceSinglePass = true;
      material.onBeforeCompile = shader => {
        shader.uniforms.audienceTime = this.time;
        shader.uniforms.audienceMotion = this.motion;
        shader.uniforms.audienceDaylight = this.daylight;
        shader.uniforms.audienceBack = { value: this.textures[1] };
        shader.vertexShader = `attribute vec4 audienceFrame;
          attribute vec4 audienceStyle;
          attribute vec4 audienceFabric;
          attribute vec4 audienceDye;
          attribute float audienceCover;
          uniform float audienceDaylight;
          varying vec3 audienceUv;
          varying vec4 fabric;
          varying vec4 dye;
          uniform float audienceTime;
          uniform float audienceMotion;
          ${shader.vertexShader}`
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            mat4 seat = modelMatrix * instanceMatrix;
            vec2 toEye = cameraPosition.xz - seat[3].xz;
            toEye *= inversesqrt(max(.001, dot(toEye, toEye)));
            float facing = dot(toEye, seat[2].xz);
            float rear = step(facing, 0.);
            float side = dot(toEye, seat[0].xz) * (1. - 2. * rear);
            float reach = abs(audienceStyle.z) / 112.;
            // Keep the feet planted. At oblique angles give shoulders and
            // head some depth instead of collapsing to a hairline.
            transformed.x *= reach;
            transformed.z -= transformed.x * side * mix(.18, .76, uv.y);
            transformed.x *= 1. - .42 * side * side;
            // The back view sits against the backrest, behind the chest.
            transformed.z -= .20 * smoothstep(0., .75, -facing) * smoothstep(.32, .6, uv.y);
            float lean = audienceFabric.w;
            float pose = audienceStyle.w * .001;
            if (audienceMotion > 0. && pose > 0.) {
              lean += sin(audienceTime * 1.22 + pose * 6.283) * .012;
            }
            vec2 posture = vec2(lean, abs(pose) * .19 - .095);
            transformed.xz += posture * max(uv.y * 2. - 1., 0.);
            vec2 cell = mix(audienceFrame.xy, audienceFrame.zw, rear);
            vec2 span = vec2(audienceStyle.z * (1. - 2. * rear), mix(audienceStyle.x, audienceStyle.y, rear));
            audienceUv = vec3((cell + (uv - vec2(.5, 0.)) * span) / 1024., rear);
            fabric = vec4(audienceFabric.rgb, audienceCover * audienceDaylight);
            dye = audienceDye;`);
        shader.fragmentShader = `varying vec3 audienceUv;
          varying vec4 fabric;
          varying vec4 dye;
          uniform sampler2D audienceBack;
          ${shader.fragmentShader}`
          .replace('#include <map_fragment>', `
            // Undo the measured linear-light key colour in mip-filtered
            // silhouettes. Keep alpha coverage for hair, fingers and shoes.
            vec3 person = audienceUv.z < .5 ? texture2D(map, audienceUv.xy).rgb : texture2D(audienceBack, audienceUv.xy).rgb;
            vec3 key = mix(vec3(.888,.0017,.760), vec3(.792,.0017,.708), audienceUv.z);
            float spill = max(0., (min(person.r, person.b) - person.g) / key.b);
            // The neutral estimate leaves a pink fringe when a warm
            // silhouette and the key occupy the same distant mip texel.
            float warmth = max(0., person.r - person.b - spill * (key.r - key.b));
            spill += min(.50 * spill, min(.46 * warmth, .5 * person.g));
            float alpha = 1. - smoothstep(.065, .84, spill);
            if (alpha < .15) discard;
            person = max(vec3(0.), person - key * spill) / max(.35, 1. - spill);
            // Isolate the original fabric hue within the shirt. Preserve
            // wrinkles and leave exposed arms, heads and trousers alone.
            float h = vMapUv.y;
            vec3 thread = person * fabric.rgb;
            float hi = max(max(thread.r, thread.g), thread.b);
            float lo = min(min(thread.r, thread.g), thread.b);
            float shirt = smoothstep(.46, .54, h) * (1. - smoothstep(.75, .81, h));
            float cloth = smoothstep(.31, .70, lo / max(.01, hi)) * (1. - smoothstep(1.42, 2.18, hi));
            person = mix(person, min(vec3(1.), dye.rgb * thread), .84 * shirt * cloth);
            float ambient = .22 + smoothstep(.02, .84, h) * .83;
            diffuseColor *= vec4(person * ambient * dye.a * 2., alpha);
          `)
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
            // The roof shadow map handles the direct beam. Also attenuate
            // sky fill and diffuse transmission deep behind the lip.
            reflectedLight.indirectDiffuse *= 1. - .69 * fabric.a;
            reflectedLight.directDiffuse *= 1. - .40 * fabric.a;`)
          .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
            // Skylight over the crown and shoulders on both sides.
            normal = normalize(normal * faceDirection * (1. - 2. * audienceUv.z) + viewMatrix[1].xyz * .51);`);
      };
      material.customProgramCacheKey = () => 'seated-audience-v4';
      this.material = material;
      this.rebuild(venue);
    } catch (error) {
      bitmaps.forEach(b => b.close());
      if (generation === this.generation) this.state = { status: 'error', count: 0, message: error instanceof Error ? error.message : 'Audience unavailable' };
    } finally { if (generation === this.generation) this.controller = null; }
  }

  private rebuild(venue: VenueId): void {
    this.clearMeshes();
    if (!this.material) return;
    // Thirty-degree sections follow the bowl. Separating upper tiers keeps
    // their simpler Performance silhouette stable across camera movements.
    const chunks = new Map<number, number[]>();
    const occupied = occupiedSeatIndices(this.seats.length, this.occupancy);
    for (const i of occupied) {
      const [x, y, z] = this.seats[i]!;
      const longitude = Math.atan2(x, z) / (Math.PI * 2) + .5;
      const sector = Math.round(longitude * sectionsPerTier) % sectionsPerTier;
      const key = y > 7 ? sector + sectionsPerTier : sector;
      const chunk = chunks.get(key) ?? [];
      chunk.push(i); chunks.set(key, chunk);
    }
    for (const [key, indices] of chunks) {
      const distant = this.variant === 'performance' && key >= sectionsPerTier;
      const mesh = spectatorSection(venue, this.material, this.seats, this.poses, indices, distant, this.shadeStyle);
      mesh.name = `spectator-chunk-${key}`;
      this.group.add(mesh);
    }
    this.state = { status: 'ready', count: occupied.length };
  }

  private clearMeshes(): void {
    for (const object of this.group.children) if (object instanceof THREE.InstancedMesh) { object.geometry.dispose(); object.dispose(); }
    this.group.clear();
  }

  private clear(): void {
    this.generation += 1;
    this.controller?.abort(); this.controller = null;
    this.clearMeshes();
    this.material?.dispose(); this.material = null;
    for (const texture of this.textures) { (texture.image as ImageBitmap).close(); texture.dispose(); }
    this.textures = []; this.seats = []; this.poses = new Uint8Array(); this.key = '';
    this.state = { status: 'empty', count: 0 };
  }

  dispose(): void { this.clear(); this.group.removeFromParent(); }
}

const occupiedCount = (count: number, occupancy: AudienceOccupancy) => occupancy === 'full' ? count : occupancy === 'half' ? Math.floor(count/2) : 0;
