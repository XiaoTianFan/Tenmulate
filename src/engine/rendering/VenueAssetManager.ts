import type { ArenaStyle, PracticeHall } from '../../domain/environment';
import { installAirHall } from './airHall';
import { installParisHall } from './parisHall';
import { venueHardCourtColors, type HardCourtColors } from '../../domain/hardCourtColors';
import { dressSurface, setHardCourtPigment } from './playingSurface';
import { dressStands } from './standMaterials';
import { installStandVisibility } from './standVisibility';
import * as THREE from 'three';
import { COURT, type SurfaceId } from '../../domain/court';
import type { SceneMaterialBundle } from './sceneMaterials';
import { installFilteredNet } from './filteredNet';
import { dressCourtFixtures } from './courtFixtures';
import { aimVenueFixture } from './venueLighting';
import { detailArchitecture } from './venueArchitecture';
import { bowls } from './venueSections';
import { usesLowerDeck, type UpperDeck } from './upperDeck';
import { FixtureUniforms } from './venueLuminaires';

export const AUTHORED_VENUES = {
  'hard-open-arena': { surface: 'hard' },
  'clay-sunset-arena': { surface: 'clay' },
  'grass-center-court': { surface: 'grass' },
  'timber-hall': { surface: 'hard' },
  'clay-stadium': { surface: 'clay' },
  'covered-grass-arena': { surface: 'grass' },
} as const;
export type AuthoredVenueId = keyof typeof AUTHORED_VENUES;
export const isAuthoredVenue = (id: string): id is AuthoredVenueId => Object.hasOwn(AUTHORED_VENUES, id);

export type VenueAssetState = Readonly<{
  status: 'idle' | 'loading' | 'ready' | 'error' | 'disposed';
  loadedBytes: number;
  totalBytes: number;
  message?: string;
}>;
export type VenueManifest = Readonly<{
  id: AuthoredVenueId; version: number; compatibility: 'tenmulate-court-v1';
  url: string; bytes: number; sha256: string;
  performance?: VenueManifest;
  audience?: AudienceManifest;
}>;
export type VenueVariant = 'quality' | 'performance';
export type AudienceManifest = Readonly<{ url: string; bytes: number; sha256: string; count: number }>;

export const COURT_ASSET_ANCHORS: Readonly<Record<string, readonly number[]>> = {
  court_origin: [0, 0, 0], baseline_near: [0, 0, -COURT.halfLength],
  baseline_far: [0, 0, COURT.halfLength], net_center: [0, COURT.netCenterHeight, 0],
  doubles_left: [-COURT.doublesWidth / 2, 0, 0], doubles_right: [COURT.doublesWidth / 2, 0, 0],
};

export function validateVenueManifest(value: unknown, expectedId?: AuthoredVenueId, variant: VenueVariant = 'quality'): asserts value is VenueManifest {
  const m = value as Partial<VenueManifest> | null;
  if (!m || typeof m.id !== 'string' || !isAuthoredVenue(m.id) || (expectedId && m.id !== expectedId) || m.compatibility !== 'tenmulate-court-v1'
    || m.version !== 1 || !Number.isInteger(m.bytes) || m.bytes! <= 0 || m.bytes! > 15 * 1024 * 1024
    || typeof m.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(m.sha256)
    || typeof m.url !== 'string' || !new RegExp(`^/assets/venues/${m.id}/${m.id}${variant === 'performance' ? '\\.performance' : ''}\\.[a-f0-9]{12}\\.glb$`).test(m.url)
    || (variant === 'performance' && m.bytes! > 4 * 1024 * 1024)) {
    throw new Error('Unsupported arena asset manifest');
  }
}

export function selectVenueVariant(manifest: VenueManifest, variant: VenueVariant): VenueManifest {
  validateVenueManifest(manifest);
  if (variant === 'quality') return manifest;
  validateVenueManifest(manifest.performance, manifest.id, 'performance');
  return manifest.performance;
}

