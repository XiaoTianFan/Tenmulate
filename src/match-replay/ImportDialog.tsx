import { ArrowUpRight, Check, Copy, FileUp, FolderOpen, Film, ListVideo } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { Modal } from '../components/Modal';
import { t } from '../i18n/locale';
import { demoSource } from './demoSource';
import { importMatch, type ImportResult } from './import';
import { appendPoints, folderPicker, readRevision, type FollowError, type PointFolder } from './follow';
import { localPair } from './videoLink';
import type { VisitControls } from './ReplayEntry';

export type ReplaySource = 'demo' | 'transfer' | 'agent' | 'editor';
export const messages: Record<FollowError, string> = {
  continuity: 'This file changes earlier points or skips a revision. Open it separately to replace the replay.',
  folder: 'Choose a local review folder containing r0000000001.json and allow read access.',
  size: 'This file exceeds the {size} MiB limit.',
  package: 'These match sections disagree or are damaged. Export match.json again from the same review.',
  sidecar: 'This is a timing file. Open match.json instead, or choose analysis.json first and add this under Separate timing file.',
  project: 'This is an editing file. Ask your agent to run match-export and open the resulting match.json.',
  report: 'This JSON has no replay data. Ask your agent for match.json from match-export. Renaming a report will not work.',
  format: 'Choose match.json from match-export or a supported analysis file.',
  version: 'Unsupported version. Export a new match.json with the current skill.',
  digest: 'Could not verify this analysis.',
  mismatch: 'Could not verify this analysis.',
  clock: 'The points, identities or recording times are inconsistent. Check the reviewed export.',
  read: 'Could not read the analysis. Reopen the file and try again.',
  secure: 'Open Tenmulate over HTTPS to verify this file.',
};

export type MatchDrop = { file?: File; movie?: File; invalid?: boolean };

export function matchDrop(list: ArrayLike<File>): MatchDrop {
  const files = Array.from(list);
  const movie = files.find(f => /^video\//.test(f.type) || /\.(mov|mp4|webm|mkv|m4v)$/i.test(f.name));
  if (files.length === 1) return movie ? { movie } : { file: files[0] };
  const file = files.find(f => /\.json$/i.test(f.name));
  if (files.length === 2 && file && movie && file !== movie) return { file, movie };
  return { invalid: true };
}

type Checked = Extract<ImportResult, { match: MatchPackage }>;
// Only copy fixed instructions in response to a user gesture. Include
// no file names, fingerprints, account IDs or content from the match.
export function AgentHelp() {
  const [action, setAction] = useState<'copied' | 'select'>();
  const instruction = t('Use the tennis-point-edit-review skill to export one match.json from the reviewed singles project. Follow https://tenmulate.xiaotianfanx.com/llms.txt to load it directly in Tenmulate. Verify the match and any missing paths, then open the first-person replay and give me match.json.');
  return <div className="replay-help">
    <button type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(instruction);
        setAction('copied');
      } catch { setAction('select'); }
    }}>
      {action === 'copied' ? <Check size={15} aria-hidden/> : <Copy size={15} aria-hidden/>}
      {action === 'copied' ? t('Prompt copied') : t('Copy agent prompt')}
    </button>
    <a href="/llms.txt" target="_blank" rel="noopener noreferrer">
      {t('Agent instructions')}<ArrowUpRight size={15} aria-hidden/>
    </a>
    {action === 'select' && <textarea aria-label={t('Agent prompt')} value={instruction} readOnly autoFocus
      onFocus={e => e.currentTarget.select()} rows={4}/>}
  </div>;
}

function Confirmation({ result }: { result: Checked }) {
  const { data } = result.match;
  const hits = data.points.reduce((n, p, i) => n + p.shots.length + (result.cues?.data.points[i].opening ? 1 : 0), 0);
  return <div className="replay-match-check" role="status">
    <strong>{demoSource(data) ? t('Demo') : result.cues?.coachingRevision ? t('Match verified') : t('Analysis verified')}</strong>
    <span>{t('{n} points', { n: data.points.length })} · {t('{n} contacts', { n: hits })} · {t('Revision {n}', { n: data.revision })}</span>
    <small><bdi>{data.analysisId}</bdi> · {(result.fileDigest ?? result.match.sha256).slice(0, 10)}</small>
    {result.cues?.data.editor && <small>{t('Original video or linked edit')}</small>}
    {!hits && <small>{t('No reviewed shots. Add contacts to reconstruct play.')}</small>}
  </div>;
}

