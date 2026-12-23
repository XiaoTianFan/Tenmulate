import { Download, FileVideo, Share, Video } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Match } from '../../collaboration/match/decode.mjs';
import type { ReplayPresentation } from './timeline';
import type { EnvironmentConfiguration } from '../domain/environment';
import { useAudioSettings } from '../hooks/useAudioSettings';
import { Modal } from '../components/Modal';
import { message, t } from '../i18n/locale';
import { MAX_EXPORT_BYTES } from '../video-comparison/exportPlan';
import { loadVideoTools } from '../video-comparison/loadVideoTools';
import { chooseReplayFile, diskAvailable, type ReplayCodec } from './exportFile';
import { exportPlan, fitRange, REPLAY_WIDTHS, type ExportSelection } from './exportPlan';
import type { ReplayRenderer } from './guide';
import { playerName, pointName } from './labels';
import type { RenderProgress } from './renderReplayVideo';
import { timestamp } from './useReplayClock';

type Props = {
  environment: EnvironmentConfiguration; presentation: ReplayPresentation; initialGuide: boolean; demo: boolean;
  unavailable: boolean; data: Match; current: number; viewer: string;
  renderer: RefObject<ReplayRenderer | null>; close: () => void;
};
const size = (bytes: number) => bytes < 100000 ? t('{n} kB', { n: Math.ceil(bytes / 1000) }) : t('{n} MB', { n: (bytes / 1e6).toFixed(1) });

