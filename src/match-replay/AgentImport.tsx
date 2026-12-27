import { useLayoutEffect, useRef, useState } from 'react';
import { Modal } from '../components/Modal';
import { t } from '../i18n/locale';
import { prepareRender } from './agentPlan';
import { courtLabel } from '../domain/venueSelection';
import { renderCourt, renderVenueId } from './replayEnvironment';
import { browserOptions, needsMovie, type BrowserRequest } from './browserTools';
import { cutName, filterName } from './EditControls';
import { readAgentSource } from './replayAgent';
import type { VisitControls } from './ReplayEntry';
import { verifyRecording } from './verifyRecording';

function Pick({ label, digest, movie, disabled, change }: {
  label: string; digest?: string; movie?: boolean; disabled: boolean; change: (file?: File) => void;
}) {
  const [name, setName] = useState('');
  return <label className="replay-file">
    <span><strong>{label}</strong><small>
      {digest && <bdi dir="ltr" title={digest}>{digest.slice(0, 10)} · </bdi>}
      <bdi>{name || (movie ? t('Video') : 'JSON')}</bdi>
    </small></span>
    <input type="file" aria-label={label} disabled={disabled}
      accept={movie ? 'video/*,.mkv,.mov,.mp4,.webm' : '.json,application/json'}
      onChange={e => {
        const file = e.currentTarget.files?.[0];
        setName(file?.name ?? ''); change(file);
      }}/>
  </label>;
}

/** Optional WebMCP handoff. No tool gets local File objects, match contents,
 * picker results or authority over a subsequent manual session. */
export function AgentImport({ request: r, accept, close }: {
  request: BrowserRequest; accept: VisitControls['accept']; close: () => void;
}) {
  const [analysis, setAnalysis] = useState<File>();
  const [cues, setCues] = useState<File>();
  const [recording, setRecording] = useState<File>();
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const task = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => task.current?.abort(), []);
  const stacked = needsMovie(r), editor = r.cut === 'editor';
  const ready = analysis && (!r.cuesSha256 || cues) && (!stacked || recording);
  const check = async () => {
    if (!ready || !analysis || task.current) return;
    const job = task.current = new AbortController();
    setError(''); setReading(true);
    let failure = r.fileKind === 'match' ? t('Check that this is the requested match.json from match-export.')
      : t('Check the analysis and replay cues against the requested files.');
    try {
      const { host, analysisName } = await readAgentSource(r.fileKind === 'match' ? { match: analysis, sha256: r.sha256 } : {
        analysis, sha256: r.sha256, cues, cuesSha256: r.cuesSha256,
      }, job.signal);
      job.signal.throwIfAborted();
      const { bundle, environment } = host;
      failure = t('Check the point range, cuts and available camera views.');
      const options = browserOptions(r, bundle.data.players, bundle.data.points.length);
      const { selection, plan } = prepareRender(bundle, options, host.cues, environment.hardCourtStyle === 'paris');
      if (recording) {
        failure = editor ? t('Choose the exact editor MP4 linked to these cues.') :
          t('This recording does not match the analysis. Select the exact original file.');
        await verifyRecording(recording, plan.editor ?? bundle.data.recording, job.signal, () => {}, editor);
        job.signal.throwIfAborted();
      }
      accept(bundle, 'agent', undefined, host.cues, { selection, point: plan.segments[0].point, recording, environment: renderCourt(environment, r.venue) }, analysisName);
    } catch {
      if (!job.signal.aborted) { setError(failure); task.current = null; setReading(false); }
    }
  };
  const court = r.layout === 'court' || r.layout === 'court-comparison';
  return <Modal title={t('Local agent')} onClose={close} actions={<>
    <button className="secondary-button" onClick={close}>{t('Cancel')}</button>
    <button className="primary-button inline" disabled={!ready || reading} onClick={check}>
      {reading ? t('Checking file…') : t('Open match')}
    </button>
  </>}>
    <div className="replay-import replay-browser-files" onChange={() => setError('')}>
      <p>{t('Player {id}', { id: r.viewer })} · {r.layout === 'diagram' ? t('Timing diagram') : court ? t('3D court') : t('First person')} · {cutName(r.cut)} · {r.speed}×
        <small>{t('Points')} {r.first}–{r.last ?? t('End of match')}
          {r.cut === 'highlights' && ' · ' + filterName(r.actor, r.stroke)}
          {r.retainTiming && r.layout !== 'diagram' && ' · ' + t('Timing diagram')}</small>
        {r.venue && <small>{t(courtLabel(renderVenueId(r.venue)))}</small>}
        {stacked && <small>{r.videoBelow ? t('Video below') : t('Video above')}</small>}
        {r.projections && <small>{t('Include less certain estimates from replay cues')}</small>}
        {r.orbit && <small>{t('3D camera')} · {r.orbit.azimuth}° / {r.orbit.elevation}° · {r.orbit.radius + ' m'}
          {r.orbit.fov && ' · ' + t('Field of view') + ' ' + r.orbit.fov + '°'}</small>}
        {r.camera && <small>{t('Eye height')} {r.camera.height + ' m'} · {t('Field of view')} {r.camera.fov ? r.camera.fov + '°' : t('Auto')}</small>}
      </p>
      <Pick label={r.fileKind === 'match' ? t('Choose match.json') : t('Choose analysis file')} digest={r.sha256} disabled={reading} change={setAnalysis}/>
      {r.cuesSha256 && <Pick label={t('Replay cues')} digest={r.cuesSha256} disabled={reading} change={setCues}/>}
      {stacked && <Pick label={editor ? t('Choose editor MP4') : t('Choose original video')} movie disabled={reading} change={setRecording}/>}
      {error && <strong role="alert">{error}</strong>}
      <small>{t('Files stay on this device. Open for review, then use Export video to save a movie.')}</small>
    </div>
  </Modal>;
}