// Both practice interiors use the registered indoor slab, weave and net tape.
// Keep the original hierarchy intact for variant switching and disposal.
function preparePracticeCourt(root: THREE.Group) {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Sprite || object instanceof THREE.Line)) return;
    if (
      object.userData.surfaceRole ||
      object.userData.role === 'filtered-net' ||
      object.name === 'Net cable, headband and centre strap'
    )
      return;
    object.visible = false;
    // Old roof meshes must stay hidden when leaving the overhead editor.
    delete object.userData.arenaPart;
  });
}

export function validateCourtRegistration(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  for (const [name, expected] of Object.entries(COURT_ASSET_ANCHORS)) {
    const node = root.getObjectByName(name);
    const position = node?.getWorldPosition(new THREE.Vector3());
    if (!position || position.toArray().some((v, i) => Math.abs(v - expected[i]!) > .002)) {
      throw new Error(`Arena court anchor mismatch: ${name}`);
    }
  }
  const roles = new Set<string>();
  root.traverse(object => { if (object instanceof THREE.Mesh) roles.add(String(object.userData.surfaceRole)); });
  if (!roles.has('court') || !roles.has('runoff')) throw new Error('Arena surface metadata is missing');
}

export function disposeVenue(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    for (const mat of Array.isArray(object.material) ? object.material : [object.material]) materials.add(mat);
    // InstancedMesh owns an instance matrix/color buffer in addition to its shared geometry.
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
  for (const mat of materials) {
    for (const value of Object.values(mat)) if (value instanceof THREE.Texture) textures.add(value);
    mat.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) {
    const data = texture.source.data;
    if (typeof ImageBitmap !== 'undefined' && data instanceof ImageBitmap) data.close();
    texture.dispose();
  }
}

/** Owns one optional venue. Network work is cancelled on deselection/unmount. */
export class VenueAssetManager {
  readonly group = new THREE.Group();
  state: VenueAssetState = { status: 'idle', loadedBytes: 0, totalBytes: 0 };
  private controller: AbortController | null = null;
  private asset: THREE.Group | null = null;
  private active = false;
  private roofVisible = true;
  private roofTransmission = 0;
  private roofRefraction = true;
  private membranes = new Map<THREE.MeshPhysicalMaterial, number>();
  private readonly luminaires = new FixtureUniforms();
  private generation = 0;
  private readonly surfaces = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  variant: VenueVariant = 'quality';
  renderedVariant: VenueVariant | null = null;
  private readyState: VenueAssetState | null = null;
  audienceManifest: AudienceManifest | undefined;
  upperDeck: UpperDeck | undefined;
  // Keep the registered lower rows and replace upper spectator positions
  // only when a custom upper gallery replaces the physical stand.
  get audienceCeiling() {
    return this.arenaStyle === 'coastal-clay' || usesLowerDeck(this.arenaStyle)
      ? bowls[this.venueId]?.tiers[1].base : undefined;
  }

  /** The committed model remains drawable while a quality replacement loads. */
  get hasAsset(): boolean { return this.asset !== null; }

  constructor(private readonly changed: () => void, readonly venueId: AuthoredVenueId = 'hard-open-arena',
    private readonly hall?: PracticeHall, private readonly arenaStyle?: ArenaStyle) {
    this.group.name = this.hall === 'paris' ? 'paris-practice' : this.hall ?? this.arenaStyle ?? `blender-${venueId}`;
    this.group.visible = false;
  }

  /** Approximate diffuse light through fabric without a second shadow map.
   * Opaque venues, inactive assets and roof cutaways keep normal full shadows. */
  get sunShadowIntensity(): number {
    return this.active && this.hasAsset && this.roofVisible
      ? 1 - this.roofTransmission : 1;
  }

  setActive(active: boolean): void {
    if (this.state.status === 'disposed') return;
    this.active = active;
    this.group.visible = active && this.asset !== null;
    if (!active && (this.controller || this.asset || this.state.status === 'error')) this.release();
    if (active && !this.asset && !this.controller && this.state.status !== 'error') void this.load();
  }

