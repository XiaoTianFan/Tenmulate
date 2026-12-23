import { ArrowUp, ArrowUpRight, CircleDot, Info, RotateCcw, SlidersHorizontal, Unplug, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { AppHeader, type AppRoute } from '../components/AppHeader';
import { t } from '../i18n/locale';
import { hitterChoices, simulate, type Alternative, type Choice } from './alternative';
import { ImportDialog, type ReplaySource } from './ImportDialog';
import { FollowReview } from './FollowReview';
import type { PointFolder } from './follow';
import { MatchDetails } from './MatchDetails';
import { choiceNames, playerName, pointName, pointSummary } from './labels';
import type { ReplayRenderer } from './guide';
import { OrbitControls } from './OrbitControls';
import { homeOrbit, parisHomeOrbit } from './orbit';
import type { EnvironmentConfiguration } from '../domain/environment';
import { ReplayCourt } from './ReplayCourt';
import { courtId, defaultCourt, readCourt, venueKey } from './replayEnvironment';
import { ReplaySettings } from './ReplaySettings';
import { useReplayAudio } from './useReplayAudio';
import { ReplayExportDialog } from './ReplayExportDialog';
import { ReplayNavigation, ShotStrip } from './ReplayNavigation';
import { demoFor } from './sample';
import { courtSurface, playableLength, reconstruct } from './timeline';
import { Transport } from './Transport';
import { useReplayClock } from './useReplayClock';
import { retainReplay, transferFragment } from './session';
import { openYM } from './ymTransfer';
import './replay.css';

type Props = { active: boolean; onRoute: (route: AppRoute) => void };
type Visit = { bundle: MatchPackage; source: ReplaySource; folder?: PointFolder; serial?: number };
type OpenMatch = (bundle: MatchPackage, source: ReplaySource, folder?: PointFolder) => void;
function initialVisit(): Visit | null {
  if (location.hash === transferFragment) return null;
  // The only sample selector is a literal fragment. Neither private files
  // nor remote resources can be opened by a link here.
  return demoFor(location.hash);
}
const gapNoticeMs = 1500;

export default function MatchReplayScreen(props: Props) {
  const [visit, setVisit] = useState<Visit | null>(initialVisit);
  const [failed, setFailed] = useState(false);
  const [manual, setManual] = useState(false);
  const serial = useRef(0);
  const accept: OpenMatch = (bundle, source, folder) => {
    if (source === 'sample' || location.hash === '#paris' || location.hash === '#volley') {
      const example = source === 'sample' ? '#volley' : '';
      history.replaceState(history.state, '', location.pathname + location.search + example);
    }
    setVisit({ bundle, source, folder: bundle.data.coverage === 'whole-match' ? undefined : folder, serial: ++serial.current });
  };
  // Following a bookmark in an already-open tab can change only the hash.
  // Keep imported matches intact, including an in-progress YM transfer.
  useEffect(() => {
    if (!props.active || (visit?.source !== 'sample' && visit?.source !== 'study')) return;
    const switchDemo = () => {
      const next = initialVisit();
      if (next && next.source !== visit.source) setVisit(next);
    };
    window.addEventListener('hashchange', switchDemo);
    return () => window.removeEventListener('hashchange', switchDemo);
  }, [props.active, visit?.source]);
  // A verified or locally imported match remains in this mounted tab
  // even when the user visits another section.
  useLayoutEffect(() => {
    if (visit?.source !== 'sample' && visit?.source !== 'study') return retainReplay();
  }, [visit?.source]);
  useEffect(() => {
    if (visit || failed || !props.active) return;
    const controller = new AbortController();
    // Defer the one-shot transfer until after Strict Mode's mount probe.
    const start = setTimeout(async () => {
      history.replaceState(history.state, '', location.pathname + location.search);
      const match = await openYM(controller.signal).catch(() => null);
      if (controller.signal.aborted) return;
      if (match) setVisit({ bundle: match, source: 'ym' });
      else setFailed(true);
    }, 0);
    const abort = () => controller.abort();
    window.addEventListener('pagehide', abort);
    return () => {
      clearTimeout(start);
      window.removeEventListener('pagehide', abort);
      abort();
    };
  }, [props.active, failed, visit]);
  if (!visit) return props.active ? <main className="replay-shell">
    <AppHeader route="replay" onRoute={props.onRoute}/>
    <section className="replay-transfer">
      <h1 role="status">{failed ? t('Could not open this replay') : t('Opening YM replay…')}</h1>
      <p>{failed ? t('Open the reconstruction again from your match in YM, or import the file here.') :
        t('Keep both tabs open while Tenmulate verifies the analysis.')}</p>
      {failed ? <button type="button" className="primary-button inline" onClick={() => setManual(true)}>{t('Import match')}</button> :
        <button type="button" className="secondary-button" onClick={() => setFailed(true)}>{t('Cancel')}</button>}
      {manual && <ImportDialog close={() => setManual(false)} accept={accept}/>}
    </section>
  </main> : null;
  return <Player {...props} {...visit} key={visit.serial ?? visit.source} accept={accept}
    stop={() => setVisit({ ...visit, folder: undefined })} append={bundle => setVisit({ ...visit, bundle,
      folder: bundle.data.coverage === 'whole-match' ? undefined : visit.folder })}/>;
}

function Player({ active, onRoute, bundle, source, accept, append, folder, stop }: Props & Visit & {
  accept: OpenMatch; append: (bundle: MatchPackage) => void; stop: () => void;
}) {
  const { data } = bundle;
  const [dialog, setDialog] = useState<'import' | 'details' | 'export' | 'settings' | null>(null);
  useLayoutEffect(() => {
    if (dialog === 'import' || dialog === 'export') return retainReplay();
  }, [dialog]);
  const [dropped, setDropped] = useState<File>();
  const [waiting, setWaiting] = useState(false);
  const [viewer, setViewer] = useState(data.players[0]);
  const study = source === 'study';
  const practiceHall = study || source === 'sample';
  const presentation = study ? 'ball-study' : 'players';
  const fallback = defaultCourt(courtSurface(data.surface), practiceHall);
  const [environment, setEnvironment] = useState(() => readCourt(fallback));
  const venue = courtId(environment);
  const [orbit, setOrbit] = useState(false);
  const [rig, setRig] = useState<'loading' | 'ready' | 'error' | 'unsupported'>('loading');
  const camera = useRef(venue === 'paris' ? parisHomeOrbit : homeOrbit);
  const changeVenue = (next: EnvironmentConfiguration) => {
    if (camera.current === homeOrbit || camera.current === parisHomeOrbit) {
      camera.current = courtId(next) === 'paris' ? parisHomeOrbit : homeOrbit;
    }
    setEnvironment(next);
    try { window.localStorage.setItem(venueKey(fallback), JSON.stringify(next)); }
    catch { /* Local storage is optional. */ }
  };
  const renderer = useRef<ReplayRenderer | null>(null);
  const [current, setCurrent] = useState(0);
  const [guide, setGuide] = useState(() => {
    try { return window.localStorage.getItem('tenmulate.replay.flightPath') === 'on'; }
    catch { return false; }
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
  const offset = branch?.anchor.tMs ?? point.startMs ?? 0;
  const length = branch?.durationMs ?? (gap ? gapNoticeMs : playableLength(point));
  const timeline = useMemo(() => reconstruct(data, point, viewer, branch, presentation), [data, point, viewer, branch, presentation]);
  const hasView = !gap && !!point.nearId && (timeline.hits.some(h => h.viewer) || (orbit && timeline.hasTrack));
  const hasNext = current + 1 < data.points.length;
  const loading = hasView && rig === 'loading';
  const playback = useReplayClock(active && !dialog, length, study ? point.shots[0].tMs - point.startMs! : 0, () => {
    if (!branch && auto && hasNext) choosePoint(current + 1, true);
    else if (folder && auto && !branch) setWaiting(true);
  }, loading);
  const sound = useReplayAudio(active, playback, loading, environment, timeline, point, branch);
  const { unlock } = sound;
  const { clock, elapsed, pause, seek: seekClock } = playback;
  const seek = useCallback((time: number, run?: boolean) => {
    setWaiting(false);
    if (run) unlock();
    seekClock(time, run);
  }, [seekClock, unlock]);
  const state = timeline.viewAt(offset + elapsed);
  const index = Math.max(0, state.i);
  const shot = point.shots[index], hit = timeline.hits[index];
  const choices = shot ? hitterChoices(shot, hit, viewer, data.surface) : [];
  const choosePoint = useCallback((i: number, play = false) => {
    setVariation(null);
    setCurrent(i);
    setFailed(false);
    seek(0, play);
  }, [seek]);
  const togglePlayback = () => {
    setWaiting(false);
    // The automatic pause on a gap has no corresponding recording to play.
    if (gap && !playback.running && hasNext) choosePoint(current + 1, true);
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
    choosePoint(0, true);
  }, [choosePoint]);
  const chooseShot = useCallback((i: number) => {
    setVariation(null);
    setFailed(false);
    seek(point.shots[i].tMs - point.startMs!);
  }, [point, seek]);
  const open = useCallback((which: 'import' | 'details' | 'export' | 'settings') => {
    pause(); setWaiting(false); setDropped(undefined); setDialog(which);
  }, [pause]);
  const close = useCallback(() => { setDialog(null); setDropped(undefined); }, []);
  const changeDemo = useCallback(() => {
    // Clearing a local or YM match also returns to the nine-point default.
    const next = demoFor(source === 'study' ? '#volley' : '');
    close();
    accept(next.bundle, next.source);
  }, [accept, close, source]);
  const extend = (next: MatchPackage) => {
    append(next);
    if (waiting && auto && !branch && !dialog && active && !document.hidden) {
      choosePoint(current + 1, true);
    }
    setWaiting(false);
  };
  const restore = () => {
    setFailed(false);
    if (variation) {
      seek(variation.returnMs);
      setVariation(null);
    }
  };
  const changeView = (id: string) => {
    setOrbit(false);
    if (id !== viewer) { restore(); setViewer(id); }
  };
  const tryShot = (choice: Choice) => {
    const result = simulate(bundle, point, index, hit, viewer, choice);
    setFailed(!result);
    if (result) {
      setOrbit(false);
      setVariation({ branch: result, returnMs: variation?.returnMs ?? clock.current });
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
  const offerOrbit = !orbit && !state.feet && timeline.hasTrack;
  const explanation = gap ? t('No shots were recorded for this point.')
    : point.nearId === null ? t('The camera end is unknown. Only the timeline is available.')
    : offerOrbit ? t("The player's position is missing. You can follow the ball in 3D.")
    : !state.feet && !(orbit && timeline.hasTrack)
      ? t('Player position is unavailable at this time. You can still review shot timing.') : null;
  const status = branch ? t('Simulated') + ' · ' + t(choiceNames[branch.choice])
    : gap ? t('Gap') : explanation ? t('Timing only')
    : state.estimatedPlayers ? t('Estimated positions')
    : state.i < 0 ? t('Before contact')
    : state.evidence === 'sample' ? t('Measured sample')
    : state.evidence === 'estimate' ? t('Estimated flight')
    : state.evidence === 'rebound' ? t('Estimated rebound')
    : state.flight?.samples ? t('Outside tracked flight') : t('No ball track');
  const showOptions = choices.length > 0 && shot.playerId === viewer;
  return <main className={'replay-shell' + (expanded ? ' expanded' : '')}
    onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
    onDrop={e => {
      e.preventDefault();
      if (!dialog && e.dataTransfer.files.length === 1) {
        open('import');
        setDropped(e.dataTransfer.files[0]);
      }
    }}>
    <AppHeader route="replay" onRoute={onRoute}/>
    <ReplayNavigation data={data} source={source} current={current} auto={auto} setAuto={changeAuto} select={choosePoint} playAll={playAll} open={open} changeDemo={changeDemo}/>
    <section className="replay-player" aria-label={t('First-person replay')}>
      <div className="replay-stage">
        {dialog === 'export' || hasView ?
          <ReplayCourt environment={environment} listener={sound.camera} timeline={timeline} clock={clock} offset={offset} guide={guide}
            orbit={orbit ? camera : undefined} renderer={renderer} onRigState={setRig}/> : null}
        {folder && <FollowReview folder={folder} bundle={bundle} waiting={waiting}
          active={!dialog && !branch} append={extend} stop={() => { setWaiting(false); stop(); }}/>}
        {orbit && !explanation && <OrbitControls camera={camera} home={venue === 'paris' ? parisHomeOrbit : homeOrbit}/>}
        {!explanation && !branch && rig !== 'ready' && rig !== 'unsupported' && <div className="replay-rig-state" role="status">
          {study ? (rig === 'loading' ? t('Loading court…') : t('Court unavailable. Reload to retry.'))
            : rig === 'loading' ? t('Loading players…') : t('Player model unavailable. Reload to retry.')}
        </div>}
        {explanation && <div className="replay-missing">
          <Unplug size={30}/><strong>{pointName(current)} · {pointSummary(data, current)}</strong>
          <p>{explanation}</p>
          {offerOrbit && <button onClick={() => setOrbit(true)}>{t('3D view')}</button>}
          {gap && hasNext && <button onClick={() => choosePoint(current + 1)}>{t('Skip gap')}</button>}
        </div>}
        <button className={'replay-status' + (branch ? ' simulated' : '')} onClick={() => open('details')} title={t('Match details')}>
          <strong>{pointName(current)} / {data.points.length}<Info size={14}/></strong>
          <span>{status}</span>
        </button>
        <div className="replay-segments replay-views" role="group" aria-label={t('Viewpoint')}>
          {data.players.map(id => <button key={id} aria-pressed={!orbit && id === viewer} aria-label={playerName(data, id)}
            onClick={() => changeView(id)}><span>{playerName(data, id)}</span><span className="replay-short-name">{data.players[0] === id ? 'A' : 'B'}</span></button>)}
          <button className="replay-orbit-toggle" aria-pressed={orbit} title={t('3D view')} aria-label={t('3D view')}
            onClick={() => { restore(); setOrbit(true); }}>{t('3D')}</button>
        </div>
        <div className="replay-stage-settings">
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
        <Transport point={point} length={length} playback={{ ...playback, toggle: togglePlayback }} branch={!!branch} guide={guide} toggleGuide={toggleGuide}
          expanded={expanded} expand={() => setExpanded(!expanded)}
          prev={current === 0 ? null : () => choosePoint(current - 1)} next={hasNext ? () => choosePoint(current + 1) : null}/>
        <ShotStrip data={data} current={current} index={state.i} select={chooseShot}/>
        {!gap && <div className="replay-options">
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
    {dialog === 'export' && <ReplayExportDialog data={data} environment={environment} demo={practiceHall} presentation={presentation} initialGuide={guide} unavailable={rig === 'unsupported'} current={current} viewer={viewer} renderer={renderer} close={close}/>}
    {dialog === 'settings' && <ReplaySettings value={environment} change={changeVenue} close={close} fallback={fallback}/>}
    {dialog === 'details' && <MatchDetails venue={venue} setVenue={() => open('settings')} bundle={bundle} source={source} index={current} selected={index} branch={branch}
      close={close} playAll={playAll} reset={changeDemo}/>}
  </main>;
}
