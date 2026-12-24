import { FileJson, FileUp, FolderOpen, ShieldCheck } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { Modal } from '../components/Modal';
import { t } from '../i18n/locale';
import { importMatch, validDigest, type ImportSource } from './import';
import { appendPoints, folderPicker, readRevision, type FollowError, type PointFolder } from './follow';
import { readCues, type LocalCues } from './reviewCues';

export type ReplaySource = 'demo' | 'ym' | 'agent' | ImportSource['kind'];
export const messages: Record<FollowError | 'cues', string> = {
  cues: 'Choose replay cues for this exact revision or remove the optional file.',
  continuity: 'This file changes earlier points or skips a revision. Open it separately to replace the replay.',
  folder: 'Choose a local review folder containing r0000000001.json and allow read access.',
  size: 'This file exceeds the {size} MiB limit.',
  format: 'Choose a valid tennis analysis JSON file in v1-draft.1 format.',
  version: 'Unsupported version. Choose a v1-draft.1 analysis file.',
  digest: 'Enter the 64-character SHA-256 from the match record.',
  mismatch: 'The file does not match the SHA-256. Check the selected match and revision, then download it again.',
  clock: 'The points, identities or recording times are inconsistent. Check the reviewed export.',
  read: 'Could not read the analysis. Reopen the file and try again.',
  secure: 'Open Tenmulate over HTTPS to verify this file.',
};

export function ImportDialog({ close, accept, current, append, dropped }: {
  current?: MatchPackage;
  append?: (next: MatchPackage) => void;
  dropped?: File;
  close: () => void;
  accept: (bundle: MatchPackage, source: ReplaySource, folder?: PointFolder, cues?: LocalCues,
    initial?: undefined, analysisName?: string) => void;
}) {
  const [kind, setKind] = useState<ImportSource['kind']>('editor');
  const [file, setFile] = useState<File | undefined>(dropped);
  const [digest, setDigest] = useState('');
  const [error, setError] = useState<FollowError | 'cues'>();
  const [cues, setCues] = useState<File>();
  const cueInput = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const task = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => task.current?.abort(), []);

  const pick = folderPicker();
  const follow = async () => {
    if (!pick || task.current) return;
    const controller = task.current = new AbortController();
    setError(undefined);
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
    if (kind === 'ratings' && !validDigest(digest)) { setError('digest'); return; }
    const controller = task.current = new AbortController();
    setReading(true);
    setError(undefined);
    const result = await importMatch({ file, source: kind === 'ratings' ? { kind, digest } : { kind } }, controller.signal);
    if (controller.signal.aborted) return;
    const value = extend && current && 'match' in result ?
      await appendPoints(current, result.match, controller.signal) : result;
    let extra: LocalCues | undefined;
    if ('match' in value && cues) {
      try { extra = await readCues(cues, value.match, controller.signal); }
      catch {
        if (controller.signal.aborted) return;
        task.current = null; setReading(false); setError('cues');
        return;
      }
    }
    if (controller.signal.aborted) return;
    task.current = null;
    setReading(false);
    if ('error' in value) setError(value.error);
    else if (extend && append) append(value.match);
    else accept(value.match, kind, undefined, extra, undefined, file.name);
  };

  return <Modal title={t('Import match')} onClose={close} actions={<>
    <button className="secondary-button" onClick={close}>{t('Cancel')}</button>
    <button className="primary-button inline" disabled={!file || reading} onClick={() => submit()}>
      {reading ? t('Checking file…') : t('Open match')}
    </button>
  </>}>
    <div className="replay-import">
      <div className="replay-segments" role="group" aria-label={t('Analysis source')}>
        {(['editor', 'ratings'] as const).map(id => <button key={id} disabled={reading} aria-pressed={kind === id}
          onClick={() => { if (id !== kind) { setKind(id); setCues(undefined); setError(undefined); } }}>
          {id === 'editor' ? <><FileJson size={18}/>{t('Local JSON')}</> : <><ShieldCheck size={18}/>{t('Match download')}</>}
        </button>)}
      </div>
      <p>{kind === 'editor' ? t('Choose a reviewed analysis file from your device. No YM account or recording is required.')
        : t('Choose the original analysis file downloaded from your match record and copy its SHA-256 separately.')}</p>
      <label className="replay-file" onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault();
        if (reading) return;
        const items = event.dataTransfer.files;
        setFile(items.length === 1 ? items[0] : undefined);
        setError(items.length === 1 ? undefined : 'format');
      }}>
        <FileUp size={23}/><span><strong>{file?.name || t('Choose analysis file')}</strong><small>{t('JSON · v1-draft.1 · {limit}', { limit: t('Up to {size} MiB', { size: __MATCH_ANALYSIS_MIB__ }) })}</small></span>
        <input type="file" aria-label={t('Choose analysis file')} disabled={reading} accept=".json,application/json"
          onChange={event => { setFile(event.currentTarget.files?.[0]); setError(undefined); }}/>
      </label>
      {kind === 'ratings' && <label className="replay-digest">{t('SHA-256 from match record')}
        <input type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={digest} disabled={reading}
          placeholder={t('Paste the 64-character digest')} onChange={e => { setDigest(e.currentTarget.value); setError(undefined); }}/>
      </label>}
      {kind === 'editor' && <div className="replay-cues-input">
        <label>{t('Replay cues (optional)')}
          <input type="file" ref={cueInput} aria-label={t('Replay cues (optional)')} disabled={reading}
            accept=".json,application/json" onChange={event => { setCues(event.currentTarget.files?.[0]); setError(undefined); }}/>
        </label>
        {cues && <button type="button" disabled={reading} onClick={() => {
          if (cueInput.current) cueInput.current.value = '';
          setCues(undefined); setError(undefined);
        }}>{t('Remove')}</button>}
      </div>}
      {kind === 'editor' && !cues && current && append && <button className="secondary-button replay-append"
        disabled={!file || reading} onClick={() => submit(true)}>{t('Add reviewed points to this replay')}</button>}
      {kind === 'editor' && !cues && pick && <div className="replay-folder">
        <button type="button" disabled={reading} onClick={follow}><FolderOpen size={17}/>{t('Follow a review folder')}</button>
        <small>{t('Open the first export and add new points automatically while this tab is visible.')}</small>
      </div>}
      {error && <strong role="alert">{t(messages[error], { size: __MATCH_ANALYSIS_MIB__ })}</strong>}
      <small>{t('Files stay in this tab. Opening a match replaces the current replay. Reloading clears it.')}</small>
    </div>
  </Modal>;
}