export function ImportDialog({ close, accept, current, append, dropped, video, invalidDrop }: {
  video?: File;
  invalidDrop?: boolean;
  current?: MatchPackage;
  append?: (next: MatchPackage) => void;
  dropped?: File;
  close: () => void;
  accept: VisitControls['accept'];
}) {
  const [file, setFile] = useState<File | undefined>(dropped);
  const [error, setError] = useState<FollowError | undefined>(invalidDrop ? 'format' : undefined);
  const [reason, setReason] = useState('');
  const [percent, setPercent] = useState<number>();
  const [cues, setCues] = useState<File>();
  const [movie, setMovie] = useState<File | undefined>(video);
  const [checked, setChecked] = useState<Checked>();
  const [study,setStudy] = useState<string>();
  const [scanning, setScanning] = useState(!!dropped);
  const select = (next?: File) => {
    if (next === file) return;
    setChecked(undefined); setCues(undefined); setReason(''); setError(undefined);
    setStudy(undefined); setFile(next); setScanning(!!next);
  };
  useEffect(() => {
    if (!file) return;
    const controller = new AbortController();
    void importMatch({ file, source: { kind: 'local' } }, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if ('error' in result) {
        // A chart download can open the public library. Never follow a URL
        // from a file, send local data or silently replace a personal match.
        if (file.size <= 4 * 1024 * 1024) {
          void file.text().then(raw => {
            if (controller.signal.aborted) return;
            const item = JSON.parse(raw);
            if (item?.schema === 'tenmulate-tour/1' && typeof item.chartKey === 'string' &&
              /^\d{8}-M-[\w.-]{3,154}$/.test(item.chartKey)) setStudy(item.chartKey);
          }).catch(() => {});
        }
        setError(result.error);
      } else {
        if (result.cues) setCues(undefined);
        setChecked(result);
      }
      setScanning(false);
    });
    return () => controller.abort();
  }, [file]);
  const [reading, setReading] = useState(false);
  const task = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => task.current?.abort(), []);

  const pick = folderPicker();
  const follow = async () => {
    if (!pick || task.current) return;
    const controller = task.current = new AbortController();
    setError(undefined); setReason('');
    setReading(true);
    try {
      const folder = await pick({ mode: 'read' });
      if (controller.signal.aborted) return;
      const result = await readRevision(folder, undefined, controller.signal);
      if (controller.signal.aborted || !result) return;
      if ('error' in result) setError(result.error);
      else accept(result.match, 'editor', folder);
    } catch (e) {
      if (!controller.signal.aborted && !(e instanceof DOMException && e.name === 'AbortError')) setError('folder');
    } finally {
      task.current = null;
      if (!controller.signal.aborted) setReading(false);
    }
  };
  const submit = async (extend = false) => {
    if (!file || !checked || task.current) return;
    const result = checked;
    setReason(''); setPercent(undefined);
    const controller = task.current = new AbortController();
    setReading(true);
    setError(undefined);
    try {
      if (extend && current && append) {
        if (result.cues) { setReason(t('Use the analysis JSON alone to append points.')); return; }
        const next = await appendPoints(current, result.match, controller.signal);
        if (controller.signal.aborted) return;
        if ('error' in next) setError(next.error);
        else append(next.match);
        return;
      }
      const pair = await localPair(result.match, result.cues, cues, movie, controller.signal,
        value => setPercent(Math.round(100 * value)));
      if (!controller.signal.aborted) accept(result.match, 'editor', undefined, pair.cues, undefined, file.name, pair.video);
    } catch (e) {
      if (!controller.signal.aborted) setReason(e instanceof Error ? e.message : t('Could not verify this analysis.'));
    } finally {
      task.current = null;
      if (!controller.signal.aborted) { setReading(false); setPercent(undefined); }
    }
  };
  return <Modal title={t('Import match')} onClose={close} actions={<>
    <button className="secondary-button" onClick={close}>{t('Cancel')}</button>
    <button className="primary-button inline" disabled={!checked || reading} onClick={() => submit()}>
      {reading || scanning ? t('Checking file…') + (percent === undefined ? '' : ' ' + percent + '%') : t('Open match')}
    </button>
  </>}>
    <div className="replay-import" onDragOver={event => event.preventDefault()} onDrop={event => {
      event.preventDefault();
      event.stopPropagation();
      if (reading) return;
      const pair = matchDrop(event.dataTransfer.files);
      if (pair.invalid) {
        select(undefined);
        setError('format');
        return;
      }
      if (pair.file) select(pair.file);
      if (pair.movie) {
        setMovie(pair.movie);
        setReason('');
        if (!file) setError(undefined);
      }
    }}>
      <label className="replay-file">
        <FileUp size={23}/><span><strong>{file?.name || t('Choose match.json')}</strong><small>{t('Match JSON · replay and analysis')}</small></span>
        <input type="file" aria-label={t('Choose match.json')} disabled={reading} accept=".json,application/json"
          onChange={event => {
            const next = event.currentTarget.files?.[0];
            if (next) select(next);
            event.currentTarget.value = '';
          }}/>
      </label>
      {checked && <Confirmation result={checked}/>}
      <OptionalFile label={t('Match video (optional)')} movie file={movie} disabled={reading} change={f => { setMovie(f); setReason(''); }}/>
      {checked && !checked.cues && <details className="replay-sidecar">
        <summary>{t('Separate timing file')}{cues ? ' · ' + cues.name : ''}</summary>
        <OptionalFile label={t('Replay cues (optional)')} file={cues} disabled={reading} change={f => { setCues(f); setReason(''); }}/>
      </details>}
      {checked && !movie && !cues && !checked.cues && current && append && <button className="secondary-button replay-append"
        disabled={!checked || reading} onClick={() => submit(true)}>{t('Add reviewed points to this replay')}</button>}
      {!movie && !cues && !file && pick && <div className="replay-folder">
        <button type="button" disabled={reading} onClick={follow}><FolderOpen size={17}/>{t('Follow a review folder')}</button>
      </div>}
      {reason && <strong role="alert">{reason}</strong>}
      {study && <a className="secondary-button" href={'/match-replay?study=1&match='+encodeURIComponent(study)} target="_blank" rel="noopener noreferrer">
        {t('Open published chart in Tour library')}</a>}
      {!study && error && <strong role="alert">{error === 'size' ? t('Choose a match up to 64 MiB, legacy replay up to 48 MiB or analysis up to 32 MiB.') :
        error === 'format' || error === 'version' ? t('Choose one match.json from match-export and optionally its video. Legacy replay and analysis files also work.') :
          t(messages[error], { size: __MATCH_ANALYSIS_MIB__ })}</strong>}
      {!study && error && ['package', 'sidecar', 'project', 'report', 'format', 'version'].includes(error) && <AgentHelp/>}
      <small>{t('Files stay on this device. Add the matching video for a synced preview.')}</small>
    </div>
  </Modal>;
}

export function OptionalFile({ label, file, change, movie, disabled }: {
  label: string; file?: File; change: (file?: File) => void; movie?: boolean; disabled?: boolean;
}) {
  return <div className="replay-cues-input">
    <label>{movie ? <Film size={17}/> : <ListVideo size={17}/>}<span>{label}{file && <small>{file.name}</small>}</span>
      <input key={file?.name} type="file" aria-label={label} disabled={disabled}
        accept={movie ? 'video/*,.mp4,.mov,.webm' : '.json,application/json'}
        onChange={e => {
          if (e.currentTarget.files?.[0]) change(e.currentTarget.files[0]);
          e.currentTarget.value = '';
        }}/>
    </label>
    {file && <button type="button" disabled={disabled} onClick={() => change()}>{t('Remove')}</button>}
  </div>;
}