  setVariant(variant: VenueVariant): void {
    if (variant === this.variant || this.state.status === 'disposed') return;
    this.variant = variant;
    this.cancelLoad();
    if (this.asset && this.renderedVariant === variant && this.readyState) {
      this.update(this.readyState);
      return;
    }
    if (this.active) void this.load();
  }

  retry(): void {
    if (!this.active || this.state.status !== 'error') return;
    this.cancelLoad();
    void this.load();
  }

  /** Only the active model remains resident. HTTP cache handles reuse. */
  private release(): void {
    this.cancelLoad();
    this.releaseAsset();
    this.update({ status: 'idle', loadedBytes: 0, totalBytes: 0 });
  }

  private cancelLoad(): void {
    this.generation += 1;
    this.controller?.abort();
    this.controller = null;
  }

  private releaseAsset(): void {
    for (const [mesh, original] of this.surfaces) mesh.material = original;
    this.surfaces.clear();
    for (const [material, authored] of this.membranes) material.transmission = authored;
    this.membranes.clear();
    if (this.asset) disposeVenue(this.asset);
    this.group.clear();
    this.group.visible = false;
    this.asset = null;
    this.renderedVariant = null;
    this.readyState = null;
    this.audienceManifest = undefined;
    this.upperDeck = undefined;
    this.roofTransmission = 0;
  }

