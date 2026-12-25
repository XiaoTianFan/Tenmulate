import { Download, FileVideo, Share, Video } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Match } from '../../collaboration/match/decode.mjs';
import type { EnvironmentConfiguration } from '../domain/environment';
import { useAudioSettings } from '../hooks/useAudioSettings';
import { Modal } from '../components/Modal';
import { message, t } from '../i18n/locale';
import { MAX_EXPORT_BYTES } from '../video-comparison/exportPlan';
import { loadVideoTools } from '../video-comparison/loadVideoTools';
import { chooseReplayFile, diskAvailable, outputName, type ReplayCodec } from './exportFile';
import { exportPlan, fitRange, REPLAY_WIDTHS, type ExportSelection } from './exportPlan';
import type { ReplayRenderer } from './guide';
import { cutCount, playerName, pointCount, pointName } from './labels';
import type { RenderProgress } from './renderReplayVideo';
import { timestamp } from './useReplayClock';
import { EditControls, type Tuning } from './EditControls';
import type { ReplaySource } from './ImportDialog';
import { replayTitle } from './MatchDetails';
import { hasPrivateDisk, scratchMovie, type ScratchMovie } from './movieStorage';
import { hasProjections } from './projection';
import { Coverage } from './Coverage';
import type { LocalCues } from './reviewCues';
import type { Link } from './videoLink';
import type { Placement } from './SyncedVideo';
import type { Orbit } from './orbit';

type Props = {
  source: ReplaySource; sha256: string; cues?: LocalCues;
  preset?: ExportSelection; presetRecording?: File; video?: Link; placement: Placement; span?: { first: number; last: number };
  analysisName?: string; needCourt: (enabled: boolean) => void;
  orbit?: Orbit; changeOrbit: (pose?: Orbit) => void; changeCamera: (court: boolean) => void;
  tuning: Tuning; tune: (value: Tuning) => void;
  environment: EnvironmentConfiguration; initialGuide: boolean;
  unavailable: boolean; data: Match; current: number; viewer: string;
  renderer: RefObject<ReplayRenderer | null>; close: () => void;
};
const size = (bytes: number) => bytes < 100000 ? t('{n} kB', { n: Math.ceil(bytes / 1000) }) : t('{n} MB', { n: (bytes / 1e6).toFixed(1) });