export function ReplayExportDialog({ unavailable, environment, presentation, initialGuide, demo, data, current, viewer, renderer, close }: Props) {
  const { audioLevels, soundEnabled } = useAudioSettings();
  const hasImpacts = audioLevels.contact > 0 || audioLevels.bounce > 0;
  const [range, setRange] = useState('all');
  const [settings, setSettings] = useState<ExportSelection>({
    viewer, width: 960, fps: 60, stacked: false, audio: false, effects: soundEnabled && hasImpacts, guide: initialGuide, first: current, last: current,
  });
  const [direct, setDirect] = useState(false);
  const [encoder, setEncoder] = useState<{ plan: ReturnType<typeof exportPlan>; codec: ReplayCodec }>();
  const [recording, setRecording] = useState<File>();
  const [progress, setProgress] = useState<RenderProgress>();
  const [error, setError] = useState('');
  const [result, setResult] = useState<File>();
  const [link, setLink] = useState('');
  const task = useRef<AbortController | null>(null);
  const patch = (changes: Partial<ExportSelection>) => { setSettings({ ...settings, ...changes }); setError(''); };
  const count = data.points.length;
  const selection = useMemo(() => range === 'custom' ? settings : { ...settings, first: range === 'all' ? 0 : current,
    last: range === 'all' ? count - 1 : current }, [count, current, range, settings]);
  const plan = useMemo(() => exportPlan(data, selection), [data, selection]);
  const smaller = plan.bytes > MAX_EXPORT_BYTES ? fitRange(plan, MAX_EXPORT_BYTES) : undefined;
  const compatible = direct && encoder?.plan === plan ? encoder.codec : undefined;
  const valid = !unavailable && plan.count && (direct ? compatible : plan.bytes <= MAX_EXPORT_BYTES) && (!selection.stacked || recording);
  const { width, fps, stacked, audio, guide, first, last } = settings;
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
    window.addEventListener('pagehide', cancel);
    return () => { window.removeEventListener('pagehide', cancel); cancel(); };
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
    setProgress({ phase: 'opening', fraction: 0 });
    try {
      const destination = compatible ? { codec: compatible, handle: await chooseReplayFile(compatible, recording) } : undefined;
      signal.throwIfAborted();
      const { renderReplayVideo } = await loadVideoTools(() => import('./renderReplayVideo'), signal);
      signal.throwIfAborted();
      const file = await renderReplayVideo({ data, presentation, destination, recording: stacked ? recording : undefined, selection, plan,
        mix: { environment, levels: audioLevels },
        renderer, signal, progress: value => { if (!signal.aborted) setProgress(value); } });
      if (!signal.aborted) setResult(file);
    } catch (failure) {
      if (failure instanceof DOMException && failure.name === 'AbortError') return;
      if (!signal.aborted && direct && failure instanceof DOMException) {
        setError(failure.name === 'SecurityError' || failure.name === 'NotAllowedError' ?
          t('File access unavailable. Turn off direct saving or choose another folder.') :
          t('Could not save the video. Check disk space and retry.'));
      } else if (!signal.aborted) setError(failure instanceof Error ? message(failure.message) : t('Could not finish the video. Try a smaller export.'));
    } finally {
      if (task.current === job) { task.current = null; setProgress(undefined); }
    }
  };
  const save = () => {
    if (!result || !link) return;
    const anchor = document.createElement('a');
    anchor.download = result.name;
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
  const summary = [playerName(data, selection.viewer), timestamp(plan.seconds * 1000, 1),
    plan.width + ' × ' + plan.height, t('{n} fps', { n: fps })].join(' · ');
  const options = range === 'custom' && data.points.map((p, i) => <option key={p.pointId} value={i}>{pointName(i)}</option>);
  const saving = progress?.phase === 'saving';
  return <Modal title={t('Export video')} onClose={saving ? undefined : close} actions={saving ? null : progress ?
    <button className="secondary-button" onClick={cancel}>{t('Cancel export')}</button> : result ? <>
      <button className="secondary-button" onClick={() => { setResult(undefined); setLink(''); setError(''); }}>{t('Back')}</button>
      {navigator.canShare?.({ files: [result] }) &&
        <button className="secondary-button" onClick={share}><Share size={17}/>{t('Share')}</button>}
      {direct ? <button className="primary-button" onClick={close}>{t('Done')}</button> :
      <button className="primary-button inline" disabled={!link} onClick={save}>
        <Download size={17}/>{result.type === 'video/mp4' ? t('Download MP4') : t('Download WebM')}
      </button>}
    </> : <>
      <button className="secondary-button" onClick={close}>{t('Cancel')}</button>
      <button className="primary-button inline" onClick={render} disabled={!valid}><Video size={17}/>{direct ? t('Choose file and render') : t('Render video')}</button>
    </>}>
    <div className="replay-import replay-export">
      {progress ? <div className="replay-encoding">
        <strong role="status">{saving ? t('Saving video…') : progress.phase === 'opening' ? t('Preparing court…') : progress.phase === 'verifying'
          ? t('Checking original video…') : progress.phase === 'finalizing' ? t('Finishing video…') : t('Rendering video…')}</strong>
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
        {presentation === 'ball-study' ? <small>{t('The Paris demo exports the court and ball only. Original footage is not included.')}</small>
          : demo ? <small>{t('This practice point has no original video. Open a recorded match to export a stacked comparison.')}</small>
          : <div className="replay-segments replay-output" role="group" aria-label={t('Video layout')}>
          {[false, true].map(both => <button key={String(both)} aria-pressed={stacked === both} onClick={() => patch({ stacked: both })}>
            <span className="replay-layout" aria-hidden="true">{both && <i/>}<i/></span>
            {both ? t('Original above POV') : t('First person only')}
          </button>)}
        </div>}
        {stacked && <>
          <label className="replay-file"><FileVideo size={23}/><span><strong>{recording?.name || t('Choose original video')}</strong>
            <small>{t('Exact file used for analysis · {size}', { size: size(data.recording.size) })}</small></span>
            <input type="file" aria-label={t('Choose original video')} accept="video/*,.mkv,.mov,.mp4,.webm"
              onChange={event => { setRecording(event.currentTarget.files?.[0]); setError(''); }}/>
          </label>
          <label className="check-row"><input type="checkbox" checked={audio} onChange={() => patch({ audio: !audio })}/>
            {t('Include court audio (AAC or Opus)')}</label>
        </>}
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
        <label className="check-row"><input type="checkbox" checked={guide} onChange={() => patch({ guide: !guide })}/>{t('Show flight path')}</label>
        {!(stacked && audio) && (hasImpacts
          ? <label className="check-row"><input type="checkbox" checked={!!settings.effects}
              onChange={e => patch({ effects: e.target.checked })}/>{t('Include racket and bounce sounds')}</label>
          : <small>{t('Raise contact or bounce volume in Court & sound to include effects.')}</small>)}
        {diskAvailable() && <label className="check-row"><input type="checkbox" checked={direct}
          onChange={() => { setDirect(!direct); setError(''); }}/>{t('Save directly to disk for longer videos')}</label>}
        <div className="replay-export-summary">
          <strong>{plan.segments.length === 1 ? t('1 point') : t('{n} points', { n: plan.segments.length })} · {timestamp(plan.seconds * 1000, 1)} · ≈ {size(plan.bytes)}</strong>
          {plan.skipped > 0 && <small>{t('Skipped points without playable tracks or positions: {n}', { n: plan.skipped })}</small>}
          {unavailable && <strong role="alert">{t('3D renderer unavailable')}</strong>}
          {!plan.count && <strong role="alert">{t('First-person export needs a ball track and the selected player’s position. Try another player or range.')}</strong>}
          {direct && !compatible && !error && <small role="status">{t('Checking encoder…')}</small>}
          {!direct && plan.bytes > MAX_EXPORT_BYTES && <>
            <strong role="alert">{t('Export exceeds 256 MB. Choose a shorter range or lower resolution.')}</strong>
            {smaller && <button className="secondary-button" onClick={() => { setRange('custom'); patch(smaller); }}>
              {t('Use points {first}–{last}', { first: smaller.first + 1, last: smaller.last + 1 })}
            </button>}
          </>}
          <small>{presentation === 'ball-study'
            ? t('Only the original point sequence is exported. Files stay on this device.')
            : t('Only the original point sequence is exported. Player motion is approximate. Files stay on this device.')}</small>
        </div>
      </>}
      {error && <strong role="alert">{error}</strong>}
    </div>
  </Modal>;
}
