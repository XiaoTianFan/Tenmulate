import { courtId, type CourtId } from '../../domain/venueSelection';
import { ReplayStartup } from './ReplayStartup';
import { ReplayPartner } from './ReplayPartner';
import type { ReplayCapture, ReplayReader } from '../../match-replay/guide';
import type { ReplayFrame } from '../../match-replay/timeline';
import { AdaptiveResolution, ContactShadows, courtRatio, mobileAuto } from './courtDetail';
import { feltMap, finishBall, orientBall } from './tennisBall';
import { releaseSurfaceUpload } from './playingSurface';
import { PlayerCameraControl } from './PlayerCameraControl';
import { feedBounceCue, type SpatialCue } from '../audio/sessionCues';
import type { PreviewAudioFrame } from '../audio/previewCues';
import * as THREE from 'three';
import { capturePixelRatio } from '../capture/CourtCapture';
import { cameraRotationRadians } from '../../domain/camera';
import { COURT, type SurfaceId } from '../../domain/court';
import { arenaModel, arenaStyles, DEFAULT_ENVIRONMENT, SCENE_DEFINITIONS, isArenaStyle, isClayArenaStyle, isOutdoorVenue, type ArenaStyle, type EnvironmentConfiguration } from '../../domain/environment';
import type { FlightSample, ResolvedTrajectory } from '../trajectory/physics';
import { aimDirectionToCourtPoint, sampleTrajectoryAt } from '../trajectory/physics';
import { samplePathSegment, trajectoryGeometry, trajectoryPath, type PathSample } from './trajectoryPath';
import { createCourt } from './buildCourt';
import { OpponentRig, OpponentRigDisposedError } from './OpponentRig';
import { DynamicSkySystem } from './DynamicSkySystem';
import { WeatherSystem } from './WeatherSystem';
import { bindPennants } from './venuePennants';
import { bindCourtDisplay } from './venueDisplays';
import { updateSceneMaterialEnvironment, type SceneMaterialBundle } from './sceneMaterials';
import { BALL_PRESENTATION } from './presentationMaterials';
import { DEFAULT_BALL_FOCUS, ballFocusWeight, normalizeBallFocus, type BallFocusSettings } from './ballFocus';
import { AUTHORED_VENUES, VenueAssetManager, type AuthoredVenueId, type VenueAssetState } from './VenueAssetManager';
import { configureVenueFixtures, resolveVenueLighting } from './venueLighting';
import { AudienceSystem, type AudienceState } from './AudienceSystem';
import type { CompiledSession } from '../session/compileSession';
import { motionEvent, receivingFocus, sampleOpponentTimeline, type MotionEvent, type MotionSample } from '../session/opponentTimeline';
import { sampleCameraTimeline } from '../session/cameraTimeline';
import { practiceCameraPhase } from '../session/practiceCamera';
import { cameraExchangeAt, tennisCameraPhase } from '../session/tennisCamera';
import { RETURN_LANDING_LIMITS } from '../session/returnLandingZone';
import { planRecovery } from '../session/opponentMovement';
import { ContinuousPracticePreview } from '../session/practicePreview';
import { bounceMarkerAt, lastLaunchSpeed, lastStarted, sessionBounceMarker, sessionFlights } from '../session/sessionFlights';
import type { CompiledRepetition } from '../session/compileSession';
import { LandingZoneControl } from './LandingZoneControl';
import { OpponentPositionControl } from './OpponentPositionControl';
import { landingZoneLimits, type LandingZone } from '../trajectory/landingZone';
import { SHOTS } from '../../content/bundled';
import { RendererProfiler } from './RendererProfiler';
import { PracticePreviewWorker } from '../session/PracticePreviewWorker';

export type CameraConfiguration = Readonly<{
  eyeHeight: number;
  behindBaseline: number;
  lateral: number;
  yaw: number;
  pitch: number;
  fov: number;
}>;

export type SceneMetrics = Readonly<{
  fps: number;
  frameMs: number;
  pixelRatio: number;
  renderer: string;
  quality: QualityMode;
  drawCalls: number;
  triangles: number;
  textures: number;
  venueAsset: VenueAssetState & { hasAsset: boolean };
  audience: AudienceState;
  practiceIssue?: string;
}>;

export type QualityMode = 'auto' | 'performance' | 'quality';

export type CameraMotion = Readonly<{
  from: CameraConfiguration;
  to: CameraConfiguration;
  duration: number;
  delay?: number;
}>;

export type ClosestScreenPoint = Readonly<{
  alpha: number;
  distancePx: number;
}>;

export const closestPointOnScreenSegment = (
  pointer: Readonly<{ x: number; y: number }>,
  start: Readonly<{ x: number; y: number }>,
  end: Readonly<{ x: number; y: number }>,
): ClosestScreenPoint => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const alpha = lengthSquared <= Number.EPSILON
    ? 0
    : THREE.MathUtils.clamp(((pointer.x - start.x) * dx + (pointer.y - start.y) * dy) / lengthSquared, 0, 1);
  const nearestX = start.x + dx * alpha;
  const nearestY = start.y + dy * alpha;
  return { alpha, distancePx: Math.hypot(pointer.x - nearestX, pointer.y - nearestY) };
};

export const trajectoryPlaybackState = (
  elapsed: number,
  duration: number,
  loop: boolean,
  interval: number | null,
): Readonly<{ sampleTime: number; visible: boolean }> => {
  if (!loop || interval === null) return { sampleTime: elapsed, visible: true };
  const cycle = Math.max(0.25, interval);
  const sampleTime = ((elapsed % cycle) + cycle) % cycle;
  return { sampleTime, visible: sampleTime <= duration };
};

export const trajectoryPlaybackTimes = (
  elapsed: number,
  duration: number,
  loop: boolean,
  interval: number | null,
): readonly number[] => {
  const currentTime = Math.max(0, elapsed);
  if (!loop || interval === null) return [currentTime];
  const cycle = Math.max(0.25, interval);
  const latestLaunch = Math.floor(currentTime / cycle);
  const earliestActiveLaunch = Math.max(0, Math.ceil((currentTime - duration) / cycle));
  const activeTimes: number[] = [];
  for (let launch = latestLaunch; launch >= earliestActiveLaunch; launch -= 1) {
    const age = currentTime - launch * cycle;
    if (age <= duration) activeTimes.push(age);
  }
  return activeTimes;
};

const BALL_DISPLAY_SCALE = 1.34;

// Close to the strings use the measured ball radius. Ease back to the
// standard distance boost so it remains legible at the opposite baseline.
export function replayBallScale(distance: number, highContrast: boolean, span = 0) {
  // Give a distant ball a minimum apparent size without moving its centre.
  // Cap the boost in overhead views and keep the real radius at the grip.
  const far = highContrast ? THREE.MathUtils.clamp(.003 * span / (COURT.ballRadius * BALL_DISPLAY_SCALE), 1.24, 3) : 1;
  return THREE.MathUtils.lerp(1 / BALL_DISPLAY_SCALE, far, THREE.MathUtils.smoothstep(distance, 2.2, 7.5));
}

// The floor reference stays at the reviewed position. Pulse its diameter
// briefly on impact without scaling the thickness above the playing surface.
export function replayRingScale(span: number, pulse: number, aspect = 16 / 9) {
  const portrait = THREE.MathUtils.clamp(1.5 / aspect, 1, 1.8);
  return THREE.MathUtils.clamp(span * .009 * portrait / .075, 1.25, 5.5) * (1 + .35 * pulse);
}

