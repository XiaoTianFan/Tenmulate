import { Scissors, ArrowUp, ArrowUpRight, CircleDot, Info, RotateCcw, SlidersHorizontal, Unplug, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { AppHeader, type AppRoute } from '../components/AppHeader';
import { t } from '../i18n/locale';
import { hitterChoices, simulate, type Alternative, type Choice } from './alternative';
import { ImportDialog } from './ImportDialog';
import { FollowReview } from './FollowReview';
import { Modal } from '../components/Modal';
import { MatchDetails } from './MatchDetails';
import { choiceNames, cutCount, playerName, pointCount, pointName, pointSummary } from './labels';
import type { ReplayRenderer } from './guide';
import { OrbitControls } from './OrbitControls';
import { homeOrbit, parisHomeOrbit, type Orbit } from './orbit';
import type { EnvironmentConfiguration } from '../domain/environment';
import { ReplayCourt } from './ReplayCourt';
import { courtId, defaultCourt, readCourt, venueKey } from './replayEnvironment';
import { ReplaySettings } from './ReplaySettings';
import { useReplayAudio } from './useReplayAudio';
import { ReplayExportDialog } from './ReplayExportDialog';
import { ReplayNavigation, ShotStrip } from './ReplayNavigation';
import { ReplayEntry, type Visit, type VisitControls } from './ReplayEntry';
import { defaults, EditControls, cutName, type Tuning } from './EditControls';
import { pointRanges } from './cuts';
import { hasProjections } from './projection';
import { TimingReview } from './TimingReview';
import { replayView, type LocalCues } from './reviewCues';
import { SyncedVideo, VideoSettings, type Placement } from './SyncedVideo';
import type { Link } from './videoLink';
import { courtSurface, playableLength, reconstruct } from './timeline';
import { Transport } from './Transport';
import { useReplayClock } from './useReplayClock';
import { retainReplay } from './session';
import './replay.css';

type Props = { active: boolean; onRoute: (route: AppRoute) => void };
const gapNoticeMs = 1500;

export default function MatchReplayScreen(props: Props) {
  return <ReplayEntry {...props}>{visit => <Player key={visit.serial} {...props} {...visit}/>}</ReplayEntry>;
}

function Player({ active, onRoute, bundle, source, accept, append, folder, stop, clear, cues: supplied, initial, analysisName, video: attached }: Props & Visit & VisitControls) {
  const preset = initial?.selection;
  const [local, setLocal] = useState(supplied);
  const [video, setVideo] = useState(attached);
  const [placement, place] = useState<Placement>(attached ? (preset?.videoBelow ? 'below' : 'above') : 'off');
  const { data, cues } = useMemo(() => replayView(bundle.data, local), [bundle, local]);
  const [dialog, setDialog] = useState<'import' | 'details' | 'export' | 'settings' | 'tuning' | null>(null);
  useLayoutEffect(() => {
    if (dialog === 'import' || dialog === 'export') return retainReplay();
  }, [dialog]);
  const [dropped, setDropped] = useState<File>();
  const [waiting, setWaiting] = useState(false);
  const [viewer, setViewer] = useState(preset?.viewer ?? data.players[0]);
  const demo = source === 'demo';
  const fallback = defaultCourt(courtSurface(data.surface), demo);
  const [environment, setEnvironment] = useState(() => readCourt(fallback));
  const venue = courtId(environment);
  const [orbit, setOrbit] = useState(!!preset?.orbit);
  const [rig, setRig] = useState<'loading' | 'ready' | 'error' | 'unsupported'>('loading');
  const home = venue === 'paris' ? parisHomeOrbit : homeOrbit;
  const camera = useRef(preset?.orbit ?? home);
  // Snapshot the drag controls only on entry to a dialog. A numeric edit
  // updates both the live renderer and the export selection.
  const [dialogOrbit, setDialogOrbit] = useState<Orbit>(preset?.orbit ?? home);
  const changeOrbit = (pose?: Orbit) => {
    camera.current = pose ?? home;
    setDialogOrbit(camera.current);
  };
  const [exportCourt, needCourt] = useState(false);
  const changeVenue = (next: EnvironmentConfiguration) => {
    if (camera.current === homeOrbit || camera.current === parisHomeOrbit) {
      camera.current = courtId(next) === 'paris' ? parisHomeOrbit : homeOrbit;
    }
    setEnvironment(next);
    try { window.localStorage.setItem(venueKey(fallback), JSON.stringify(next)); }
    catch { /* Local storage is optional. */ }
  };
  const renderer = useRef<ReplayRenderer | null>(null);
  const [current, setCurrent] = useState(() => initial?.point ?? (attached?.editor && cues?.data.editor
    ? cues.data.editor.clips[0].point - 1 : 0));
  const [part, setPart] = useState(0);
  const [inspect, setInspect] = useState(false);
  const [tuning, setTuning] = useState<Tuning>(() => ({
    edit: preset?.edit ?? (attached?.editor ? { ...defaults.edit, cut: 'editor' } : defaults.edit),
    camera: preset?.camera ?? defaults.camera, retainTiming: preset?.retainTiming ?? !!attached,
  }));
  const [span, setSpan] = useState(() => preset && (preset.first || preset.last < data.points.length - 1)
    ? { first: preset.first, last: preset.last } : undefined);
  const ranges = useMemo(() => data.points.map((point, i) =>
    span && (i < span.first || i > span.last) ? [] :
      pointRanges(point, viewer, tuning.edit, cues?.data.points[i], undefined, orbit, tuning.retainTiming)),
    [data, viewer, tuning.edit, tuning.retainTiming, cues, span, orbit]);
  const firstIncluded = ranges.findIndex(parts => parts.length);
  const includedAfter = (index: number) => ranges.findIndex((parts, i) => i > index && parts.length);

  const [guide, setGuide] = useState(() => {
    if (preset) return preset.guide;
    // Keep a prior choice. For a new visit with observed 2D dots, make
    // those marks discoverable even when the entire match lacks 3D.
    try {
      const previous = window.localStorage.getItem('tenmulate.replay.flightPath');
      if (previous !== null) return previous === 'on';
    } catch { /* Use the evidence in the current file. */ }
    return !!cues?.data.points.some(p => p.shots.some(s => s.imageMarks));
  });
  const toggleGuide = () => {
    setGuide(!guide);
    try { window.localStorage.setItem('tenmulate.replay.flightPath', guide ? 'off' : 'on'); }
    catch { /* The in-memory switch still works with storage disabled. */ }
  };
  const [expanded, setExpanded] = useState(false);
  const [auto, setAuto] = useState(true);
  const [variation, setVariation] = useState<{ branch: Alternative; returnMs: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const branch = variation?.branch ?? null;
  const point = data.points[current];
  const gap = point.coverage === 'gap';
  const slice = !branch && !inspect ? ranges[current]?.[part] : undefined;
  const offset = branch?.anchor.tMs ?? slice?.startMs ?? point.startMs ?? 0;
  const length = branch?.durationMs ?? (slice ? slice.endMs - slice.startMs : gap ? gapNoticeMs : playableLength(point));
  const timeline = useMemo(() => reconstruct(data, point, viewer, branch, {
    row: cues?.data.points[current], hands: cues?.data.hands, camera: tuning.camera, projections: tuning.edit.projections,
  }), [data, point, current, viewer, branch, cues, tuning.camera, tuning.edit.projections]);
  const hasView = !gap && !tuning.edit.diagram && !slice?.timing && !!point.nearId && timeline.hasTrack && (timeline.hasEye || orbit);
  const hasNext = current + 1 < data.points.length;
  const loading = hasView && rig === 'loading';
  const playback = useReplayClock(active && !dialog, length, 0, () => {
    if (branch) return;
    if (slice && ranges[current][part + 1]) { setPart(part + 1); seek(0, true); return; }
    if (!auto) return;
    const next = includedAfter(current);
    if (next >= 0) choosePoint(next, true);
    else if (folder) setWaiting(true);
  }, loading, tuning.edit.speed);
  const sound = useReplayAudio(active, playback, loading, environment, timeline, point, branch, slice);
  const { unlock } = sound;
  const { clock, elapsed, pause, seek: seekClock } = playback;
  const seek = useCallback((time: number, run?: boolean) => {
    setWaiting(false);
    if (run) unlock();
    seekClock(time, run);
  }, [seekClock, unlock]);
  // A different eye can change the available clips. Carry the original
  // contact time across that change, not an index or time in the old reel.
  const atSource = (id: string, court: boolean, next = tuning, keepOutside = true) => {
    const time = variation?.returnMs ?? offset + clock.current;
    const parts = span && (current < span.first || current > span.last) ? [] :
      pointRanges(point, id, next.edit, cues?.data.points[current], undefined, court, next.retainTiming);
    const selected = parts.findIndex(r => r.startMs <= time && time < r.endMs);
    const outside = selected < 0 && keepOutside;
    const from = parts[selected]?.startMs ?? point.startMs ?? 0;
    setVariation(null); setFailed(false); setInspect(outside); setPart(Math.max(0, selected));
    seek(selected < 0 && !outside ? 0 : Math.max(0, time - from), selected >= 0 && playback.running && !variation);
  };
  const tune = (value: Tuning) => {
    if (variation || tuning.edit !== value.edit || !!tuning.retainTiming !== !!value.retainTiming)
      atSource(viewer, orbit, value, false);
    setTuning(value); playback.setSpeed(value.edit.speed);
  };
  const attach = (link?: Link, extra?: LocalCues) => {
    setVideo(link); place(link ? 'above' : 'off');
    if (!link) return;
    if (extra) setLocal(extra);
    const next = { ...tuning, retainTiming: true, edit: { ...tuning.edit,
      cut: link.editor ? 'editor' as const : 'full' as const, minShots: 1, actor: 'both' as const, stroke: 'all' as const } };
    setTuning(next); setSpan(undefined);
    const cut = link.editor && extra?.data.editor;
    choosePoint(cut && !cut.clips.some(c => c.point === current + 1) ? cut.clips[0].point - 1 : current);
  };
  const state = timeline.viewAt(offset + elapsed);
  const index = Math.max(0, state.i);
  const shot = point.shots[index], hit = timeline.hits[index];
  const choices = shot ? hitterChoices(shot, hit, viewer, data.surface) : [];
  const choosePoint = useCallback((i: number, play = false) => {
    setVariation(null);
    setInspect(false); setPart(0); setCurrent(i);
    setFailed(false);
    seek(0, play);
  }, [seek]);
  const changeSpan = (next?: { first: number; last: number }) => {
    setSpan(next);
    if (next && (current < next.first || current > next.last)) {
      const playable = data.points.findIndex((p, i) => i >= next.first && i <= next.last &&
        pointRanges(p, viewer, tuning.edit, cues?.data.points[i], undefined, orbit, tuning.retainTiming).length > 0);
      choosePoint(playable < 0 ? next.first : playable);
    } else if (span && (current < span.first || current > span.last)) choosePoint(current);
  };
  const togglePlayback = () => {
    setWaiting(false);
    // The automatic pause on a gap has no corresponding recording to play.
    if (gap && !playback.running && hasNext) choosePoint(includedAfter(current) < 0 ? current + 1 : includedAfter(current), true);
    else if (!branch && !inspect && !playback.running && (elapsed >= length || !slice) && firstIncluded >= 0) {
      choosePoint(slice ? current : firstIncluded, true);
    }
    else {
      if (!playback.running) unlock();
      playback.toggle();
    }
  };
  const changeAuto = useCallback((value: boolean) => {
    setWaiting(false);
    setAuto(value);
  }, []);
  const playAll = useCallback(() => {
    setDialog(null);
    setAuto(true);
    choosePoint(Math.max(0, firstIncluded), true);
  }, [choosePoint, firstIncluded]);
  const chooseShot = useCallback((i: number) => {
    setVariation(null);
    setFailed(false);
    const time = point.shots[i].tMs;
    const selected = ranges[current].findIndex(r => r.startMs <= time && time < r.endMs);
    setPart(Math.max(0, selected)); setInspect(selected < 0);
    seek(time - (ranges[current][selected]?.startMs ?? point.startMs!));
  }, [point, current, ranges, seek]);
  const open = useCallback((which: 'import' | 'details' | 'export' | 'settings' | 'tuning') => {
    if (which === 'import' && demo) { clear(true); return; }
    if (which === 'export' || which === 'tuning') setDialogOrbit(camera.current);
    pause(); setWaiting(false); setDropped(undefined); setDialog(which);
  }, [pause, demo, clear]);
  const close = useCallback(() => { setDialog(null); setDropped(undefined); }, []);
  const clearMatch = () => clear();
  const extend = (next: MatchPackage) => {
    // A new revision invalidates the companion file, including the
    // approved cut and any opt-in estimated positions.
    if (local) setTuning(current => ({ ...current, edit: { ...current.edit, projections: false,
      cut: current.edit.cut === 'editor' ? 'compact' : current.edit.cut } }));
    setVideo(undefined); setLocal(undefined); place('off');
    append(next);
    if (waiting && auto && !branch && !dialog && active && !document.hidden) {
      choosePoint(current + 1, true);
    }
    setWaiting(false);
  };
  const restore = () => {
    setFailed(false);
    if (variation) atSource(viewer, orbit);
  };
  const changeView = (id: string) => {
    if (orbit || id !== viewer || tuning.edit.diagram) {
      const next = { ...tuning, edit: { ...tuning.edit, diagram: false } };
      atSource(id, false, next); setViewer(id); setTuning(next);
    }
    setOrbit(false);
  };
  const changeCamera = (court: boolean) => {
    if (court === orbit && !tuning.edit.diagram) return;
    const next = { ...tuning, edit: { ...tuning.edit, diagram: false } };
    atSource(viewer, court, next); setOrbit(court); setTuning(next);
  };
  const tryShot = (choice: Choice) => {
    const result = simulate(bundle, point, index, hit, viewer, choice);
    setFailed(!result);
    if (result) {
      setOrbit(false);
      setVariation({ branch: result, returnMs: variation?.returnMs ?? offset + clock.current });
      seek(0, true);
    } else pause();
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (dialog || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        document.querySelector('[role="dialog"]')) return;
    if (event.key === 'Escape' && expanded) { setExpanded(false); return; }
    if ((event.target as HTMLElement)?.closest?.('button, input, select, a, textarea, [contenteditable]')) return;
    if (event.key === ' ' && (!gap || playback.running || hasNext)) {
      event.preventDefault();
      togglePlayback();
    }
    if (!gap && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault();
      seek(Math.max(0, Math.min(length, clock.current + (event.key === 'ArrowRight' ? 100 : -100))));
    }
  });
  useEffect(() => {
    if (!active) return;
    const key = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [active]);
  useLayoutEffect(() => {
    if (!active) { setDialog(null); setDropped(undefined); setExpanded(false); setWaiting(false); }
  }, [active]);

  if (!active) return null;
  const diagram = !gap && !branch && (tuning.edit.diagram || !!slice?.timing || !timeline.hasTrack || point.nearId === null ||
    (tuning.retainTiming && slice && ((!orbit && !state.feet) || (state.i >= 0 && !state.flight?.samples))));
  const offerOrbit = !diagram && !orbit && !state.feet && timeline.hasTrack;
  const explanation = gap ? t('No shots were recorded for this point.')
    : point.nearId === null ? t('The camera end is unknown. Only the timeline is available.')
    : offerOrbit ? t("The player's position is missing. You can follow the ball in 3D.")
    : !state.feet && !(orbit && timeline.hasTrack)
      ? t('Player position is unavailable at this time. You can still review shot timing.') : null;
  const status = branch ? t('Simulated') + ' · ' + t(choiceNames[branch.choice])
    : gap ? t('Gap') : explanation || diagram ? t('Timing only')
    : state.projection ? t('Lower-confidence reconstruction')
    : state.postImpact ? t('Simulated finish')
    : state.estimatedPlayers ? t('Estimated positions')
    : state.i < 0 ? t('Before contact')
    : state.evidence === 'sample' ? t('Measured sample')
    : state.evidence === 'estimate' ? t('Estimated flight')
    : state.evidence === 'rebound' ? t('Estimated rebound')
    : state.flight?.samples ? t('Outside tracked flight') : t('No ball track');
  const stacked = !!video && placement !== 'off' && !branch;
  const linkedForCut = video && video.editor === (tuning.edit.cut === 'editor') ? video.file : undefined;
  const showOptions = choices.length > 0 && shot.playerId === viewer;
  return <main className={'replay-shell' + (expanded ? ' expanded' : '')}
    onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
    onDrop={e => {
      e.preventDefault();
      if (!dialog && e.dataTransfer.files.length === 1) {
        if (demo) { clear(true, e.dataTransfer.files[0]); return; }
        open('import');
        setDropped(e.dataTransfer.files[0]);
      }
    }}>
    <AppHeader route="replay" onRoute={onRoute}/>
    <ReplayNavigation data={data} sha256={bundle.sha256} canPlay={firstIncluded >= 0} source={source} current={current} auto={auto} setAuto={changeAuto} select={choosePoint} playAll={playAll} open={open} clear={clearMatch}/>
    <section className="replay-player" aria-label={t('First-person replay')}>
      <div className={'replay-stage' + (stacked ? ' replay-stack video-' + placement : '')}>
        {stacked && <SyncedVideo video={video} ms={gap ? null : offset + Math.min(elapsed, Math.max(0, length - .01))}
          running={playback.running && !loading && !dialog} speed={playback.speed}
          clips={cues?.data.points[current].editor} grid={cues?.data.editor?.frameClock}
          discontinuity={current + '/' + offset + '/' + length}/>}
        <div className="replay-surface">
        {(dialog === 'export' && exportCourt) || hasView ?
          <ReplayCourt environment={environment} listener={sound.camera} timeline={timeline} clock={clock} offset={offset} guide={guide}
            orbit={orbit ? camera : undefined} renderer={renderer} onRigState={setRig}/> : null}
        {folder && <FollowReview folder={folder} bundle={bundle} waiting={waiting}
          active={!dialog && !branch} append={extend} stop={() => { setWaiting(false); stop(); }}/>}
        {orbit && !explanation && !diagram && <OrbitControls camera={camera} home={home} lens={sound.camera}/>}
        {!explanation && !diagram && !branch && rig !== 'ready' && rig !== 'unsupported' && <div className="replay-rig-state" role="status">
          {rig === 'loading' ? t('Loading players…') : t('Player model unavailable. Reload to retry.')}
        </div>}
        {diagram ? <TimingReview data={data} index={current} viewer={viewer} ms={offset + elapsed}
          row={cues?.data.points[current]} guide={guide}
          start={offset} end={offset + length} demo={demo}/> : explanation && <div className="replay-missing">
          <Unplug size={30}/><strong>{pointName(current)} · {pointSummary(data, current)}</strong>
          <p>{explanation}</p>
          {offerOrbit && <button onClick={() => changeCamera(true)}>{t('3D view')}</button>}
          {gap && hasNext && <button onClick={() => choosePoint(current + 1)}>{t('Skip gap')}</button>}
        </div>}
        </div>
        <button className={'replay-status' + (branch ? ' simulated' : '')} onClick={() => open('details')} title={t('Match details')}>
          <strong>{demo && t('Demo') + ' · '}{pointName(current)} / {data.points.length}<Info size={14}/></strong>
          <span>{status}</span>
        </button>
        <div className="replay-segments replay-views" role="group" aria-label={t('Viewpoint')}>
          {data.players.map(id => <button key={id} aria-pressed={!tuning.edit.diagram && !orbit && id === viewer} aria-label={playerName(data, id)}
            onClick={() => changeView(id)}><span>{playerName(data, id)}</span><span className="replay-short-name">{data.players[0] === id ? 'A' : 'B'}</span></button>)}
          <button className="replay-orbit-toggle" aria-pressed={!tuning.edit.diagram && orbit} title={t('3D view')} aria-label={t('3D view')}
            onClick={() => changeCamera(true)}>{t('3D')}</button>
        </div>
        <div className="replay-stage-settings">
          <button className="replay-tune-button" aria-haspopup="dialog" aria-label={t('Camera and cuts')}
            title={t('Camera and cuts')} onClick={() => open('tuning')}>
            <Scissors size={16}/><span>{cutName(tuning.edit.cut)}</span>
          </button>
          <button onClick={sound.toggleSound} aria-label={sound.audible ? t('Mute all sound') : t('Unmute all sound')}
            title={sound.audible ? t('Mute all sound') : t('Unmute all sound')}>
            {sound.audible ? <Volume2 size={17}/> : <VolumeX size={17}/>}
          </button>
          <button className="replay-settings-open" aria-haspopup="dialog" aria-label={t('Court & sound')}
            title={t('Court & sound')} onClick={() => open('settings')}>
            <SlidersHorizontal size={16}/><span>{t('Court & sound')}</span>
          </button>
        </div>
        {expanded && branch && <button className="replay-restore" onClick={restore}><RotateCcw size={16}/>{t('Original')}</button>}
      </div>
      <div className="replay-dock">
        <Transport point={point} offset={offset} length={length} playback={{ ...playback, toggle: togglePlayback,
          setSpeed: value => {
            const speed = typeof value === 'number' ? value : value(playback.speed);
            playback.setSpeed(speed); setTuning({ ...tuning, edit: { ...tuning.edit, speed } });
          } }} branch={!!branch} guide={guide} toggleGuide={toggleGuide}
          expanded={expanded} expand={() => setExpanded(!expanded)}
          prev={current === 0 ? null : () => choosePoint(current - 1)} next={hasNext ? () => choosePoint(current + 1) : null}/>
        <ShotStrip data={data} current={current} index={state.i} select={chooseShot}/>
        {!gap && !tuning.edit.diagram && timeline.hasTrack && point.nearId !== null && <div className="replay-options">
          {showOptions ? <>
            <strong>{t('Try another shot')}</strong>
            {choices.map(choice => <button key={choice} aria-pressed={branch?.choice === choice} onClick={() => tryShot(choice)}>
              {choice === 'line' || choice === 't' ? <ArrowUp size={18}/> : <ArrowUpRight size={19}/>}
              {t(choiceNames[choice])}
            </button>)}
            <div className="replay-divider"/>
            <button aria-pressed={!branch} onClick={restore}>
              {branch ? <RotateCcw size={17}/> : <CircleDot size={17}/>}{t('Original')}
            </button>
          </> : choices.length > 0 ? <>
            <strong>{t('Try another shot')}</strong>
            <button onClick={() => changeView(shot.playerId)}>{t('View as {player}', { player: playerName(data, shot.playerId) })}</button>
          </> : <span>{t('Alternatives need a known court surface, a supported shot and a contact in your view.')}</span>}
          {failed && <span role="alert">{t('No playable flight to that target.')}</span>}
        </div>}
      </div>
    </section>
    {dialog === 'import' && <ImportDialog close={close} dropped={dropped}
      current={source === 'editor' && data.coverage === 'excerpt' ? bundle : undefined}
      append={next => { close(); extend(next); }} accept={accept}/>}
    {dialog === 'tuning' && <Modal title={t('Camera and cuts')} onClose={close} actions={<>
      <button className="secondary-button" onClick={close}>{t('Done')}</button>
      <button className="primary-button inline" disabled={firstIncluded < 0} onClick={playAll}>{t('Play selection')}</button>
    </>}>
      <div className="replay-settings replay-cuts">
        <VideoSettings bundle={bundle} cues={local} video={video} attach={attach} placement={placement} place={place}/>
        <EditControls value={tuning} change={tune} expanded estimates={hasProjections(cues?.data.points)} editor={!!cues?.data.editor}
          orbit={orbit ? dialogOrbit : undefined} changeOrbit={changeOrbit} changeCamera={changeCamera}/>
        <div className="replay-export-fields">
          <label>{t('First point')}<select value={span?.first ?? 0} onChange={e => {
            const first = Number(e.target.value);
            changeSpan({ first, last: Math.max(first, span?.last ?? data.points.length - 1) });
          }}>{data.points.map((p, i) => <option key={p.pointId} value={i}>{pointName(i)}</option>)}</select></label>
          <label>{t('Last point')}<select value={span?.last ?? data.points.length - 1} onChange={e => {
            const last = Number(e.target.value);
            changeSpan({ first: Math.min(last, span?.first ?? 0), last });
          }}>{data.points.map((p, i) => <option key={p.pointId} value={i}>{pointName(i)}</option>)}</select></label>
        </div>
        {span && <button className="replay-reset" onClick={() => changeSpan()}>{t('All playable points')}</button>}
        <strong role="status">{firstIncluded < 0 ? t('No playable shots in this selection') :
          pointCount(ranges.filter(parts => parts.length).length) + ' · ' +
          cutCount(ranges.reduce((sum, parts) => sum + parts.length, 0))}</strong>
      </div>
    </Modal>}
    {dialog === 'export' && <ReplayExportDialog data={data} source={source} sha256={bundle.sha256} cues={cues}
      analysisName={analysisName} needCourt={needCourt} preset={preset} video={video}
      presetRecording={linkedForCut} placement={placement}
      span={span} orbit={orbit ? dialogOrbit : undefined} changeOrbit={changeOrbit} changeCamera={changeCamera}
      tuning={tuning} tune={tune} environment={environment} initialGuide={guide} unavailable={rig === 'unsupported'} current={current} viewer={viewer} renderer={renderer} close={close}/>}
    {dialog === 'settings' && <ReplaySettings value={environment} change={changeVenue} close={close} fallback={fallback}/>}
    {dialog === 'details' && <MatchDetails cues={cues} venue={venue} setVenue={() => open('settings')} data={data} sha256={bundle.sha256} source={source} index={current} selected={index} branch={branch}
      close={close} playAll={playAll} reset={clearMatch}/>}
  </main>;
}