export function ReplayExportDialog({ unavailable, environment, initialGuide, data, current, viewer, renderer, close,
  source, sha256, cues, tuning, tune, preset, presetRecording, video, placement, span, orbit, changeOrbit, changeCamera, analysisName, needCourt }: Props) {
  const { audioLevels, soundEnabled } = useAudioSettings();
  const hasImpacts = audioLevels.contact > 0 || audioLevels.bounce > 0;
  const [range, setRange] = useState(span ? 'custom' : 'all');
  const demo = source === 'demo';
  const [confirmed, setConfirmed] = useState(!demo);
  const [settings, setSettings] = useState<ExportSelection>({
    width: 960, fps: 60, audio: false, effects: soundEnabled && hasImpacts, ...preset,
    stacked: video ? !!presetRecording && placement !== 'off' : !!preset?.stacked,
    videoBelow: placement === 'below',
    viewer, guide: initialGuide, first: span?.first ?? current, last: span?.last ?? current,
  });
  const [saveToDisk, setDirect] = useState<boolean>();
  const scratch = useRef<ScratchMovie | undefined>(undefined);
  const [encoder, setEncoder] = useState<{ plan: ReturnType<typeof exportPlan>; codec: ReplayCodec }>();
  const [recording, setRecording] = useState<File | undefined>(presetRecording);
  const [progress, setProgress] = useState<RenderProgress>();
  const [error, setError] = useState('');
  const [result, setResult] = useState<File>();
  const [link, setLink] = useState('');
  const task = useRef<AbortController | null>(null);
  const patch = (changes: Partial<ExportSelection>) => { setSettings({ ...settings, ...changes }); setError(''); };
  const count = data.points.length;
  const diagram = !!tuning.edit.diagram;
  const stacked = diagram || settings.stacked;
  const selection = useMemo(() => ({
    ...settings, ...tuning, demo, stacked, orbit: diagram ? undefined : orbit,
    audio: stacked && settings.audio && tuning.edit.speed === 1,
    effects: !diagram && settings.effects,
    retainTiming: diagram || (stacked && tuning.retainTiming),
    first: range === 'custom' ? settings.first : range === 'all' ? 0 : current,
    last: range === 'custom' ? settings.last : range === 'all' ? count - 1 : current,
  }), [count, current, range, settings, tuning, demo, orbit, stacked, diagram]);
  const plan = useMemo(() => exportPlan(data, selection, cues?.data), [data, selection, cues]);
  useEffect(() => {
    needCourt(plan.coverage.selected > 0);
    return () => needCourt(false);
  }, [needCourt, plan.coverage.selected]);
  const large = plan.bytes > MAX_EXPORT_BYTES;
  const direct = saveToDisk ?? (diskAvailable() && large);
  const temporary = large && !direct && hasPrivateDisk();
  const smaller = plan.bytes > MAX_EXPORT_BYTES ? fitRange(plan, MAX_EXPORT_BYTES) : undefined;
  const compatible = direct && encoder?.plan === plan ? encoder.codec : undefined;
  const expected = plan.editor ?? data.recording;
  const pick = plan.editor ? t('Choose editor MP4') : t('Choose original video');
  const valid = confirmed && (!unavailable || !plan.coverage.selected) && plan.count && (direct ? compatible : temporary || !large) &&
    (!selection.stacked || recording?.size === expected.size);
  const { width, fps, guide, first, last } = settings;
  const { audio } = selection;
  const cancel = () => task.current?.abort();
  // Pick a compatible container before the save click. The system dialog
  // must open under the user's activation and with the correct extension.
  useEffect(() => {
    if (!direct) return;
    const job = new AbortController();
    void loadVideoTools(async () => {
      const tools = await import('./renderReplayVideo');
      return tools.getEncoder(plan);
    }, job.signal).then(codec => {
      if (!job.signal.aborted) setEncoder({ plan, codec });
    }).catch(() => {
      if (!job.signal.aborted) setError(t('Video encoding is unavailable. Try a lower resolution or another browser.'));
    });
    return () => job.abort();
  }, [direct, plan]);
  useEffect(() => {
    const release = () => {
      cancel();
      void scratch.current?.remove().catch(() => {});
      scratch.current = undefined;
    };
    window.addEventListener('pagehide', release);
    return () => { window.removeEventListener('pagehide', release); release(); };
  }, []);
  useEffect(() => {
    if (!result) return;
    const url = URL.createObjectURL(result);
    setLink(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const render = async () => {
    if (task.current || !valid) return;
    setError('');
    const job = task.current = new AbortController();
    const { signal } = job;
    let output: ScratchMovie | undefined;
    setProgress({ phase: 'opening', fraction: 0 });
    try {
      let destination = compatible ? { codec: compatible, handle: await chooseReplayFile(compatible, recording, demo) } : undefined;
      signal.throwIfAborted();
      const { renderReplayVideo, getEncoder } = await loadVideoTools(() => import('./renderReplayVideo'), signal);
      if (temporary) {
        output = await scratchMovie(plan, await getEncoder(plan), signal);
        destination = output?.destination;
      }
      signal.throwIfAborted();
      const file = await renderReplayVideo({ data, destination, cues: cues?.data, recording: stacked ? recording : undefined, selection, plan,
        mix: { environment, levels: audioLevels },
        renderer, signal, progress: value => { if (!signal.aborted) setProgress(value); } });
      if (!signal.aborted) { scratch.current = output; setResult(file); }
    } catch (failure) {
      if (failure instanceof DOMException && failure.name === 'AbortError') return;
      if (!signal.aborted && direct && failure instanceof DOMException) {
        setError(failure.name === 'SecurityError' || failure.name === 'NotAllowedError' ?
          t('File access unavailable. Turn off direct saving or choose another folder.') :
          t('Could not save the video. Check disk space and retry.'));
      } else if (!signal.aborted) setError(failure instanceof Error ? message(failure.message) : t('Could not finish the video. Try a smaller export.'));
    } finally {
      if (output && scratch.current !== output) await output.remove().catch(() => {});
      if (task.current === job) { task.current = null; setProgress(undefined); }
    }
  };
  const save = () => {
    if (!result || !link) return;
    const anchor = document.createElement('a');
    anchor.download = scratch.current ? outputName(result.type === 'video/mp4' ? 'avc' : 'vp9', demo) : result.name;
    anchor.href = link;
    anchor.click();
  };
  const share = async () => {
    if (!result) return;
    try { await navigator.share({ files: [result] }); }
    catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) setError(t('Could not share this file. Try Download.'));
    }
  };
  const diagramsOnly = !!plan.count && !plan.coverage.selected;
  const summary = [diagramsOnly ? t('Timing diagram') : orbit ? t('3D court · {player} end', { player: playerName(data, selection.viewer) }) :
    playerName(data, selection.viewer), timestamp(plan.seconds * 1000, 1),
    plan.width + ' × ' + plan.height, t('{n} fps', { n: fps })].join(' · ');
  const options = range === 'custom' && data.points.map((p, i) => <option key={p.pointId} value={i}>{pointName(i)}</option>);
  const saving = progress?.phase === 'saving';
  return <Modal title={t('Export video')} onClose={saving ? undefined : close} actions={saving ? null : progress ?
    <button className="secondary-button" onClick={cancel}>{t('Cancel export')}</button> : result ? <>
      <button className="secondary-button" onClick={() => {
        void scratch.current?.remove().catch(() => {}); scratch.current = undefined;
        setResult(undefined); setLink(''); setError('');
      }}>{t('Back')}</button>
      {navigator.canShare?.({ files: [result] }) &&
        <button className="secondary-button" onClick={share}><Share size={17}/>{t('Share')}</button>}
      {direct ? <button className="primary-button" onClick={close}>{t('Done')}</button> :
      <button className="primary-button inline" disabled={!link} onClick={save}>
        <Download size={17}/>{result.type === 'video/mp4' ? t('Download MP4') : t('Download WebM')}
      </button>}
    </> : <>
    {error && <strong role="alert" className="replay-export-warning">{error}</strong>}
    <div className={'replay-export-key' + (demo ? ' is-demo' : '')} aria-live="polite">
      <div>
        <bdi title={demo ? replayTitle(source) : analysisName || data.analysisId}>
          {demo ? replayTitle(source) : analysisName || replayTitle(source)}
        </bdi>
        {!demo && <span dir="ltr" title={sha256}>{sha256.slice(0, 10)}</span>}
      </div>
      <span>{diagramsOnly && t('Timing diagram') + ' · '}{selection.last === selection.first && plan.pointNumbers.length ?
        pointName(selection.first) : t('Points · {n} / {total}', { n: plan.pointNumbers.length, total: selection.last - selection.first + 1 })}
        {' · '}{timestamp(plan.seconds * 1000, 1)}</span>
    </div>
    <button className="secondary-button" onClick={close}>{t('Cancel')}</button>
      <button className="primary-button inline" onClick={render} disabled={!valid}><Video size={17}/>{direct ? t('Choose file and render') : t('Render video')}</button>
    </>}>
    <div className="replay-import replay-export">
      <div className={'replay-source' + (demo ? ' is-demo' : '')}>
        <strong>{replayTitle(source)} · {pointCount(count)}</strong>
        {!demo && <small>{data.analysisId} · {t('Revision {n}', { n: data.revision })} · {sha256.slice(0, 12)}</small>}
        {demo && !progress && !result && <label className="check-row">
          <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/>
          {t('Export the demo')}
        </label>}
      </div>
      {progress ? <div className="replay-encoding">
        <strong role="status">{saving ? t('Saving video…') : progress.phase === 'opening' ? t('Preparing court…') : progress.phase === 'verifying'
          ? t('Checking video…') : progress.phase === 'finalizing' ? t('Finishing video…') : t('Rendering video…')}</strong>
        <progress aria-label={t('Export progress')} max={1} value={progress.phase === 'opening' ? undefined : progress.fraction}/>
        <span>{progress.phase === 'opening' ? '' : Math.floor(progress.fraction * 100) + '% · '}{summary}</span>
        {progress.remaining !== undefined && progress.remaining > 0 &&
          <strong>{t('About {time} remaining', { time: timestamp(progress.remaining * 1000, 1).split('.')[0] })}</strong>}
        <small>{t('Keep this tab open and your screen awake. Longer matches take more time.')}</small>
      </div> : result ? <>
        {direct && <strong role="status">{t('Saved to {name}', { name: result.name })}</strong>}
        {link && <video playsInline controls preload="metadata" src={link} aria-label={t('Export preview')}/>}
        <strong>{summary} · {size(result.size)}</strong>
        {result.type === 'video/webm' && <small>{t('This browser supports WebM export. Try a browser with H.264 encoding for MP4.')}</small>}
      </> : <>
        <div className="replay-segments replay-output" role="group" aria-label={t('Video layout')}>
          {[false, true].map(both => <button key={String(both)} aria-pressed={stacked === both} onClick={() => {
            if (!both && diagram) changeCamera(!!orbit);
            patch({ stacked: both });
          }}>
            <span className="replay-layout" aria-hidden="true">{both && <i/>}<i/></span>
            {!both ? (orbit ? t('3D only') : t('First person only')) : stacked && settings.videoBelow ?
              (plan.editor ? t('Replay above edit') : t('Replay above original')) : diagram || diagramsOnly ?
              (plan.editor ? t('Edit above diagram') : t('Original above diagram')) : plan.editor ?
              (orbit ? t('Edit above 3D') : t('Edit above POV')) : (orbit ? t('Original above 3D') : t('Original above POV'))}
          </button>)}
        </div>
        {stacked && <>
          <div className="replay-segments replay-output" role="group" aria-label={t('Video position')}>
            <button aria-pressed={!settings.videoBelow} onClick={() => patch({ videoBelow: false })}>{t('Video above')}</button>
            <button aria-pressed={!!settings.videoBelow} onClick={() => patch({ videoBelow: true })}>{t('Video below')}</button>
          </div>
          <label className="replay-file"><FileVideo size={23}/><span><strong>{recording?.name || pick}</strong>
            <small>{plan.editor ? t('Editor cut · {size}', { size: size(expected.size) }) :
              t('Exact file used for analysis · {size}', { size: size(expected.size) })} · {expected.sha256.slice(0, 10)}</small></span>
            <input key={pick} type="file" aria-label={pick} accept="video/*,.mkv,.mov,.mp4,.webm"
              onChange={event => { setRecording(event.currentTarget.files?.[0]); setError(''); }}/>
          </label>
          {recording && recording.size !== expected.size &&
            <strong role="alert">{plan.editor ? t('Choose the exact editor MP4 linked to these cues.') :
              t('This recording does not match the analysis. Select the exact original file.')}</strong>}
          <label className="check-row"><input type="checkbox" checked={audio} disabled={tuning.edit.speed !== 1}
            onChange={() => patch({ audio: !audio })}/>
            {t('Include court audio (AAC or Opus)')} · 1×</label>
          {!diagram && <label className="check-row">
            <input type="checkbox" checked={!!selection.retainTiming}
              onChange={() => { tune({ ...tuning, retainTiming: !selection.retainTiming }); setError(''); }}/>
            {t('Keep timing-only clips with a diagram')}
          </label>}
        </>}
        <EditControls value={tuning} editor={!!cues?.data.editor} change={value => {
          if ((tuning.edit.cut === 'editor') !== (value.edit.cut === 'editor'))
            setRecording(video && video.editor === (value.edit.cut === 'editor') ? video.file : undefined);
          if (value.edit.diagram && !stacked) patch({ stacked: true });
          tune(value); setError('');
        }} estimates={hasProjections(cues?.data.points)}
          orbit={orbit} changeOrbit={pose => { changeOrbit(pose); setError(''); }}
          changeCamera={court => { changeCamera(court); setError(''); }}/>
        <div className="replay-export-fields">
          <label>{t('Viewpoint')}<select value={selection.viewer} onChange={e => patch({ viewer: e.target.value })}>
            {data.players.map(id => <option key={id} value={id}>{playerName(data, id)}</option>)}
          </select></label>
          <label>{t('Points')}<select value={range} onChange={e => { setRange(e.target.value); setError(''); }}>
            <option value="all">{t('All playable points')}</option>
            <option value="current">{t('Current point')}</option>
            <option value="custom">{t('Point range')}</option>
          </select></label>
          {options && <>
            <label>{t('First point')}<select value={first} onChange={e => patch({ first: +e.target.value, last: Math.max(+e.target.value, last) })}>{options}</select></label>
            <label>{t('Last point')}<select value={last} onChange={e => patch({ last: +e.target.value, first: Math.min(+e.target.value, first) })}>{options}</select></label>
          </>}
          <label>{t('Resolution')}<select value={width} onChange={e => patch({ width: +e.target.value as ExportSelection['width'] })}>
            {REPLAY_WIDTHS.map(w => <option key={w} value={w}>{w} × {w * 9 / 16 * (stacked ? 2 : 1)}</option>)}
          </select></label>
          <label>{t('Frame rate')}<select value={fps} onChange={e => patch({ fps: +e.target.value as 30 | 60 })}>
            {[30, 60].map(rate => <option key={rate} value={rate}>{t('{n} fps', { n: rate })}</option>)}
          </select></label>
        </div>
        <label className="check-row"><input type="checkbox" checked={guide} onChange={() => patch({ guide: !guide })}/>
          {diagram ? t('Camera view · 2D marks') : t('Show flight path')}</label>
        {!diagram && !(stacked && audio) && (hasImpacts
          ? <label className="check-row"><input type="checkbox" checked={!!settings.effects}
              onChange={e => patch({ effects: e.target.checked })}/>{t('Include racket and bounce sounds')}</label>
          : <small>{t('Raise the contact or bounce volume under Configuration → Sound to include effects.')}</small>)}
        {diskAvailable() && <label className="check-row"><input type="checkbox" checked={direct}
          onChange={() => { setDirect(!direct); setError(''); }}/>{t('Save directly to disk for longer videos')}</label>}
        <div className="replay-export-summary">
          <strong>{pointCount(plan.pointNumbers.length)} · {cutCount(plan.segments.length)} · {timestamp(plan.seconds * 1000, 1)} · ≈ {size(plan.bytes)}</strong>
          {plan.skipped > 0 && <small>{t('Skipped points · {n}', { n: plan.skipped })}</small>}
          <Coverage plan={plan}/>
          {unavailable && plan.coverage.selected > 0 && <strong role="alert">{t('3D renderer unavailable')}</strong>}
          {!plan.count && <strong role="alert">{t('No playable shots in this selection')}</strong>}
          {direct && !compatible && !error && <small role="status">{t('Checking encoder…')}</small>}
          {temporary && <small>{t('Using temporary browser storage for the full video.')}</small>}
          {!direct && large && !temporary && <>
            <strong role="alert">{t('Export exceeds 256 MB. Choose a shorter range or lower resolution.')}</strong>
            {smaller && <button className="secondary-button" onClick={() => { setRange('custom'); patch(smaller); }}>
              {t('Use points {first}–{last}', { first: smaller.first + 1, last: smaller.last + 1 })}
            </button>}
          </>}
          {!diagram && <small>{t('Only the original point sequence is exported. Player motion is approximate. Files stay on this device.')}</small>}
        </div>
      </>}
      {result && error && <strong role="alert">{error}</strong>}
    </div>
  </Modal>;
}