  applySurface(surface: SurfaceId, bundle: SceneMaterialBundle, wetness: number, colors?: HardCourtColors): void {
    const originalColors = venueHardCourtColors(this.venueId, this.hall);
    const palette = colors ?? (this.arenaStyle ? venueHardCourtColors(this.venueId, undefined, this.arenaStyle) : undefined);
    for (const [mesh, original] of this.surfaces) {
      const nativeSurface = surface === AUTHORED_VENUES[this.venueId].surface;
      const role = mesh.userData.surfaceRole === 'court' ? 'court' : 'runoff';
      if (!nativeSurface) {
        // The alternative surface is shared across venues. Restore both
        // alleys as soon as we leave the singles-only hall.
        const replacement = bundle.materials[role];
        dressSurface(replacement, surface, replacement.userData.proceduralUniforms,
          this.arenaStyle === 'milan-indoor' ? this.arenaStyle : undefined);
      }
      mesh.material = nativeSurface ? original : bundle.materials[role];
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!(material instanceof THREE.MeshStandardMaterial)) continue;
        if (nativeSurface) material.roughness = THREE.MathUtils.lerp(surface === 'clay' ? .98 : .9, surface === 'clay' ? .72 : .4, wetness);
        if (surface === 'hard') setHardCourtPigment(material, originalColors[role], palette?.[role]);
      }
    }
  }

  setRoofVisible(visible: boolean): void {
    this.roofVisible = visible;
    this.asset?.traverse(object => { if (object.userData.arenaPart === 'roof') object.visible = visible; });
  }

  /** Reserve the second full scene render for a close inspection of the
   * fabric. Ground-level gameplay keeps its diffuse bounce and court shade.
   * Three invalidates the program as transmission crosses zero. */
  setRoofRefraction(enabled: boolean): void {
    this.roofRefraction = enabled;
    for (const [material, authored] of this.membranes) material.transmission = enabled ? authored : 0;
  }

  /** Keep luminous surfaces and the lamps that light the court in sync. */
  setFixtureLevel(strength: number): void {
    this.luminaires.fixtureLevel.value = strength;
  }

  private update(state: VenueAssetState): void { this.state = state; this.changed(); }

  private async load(): Promise<void> {
    const generation = ++this.generation;
    const variant = this.variant;
    const controller = new AbortController();
    this.controller = controller;
    this.update({ status: 'loading', loadedBytes: 0, totalBytes: 0 });
    let parsed: THREE.Group | null = null;
    try {
      const base = `/assets/venues/${this.venueId}/`;
      const response = await fetch(`${base}manifest.json`, { signal: controller.signal });
      if (!response.ok) throw new Error(`Arena manifest HTTP ${response.status}`);
      const manifestText = await response.text();
      // A stale dev-server public index or a missing deployed file can return
      // the SPA shell with HTTP 200. Keep this distinct from corrupt model data.
      if (response.headers.get('content-type')?.includes('text/html') || manifestText.trimStart().startsWith('<')) {
        throw new Error(`Missing venue data for ${this.venueId}: the server returned a web page. Restart the local dev server or check the deployed venue assets, then retry.`);
      }
      let catalog: unknown;
      try { catalog = JSON.parse(manifestText); }
      catch { throw new Error(`Invalid venue manifest JSON for ${this.venueId}`); }
      validateVenueManifest(catalog, this.venueId);
      const manifest = selectVenueVariant(catalog, variant);
      const model = await fetch(manifest.url, { signal: controller.signal });
      if (!model.ok) throw new Error(`Arena model HTTP ${model.status}`);
      // The manifest length is validated and capped before allocating. Fill
      // the destination incrementally so venue switches need no second copy.
      const bytes = new Uint8Array(manifest.bytes);
      let loadedBytes = 0;
      const reader = model.body?.getReader();
      if (!reader) throw new Error('Arena response has no body');
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        loadedBytes += value.byteLength;
        if (loadedBytes > manifest.bytes) { await reader.cancel(); throw new Error('Arena asset exceeds its declared size'); }
        bytes.set(value, loadedBytes - value.byteLength);
        // Metrics sample this state directly. Reapplying the visible venue
        // for every network chunk would invalidate the cached sun shadow.
        if (generation === this.generation) this.state = { status: 'loading', loadedBytes, totalBytes: manifest.bytes };
      }
      if (loadedBytes !== manifest.bytes) throw new Error('Incomplete arena download');
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
      if (hash !== manifest.sha256) throw new Error('Arena content hash mismatch');
      if (generation !== this.generation) return;
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js'),
      ]);
      if (generation !== this.generation) return;
      parsed = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
        .parseAsync(bytes.buffer, base)).scene;
      if (generation !== this.generation) { disposeVenue(parsed); return; }
      validateCourtRegistration(parsed);
      const surfaces = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
      const membranes = new Map<THREE.MeshPhysicalMaterial, number>();
      // The lightweight grass roof admits some diffuse light. Use the
      // same inexpensive shadow allowance in both material variants.
      let roofTransmission = this.arenaStyle === 'westphalia-grass' ? .17 : 0;
      parsed.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.receiveShadow = true;
        if (!this.hall) dressStands(object, this.venueId, this.luminaires, variant === 'performance');
        // GLTFLoader sanitises spaces to underscores. Skip both forms so
        // hundreds of thousands of seat supports stay out of each depth pass.
        object.castShadow = !(object instanceof THREE.InstancedMesh) && !/seat[ _]pedestals|net[ _]cords/i.test(object.name);
        if (object.userData.surfaceRole) object.castShadow = false;
        // Single-sided architectural sheets must still block sunlight from
        // either side. Visible material culling is unchanged.
        if (object.userData.arenaPart === 'roof') {
          for (const mat of Array.isArray(object.material) ? object.material : [object.material]) mat.shadowSide = THREE.DoubleSide;
        }
        // Dense roof fabric participates in the architectural shadow pass.
        // Excluding it leaves high-contrast truss stripes across the playing area.
        // Derive shade from the authored fabric before changing the view.
        if (!this.arenaStyle && object.userData.roofMembrane === true) {
          object.castShadow = true;
          // Compact exports drop KHR_materials_transmission to avoid a
          // second scene render. Keep the same diffuse shade on the court.
          if (variant === 'performance') {
            roofTransmission = Math.max(roofTransmission, bowls[this.venueId]?.membraneTransmission ?? 0);
          }
          for (const mat of Array.isArray(object.material) ? object.material : [object.material]) {
            mat.forceSinglePass = true;
            if (mat instanceof THREE.MeshPhysicalMaterial && Number.isFinite(mat.transmission)) {
              membranes.set(mat, mat.transmission);
              roofTransmission = Math.max(roofTransmission, THREE.MathUtils.clamp(mat.transmission, 0, .5));
            }
          }
        }
        if (object.userData.surfaceRole) {
          surfaces.set(object, object.material);
          for (const mat of Array.isArray(object.material) ? object.material : [object.material]) {
            if (mat instanceof THREE.MeshStandardMaterial) dressSurface(mat, AUTHORED_VENUES[this.venueId].surface,
              undefined, this.hall ? { id: this.hall, role: object.userData.surfaceRole }
                : this.arenaStyle === 'blue-clay' || this.arenaStyle === 'hill-grass' || this.arenaStyle === 'milan-indoor'
                  ? this.arenaStyle : undefined);
          }
        }
      });
      installFilteredNet(parsed);
      let upperDeck: UpperDeck | undefined;
      if (this.hall) preparePracticeCourt(parsed);
      if (this.hall === 'paris') installParisHall(parsed, variant === 'performance');
      else if (this.hall === 'air-hall') installAirHall(parsed, variant === 'performance', this.luminaires);
      else {
        dressCourtFixtures(parsed, this.venueId, this.arenaStyle);
        upperDeck = detailArchitecture(parsed, this.venueId, variant === 'performance', this.luminaires, this.arenaStyle);
      }
      const fixtures: THREE.Object3D[] = [];
      parsed.traverse(object => { if (object.userData.role === 'venue-light') fixtures.push(object); });
      // Legacy hard-arena anchors describe only two sides; preserve its four fixtures.
      const positions = fixtures.length === 4 ? fixtures.map(o => o.getWorldPosition(new THREE.Vector3()))
        : [-18, 18].flatMap(x => [-20, 20].map(z => new THREE.Vector3(x, 24, z)));
      for (const [index, position] of positions.entries()) {
        const light = new THREE.SpotLight(0xe7f2ff, 0, 110, .95, .65, 2);
        // configureVenueFixtures mutates this colour on preset changes.
        if (index === 0) this.luminaires.fixtureTint.value = light.color;
        light.position.copy(position);
        light.userData.baseIntensity = Number(fixtures[index]?.userData.intensity) || 4500;
        aimVenueFixture(light, this.venueId);
        parsed.add(light, light.target);
      }
      // Commit the complete replacement together. Never expose an empty stadium
      // or reset its shade/audience while a lighter variant downloads or parses.
      this.releaseAsset();
      this.asset = parsed;
      this.renderedVariant = variant;
      this.roofTransmission = roofTransmission;
      this.membranes = membranes;
      this.setRoofRefraction(this.roofRefraction);
      for (const [mesh, material] of surfaces) this.surfaces.set(mesh, material);
      this.audienceManifest = this.hall ? undefined : catalog.audience;
      this.upperDeck = upperDeck;
      this.setRoofVisible(this.roofVisible);
      this.group.add(parsed);
      // The arena has fixed court registration. Camera movement, fixture
      // intensity and roof visibility leave every venue transform unchanged.
      parsed.updateWorldMatrix(true, true);
      parsed.traverse(object => {
        object.matrixAutoUpdate = false;
        object.matrixWorldAutoUpdate = false;
      });
      if (!this.hall) installStandVisibility(parsed);
      this.group.visible = this.active;
      this.readyState = { status: 'ready', loadedBytes, totalBytes: manifest.bytes };
      this.update(this.readyState);
    } catch (error) {
      if (parsed && parsed !== this.asset) disposeVenue(parsed);
      if (generation === this.generation) {
        this.update({ status: 'error', loadedBytes: 0, totalBytes: 0,
          message: error instanceof Error ? error.message : 'Arena unavailable' });
        console.warn('Venue could not load. Retry or choose another venue.', error);
      }
    } finally {
      if (generation === this.generation) this.controller = null;
    }
  }

  dispose(): void {
    if (this.state.status === 'disposed') return;
    this.cancelLoad();
    this.releaseAsset();
    this.group.removeFromParent();
    this.state = { status: 'disposed', loadedBytes: 0, totalBytes: 0 };
  }
}
