import type { PreviewAudioFrame } from '../engine/audio/previewCues';
import { t, message as translateMessage } from '../i18n/locale';
import { useEffect, useLayoutEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { cameraFovAfterWheel, cameraLookAfterDrag, type CameraLook } from '../domain/camera';
import type { SurfaceId } from '../domain/court';
import { DEFAULT_ENVIRONMENT, type EnvironmentConfiguration } from '../domain/environment';
import {
  TennisScene,
  type CameraConfiguration,
  type CameraMotion,
  type QualityMode,
  type SceneMetrics,
} from '../engine/rendering/TennisScene';
import type { ReplayReader } from '../match-replay/guide';
import type { FlightSample, ResolvedTrajectory } from '../engine/trajectory/physics';
import { trajectoryReadout } from '../engine/trajectory/trajectoryReadout';
import type { CompiledRepetition, CompiledSession } from '../engine/session/compileSession';
import type { LandingZone } from '../engine/trajectory/landingZone';
import type { OpponentPlacement } from '../engine/rendering/OpponentPositionControl';
import { DEFAULT_BALL_FOCUS, type BallFocusSettings } from '../engine/rendering/ballFocus';

export type SceneViewportProps = Readonly<{
  active?: boolean;
  viewKey?: object;
  onCaptureSource?: (canvas: HTMLCanvasElement | null) => void;
  captureActive?: boolean;
  camera: CameraConfiguration;
  courtOverview?: boolean;
  playerCamera?: CameraConfiguration;
  onPlayerCameraChange?: (camera: CameraConfiguration) => void;
  trajectory: ResolvedTrajectory | null;
  replay?: ReplayReader;
  surface: SurfaceId;
  environment?: EnvironmentConfiguration;
  quality?: QualityMode;
  running: boolean;
  resetToken: number;
  showTrajectory?: boolean;
  showLandingZones?: boolean;
  playbackRate?: number;
  loopTrajectory?: boolean;
  trajectoryInterval?: number | null;
  cameraMotion?: CameraMotion | null;
  followSessionCamera?: boolean;
  cameraMotionScale?: number;
  highContrastBall?: boolean;
  ballFocus?: BallFocusSettings;
  showBallTrail?: boolean;
  onAimChange?: (directionDeg: number) => void;
  onLandingZoneChange?: (zone: LandingZone) => void;
  onLandingZoneDraft?: (zone: LandingZone | null) => void;
  onReturnLandingZoneDraft?: (zone: LandingZone | null) => void;
  shotPreviewPending?: boolean;
  onCameraFovChange?: (fov: number) => void;
  onCameraLookChange?: (look: CameraLook) => void;
  onCameraViewCommit?: (camera: CameraConfiguration) => void;
  returnLandingZone?: LandingZone;
  nearLandingZone?: LandingZone;
  nearLandingZoneLimits?: LandingZone;
  onReturnLandingZoneChange?: (zone: LandingZone) => void;
  opponentPlacement?: OpponentPlacement;
  onOpponentPositionChange?: (point: OpponentPlacement) => void;
  onMetrics: (metrics: SceneMetrics) => void;
  onPointerActivity?: () => void;
  session?: CompiledSession;
  onPreviewAudioFrame?: PreviewAudioFrame;
  sessionClock?: Readonly<{ current: number }>;
  onSessionIndex?: (index:number, repetition: CompiledRepetition)=>void;
}>;

type CameraPointerDrag = {
  pointerId: number;
  mode: 'look' | 'aim' | 'landing' | 'return' | 'opponent' | 'player';
  lastX: number;
  lastY: number;
  look: CameraLook;
};

type TrajectoryTooltipState = Readonly<{
  x: number;
  y: number;
  placeBelow: boolean;
  sample: FlightSample;
  trajectory: ResolvedTrajectory;
}>;

export function SceneViewport({
  active = true,
  viewKey,
  onCaptureSource,
  captureActive = false,
  camera,
  courtOverview = false,
  playerCamera, onPlayerCameraChange,
  trajectory,
  replay,
  surface,
  environment = DEFAULT_ENVIRONMENT,
  quality = 'auto',
  running,
  resetToken,
  showTrajectory = true,
  showLandingZones = false,
  playbackRate = 1,
  loopTrajectory = true,
  trajectoryInterval = null,
  cameraMotion = null,
  followSessionCamera = false,
  cameraMotionScale = 1,
  highContrastBall = false,
  ballFocus = DEFAULT_BALL_FOCUS,
  showBallTrail = false,
  onAimChange,
  onLandingZoneChange,
  onLandingZoneDraft,
  onReturnLandingZoneDraft,
  shotPreviewPending = false,
  onCameraFovChange,
  onCameraLookChange,
  onCameraViewCommit,
  returnLandingZone,
  nearLandingZone,
  nearLandingZoneLimits,
  onReturnLandingZoneChange,
  opponentPlacement,
  onOpponentPositionChange,
  onMetrics,
  onPointerActivity,
  session,
  sessionClock,
  onPreviewAudioFrame,
  onSessionIndex,
}: SceneViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<TennisScene | null>(null);
  const pointerDrag = useRef<CameraPointerDrag | null>(null);
  const keyboardZone = useRef<'landingZoneControl' | 'returnLandingZoneControl'>('landingZoneControl');
  const metricsListener = useRef(onMetrics);
  metricsListener.current = onMetrics;
  const [error, setError] = useState<string | null>(null);
  const [venueStatus, setVenueStatus] = useState<SceneMetrics['venueAsset']>({ status: 'loading', loadedBytes: 0, totalBytes: 0, hasAsset: false });
  const [audienceError, setAudienceError] = useState<string | null>(null);
  const [practiceIssue, setPracticeIssue] = useState<string | undefined>();
  const initialSceneOptions = useRef({ quality, environment, deferOpponent: !!replay?.ballOnly });
  const captureSource = useRef(onCaptureSource);
  const zoomCommitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if(zoomCommitTimer.current)clearTimeout(zoomCommitTimer.current);
  },[viewKey,resetToken]);
  const [trajectoryTooltip, setTrajectoryTooltip] = useState<TrajectoryTooltipState | null>(null);

  const zoomFromWheel = useEffectEvent((event: WheelEvent) => {
    if (!onCameraFovChange) return;
    event.preventDefault();
    const deltaPixels = event.deltaY * (event.deltaMode === 1
      ? 16
      : event.deltaMode === 2 ? (event.currentTarget as HTMLCanvasElement).clientHeight : 1);
    const fov = cameraFovAfterWheel(camera.fov, deltaPixels);
    onCameraFovChange(fov);
    if(zoomCommitTimer.current)clearTimeout(zoomCommitTimer.current);
    if(onCameraViewCommit)zoomCommitTimer.current=setTimeout(()=>onCameraViewCommit({...camera,fov}),180);
  });
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // React delegates wheel events passively. Custom zoom must cancel scrolling.
    const listener = (event: WheelEvent) => zoomFromWheel(event);
    canvas.addEventListener('wheel', listener, { passive: false });
    return () => { canvas.removeEventListener('wheel', listener); if(zoomCommitTimer.current)clearTimeout(zoomCommitTimer.current); };
  }, []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let scene: TennisScene;
    try {
      scene = new TennisScene(canvas, metrics => {
        metricsListener.current(metrics);
        setVenueStatus(previous => previous.status === metrics.venueAsset.status && previous.loadedBytes === metrics.venueAsset.loadedBytes && previous.hasAsset === metrics.venueAsset.hasAsset && previous.message === metrics.venueAsset.message ? previous : metrics.venueAsset);
        setAudienceError(metrics.audience.status === 'error' ? metrics.audience.message ?? 'Audience unavailable' : null);
        setPracticeIssue(metrics.practiceIssue);
      }, initialSceneOptions.current);
      sceneRef.current = scene;
      captureSource.current?.(canvas);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The 3D renderer could not start.');
      return;
    }
    return () => {
      captureSource.current?.(null);
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    // A released viewport also has no replay. Wait until another route claims it.
    if (active && !replay?.ballOnly) sceneRef.current?.requestOpponent();
  }, [active, replay?.ballOnly]);

  useEffect(() => { sceneRef.current?.setCaptureActive(captureActive); }, [captureActive]);

  useEffect(() => {
    sceneRef.current?.landingZoneControl.end(false);
    sceneRef.current?.landingZoneControl.leave();
    sceneRef.current?.returnLandingZoneControl.end(false);
    sceneRef.current?.returnLandingZoneControl.leave();
    sceneRef.current?.playerCameraControl.end(false);
    sceneRef.current?.playerCameraControl.leave();
    sceneRef.current?.opponentPositionControl.end(false);
    sceneRef.current?.opponentPositionControl.leave();
    const drag = pointerDrag.current, canvas = canvasRef.current;
    if (drag && canvas?.hasPointerCapture(drag.pointerId)) canvas.releasePointerCapture(drag.pointerId);
    pointerDrag.current = null;
    setTrajectoryTooltip(null);
  }, [viewKey, active]);
  useEffect(() => {
    const update = () => sceneRef.current?.setActive(active && !document.hidden);
    update(); document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, [active]);

  useLayoutEffect(() => sceneRef.current?.setCamera(camera), [camera, followSessionCamera, viewKey]);
  useLayoutEffect(() => { sceneRef.current?.playerCameraControl.configure(courtOverview ? playerCamera ?? null : null, onPlayerCameraChange ?? null); }, [courtOverview, playerCamera, onPlayerCameraChange]);
  useEffect(() => {
    if (!active || !replay || !audienceError) return;
    const retry = () => sceneRef.current?.retryVenue();
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [active, replay, audienceError]);
  useEffect(() => sceneRef.current?.setCourtOverview(courtOverview), [courtOverview]);
  useEffect(() => sceneRef.current?.opponentPositionControl.configure(opponentPlacement ?? null, onOpponentPositionChange ?? null), [opponentPlacement, onOpponentPositionChange]);
  useEffect(() => sceneRef.current?.setBallFocus(ballFocus), [ballFocus]);
  useLayoutEffect(() => sceneRef.current?.setLandingZonesVisible(showLandingZones), [showLandingZones]);
  useEffect(() => sceneRef.current?.setReturnLandingZone(returnLandingZone ?? null, onReturnLandingZoneChange ?? null), [returnLandingZone, onReturnLandingZoneChange]);
  useEffect(() => sceneRef.current?.setNearLandingZone(nearLandingZone ?? null, nearLandingZoneLimits), [nearLandingZone, nearLandingZoneLimits]);
  useLayoutEffect(() => { if (sceneRef.current) sceneRef.current.onPreviewAudioFrame = onPreviewAudioFrame; }, [onPreviewAudioFrame]);
  useLayoutEffect(() => sceneRef.current?.setSession(session ?? null, sessionClock ?? null, onSessionIndex), [session, sessionClock, onSessionIndex]);
  useLayoutEffect(() => sceneRef.current?.setShotPreviewPending(shotPreviewPending), [shotPreviewPending]);
  useEffect(() => sceneRef.current?.landingZoneControl.setDraftListener(onLandingZoneDraft ?? null), [onLandingZoneDraft]);
  useEffect(() => sceneRef.current?.returnLandingZoneControl.setDraftListener(onReturnLandingZoneDraft ?? null), [onReturnLandingZoneDraft]);
  useLayoutEffect(() => {
    if (error) replay?.onRigState?.('unsupported');
    else sceneRef.current?.setReplay(replay ?? null);
  }, [error, replay]);
  useLayoutEffect(() => { if (trajectory) sceneRef.current?.setTrajectory(trajectory); }, [trajectory]);
  useEffect(() => sceneRef.current?.setLandingZoneInteraction(
    onLandingZoneChange ?? null), [onLandingZoneChange]);
  useEffect(() => sceneRef.current?.setSurface(surface), [surface]);
  useEffect(() => sceneRef.current?.setEnvironment(environment), [environment]);
  useEffect(() => sceneRef.current?.setQualityMode(quality), [quality]);
  useLayoutEffect(() => sceneRef.current?.setRunning(running), [running]);
  useLayoutEffect(() => sceneRef.current?.reset(), [resetToken]);
  useEffect(() => sceneRef.current?.setTrajectoryVisible(showTrajectory), [showTrajectory]);
  useEffect(() => sceneRef.current?.setPlaybackRate(playbackRate), [playbackRate]);
  useEffect(() => sceneRef.current?.setLoopTrajectory(loopTrajectory), [loopTrajectory]);
  useEffect(() => sceneRef.current?.setTrajectoryInterval(trajectoryInterval), [trajectoryInterval]);
  useEffect(() => sceneRef.current?.setCameraMotion(cameraMotion), [cameraMotion]);
  useLayoutEffect(() => sceneRef.current?.setSessionCameraEnabled(followSessionCamera, cameraMotionScale),
    [followSessionCamera, cameraMotionScale]);
  useEffect(() => sceneRef.current?.setBallPresentation(highContrastBall, showBallTrail), [highContrastBall, showBallTrail]);

  const updateAimFromPointer = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const direction = sceneRef.current?.aimDirectionFromClientPoint(event.clientX, event.clientY);
    if (direction !== null && direction !== undefined) onAimChange?.(direction);
  };

  const updateFromPointer = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = pointerDrag.current;
    if (drag && drag.pointerId === event.pointerId) {
      setTrajectoryTooltip(null);
      if (drag.mode === 'player') { sceneRef.current?.playerCameraControl.move(event.clientX, event.clientY); return; }
      if (drag.mode === 'opponent') {
        sceneRef.current?.opponentPositionControl.move(event.clientX, event.clientY); return;
      }
      if (drag.mode === 'landing') {
        sceneRef.current?.landingZoneControl.move(event.clientX, event.clientY);
        return;
      }
      if (drag.mode === 'return') {
        sceneRef.current?.returnLandingZoneControl.move(event.clientX, event.clientY);
        return;
      }
      if (drag.mode === 'aim') {
        updateAimFromPointer(event);
        return;
      }
      const look = cameraLookAfterDrag(drag.look, event.clientX - drag.lastX, event.clientY - drag.lastY);
      pointerDrag.current = { ...drag, lastX: event.clientX, lastY: event.clientY, look };
      onCameraLookChange?.(look);
      return;
    }
    if (sceneRef.current?.playerCameraControl.hover(event.clientX, event.clientY)) {
      sceneRef.current.opponentPositionControl.leave(); sceneRef.current.landingZoneControl.leave(); sceneRef.current.returnLandingZoneControl.leave(); setTrajectoryTooltip(null); return;
    }
    if (sceneRef.current?.opponentPositionControl.hover(event.clientX, event.clientY)) {
      sceneRef.current.landingZoneControl.leave(); sceneRef.current.returnLandingZoneControl.leave();
      setTrajectoryTooltip(null); return;
    }
    const landingHover = showTrajectory && sceneRef.current?.landingZoneControl.hover(event.clientX, event.clientY);
    const returnHover = sceneRef.current?.returnLandingZoneControl.hover(event.clientX, event.clientY);
    if (landingHover || returnHover) {
      keyboardZone.current = returnHover ? 'returnLandingZoneControl' : 'landingZoneControl';
      setTrajectoryTooltip(null);
      return;
    }
    if (!showTrajectory) return;
    const hit = sceneRef.current?.getDisplayedTrajectories().map(path => ({ path, sample: sceneRef.current?.trajectorySampleFromClientPoint(event.clientX, event.clientY, 11, path) })).find(hit => hit.sample);
    if (!hit?.sample) {
      setTrajectoryTooltip(null);
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const localX = event.clientX - bounds.left;
    const localY = event.clientY - bounds.top;
    setTrajectoryTooltip({
      x: Math.min(Math.max(localX, 136), Math.max(136, bounds.width - 136)),
      y: localY,
      placeBelow: localY < 150,
      sample: hit.sample,
      trajectory: hit.path,
    });
  };

  const finishPointer = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointerDrag.current?.pointerId !== event.pointerId) return;
    if (pointerDrag.current.mode === 'landing') sceneRef.current?.landingZoneControl.end(event.type === 'pointerup');
    if (pointerDrag.current.mode === 'return') sceneRef.current?.returnLandingZoneControl.end(event.type === 'pointerup');
    if (pointerDrag.current.mode === 'player') sceneRef.current?.playerCameraControl.end(event.type === 'pointerup');
    if (pointerDrag.current.mode === 'opponent') sceneRef.current?.opponentPositionControl.end(event.type === 'pointerup');
    if (pointerDrag.current.mode === 'look' && event.type === 'pointerup') onCameraViewCommit?.({...camera,...pointerDrag.current.look});
    pointerDrag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (event.type === 'pointerup' && event.pointerType !== 'touch') sceneRef.current?.landingZoneControl.hover(event.clientX, event.clientY);
    else sceneRef.current?.landingZoneControl.leave();
    if (event.type === 'pointerup' && event.pointerType !== 'touch') sceneRef.current?.returnLandingZoneControl.hover(event.clientX, event.clientY);
    else sceneRef.current?.returnLandingZoneControl.leave();
  };

  const interactionHint = [
    onPlayerCameraChange ? 'Drag camera to move · Drag direction handle to turn' : null,
    onOpponentPositionChange ? 'Drag opponent to place' : null,
    onLandingZoneChange ? 'Drag zone to move · Edges to resize' : null,
    onCameraLookChange ? onLandingZoneChange ? 'Drag elsewhere to look' : 'Left-drag to look' : null,
    onCameraFovChange ? 'Wheel to zoom' : null,
    !onLandingZoneChange && onAimChange ? 'Right-drag to aim' : null,
    showTrajectory ? 'Hover trajectory for data' : null,
  ].filter(Boolean).join(' · ') || null;

  const visibleTooltip = showTrajectory && trajectoryTooltip && sceneRef.current?.getDisplayedTrajectories().includes(trajectoryTooltip.trajectory) ? trajectoryTooltip : null;
  const tooltipTrajectory = visibleTooltip?.trajectory ?? trajectory;
  const bounce = tooltipTrajectory?.events.find((event) => event.type === 'bounce');
  const readout = tooltipTrajectory && trajectoryReadout(tooltipTrajectory);
  const receiver = tooltipTrajectory?.events.find((event) => event.type === 'receiver-plane');
  const spinLabel = tooltipTrajectory ? `${tooltipTrajectory.intent.spin[0]?.toUpperCase()}${tooltipTrajectory.intent.spin.slice(1)}` : '';
  const tooltipSpeedKmh = visibleTooltip
    ? Math.hypot(visibleTooltip.sample.velocity.x, visibleTooltip.sample.velocity.y, visibleTooltip.sample.velocity.z) * 3.6
    : 0;

  return (
    <div className="scene-viewport">
      <canvas
        ref={canvasRef}
        className={[onCameraLookChange ? 'look-enabled' : '', onAimChange ? 'aim-enabled' : '', onLandingZoneChange ? 'landing-enabled' : ''].filter(Boolean).join(' ') || undefined}
        tabIndex={0}
        aria-label={onLandingZoneChange ? t("Live tennis court. Left-drag inside the landing zone to move; drag an edge or corner to resize; drag elsewhere to look. Enter selects the zone; arrow keys move it; Escape deselects.") : t("Live first-person tennis court preview")}
        onContextMenu={onAimChange ? (event) => event.preventDefault() : undefined}
        onPointerDown={onLandingZoneChange || onAimChange || onCameraLookChange || onOpponentPositionChange || onPlayerCameraChange ? (event) => {
          if (pointerDrag.current) return;
          const mode = event.button === 0 && sceneRef.current?.playerCameraControl.begin(event.clientX, event.clientY)
            ? 'player' : event.button === 0 && sceneRef.current?.opponentPositionControl.begin(event.clientX, event.clientY)
            ? 'opponent' : event.button === 0 && sceneRef.current?.returnLandingZoneControl.begin(event.clientX, event.clientY, event.pointerType === 'touch')
            ? 'return' : event.button === 0 && sceneRef.current?.landingZoneControl.begin(event.clientX, event.clientY, event.pointerType === 'touch')
            ? 'landing' : event.button === 0 && onCameraLookChange
            ? 'look'
            : event.button === 2 && onAimChange
              ? 'aim'
              : null;
          if (!mode) return;
          if (mode !== 'landing') sceneRef.current?.landingZoneControl.leave();
          if (mode !== 'return') sceneRef.current?.returnLandingZoneControl.leave();
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          pointerDrag.current = {
            pointerId: event.pointerId,
            mode,
            lastX: event.clientX,
            lastY: event.clientY,
            look: { yaw: camera.yaw, pitch: camera.pitch },
          };
          setTrajectoryTooltip(null);
          event.currentTarget.setPointerCapture(event.pointerId);
          if (mode === 'aim') updateAimFromPointer(event);
        } : undefined}
        onPointerMove={showTrajectory || onAimChange || onCameraLookChange || onPointerActivity || onOpponentPositionChange || onPlayerCameraChange ? event => {
          onPointerActivity?.(); updateFromPointer(event);
        } : undefined}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onLostPointerCapture={finishPointer}
        onPointerLeave={() => { if (!pointerDrag.current) { setTrajectoryTooltip(null); sceneRef.current?.landingZoneControl.leave(); sceneRef.current?.returnLandingZoneControl.leave(); sceneRef.current?.opponentPositionControl.leave(); sceneRef.current?.playerCameraControl.leave(); } }}
        onKeyDown={event => { if (event.key === 'Escape' && pointerDrag.current?.mode === 'player') { sceneRef.current?.playerCameraControl.end(false); const id = pointerDrag.current.pointerId; pointerDrag.current = null; if (event.currentTarget.hasPointerCapture(id)) event.currentTarget.releasePointerCapture(id); event.preventDefault(); event.stopPropagation(); return; } if (sceneRef.current?.[keyboardZone.current].key(event.key)) { event.preventDefault(); event.stopPropagation(); } }}
        onBlur={()=>{ sceneRef.current?.landingZoneControl.leave(); sceneRef.current?.returnLandingZoneControl.leave(); }}
      />
      {error ? <div className="renderer-error" role="alert"><strong>{t("3D renderer unavailable")}</strong><span>{translateMessage(error)}</span><small>{t("WebGL 2 and hardware acceleration are required. Setup and local drills remain available.")}</small></div> : null}
      {!error && !venueStatus.hasAsset && venueStatus.status !== 'ready' ? <div className="renderer-error" role={venueStatus.status === 'error' ? 'alert' : 'status'}><strong>{venueStatus.status === 'error' ? t("Venue unavailable") : t("Loading Blender venue…")}</strong><span>{translateMessage(venueStatus.message) || (venueStatus.totalBytes ? `${Math.round(venueStatus.loadedBytes / venueStatus.totalBytes * 100)}%` : t("Preparing the selected scene"))}</span>{venueStatus.status === 'error' ? <button onClick={() => sceneRef.current?.retryVenue()}>{t("Retry venue")}</button> : null}</div> : null}
      {!error && venueStatus.hasAsset && venueStatus.status === 'error' ? <div className="scene-audience-error" role="alert">{t("Venue quality update failed:")} {translateMessage(venueStatus.message)} <button onClick={() => sceneRef.current?.retryVenue()}>{t("Retry venue")}</button></div> : null}
      {audienceError && (replay
        ? <button className="replay-audience-retry" title={translateMessage(audienceError)}
            onClick={() => sceneRef.current?.retryVenue()}>{t("Retry audience")}</button>
        : <div className="scene-audience-error" role="alert">{translateMessage(audienceError)} <button onClick={() => sceneRef.current?.retryVenue()}>{t("Retry audience")}</button></div>)}
      {interactionHint ? <div className="scene-aim-hint">{translateMessage(interactionHint)}</div> : null}
      {practiceIssue ? <div className="scene-audience-error" role="alert">{translateMessage(practiceIssue)}</div> : null}
      {visibleTooltip && readout && tooltipTrajectory ? (
        <aside
          className={`trajectory-tooltip${visibleTooltip.placeBelow ? ' below' : ''}`}
          role="tooltip"
          data-flight-owner={readout.owner}
          style={{ left: visibleTooltip.x, top: visibleTooltip.y }}
        >
          <strong>{readout.owner === 'player' ? t("Your ball") : t("Opponent ball")} · {t(spinLabel)}</strong>
          <span className="trajectory-tooltip-current">
            {visibleTooltip.sample.time.toFixed(2)} {t("s ·")} {visibleTooltip.sample.position.y.toFixed(2)} {t("m high ·")} {Math.round(tooltipSpeedKmh)} {t("km/h")} </span>
          <dl>
            <div><dt>{t("Launch")}</dt><dd>{tooltipTrajectory.resolved.launchSpeedKmh.toFixed(1)} {t("km/h")}</dd></div>
            <div><dt>{t("Spin")}</dt><dd>{Math.round(tooltipTrajectory.resolved.spinRateRpm)} {t("rpm")}</dd></div>
            <div><dt>{t("Angle")}</dt><dd>{tooltipTrajectory.resolved.launchAngleDeg.toFixed(1)}°</dd></div>
            <div title={t("Highest ball centre above the court, before the first bounce")}><dt>{t("Peak height")}</dt><dd>{readout.peakHeight.toFixed(2)} {t("m")}</dd></div>
            <div title={t("Ball centre above the court at the net")}><dt>{t("Height at net")}</dt><dd>{readout.netHeight === undefined ? t("No crossing") : t("{0} m", {"0": readout.netHeight.toFixed(2)})}</dd></div>
            <div title={t("Ball centre above the local net tape")}><dt>{t("Over net tape")}</dt><dd>{readout.netClearance === undefined ? t("No crossing") : t("{0} m", {"0": readout.netClearance.toFixed(2)})}</dd></div>
            <div><dt>{t("Landing")}</dt><dd>{bounce ? t("{0}, {1} m", {"0": bounce.position.x.toFixed(2), "1": bounce.position.z.toFixed(2)}) : t("Unresolved")}</dd></div>
            <div><dt>{t("Target error")}</dt><dd>{bounce ? t("{0} m", {"0": Math.hypot(bounce.position.x - tooltipTrajectory.intent.target.x, bounce.position.z - tooltipTrajectory.intent.target.z).toFixed(2)}) : t("Unresolved")}</dd></div>
            <div><dt>{t("Bounce")}</dt><dd>{bounce?.postSpeedKmh !== undefined ? t("{0} → {1} km/h", {"0": Math.round(bounce.speedKmh), "1": Math.round(bounce.postSpeedKmh)}) : t("Unresolved")}</dd></div>
            <div><dt>{t("Arrival")}</dt><dd>{receiver ? t("{0} m · {1} km/h", {"0": receiver.position.y.toFixed(2), "1": Math.round(receiver.speedKmh)}) : t("Before baseline")}</dd></div>
          </dl>
        </aside>
      ) : null}
    </div>
  );
}