export class TennisScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly profiler: RendererProfiler | null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.05, 350);
  private readonly shadows = new ContactShadows();
  private readonly ball: THREE.Mesh;
  private readonly balls: THREE.Mesh[] = [];
  private readonly ballMaterial: THREE.MeshStandardMaterial;
  private ballFocus = DEFAULT_BALL_FOCUS;
  private highContrastBall = false;
  private readonly focusPoint = new THREE.Vector3();
  private readonly focusProjection = new THREE.Matrix4();
  private readonly focusFrustum = new THREE.Frustum();
  private readonly focusLight = new THREE.Color(0xffffdc);
  private readonly focusEmission = new THREE.Color(0xfff7b3);
  private readonly trajectoryLine: THREE.Line;
  private readonly playerPreviewLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x48b8ff, transparent: true, opacity: .6, toneMapped: false }));
  private trajectoryVisible = true;
  private shotPreviewPending = false;
  private readonly ballTrail: THREE.Line;
  private readonly trailPositions = new THREE.BufferAttribute(new Float32Array(30), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;
  private readonly opponent = new OpponentRig();
  private motionPreview: ((time: number) => MotionSample | null) | null = null;
  /** Local motion review uses the production rig and renderer, at the same clock. */
  setOpponentMotionPreview(preview: ((time: number) => MotionSample | null) | null): void {
    const changed = !!preview !== !!this.motionPreview;
    this.motionPreview = preview;
    if (changed) this.configureShadows();
  }
  private readonly fallbackBallMachine: THREE.Object3D | undefined;
  private readonly authoredArenas: Readonly<Record<AuthoredVenueId | 'paris-practice' | 'air-hall' | ArenaStyle, VenueAssetManager>>;
  private readonly audience = new AudienceSystem();
  private surface: SurfaceId = 'hard';
  private venueReview = false;
  private reviewRoofVisible = true;
  private courtOverview = false;
  private readonly setCourtSurface: (surface: SurfaceId) => void;
  private readonly materialBundle: SceneMaterialBundle;
  private readonly skySystem: DynamicSkySystem;
  private readonly weatherSystem: WeatherSystem;
  private pennantTime?: THREE.Uniform<number>;
  private courtDisplay?: ReturnType<typeof bindCourtDisplay>;
  private readonly resizeObserver: ResizeObserver;
  private readonly aimRaycaster = new THREE.Raycaster();
  private readonly aimPointer = new THREE.Vector2();
  private readonly courtPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly courtIntersection = new THREE.Vector3();
  private replay: ReplayReader | null = null;
  private readonly replayStartup = new ReplayStartup();
  private nearPlayer?: ReplayPartner;
  private replayCapture?: ReplayCapture;
  private pausedFrame?: ReplayFrame;
  private reportedVenue?: string;
  private replayWaitUntil = 0;
  private pausedAudience?: AudienceState;
  private pausedAt = 0;
  private lastRigState?: 'loading' | 'ready' | 'error';
  private trajectory: ResolvedTrajectory | null = null;
  private session: CompiledSession | null = null;
  private sessionClock: Readonly<{ current: number }> | null = null;
  private motionEvents: readonly MotionEvent[] = [];
  private practicePreview: ContinuousPracticePreview | null = null;
  private previewCycle = -1;
  readonly landingZoneControl: LandingZoneControl;
  readonly playerCameraControl: PlayerCameraControl;
  readonly opponentPositionControl: OpponentPositionControl;
  readonly returnLandingZoneControl: LandingZoneControl;
  private authoredNearLandingZone: LandingZone | null = null;
  private onSessionIndex: ((index:number, repetition: CompiledRepetition)=>void) | null = null;
  private sessionIndex = -1;
  private lineTrajectory: ResolvedTrajectory | null = null;
  private linePath: readonly PathSample[] = [];
  private playerPath: readonly PathSample[] = [];
  private baseCameraConfiguration: CameraConfiguration | null = null;
  private previewEvent: MotionEvent | null = null;
  private feedSequence?: { interval: number; single: MotionEvent[]; loop: MotionEvent[] };
  private elapsed = 0;
  private weatherTime = 0;
  private running = true;
  private active = true;
  private sessionRevision = 0;
  private playbackRate = 1;
  private loopTrajectory = true;
  private trajectoryInterval: number | null = null;
  private showBallTrail = false;
  private cameraMotion: CameraMotion | null = null;
  private sessionCameraEnabled = false;
  private cameraMotionScale = 1;
  private lastFrame = performance.now();
  private metricStartedAt = performance.now();
  private metricFrames = 0;
  private qualityMode: QualityMode = 'auto';
  private autoPerformance = false;
  private adaptivePixelRatio = Math.min(window.devicePixelRatio, 1.75);
  private resizePending = true;
  private readonly rendererSize = new THREE.Vector2();
  private readonly adaptation = new AdaptiveResolution();
  private shadowLayout = '';
  private contextLost = false;
  private environmentConfiguration = DEFAULT_ENVIRONMENT;
  private cameraConfiguration: CameraConfiguration = {
    eyeHeight: 1.7,
    behindBaseline: 1.5,
    lateral: 0,
    yaw: 0,
    pitch: -1.7,
    fov: 70,
  };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onMetrics?: (metrics: SceneMetrics) => void,
    options: Readonly<{ quality?: QualityMode; environment?: EnvironmentConfiguration; profile?: boolean; deferOpponent?: boolean }> = {},
  ) {
    this.canvas.dataset.sceneInstance = crypto.randomUUID();
    this.canvas.dataset.sceneActive = 'true';
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Transmission is only used by the rough, translucent canopy cloth.
    // The blurred image under it needs a quarter of the display pixels.
    this.renderer.transmissionResolutionScale = .5;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.5;
    this.renderer.shadowMap.enabled = true;
    this.canvas.addEventListener('webglcontextlost', this.releaseGpuResources);
    this.canvas.addEventListener('webglcontextrestored', this.refreshGpuResources);
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.profiler = (options.profile ?? new URLSearchParams(window.location.search).get('profileRenderer') === '1')
      ? new RendererProfiler(this.renderer.getContext() as WebGL2RenderingContext) : null;

    this.scene.background = new THREE.Color(0x8fc5eb);
    this.scene.fog = new THREE.Fog(0x8fc5eb, 47, 105);

    this.hemisphere = new THREE.HemisphereLight(0xd9efff, 0x426342, 2.1);
    this.scene.add(this.hemisphere);
    this.sun = new THREE.DirectionalLight(0xfff5d7, 4.25);
    this.sun.position.set(-12, 22, -11);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -19;
    this.sun.shadow.camera.right = 19;
    this.sun.shadow.camera.top = 25;
    this.sun.shadow.camera.bottom = -20;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 300;
    this.sun.shadow.bias = -.00008;
    this.sun.shadow.normalBias = .035;
    this.sun.shadow.radius = 2;
    this.scene.add(this.sun);

    this.scene.add(this.sun.target);
    this.skySystem = new DynamicSkySystem(this.scene, this.renderer, this.sun, this.hemisphere);
    this.weatherSystem = new WeatherSystem(this.scene);

    const court = createCourt('hard');
    this.setCourtSurface = court.setSurface;
    this.materialBundle = court.materialBundle;
    this.authoredArenas = Object.fromEntries([...Object.keys(AUTHORED_VENUES), 'paris-practice', 'air-hall', ...arenaStyles].map(id => {
      const hall = id === 'paris-practice' ? 'paris' : id === 'air-hall' ? id : undefined;
      const style = isArenaStyle(id) ? id : undefined;
      const manager = new VenueAssetManager(() => this.syncArenaPresentation(),
        style ? arenaModel(style) : hall ? 'timber-hall' : id as AuthoredVenueId, hall, style);
      this.scene.add(manager.group);
      return [id, manager];
    })) as Record<AuthoredVenueId | 'paris-practice' | 'air-hall' | ArenaStyle, VenueAssetManager>;
    this.scene.add(court.group);
    this.landingZoneControl = new LandingZoneControl(this.camera, canvas, { sharedCursor: true });
    this.scene.add(this.landingZoneControl.root);
    this.playerCameraControl = new PlayerCameraControl(this.camera, canvas);
    this.scene.add(this.playerCameraControl.root);
    this.opponentPositionControl = new OpponentPositionControl(this.camera, canvas);
    this.scene.add(this.opponentPositionControl.root);
    this.returnLandingZoneControl = new LandingZoneControl(this.camera, canvas, { color: 0x48b8ff, name: 'ReturnLandingZone', sharedCursor: true });
    this.scene.add(this.returnLandingZoneControl.root);
    this.playerPreviewLine.visible = false;
    this.scene.add(this.playerPreviewLine);
    this.scene.add(this.audience.group);
    this.scene.add(this.opponent.group, this.shadows.mesh);
    this.fallbackBallMachine = court.group.getObjectByName('temporary-ball-machine');
    if (!options.deferOpponent) this.requestOpponent();

    const felt = feltMap();
    this.ballMaterial = new THREE.MeshStandardMaterial({
      color: BALL_PRESENTATION.standard.color,
      emissive: BALL_PRESENTATION.standard.emissive,
      emissiveIntensity: BALL_PRESENTATION.standard.emissiveIntensity,
      map: felt, bumpMap: felt, bumpScale: .0012, roughness: .93,
      metalness: 0,
    });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(COURT.ballRadius * BALL_DISPLAY_SCALE, 40, 28), this.ballMaterial);
    finishBall(this.ball);
    this.ball.castShadow = true;
    this.balls.push(this.ball);
    this.scene.add(this.ball);

    this.trajectoryLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: BALL_PRESENTATION.trajectoryColor, transparent: true, opacity: 0.56 }),
    );
    this.scene.add(this.trajectoryLine);
    this.ballTrail = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', this.trailPositions),
      new THREE.LineBasicMaterial({ color: BALL_PRESENTATION.trailColor, transparent: true, opacity: 0.52 }),
    );
    this.ballTrail.visible = false;
    this.scene.add(this.ballTrail);

    this.setCamera(this.cameraConfiguration);
    this.setQualityMode(options.quality ?? 'auto');
    this.setEnvironment(options.environment ?? DEFAULT_ENVIRONMENT);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.renderer.setAnimationLoop(this.animate);
  }

  // The same WebGL scene is parked and reused across routes. A tour-only
  // visit needs no character geometry or animation data.
  private opponentRequested = false;
  requestOpponent(): void {
    if (this.opponentRequested) return;
    this.opponentRequested = true;
    void this.opponent.load().then(() => {
      this.canvas.dataset.opponentAsset = 'ready';
      this.pausedFrame = undefined;
      this.shadows.bind(this.opponent.group);
      this.configureShadows();
      if (!this.trajectory) this.opponent.sampleMotion({
        root: this.opponent.group.position.clone(), yaw: Math.PI, hand: 'right',
        layers: [{ clip: 'ready', time: 0, weight: 1 }], event: null, verticalCorrection: 0, toss: null,
      });
      if (this.fallbackBallMachine) this.fallbackBallMachine.visible = false;
    }).catch((error: unknown) => {
      if (error instanceof OpponentRigDisposedError) return;
      console.warn('Neutral opponent failed to load; keeping the ball-machine fallback.', error);
      this.canvas.dataset.opponentAsset = 'error';
      if (this.fallbackBallMachine) this.fallbackBallMachine.visible = !this.replay;
    });
  }

  /** A replay supplies its own clock, poses and sampled path. Never leave a
   * practice flight, machine feed or editable landing target underneath it. */
  setReplay(read: ReplayReader | null): void {
    this.pausedFrame = undefined;
    this.lastRigState = undefined;
    if (this.replay?.renderer && this.replay.renderer !== read?.renderer) {
      this.replayCapture?.release();
      this.replay.renderer.current = null;
    }
    if (read?.renderer) read.renderer.current = this;
    if (!read) {
      this.replayStartup.cancel();
      this.nearPlayer?.hide();
      this.ball.scale.setScalar(this.highContrastBall ? 1.24 : 1);
    } else if (!read.orbit || read.ballOnly) {
      this.nearPlayer?.hide();
    } else if (!this.nearPlayer) {
      // Allocate the second skeleton and mixer only on entering 3D.
      this.nearPlayer = new ReplayPartner(this.scene, () => { this.pausedFrame = undefined; });
      this.nearPlayer.light(this.sun, resolveVenueLighting(this.environmentConfiguration).fixtureScale);
    }
    if (read?.guide !== this.replay?.guide) {
      this.replay?.guide.release();
      if (read) this.scene.add(read.guide);
    }
    if (!!read !== !!this.replay) {
      if (read) this.skySystem.warmRoom();
      this.replayWaitUntil = read ? performance.now() + 2500 : 0;
      this.reportedVenue = undefined;
      this.trajectory = this.lineTrajectory = null;
      this.previewEvent = null;
      this.linePath = [];
      if (read) this.trajectoryLine.visible = false;
      else this.setShotPreviewPending(this.shotPreviewPending);
      this.opponent.group.visible = !read;
      if (this.fallbackBallMachine) this.fallbackBallMachine.visible = !read && this.canvas.dataset.opponentAsset !== 'ready';
      if (read) this.returnLandingZoneControl.setVisible(false, true);
      else this.returnLandingZoneControl.setVisible(this.canvas.dataset.returnLandingZoneVisible === 'true');
      for (const ball of this.balls) ball.visible = false;
      this.ballTrail.visible = false;
      this.canvas.dataset.ballPhase = 'none';
    }
    this.replay = read;
  }

  replayReadiness(needPartner = false, venue?: CourtId): 'loading' | 'ready' | 'error' {
    // A local client can configure and render before React commits the orbit reader.
    if (needPartner && !this.replay?.orbit) return 'loading';
    if (venue && courtId(this.environmentConfiguration) !== venue) return 'loading';
    // Recording must not add a crowd halfway through a clip.
    const status = this.playbackReadiness();
    return status === 'ready' && this.audience.state.status === 'loading' ? 'loading' : status;
  }

  private playbackReadiness(): 'loading' | 'ready' | 'error' {
    const assets = this.replayAssets();
    return assets === 'ready' && !this.replayStartup.ready ? 'loading' : assets;
  }

  private replayAssets(): 'loading' | 'ready' | 'error' {
    const venue = this.activeAuthoredArena?.state.status;
    if (this.contextLost || !this.replay || venue === 'error') return 'error';
    // The tour clock needs the court and first draw. AudienceState changes
    // invalidate paused frames, so late spectators also appear while paused.
    if (this.replay.ballOnly) return venue === 'ready' ? 'ready' : 'loading';
    const near = this.replay.orbit ? this.nearPlayer?.state : 'ready';
    if (near === 'error' || this.canvas.dataset.opponentAsset === 'error') return 'error';
    if (near !== 'ready' || this.canvas.dataset.opponentAsset !== 'ready') return 'loading';
    return venue === 'ready' && this.audience.state.status !== 'loading' ? 'ready' : 'loading';
  }

  /** Borrow the existing context, venue and rig. Only the export clock can
   * draw until release. The next interactive tick restores the viewport. */
  beginReplayCapture(width: number, height: number): ReplayCapture {
    if (this.replayCapture || this.captureActive || this.replayReadiness() !== 'ready') throw new Error('Court unavailable');
    const session: ReplayCapture = {
      draw: frame => {
        if (this.replayCapture !== session || this.replayReadiness() !== 'ready') throw new Error('Court unavailable');
        this.drawScene(frame.timeSeconds * 1000, frame);
        if (this.contextLost || this.canvas.width !== width || this.canvas.height !== height) throw new Error('Frame unavailable');
        return this.canvas;
      },
      release: () => {
        if (this.replayCapture !== session) return;
        this.replayCapture = undefined;
        this.pausedFrame = undefined;
        this.lastFrame = this.metricStartedAt = performance.now();
        this.metricFrames = 0;
        this.resize();
      },
    };
    this.renderer.setDrawingBufferSize(width, height, 1);
    this.camera.aspect = width / height;
    this.applyCamera();
    this.replayCapture = session;
    return session;
  }

  private reportReplayState(rig = this.playbackReadiness()): void {
    if (rig !== this.lastRigState) {
      this.lastRigState = rig;
      this.replay?.onRigState?.(rig);
    }
  }

  // World-space width at the subject. The projection also accounts for
  // zoom and aspect changes when the capture borrows this context.
  private replaySpan(distance: number): number {
    return 2 * distance / this.camera.projectionMatrix.elements[0];
  }

  private renderReplay(frame: ReplayFrame | null): void {
    const nearToss = frame && !this.replay?.ballOnly ? this.nearPlayer?.draw(frame) : undefined;
    if (!frame || this.replay?.ballOnly) this.nearPlayer?.hide();
    if (frame && frame.camera !== this.cameraConfiguration) {
      this.cameraConfiguration = frame.camera;
      this.applyCamera();
    }
    const motion = this.replay?.ballOnly ? null : frame?.motion;
    let ball = nearToss ?? frame?.ball;
    this.opponent.group.visible = !!motion;
    if (motion && frame) {
      this.opponent.sampleReplayMotion(motion, frame.impact, this.elapsed, receivingFocus(motion, this.elapsed, frame.sourceZ < 0 && ball ? ball : undefined));
      if (frame.serviceCue === 'far') ball = this.opponent.serviceBall(motion) ?? ball;
    }
    this.canvas.dataset.ballPhase = ball ? 'replay' : 'none';
    this.ball.visible = !!ball;
    if (frame && ball) {
      this.ball.position.set(ball.x, ball.y, ball.z);
      const distance = this.camera.position.distanceTo(this.ball.position);
      this.ball.scale.setScalar(replayBallScale(distance, this.highContrastBall, this.replaySpan(distance)));
      this.ball.quaternion.identity();
      this.ball.userData.focusSourceZ = frame.sourceZ;
    }
    this.replay?.guide.display(frame?.path ?? null);
  }

  setTrajectory(trajectory: ResolvedTrajectory): void {
    if (this.trajectory === trajectory) return;
    this.trajectory = trajectory;
    if (!this.session) this.elapsed = 0;
    const family = trajectory.intent.shotType ?? trajectory.intent.family;
    this.feedSequence = undefined;
    this.previewEvent = motionEvent({ index: 0, startTime: 3, openingFeed: trajectory.intent.source.z > 0 && family !== 'serve', trajectory, shot: {
      ...SHOTS[0]!, ...trajectory.intent, family: family === 'serve' || family === 'overhead' || family === 'volley' || family === 'lob' ? family : 'groundstroke',
      opponentHand: trajectory.intent.opponentHand ?? 'right', paceKmh: trajectory.resolved.launchSpeedKmh,
    } });
    if (this.fallbackBallMachine) {
      this.fallbackBallMachine.position.x = trajectory.intent.source.x;
      this.fallbackBallMachine.position.z = trajectory.intent.source.z;
    }
    this.setTrajectoryLine(trajectory);
  }

  private setTrajectoryLine(trajectory: ResolvedTrajectory): void {
    trajectory = this.session?.shotPreview?.opponent ?? this.session?.shotPreview?.player ?? trajectory;
    if (this.session?.mode === 'quick-practice' && trajectory.intent.source.z < 0) return;
    if(this.lineTrajectory===trajectory)return;
    this.lineTrajectory=trajectory;
    (this.trajectoryLine.material as THREE.LineBasicMaterial).color.setHex(this.session?.shotPreview && trajectory.intent.source.z < 0 ? 0x48b8ff : BALL_PRESENTATION.trajectoryColor);
    // The editable incoming zone stays on the near court while its return flies
    // through the separately edited blue zone. Never rebind one control to both.
    if (trajectory.intent.source.z >= 0 && !this.authoredNearLandingZone) {
      this.landingZoneControl.setZone(trajectory.intent.landingZone ?? null,
        landingZoneLimits(trajectory.intent.shotType ?? trajectory.intent.family ?? 'groundstroke', trajectory.intent.source));
    }
    this.linePath = trajectoryPath(trajectory);
    this.trajectoryLine.geometry.dispose();
    this.trajectoryLine.geometry = trajectoryGeometry(this.linePath);
  }

  setSession(session: CompiledSession | null, clock: Readonly<{ current: number }> | null, onIndex?: (index:number, repetition: CompiledRepetition)=>void): void {
    this.onSessionIndex = onIndex ?? null;
    if (this.session === session && this.sessionClock === clock) return;
    if (clock && this.sessionClock === clock && this.session && session && !this.session.previewLoop && !session.previewLoop
      && !this.session.shotPreview && !session.shotPreview) {
      // Append the worker's validated buffer without restarting visible playback.
      this.session = session;
      this.motionEvents = session.repetitions.map(motionEvent);
      this.canvas.dataset.sessionRevision = String(++this.sessionRevision);
      return;
    }
    this.profiler?.reset();
    this.landingZoneControl.acceptModel();
    this.canvas.dataset.sessionRevision = String(++this.sessionRevision);
    // A rehearsal owns a new clock even when its cached session is reused.
    // Reset before rendering; never retain the preview's phase until the next tick.
    this.elapsed = clock?.current ?? 0; this.sessionIndex = -1;
    this.canvas.dataset.sessionTime = this.elapsed.toFixed(4);
    for (const ball of this.balls) ball.visible = false;
    this.ballTrail.visible = false;
    this.session = session;
    this.canvas.dataset.sessionCategory = session?.drill.category ?? '';
    this.playerPreviewLine.geometry.dispose();
    const player = session?.shotPreview?.opponent && session.shotPreview.player;
    this.playerPath = player ? trajectoryPath(player) : [];
    this.playerPreviewLine.geometry = trajectoryGeometry(this.playerPath);
    this.lineTrajectory = null;
    this.linePath = [];
    const path = session?.mode === 'quick-practice' ? session.repetitions[0]?.trajectory
      : session?.shotPreview?.opponent ?? session?.shotPreview?.player ?? this.trajectory;
    if (path) this.setTrajectoryLine(path);
    this.setShotPreviewPending(this.shotPreviewPending);
    this.sessionClock = clock;
    this.onSessionIndex=onIndex??null;
    this.motionEvents = session?.repetitions.map(motionEvent) ?? [];
    this.practicePreview?.dispose();
    this.practicePreview = session?.previewLoop ? new ContinuousPracticePreview(session, new PracticePreviewWorker()) : null;
    this.previewCycle = -1;
  }

  setLandingZoneInteraction(onChange: ((zone: LandingZone) => void) | null): void {
    this.landingZoneControl.configure(onChange);
  }

  /** An editor-selected response zone stays attached to its event throughout playback. */
  setNearLandingZone(zone: LandingZone | null, limits?: LandingZone): void {
    this.authoredNearLandingZone = zone;
    this.landingZoneControl.acceptModel();
    const incoming = this.trajectory && this.trajectory.intent.source.z >= 0 ? this.trajectory : null;
    this.landingZoneControl.setZone(zone ?? incoming?.intent.landingZone ?? null,
      limits ?? landingZoneLimits(incoming?.intent.shotType ?? incoming?.intent.family ?? 'groundstroke', incoming?.intent.source ?? { x: 0 }));
  }

  setReturnLandingZone(zone: LandingZone | null, onChange: ((zone: LandingZone) => void) | null): void {
    this.returnLandingZoneControl.configure(onChange);
    this.returnLandingZoneControl.acceptModel();
    this.returnLandingZoneControl.setZone(zone, RETURN_LANDING_LIMITS);
  }

  setTrajectoryVisible(visible: boolean): void {
    this.trajectoryVisible = visible;
    this.setShotPreviewPending(this.shotPreviewPending);
  }

  setLandingZonesVisible(visible: boolean): void {
    // The incoming impact ring remains available even with both targets hidden.
    this.landingZoneControl.setVisible(visible, true);
    this.returnLandingZoneControl.setVisible(visible, !!this.replay);
    this.canvas.dataset.returnLandingZoneVisible = String(visible);
    this.canvas.dataset.opponentLandingZoneVisible = String(visible);
  }

  setBallPresentation(highContrast: boolean, showTrail: boolean): void {
    this.highContrastBall = highContrast;
    this.showBallTrail = showTrail;
    this.ballTrail.visible = showTrail;
    for (const ball of this.balls) ball.scale.setScalar(highContrast ? 1.24 : 1);
    const presentation = highContrast ? BALL_PRESENTATION.highContrast : BALL_PRESENTATION.standard;
    this.ballMaterial.color.setHex(presentation.color);
    this.ballMaterial.emissive.setHex(presentation.emissive);
    this.ballMaterial.emissiveIntensity = presentation.emissiveIntensity;
  }

  private lastNearBounce?: LandingZoneControl['displayedBounce'];
  private lastFarBounce?: LandingZoneControl['displayedBounce'];

  private updateBounceMarkers(rep: CompiledRepetition | undefined, previewStart: number, mark?: ReplayFrame['mark']): void {
    const { session, elapsed, trajectory } = this;
    const hidden = this.shotPreviewPending || this.motionPreview || !trajectory;
    const near = hidden ? null : session ? sessionBounceMarker(session, elapsed, rep)
      : trajectory.intent.source.z >= 0 ? bounceMarkerAt(trajectory, previewStart, elapsed) : null;
    const far = !hidden && session?.shotPreview?.player
      ? sessionBounceMarker(session, elapsed, rep, 'player') : null;
    const incoming = mark && mark.point.z <= 0 ? mark : near;
    const outgoing = mark && mark.point.z > 0 ? mark : far;
    const eye = this.camera.position;
    const scale = mark ? replayRingScale(this.replaySpan(Math.hypot(
      eye.x - mark.point.x, eye.y, eye.z - mark.point.z)), mark.pulse, this.camera.aspect) : 1;
    this.landingZoneControl.setBounce(incoming?.point ?? null, near?.zone, incoming?.opacity, scale);
    this.returnLandingZoneControl.setBounce(outgoing?.point ?? null, far?.zone, outgoing?.opacity, scale);
    this.landingZoneControl.update();
    this.returnLandingZoneControl.update();
    const actual = this.landingZoneControl.displayedBounce;
    const player = this.returnLandingZoneControl.displayedBounce;
    if (actual !== this.lastNearBounce) this.canvas.dataset.actualBounce = JSON.stringify(actual);
    if (player !== this.lastFarBounce) this.canvas.dataset.playerBounce = JSON.stringify(player);
    this.lastNearBounce = actual;
    this.lastFarBounce = player;
  }

  setShotPreviewPending(pending: boolean): void {
    this.shotPreviewPending = pending;
    this.trajectoryLine.visible = this.trajectoryVisible && !pending && !(this.session?.mode === 'quick-practice' && (this.lineTrajectory?.intent.source.z ?? 0) < 0);
    this.playerPreviewLine.visible = this.session?.mode !== 'quick-practice' && this.trajectoryVisible && !pending && !!this.session?.shotPreview?.player && !!this.session.shotPreview.opponent;
    this.canvas.dataset.trajectoryVisible = String(this.trajectoryLine.visible);
    this.canvas.dataset.shotPreviewPending = String(pending);
  }

  setBallFocus(settings: BallFocusSettings): void {
    this.ballFocus = normalizeBallFocus(settings);
    this.canvas.dataset.ballFocus = String(this.ballFocus.enabled);
  }

  private updateBallHighlight(): void {
    let target = 0;
    this.camera.updateMatrixWorld();
    if (this.ballFocus.enabled) this.focusFrustum.setFromProjectionMatrix(
      this.focusProjection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const presentation = this.highContrastBall ? BALL_PRESENTATION.highContrast : BALL_PRESENTATION.standard;
    for (const ball of this.balls) {
      let weight = 0;
      if (this.ballFocus.enabled && ball.visible) {
        // Match the rendered ball bounds, including its high-contrast scale. Keep
        // partially visible balls focused, then clear on the first off-frame draw.
        ball.updateWorldMatrix(true, false);
        if (this.focusFrustum.intersectsObject(ball)) {
          this.focusPoint.copy(ball.position).applyMatrix4(this.camera.matrixWorldInverse);
          const forward = -this.focusPoint.z;
          weight = ballFocusWeight(ball.position.z, ball.userData.focusSourceZ, this.camera.position.z, forward);
        }
      }
      target = Math.max(target, weight);
      ball.userData.focusWeight = weight;
      const material = ball.material as THREE.MeshStandardMaterial;
      material.color.setHex(presentation.color).lerp(this.focusLight, weight * .62);
      material.emissive.setHex(presentation.emissive).lerp(this.focusEmission, weight);
      material.emissiveIntensity = presentation.emissiveIntensity + weight * .55;
    }
    const strength = target.toFixed(4);
    if (this.canvas.dataset.ballFocusStrength !== strength) this.canvas.dataset.ballFocusStrength = strength;
  }

  setPlaybackRate(rate: number): void {
    this.playbackRate = Math.min(2, Math.max(0.2, rate));
  }

  setLoopTrajectory(loop: boolean): void {
    this.loopTrajectory = loop;
  }

  setTrajectoryInterval(seconds: number | null): void {
    this.feedSequence = undefined;
    this.trajectoryInterval = seconds === null ? null : Math.max(0.25, seconds);
    this.elapsed = 0;
  }

  setCameraMotion(motion: CameraMotion | null): void {
    this.cameraMotion = motion;
    if(!motion&&this.baseCameraConfiguration){this.cameraConfiguration=this.baseCameraConfiguration;this.applyCamera();}
  }

  setSurface(surface: SurfaceId): void {
    this.surface = surface;
    this.setCourtSurface(surface);
    this.syncArenaPresentation();
  }

  private syncArenaPresentation(): void {
    this.pausedFrame = undefined;
    const arena = this.activeAuthoredArena;
    // A refracting roof triggers a second full scene render, even when
    // barely visible. Keep it for inspections of the actual canopy.
    arena?.setRoofRefraction(this.venueReview && this.qualityMode === 'quality' && this.reviewRoofVisible && !this.courtOverview);
    const ready = arena?.hasAsset;
    this.canvas.dataset.venueAsset = arena?.state.status ?? 'idle';
    this.canvas.dataset.authoredVenue = ready ? this.environmentKey : '';
    this.canvas.dataset.venueSource = ready ? 'blender' : arena?.state.status === 'error' ? 'error' : 'loading';
    this.canvas.dataset.venueVariant = arena?.renderedVariant ?? arena?.variant ?? 'quality';
    // Seat coordinates follow the physical bowl, including in its indoor configuration.
    this.audience.setStandTint(this.environmentConfiguration.arenaStyle);
    this.audience.apply(arena?.venueId ?? this.environmentConfiguration.venue, ready ? arena.audienceManifest : undefined,
      this.environmentConfiguration.hardCourtStyle ? 'empty' : this.environmentConfiguration.audience,
      arena?.renderedVariant ?? arena?.variant ?? 'quality', arena?.audienceCeiling, arena?.upperDeck);
    // Never label a freshly loaded court with the previous stand's count
    // while its seat manifest is still in flight between metrics frames.
    this.canvas.dataset.audience = this.audience.state.status;
    this.canvas.dataset.spectators = String(this.audience.state.count);
    // Fabric casts one continuous shade, with a bounded diffuse-light allowance.
    // Reset on every asset/venue/cutaway transition; hard and fallback stay intact.
    const { venue, timeOfDay, lightDirection } = this.environmentConfiguration;
    this.courtDisplay = ready && isOutdoorVenue(arena.venueId) ? bindCourtDisplay(arena.group) : undefined;
    this.pennantTime = ready && venue === 'clay-sunset-arena' && !this.environmentConfiguration.arenaStyle
      ? bindPennants(arena.group, this.environmentConfiguration) : undefined;
    const layout = [this.environmentKey, timeOfDay, lightDirection, ready, arena?.renderedVariant, this.reviewRoofVisible, this.courtOverview].join('/');
    if (this.shadowLayout !== layout) {
      this.shadowLayout = layout;
      this.sun.shadow.needsUpdate = true;
    }
    const lighting = resolveVenueLighting(this.environmentConfiguration);
    const covered = this.reviewRoofVisible && !this.courtOverview && !isClayArenaStyle(this.environmentConfiguration.arenaStyle);
    this.audience.setDaylight(covered ? lighting.daylight * (1 - .75 * lighting.fixtureScale) : 0);
    this.shadows.setLighting(this.sun, lighting.fixtureScale);
    this.nearPlayer?.light(this.sun, lighting.fixtureScale);
    this.sun.shadow.intensity = ready && arena ? arena.sunShadowIntensity : 1;
    this.sun.shadow.radius = this.sun.shadow.intensity < 1 ? 4 : 2;
    this.canvas.dataset.sunShadowIntensity = String(this.sun.shadow.intensity);
    this.applyFloor();
    // All venue bowls/roofs must participate, not just the playing rectangle.
    this.sun.shadow.camera.left = -60;
    this.sun.shadow.camera.right = 60;
    this.sun.shadow.camera.top = 60;
    this.sun.shadow.camera.bottom = -60;
    this.sun.shadow.camera.updateProjectionMatrix();
    if (ready && this.scene.fog instanceof THREE.Fog && this.venueReview) {
      this.scene.fog.near = 200;
      this.scene.fog.far = 500;
    }
    if (ready && arena) this.applyVenueFixtures(arena.group);
    else this.shadows.setFixtures([]);
  }

  private get environmentKey() {
    const { venue, hardCourtStyle, arenaStyle } = this.environmentConfiguration;
    if (arenaStyle) return arenaStyle;
    if (venue !== 'timber-hall' || !hardCourtStyle) return venue;
    return hardCourtStyle === 'paris' ? 'paris-practice' : hardCourtStyle;
  }

  private get activeAuthoredArena(): VenueAssetManager | undefined {
    return this.authoredArenas[this.environmentKey];
  }

  /** Inspection-only cutaway; never changes gameplay or the exported master. */
  setVenueReview(roofVisible: boolean): void {
    const entering = !this.venueReview;
    this.venueReview = true;
    this.reviewRoofVisible = roofVisible;
    if (entering) this.configureShadows();
    this.syncRoofVisibility();
  }

  /** Temporary editing cutaway, independent of the saved player camera. */
  setCourtOverview(enabled: boolean): void {
    this.courtOverview = enabled;
    this.canvas.dataset.courtOverview = String(enabled);
    this.syncRoofVisibility();
  }

  private syncRoofVisibility(): void {
    // Apply to inactive managers too: asynchronous loads and quality/venue
    // switches must inherit the cutaway before their first visible frame.
    for (const arena of Object.values(this.authoredArenas)) arena.setRoofVisible(this.reviewRoofVisible && !this.courtOverview);
    this.syncArenaPresentation();
  }

  private applyVenueFixtures(group: THREE.Group): void {
    const configuration = this.environmentConfiguration;
    const { fixtureScale } = resolveVenueLighting(configuration);
    const intensity = Math.min(1.5, Math.max(.35, configuration.lightIntensity));
    this.activeAuthoredArena?.setFixtureLevel(intensity * fixtureScale);
    this.shadows.setFixtures(configureVenueFixtures(group, configuration, intensity * fixtureScale));
  }

  private applyFloor(): void {
    const { venue, weather, weatherIntensity, hardCourtColors } = this.environmentConfiguration;
    const colors = this.surface === 'hard' ? hardCourtColors : undefined;
    this.activeAuthoredArena?.applySurface(this.surface, this.materialBundle,
      isOutdoorVenue(venue) && weather === 'rain' ? weatherIntensity : 0, colors);
    this.canvas.dataset.courtColors = colors ? colors.court + '/' + colors.runoff : 'venue';
    this.pausedFrame = undefined;
  }

  setEnvironment(configuration: EnvironmentConfiguration): void {
    const previous = this.environmentConfiguration;
    this.environmentConfiguration = configuration;
    // A running native colour picker can publish many edits per second.
    // Keep the sky, crowd, fixture shadows and loaded arena intact.
    if (this.canvas.dataset.venue && previous.hardCourtColors !== configuration.hardCourtColors &&
      (Object.keys({ ...previous, ...configuration }) as (keyof EnvironmentConfiguration)[])
        .every(key => key === 'hardCourtColors' || previous[key] === configuration[key])) {
      this.applyFloor();
      return;
    }
    this.profiler?.reset();
    this.canvas.dataset.venue = this.environmentKey;
    this.canvas.dataset.timeOfDay = String(configuration.timeOfDay);
    const definition = SCENE_DEFINITIONS[configuration.venue];
    this.renderer.toneMappingExposure = resolveVenueLighting(configuration).exposure;
    this.skySystem.apply(configuration, definition);
    this.weatherSystem.apply(configuration);
    updateSceneMaterialEnvironment(this.materialBundle, isOutdoorVenue(configuration.venue) && configuration.weather === 'rain' ? configuration.weatherIntensity * 0.86 : 0);
    // Release deselected resources before activating the next venue.
    for (const [id, arena] of Object.entries(this.authoredArenas)) if (this.environmentKey !== id) arena.setActive(false);
    this.authoredArenas[this.environmentKey].setActive(true);
    this.syncArenaPresentation();
  }

  private readonly releaseGpuResources = () => {
    this.contextLost = true;
    // Keep the interactive clock at the interrupted shot. Export still
    // observes the lost context as an error through replayReadiness().
    if (this.replay) this.reportReplayState('loading');
    this.replayStartup.cancel();
    this.pausedFrame = undefined;
    this.profiler?.reset();
    // Detach Three's buffer/texture listeners while their original context
    // is lost. Retain geometry arrays, image bitmaps and material ownership.
    this.scene.traverse(object => {
      if (object instanceof THREE.InstancedMesh) object.dispose();
      if (object instanceof THREE.SkinnedMesh) object.skeleton.boneTexture?.dispose();
      if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
        object.geometry.dispose();
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        }
      }
    });
    releaseSurfaceUpload();
    this.audience.releaseTextureUploads();
    this.sun.shadow.dispose();
    this.sun.shadow.map = null;
    this.skySystem.releaseTargets();
  };

  private readonly refreshGpuResources = () => {
    this.contextLost = false;
    this.sun.shadow.needsUpdate = true;
    this.skySystem.restore(this.renderer);
    this.adaptation.reset();
    this.resize();
  };

  private configureShadows() {
    // Gameplay caches the arena depth and projects the moving pose in a
    // single batch. Only close review benefits from full self-shadowing.
    // The sky resolution remains independent of this choice.
    const compact = this.qualityMode === 'performance' || this.autoPerformance;
    const dynamic = !compact && ((this.venueReview && this.qualityMode === 'quality') || !!this.motionPreview);
    this.skySystem.setCompact(compact);
    this.sun.shadow.autoUpdate = dynamic;
    const fixtureScale = resolveVenueLighting(this.environmentConfiguration).fixtureScale;
    this.shadows.setLighting(this.sun, fixtureScale);
    this.nearPlayer?.light(this.sun, fixtureScale);
    this.sun.shadow.needsUpdate = true;
    this.fallbackBallMachine?.traverse(object => { if (object instanceof THREE.Mesh) object.castShadow = dynamic; });
    this.opponent.group.traverse(object => {
      if (object instanceof THREE.Mesh && !object.userData.opponentSilhouetteOutline) object.castShadow = dynamic;
    });
    for (const ball of this.balls) ball.castShadow = dynamic;
  }

  setQualityMode(mode: QualityMode): void {
    this.qualityMode = mode;
    this.autoPerformance = mode === 'auto' && mobileAuto(window.innerWidth, navigator.maxTouchPoints,
      window.matchMedia('(any-pointer: coarse)').matches);
    this.configureShadows();
    this.adaptation.reset();
    this.adaptivePixelRatio = mode === 'performance'
      ? Math.min(window.devicePixelRatio, 1)
      : mode === 'quality'
        ? Math.min(window.devicePixelRatio, 1.75)
        : Math.min(window.devicePixelRatio, 1.5);
    const shadowSize = Math.min(this.renderer.capabilities.maxTextureSize, mode === 'quality' ? 4096 : 2048);
    if (this.sun.shadow.mapSize.x !== shadowSize) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(shadowSize, shadowSize);
      this.sun.shadow.needsUpdate = true;
    }
    this.resize();
    for (const arena of Object.values(this.authoredArenas)) arena.setVariant(mode === 'performance' || this.autoPerformance ? 'performance' : 'quality');
    // Auto and Quality can share geometry. In that case there is no
    // asset-load callback to toggle the roof's extra transmission pass.
    if (this.venueReview) this.syncArenaPresentation();
  }

  retryVenue(): void { this.activeAuthoredArena?.retry(); this.audience.retry(); this.syncArenaPresentation(); }

  setCamera(configuration: CameraConfiguration): void {
    this.baseCameraConfiguration=configuration;
    this.cameraConfiguration = configuration;
    this.applyCamera();
  }

  aimDirectionFromClientPoint(clientX: number, clientY: number): number | null {
    if (!this.trajectory) return null;
    const bounds = this.canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return null;
    this.aimPointer.set(
      ((clientX - bounds.left) / bounds.width) * 2 - 1,
      -(((clientY - bounds.top) / bounds.height) * 2 - 1),
    );
    this.aimRaycaster.setFromCamera(this.aimPointer, this.camera);
    const point = this.aimRaycaster.ray.intersectPlane(this.courtPlane, this.courtIntersection);
    if (!point || Math.abs(point.x) > COURT.doublesWidth / 2 || Math.abs(point.z) > COURT.halfLength) return null;
    return aimDirectionToCourtPoint(this.trajectory.intent.source, point);
  }

  getDisplayedTrajectory(): ResolvedTrajectory | null { return this.lineTrajectory; }
  getDisplayedTrajectories(): readonly ResolvedTrajectory[] {
    return !this.trajectoryLine.visible || !this.lineTrajectory ? [] : this.playerPreviewLine.visible && this.session?.shotPreview?.player
      ? [this.lineTrajectory, this.session.shotPreview.player] : [this.lineTrajectory];
  }

  projectCourtPoint(point: Readonly<{x:number;y?:number;z:number}>): {x:number;y:number} | null {
    const p=new THREE.Vector3(point.x,point.y??COURT.ballRadius,point.z).project(this.camera);
    if(p.z < -1 || p.z > 1 || Math.abs(p.x)>1 || Math.abs(p.y)>1)return null;
    return {x:(p.x*.5+.5)*this.canvas.clientWidth,y:(-.5*p.y+.5)*this.canvas.clientHeight};
  }

  /** Playback opts in; editors and MotionLab keep their inspection camera. */
  setSessionCameraEnabled(enabled: boolean, motionScale = 1): void {
    this.sessionCameraEnabled = enabled;
    this.cameraMotionScale = motionScale;
  }

  courtPointFromClientPoint(clientX:number,clientY:number): {x:number;z:number} | null {
    const bounds=this.canvas.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return null;
    this.aimPointer.set((clientX-bounds.left)/bounds.width*2-1,1-(clientY-bounds.top)/bounds.height*2);
    this.aimRaycaster.setFromCamera(this.aimPointer,this.camera);
    const point=this.aimRaycaster.ray.intersectPlane(this.courtPlane,this.courtIntersection);
    return point && Math.abs(point.x)<100 && Math.abs(point.z)<100 ? {x:point.x,z:point.z}:null;
  }

  trajectorySampleFromClientPoint(clientX: number, clientY: number, thresholdPx = 11, trajectory = this.lineTrajectory): FlightSample | null {
    if (!trajectory || !this.trajectoryLine.visible) return null;
    const path = trajectory === this.lineTrajectory ? this.linePath
      : trajectory === this.session?.shotPreview?.player ? this.playerPath : trajectoryPath(trajectory);
    if (path.length < 2) return null;
    const bounds = this.canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return null;
    const pointer = { x: clientX - bounds.left, y: clientY - bounds.top };
    const projected = new THREE.Vector4();
    const project = (sample: FlightSample) => {
      projected.set(sample.position.x, sample.position.y, sample.position.z, 1)
        .applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix);
      if (projected.w <= 0 || Math.abs(projected.z) > projected.w) return null;
      return {
        x: (projected.x / projected.w * .5 + .5) * bounds.width,
        y: (-projected.y / projected.w * .5 + .5) * bounds.height,
        w: projected.w,
      };
    };
    let closest: (ClosestScreenPoint & { index: number; leftW: number; rightW: number }) | null = null;
    let start = project(path[0]!);
    for (let index = 1; index < path.length; index++) {
      const end = project(path[index]!);
      if (start && end) {
        const candidate = closestPointOnScreenSegment(pointer, start, end);
        if (!closest || candidate.distancePx < closest.distancePx) closest = { index, leftW: start.w, rightW: end.w, ...candidate };
      }
      start = end;
    }
    if (!closest || closest.distancePx > thresholdPx) return null;
    return samplePathSegment(path[closest.index - 1]!, path[closest.index]!, closest.alpha, closest.leftW, closest.rightW);
  }

  private ensureBallCount(count: number): void {
    while (this.balls.length < count) {
      const ball = new THREE.Mesh(this.ball.geometry, this.ballMaterial.clone());
      finishBall(ball);
      ball.castShadow = this.sun.shadow.autoUpdate;
      ball.scale.copy(this.ball.scale);
      this.balls.push(ball);
      this.scene.add(ball);
    }
  }

  private applyCamera(): void {
    const configuration = this.cameraConfiguration;
    const horizontalRadians = THREE.MathUtils.degToRad(configuration.fov);
    this.camera.fov = THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(horizontalRadians / 2) / this.camera.aspect),
    );
    this.camera.position.set(
      configuration.lateral,
      configuration.eyeHeight,
      -(COURT.halfLength + configuration.behindBaseline),
    );
    const rotation = cameraRotationRadians(configuration);
    this.camera.rotation.set(rotation.pitch, rotation.yaw, 0, 'YXZ');
    this.camera.updateProjectionMatrix();
  }

  onPreviewAudioFrame?: PreviewAudioFrame;

  setRunning(running: boolean): void {
    this.running = running;
    this.lastFrame = performance.now();
  }

  /** Keep GPU resources resident while a route without a court is displayed. */
  setActive(active: boolean): void {
    this.profiler?.reset();
    if (this.active === active) return;
    this.active = active;
    this.adaptation.reset();
    this.canvas.dataset.sceneActive = String(active);
    this.lastFrame = performance.now();
    this.metricStartedAt = this.lastFrame; this.metricFrames = 0;
    if (active) this.resize();
    this.renderer.setAnimationLoop(active ? this.animate : null);
  }

  reset(): void {
    this.elapsed = 0;
  }

  // A looping single-shot preview reuses three immutable events. This
  // lets the recovery and foot-placement caches survive the next frame.
  private planFeed(feed: MotionEvent, duration: number) {
    const gap = planRecovery(feed, feed).requiredDuration;
    const interval = Math.max(feed.end - feed.start + gap, this.trajectoryInterval ?? duration + .5);
    const shifted = (index: number): MotionEvent => ({
      ...feed, index, start: feed.start + index * interval, end: feed.end + index * interval,
      contactTime: feed.contactTime + index * interval,
    });
    return { interval, single: [feed], loop: [feed, shifted(1), shifted(2)] };
  }

  private readonly animate = (now: number): void => {
    if (!this.contextLost && !this.replayCapture) this.drawScene(now);
  };

  private drawScene(now: number, snapshot?: ReplayFrame): void {
    // Avoid paying for a full fallback stadium and its shader set behind
    // the loading overlay. Keep the fallback for slow/offline assets.
    if (!snapshot && this.replay && !this.replayStartup.ready) {
      if (this.replayStartup.waiting(this.renderer, now)) return;
      if (now < this.replayWaitUntil && this.replayAssets() === 'loading') return;
      if (this.replayStartup.ready) this.reportReplayState();
    }
    // Resizing a drawing buffer can synchronously drain the driver queue.
    if (!snapshot) this.resizeBeforeRender();
    const replayFrame = snapshot ?? this.replay?.sample(this.camera.aspect);
    // A paused replay returns the same immutable frame. Keep the last image
    // instead of redrawing the court at 60 Hz behind a dialog or on a seek.
    if (!snapshot && replayFrame && !this.captureActive && !this.profiler) {
      if (this.pausedFrame === replayFrame && this.audience.state === this.pausedAudience &&
          (this.playbackReadiness() === 'ready' && this.lastRigState === 'ready' || now - this.pausedAt < 1000)) return;
      this.pausedAt = now;
      this.pausedFrame = replayFrame;
      this.pausedAudience = this.audience.state;
    } else this.pausedFrame = undefined;
    this.profiler?.beginFrame(now, document.visibilityState === 'visible');
    const delta = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    const previousTime = this.elapsed;
    if (this.replay) this.elapsed = replayFrame?.timeSeconds ?? 0;
    else if (this.sessionClock) this.elapsed = this.sessionClock.current;
    else if (this.running) this.elapsed += delta * this.playbackRate;
    if (this.session && !this.session.previewLoop && !this.session.planningIssues?.length
      && !this.sessionClock && this.loopTrajectory && this.session.duration > 0) this.elapsed %= this.session.duration;
    // A repeated preview or editor feed can restart on either clock.
    // Keep wind and rain continuous over that seam. A seek in a timed
    // rehearsal still reproduces the same weather at the same instant.
    if (!this.loopTrajectory) this.weatherTime = this.elapsed;
    else if (this.running) this.weatherTime += delta * this.playbackRate;
    if (!snapshot || !this.scene.environment) this.skySystem.update(now);
    this.weatherSystem.update(this.weatherTime);
    if (this.pennantTime) this.pennantTime.value = this.weatherTime;
    this.profiler?.mark('environment');
    let opponentRoot: MotionSample['root'] | undefined;
    let practiceRepetition: CompiledRepetition | undefined;
    let previewStart = 3;
    let cameraTimeline = this.session?.cameraTimeline;
    let feedBounce: SpatialCue | undefined;
    const audioFlights: { trajectory: ResolvedTrajectory; time: number }[] = [];
    if (this.replay) this.renderReplay(replayFrame ?? null);
    else if (this.trajectory) {
      const duration = this.trajectory.samples.at(-1)?.time ?? 0;
      let events = this.motionEvents;
      let motionTime = this.elapsed;
      const visibleFlights: { trajectory: ResolvedTrajectory; time: number }[] = [];
      if (this.session) {
        const frame=this.practicePreview?.frame(this.elapsed);
        const flights=frame?.flights ?? sessionFlights(this.session,this.elapsed);
        if (frame) {
          events = frame.events;
          cameraTimeline = frame.cameraTimeline;
        }
        this.canvas.dataset.previewCycle=String(frame?.cycle ?? 0);
        this.canvas.dataset.previewNextContact=String(frame?.nextContact ?? 0);
        visibleFlights.push(...flights);
        audioFlights.push(...flights);
        this.canvas.dataset.ballPhase=flights[0]?.phase??'none';
        this.canvas.dataset.sessionTime=this.elapsed.toFixed(4);
        const repetition = frame?.repetition ?? lastStarted(this.session.repetitions, motionTime) ?? this.session.repetitions[0];
        practiceRepetition = repetition;
        if (repetition) {
          const index=repetition.index, cycle=frame?.cycle??0;
          if(index!==this.sessionIndex || cycle!==this.previewCycle){this.sessionIndex=index;this.previewCycle=cycle;this.onSessionIndex?.(index,repetition);}
        }
        const path = this.session.mode === 'quick-practice' ? repetition?.trajectory : flights[0]?.trajectory ?? repetition?.trajectory;
        if (path) this.setTrajectoryLine(path);
      } else if (this.previewEvent) {
        const { interval, loop, single } = this.feedSequence ??= this.planFeed(this.previewEvent, duration);
        const cycle = this.loopTrajectory ? Math.max(0, Math.floor((this.elapsed - 3) / interval)) : 0;
        previewStart += cycle * interval;
        events = this.loopTrajectory ? loop : single;
        if (cycle > 0) motionTime = this.elapsed - (cycle - 1) * interval;
        const first = this.loopTrajectory ? Math.max(0, cycle - Math.ceil(duration / interval)) : 0;
        for (let index = cycle; index >= first; index -= 1) {
          const age = this.elapsed - 3 - index * interval;
          if (age >= 0 && age <= duration) visibleFlights.push({ trajectory: this.trajectory, time: age });
        }
      }
      this.profiler?.mark('session');
      const placement = this.opponentPositionControl.position ?? this.session?.opponentIdle;
      const motion: MotionSample | null = placement ? { root: { x: placement.x, y: 0, z: placement.z }, yaw: Math.PI, hand: placement.hand,
        layers: [{ clip: 'ready', time: 0, weight: 1 }], event: null, verticalCorrection: 0, toss: null }
        : this.motionPreview ? this.motionPreview(motionTime) : sampleOpponentTimeline(events, motionTime);
      // Share a single trajectory sample with the ball mesh, even in slow motion.
      const lead = visibleFlights[0];
      const incoming = lead && lead.trajectory.intent.source.z < 0 ? sampleTrajectoryAt(lead.trajectory, lead.time, false) : undefined;
      opponentRoot = motion?.root;
      if (motion) {
        this.opponent.sampleMotion(motion, receivingFocus(motion, motionTime, incoming));
        this.canvas.dataset.motionClip = motion.layers.find(layer => layer.weight > .5)?.clip ?? 'ready';
        this.canvas.dataset.motionTime = motion.layers[0]?.time.toFixed(4) ?? '0';
        this.canvas.dataset.opponentRoot = [motion.root.x, motion.root.z].map(v => v.toFixed(4)).join(',');
        if (motion.event && Math.abs(motionTime - motion.event.contactTime) < 1 / 60) {
          const contact = this.opponent.getContactPosition();
          if (contact) this.canvas.dataset.contactError = contact.distanceTo(this.focusPoint.set(motion.event.source.x, motion.event.source.y, motion.event.source.z)).toFixed(5);
          else delete this.canvas.dataset.contactError;
        } else delete this.canvas.dataset.contactError;
      }
      this.profiler?.mark('opponent');
      if (this.onPreviewAudioFrame && motion?.event?.feed) {
        // Editor loops reuse motion time. Report only the actual crossing
        // on the continuous playback clock, even if a slow frame spans it.
        const offset = this.elapsed - motionTime;
        const impact = motion.event.contactTime - motion.event.feed.rise + offset;
        if (previousTime < impact && impact <= this.elapsed) feedBounce = feedBounceCue(motion.event, offset);
      }
      const serviceBall = motion && this.opponent.serviceBall(motion);
      this.ensureBallCount(Math.max(1, visibleFlights.length + (serviceBall ? 1 : 0)));
      for (let index = 0; index < this.balls.length; index += 1) {
        const ball = this.balls[index]!;
        const flight = visibleFlights[index];
        const toss = index === visibleFlights.length ? serviceBall : null;
        ball.visible = !this.shotPreviewPending && (!!flight || !!toss);
        if (!ball.visible) continue;
        const position = toss ?? (index === 0 ? incoming : undefined) ?? sampleTrajectoryAt(flight!.trajectory, flight!.time, false);
        ball.position.set(position.x, position.y, position.z);
        if (flight) orientBall(ball, flight.trajectory, flight.time);
        else ball.quaternion.identity();
        // A toss or virtual return has not crossed from the opposite court half.
        ball.userData.focusSourceZ = flight?.trajectory.intent.source.z ?? position.z;
      }
      const cycleTime = visibleFlights[0]?.time ?? 0;
      const ballActive = visibleFlights.length > 0;
      this.ballTrail.visible = this.showBallTrail && ballActive && !this.shotPreviewPending
        && !(this.session?.mode === 'quick-practice' && (visibleFlights[0]?.trajectory.intent.source.z ?? 0) < 0);
      if (this.ballTrail.visible) {
        for (let index = 9; index >= 0; index -= 1) {
          const trailPosition = sampleTrajectoryAt(visibleFlights[0]!.trajectory, Math.max(0, cycleTime - index * 0.018), false);
          this.trailPositions.setXYZ(9 - index, trailPosition.x, trailPosition.y, trailPosition.z);
        }
        this.trailPositions.needsUpdate = true;
        this.ballTrail.geometry.computeBoundingSphere();
      }
    } else {
      for (const ball of this.balls) ball.visible = false;
      this.ballTrail.visible = false;
    }
    this.profiler?.mark('balls');
    if (this.courtDisplay) {
      // A reconstructed flight never supplies a measured radar value.
      const speed = this.replay ? replayFrame?.radarKph : this.session ? lastLaunchSpeed(this.session, this.elapsed, practiceRepetition)
        : this.trajectory && this.previewEvent && this.elapsed >= this.previewEvent.contactTime
          ? this.trajectory.resolved.launchSpeedKmh : undefined;
      this.courtDisplay(this.shotPreviewPending || this.motionPreview ? undefined : speed);
    }
    if (this.sessionCameraEnabled && !this.courtOverview && cameraTimeline && (this.sessionClock || cameraTimeline.practice)) {
      const camera = sampleCameraTimeline(cameraTimeline, this.elapsed, opponentRoot, this.camera.aspect,
        this.baseCameraConfiguration ?? undefined, this.cameraMotionScale);
      const exchange = cameraTimeline.tennis && cameraExchangeAt(cameraTimeline.tennis, this.elapsed);
      this.canvas.dataset.cameraPhase = cameraTimeline.practice ? practiceCameraPhase(cameraTimeline.practice, this.elapsed)
        : exchange ? tennisCameraPhase(exchange, this.elapsed) : 'reset';
      if (camera !== this.cameraConfiguration) {
        this.cameraConfiguration = camera;
        this.applyCamera();
      }
    } else if (!this.replay && this.cameraMotion) {
      const delay = this.cameraMotion.delay ?? 0;
      const currentContact = practiceRepetition && practiceRepetition.startTime <= this.elapsed ? practiceRepetition.startTime : 3;
      const raw = Math.min(1, Math.max(0, (this.elapsed - currentContact - delay) / Math.max(0.001, this.cameraMotion.duration)));
      const alpha = raw * raw * (3 - 2 * raw);
      const from = this.cameraMotion.from;
      const to = this.cameraMotion.to;
      this.cameraConfiguration = {
        eyeHeight: THREE.MathUtils.lerp(from.eyeHeight, to.eyeHeight, alpha),
        behindBaseline: THREE.MathUtils.lerp(from.behindBaseline, to.behindBaseline, alpha),
        lateral: THREE.MathUtils.lerp(from.lateral, to.lateral, alpha),
        yaw: THREE.MathUtils.lerp(from.yaw, to.yaw, alpha),
        pitch: THREE.MathUtils.lerp(from.pitch, to.pitch, alpha),
        fov: THREE.MathUtils.lerp(from.fov, to.fov, alpha),
      };
      this.applyCamera();
    }
    this.onPreviewAudioFrame?.(this.elapsed, audioFlights, this.cameraConfiguration, feedBounce);
    this.audience.update(this.elapsed);
    this.updateBounceMarkers(practiceRepetition, previewStart, replayFrame?.mark);
    this.playerCameraControl.update();
    const cameraScreen = JSON.stringify(this.playerCameraControl.screenPoints());
    if (this.canvas.dataset.playerCameraScreen !== cameraScreen) this.canvas.dataset.playerCameraScreen = cameraScreen;
    this.opponentPositionControl.update();
    const cursor = this.playerCameraControl.cursor || this.opponentPositionControl.cursor || this.returnLandingZoneControl.cursor || this.landingZoneControl.cursor;
    if (this.canvas.style.cursor !== cursor) this.canvas.style.cursor = cursor;
    this.shadows.update(this.opponent.group, this.balls);
    this.updateBallHighlight();
    this.profiler?.mark('presentation');
    if (!snapshot && this.replay && !this.replayStartup.ready &&
        this.replayStartup.prepare(this.renderer, this.scene, this.camera, now)) {
      this.pausedFrame = undefined;
      this.reportReplayState();
      this.profiler?.endFrame();
      return;
    }
    this.profiler?.beginGpu();
    this.renderer.render(this.scene, this.camera);
    this.profiler?.endGpu();
    this.profiler?.mark('renderSubmit');
    if (snapshot) { this.profiler?.endFrame(); return; }
    if (this.replay) {
      if (!this.replayStartup.ready) this.replayStartup.submitted(this.renderer, now);
      this.reportReplayState();
    }
    this.metricFrames += 1;
    const metricElapsed = now - this.metricStartedAt;
    const venueState = this.activeAuthoredArena?.state.status;
    if (metricElapsed >= 1000 || (this.replay && venueState && venueState !== this.reportedVenue)) {
      this.reportedVenue = venueState;
      if (this.profiler) this.canvas.dataset.rendererProfile = JSON.stringify(this.getRendererProfile());
      this.canvas.dataset.landingZone=JSON.stringify(this.lineTrajectory?.intent.landingZone??null);
      this.canvas.dataset.landingTarget=JSON.stringify(this.lineTrajectory?.intent.target??null);
      this.canvas.dataset.shotPreview=JSON.stringify(this.session?.shotPreview ? Object.fromEntries(Object.entries(this.session.shotPreview).map(([role, flight]) => [role, { source: flight.intent.source, target: flight.intent.target, zone: flight.intent.landingZone, bounce: flight.events.find(event => event.type === 'bounce')?.position, resolved: flight.resolved }])) : null);
      this.canvas.dataset.landingZoneScreen=JSON.stringify(this.landingZoneControl.screenPoints());
      this.canvas.dataset.returnLandingZoneScreen=JSON.stringify(this.returnLandingZoneControl.screenPoints());
      this.canvas.dataset.opponentPlacementScreen=JSON.stringify(this.opponentPositionControl.screenPoint());
      this.canvas.dataset.zoneSnapshotAt = String(now);
      this.canvas.dataset.cameraPose = JSON.stringify(this.cameraConfiguration);
      this.canvas.dataset.audience = this.audience.state.status;
      this.canvas.dataset.spectators = String(this.audience.state.count);
      this.onMetrics?.({
        fps: Math.round((this.metricFrames * 1000) / Math.max(1, metricElapsed)),
        frameMs: metricElapsed / this.metricFrames,
        pixelRatio: this.renderer.getPixelRatio(),
        renderer: this.renderer.capabilities.isWebGL2 ? 'WebGL 2' : 'WebGL 1',
        quality: this.qualityMode,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        textures: this.renderer.info.memory.textures,
        venueAsset: { ...(this.activeAuthoredArena?.state ?? { status: 'idle', loadedBytes: 0, totalBytes: 0 }), hasAsset: this.activeAuthoredArena?.hasAsset ?? false },
        audience: this.audience.state,
        practiceIssue: this.practicePreview?.issue,
      });
      const fps = (this.metricFrames * 1000) / Math.max(1, metricElapsed);
      if (this.qualityMode === 'auto' && (!this.replay || this.metricFrames > 2)) {
        const ceiling = courtRatio(this.rendererSize.x, this.rendererSize.y, Math.min(window.devicePixelRatio, 1.5), this.autoPerformance);
        const actual = this.renderer.getPixelRatio();
        const target = this.adaptation.sample(fps, actual, ceiling, !this.captureActive && metricElapsed < 1800
          && document.visibilityState === 'visible' && this.activeAuthoredArena?.state.status === 'ready'
          && this.audience.state.status !== 'loading');
        if (target?.compact && !this.autoPerformance) {
          this.autoPerformance = true;
          this.configureShadows();
          for (const arena of Object.values(this.authoredArenas)) arena.setVariant('performance');
          this.resize();
        }
        if (target && actual !== target.ratio) {
          this.adaptivePixelRatio = target.ratio;
          this.resize();
        }
      }
      this.metricFrames = 0;
      this.metricStartedAt = now;
    }
    this.profiler?.endFrame();
  };

  /** Opt in with ?profileRenderer=1. No timers or adapter queries otherwise. */
  getRendererProfile() {
    if (!this.profiler) return null;
    return {
      ...this.profiler.snapshot(), visible: document.visibilityState === 'visible',
      buffer: { width: this.canvas.width, height: this.canvas.height, pixels: this.canvas.width * this.canvas.height },
      css: { width: this.canvas.clientWidth, height: this.canvas.clientHeight },
      pixelRatio: this.renderer.getPixelRatio(), quality: this.qualityMode,
      venue: this.environmentConfiguration.venue,
      variant: this.activeAuthoredArena?.renderedVariant ?? this.activeAuthoredArena?.variant,
      requestedVariant: this.activeAuthoredArena?.variant,
      audience: this.audience.state, shadowMapSize: this.sun.shadow.mapSize.x,
      previewPreparation: this.practicePreview?.preparation,
      drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures,
    };
  }

  resetRendererProfile(): void { this.profiler?.reset(); }

  private captureActive = false;

  setCaptureActive(active: boolean): void {
    if (this.captureActive === active) return;
    this.captureActive = active;
    this.resize();
  }

  private resize(): void {
    // A canvas size assignment clears its drawing buffer, even at the same size.
    // ResizeObserver and end-of-frame auto quality must never erase a presented frame.
    this.resizePending = true;
    this.pausedFrame = undefined;
  }

  private resizeBeforeRender(): void {
    if (!this.resizePending) return;
    if (!this.active || !this.canvas.clientWidth || !this.canvas.clientHeight) return;
    this.resizePending = false;
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    const preferred = courtRatio(width, height, this.adaptivePixelRatio, this.autoPerformance || this.qualityMode === 'performance');
    const pixelRatio = capturePixelRatio(width, height, preferred, this.captureActive);
    this.renderer.getSize(this.rendererSize);
    if (this.rendererSize.x === width && this.rendererSize.y === height && this.renderer.getPixelRatio() === pixelRatio) return;
    this.profiler?.reset();
    this.renderer.setDrawingBufferSize(width, height, pixelRatio);
    this.rendererSize.set(width, height);
    this.camera.aspect = width / height;
    this.applyCamera();
  }

  dispose(): void {
    this.setReplay(null);
    this.nearPlayer?.dispose();
    this.profiler?.dispose();
    this.practicePreview?.dispose();
    this.canvas.removeEventListener('webglcontextlost', this.releaseGpuResources);
    this.canvas.removeEventListener('webglcontextrestored', this.refreshGpuResources);
    this.resizeObserver.disconnect();
    this.renderer.setAnimationLoop(null);
    for (const arena of Object.values(this.authoredArenas)) arena.dispose();
    this.audience.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    // Surface override materials may never have been attached to a mesh.
    for (const material of Object.values(this.materialBundle.materials)) materials.add(material);
    this.scene.traverse((object) => {
      if (
        object.name === 'dynamic-physical-sky'
        || object.name === 'procedural-wind-driven-rain'
      ) return;
      if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.LineSegments) {
        geometries.add(object.geometry);
        const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of objectMaterials) materials.add(material);
      }
    });
    for (const material of materials) {
      for (const property of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'emissiveMap'] as const) {
        const texture = (material as THREE.MeshStandardMaterial)[property];
        if (texture instanceof THREE.Texture) textures.add(texture);
      }
    }
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
    this.shadows.mesh.dispose();
    this.sun.shadow.dispose();
    this.skySystem.dispose();
    this.weatherSystem.dispose();
    this.opponent.dispose();
    this.renderer.dispose();
  }
}
