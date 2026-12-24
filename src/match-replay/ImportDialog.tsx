import { FileUp, FolderOpen, Film, ListVideo } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { Modal } from '../components/Modal';
import { t } from '../i18n/locale';
import { importMatch } from './import';
import { appendPoints, folderPicker, readRevision, type FollowError, type PointFolder } from './follow';
import { localPair } from './videoLink';
import type { VisitControls } from './ReplayEntry';

export type ReplaySource = 'demo' | 'transfer' | 'agent' | 'editor';
export const messages: Record<FollowError, string> = {
  continuity: 'This file changes earlier points or skips a revision. Open it separately to replace the replay.',
  folder: 'Choose a local review folder containing r0000000001.json and allow read access.',
  size: 'This file exceeds the {size} MiB limit.',
  format: 'Choose a valid tennis analysis JSON file in v1-draft.1 format.',
  version: 'Unsupported version. Choose a v1-draft.1 analysis file.',
  digest: 'Could not verify this analysis.',
  mismatch: 'Could not verify this analysis.',
  clock: 'The points, identities or recording times are inconsistent. Check the reviewed export.',
  read: 'Could not read the analysis. Reopen the file and try again.',
  secure: 'Open Tenmulate over HTTPS to verify this file.',
};

export function ImportDialog({ close, accept, current, append, dropped }: {
  current?: MatchPackage;
  append?: (next: MatchPackage) => void;
  dropped?: File;
  close: () => void;
  accept: VisitControls['accept'];
}) {
  const [file, setFile] = useState<File | undefined>(dropped);
  const [error, setError] = useState<FollowError>();
  const [reason, setReason] = useState('');
  const [percent, setPercent] = useState<number>();
  const [cues, setCues] = useState<File>();
  const [movie, setMovie] = useState<File>();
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
    if (!file || task.current) return;
    setReason(''); setPercent(undefined);
    const controller = task.current = new AbortController();
    setReading(true);
    setError(undefined);
    const result = await importMatch({ file, source: { kind: 'local' } }, controller.signal);
    if (controller.signal.aborted) return;
    try {
      if ('error' in result) { setError(result.error); return; }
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
    <button className="primary-button inline" disabled={!file || reading} onClick={() => submit()}>
      {reading ? t('Checking file…') + (percent === undefined ? '' : ' ' + percent + '%') : t('Open match')}
    </button>
  </>}>
    <div className="replay-import" onChange={() => { setReason(''); setError(undefined); }}>
      <label className="replay-file" onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault();
        if (reading) return;
        const items = event.dataTransfer.files;
        setReason(''); setFile(items.length === 1 ? items[0] : undefined);
        setError(items.length === 1 ? undefined : 'format');
      }}>
        <FileUp size={23}/><span><strong>{file?.name || t('Choose analysis file')}</strong><small>{t('Replay or analysis JSON')}</small></span>
        <input type="file" aria-label={t('Choose analysis file')} disabled={reading} accept=".json,application/json"
          onChange={event => { setFile(event.currentTarget.files?.[0]); setError(undefined); }}/>
      </label>
      <OptionalFile label={t('Match video (optional)')} movie file={movie} disabled={reading} change={f => { setMovie(f); setReason(''); }}/>
      <details className="replay-sidecar">
        <summary>{t('Separate timing file')}{cues ? ' · ' + cues.name : ''}</summary>
        <OptionalFile label={t('Replay cues (optional)')} file={cues} disabled={reading} change={f => { setCues(f); setReason(''); }}/>
      </details>
      {!movie && !cues && current && append && <button className="secondary-button replay-append"
        disabled={!file || reading} onClick={() => submit(true)}>{t('Add reviewed points to this replay')}</button>}
      {!movie && !cues && pick && <div className="replay-folder">
        <button type="button" disabled={reading} onClick={follow}><FolderOpen size={17}/>{t('Follow a review folder')}</button>
      </div>}
      {reason && <strong role="alert">{reason}</strong>}
      {error && <strong role="alert">{error === 'size' ? t('Use a replay up to 48 MiB or analysis up to 32 MiB.') :
        error === 'format' || error === 'version' ? t('Choose a valid replay or match analysis JSON.') :
          t(messages[error], { size: __MATCH_ANALYSIS_MIB__ })}</strong>}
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
        onChange={e => { if (e.currentTarget.files?.[0]) change(e.currentTarget.files[0]); }}/>
    </label>
    {file && <button type="button" disabled={disabled} onClick={() => change()}>{t('Remove')}</button>}
  </div>;
}
