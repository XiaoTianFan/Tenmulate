import { FileJson, FileUp, ShieldCheck } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { Modal } from '../components/Modal';
import { t } from '../i18n/locale';
import { importMatch, validDigest, type ImportError, type ImportSource } from './import';

export type ReplaySource = 'sample' | 'ym' | ImportSource['kind'];
const messages: Record<ImportError, string> = {
  size: 'This file exceeds the {size} MiB limit.',
  format: 'Choose a valid tennis analysis JSON file in v1-draft.1 format.',
  version: 'Unsupported version. Choose a v1-draft.1 analysis file.',
  digest: 'Enter the 64-character SHA-256 from the match record.',
  mismatch: 'The file does not match the SHA-256. Check the selected match and revision, then download it again.',
  clock: 'The points, identities or recording times are inconsistent. Check the reviewed export.',
  read: 'Could not read the analysis. Reopen the file and try again.',
  secure: 'Open Tenmulate over HTTPS to verify this file.',
};

export function ImportDialog({ close, accept }: {
  close: () => void;
  accept: (bundle: MatchPackage, source: ReplaySource) => void;
}) {
  const [kind, setKind] = useState<ImportSource['kind']>('editor');
  const [file, setFile] = useState<File>();
  const [digest, setDigest] = useState('');
  const [error, setError] = useState<ImportError>();
  const [reading, setReading] = useState(false);
  const task = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => task.current?.abort(), []);

  const submit = async () => {
    if (!file || task.current) return;
    if (kind === 'ratings' && !validDigest(digest)) { setError('digest'); return; }
    const controller = task.current = new AbortController();
    setReading(true);
    setError(undefined);
    const result = await importMatch({ file, source: kind === 'ratings' ? { kind, digest } : { kind } }, controller.signal);
    if (controller.signal.aborted) return;
    task.current = null;
    setReading(false);
    if ('error' in result) setError(result.error);
    else accept(result.match, kind);
  };

  return <Modal title={t('Import match')} onClose={close} actions={<>
    <button className="secondary-button" onClick={close}>{t('Cancel')}</button>
    <button className="primary-button inline" disabled={!file || reading} onClick={submit}>
      {reading ? t('Checking file…') : t('Open match')}
    </button>
  </>}>
    <div className="replay-import">
      <div className="replay-segments" role="group" aria-label={t('Analysis source')}>
        {(['editor', 'ratings'] as const).map(id => <button key={id} disabled={reading} aria-pressed={kind === id}
          onClick={() => { setKind(id); setError(undefined); }}>
          {id === 'editor' ? <><FileJson size={18}/>{t('Editor export')}</> : <><ShieldCheck size={18}/>{t('Match download')}</>}
        </button>)}
      </div>
      <p>{kind === 'editor' ? t('Choose the reviewed analysis JSON exported by the video editor.')
        : t('Choose the original analysis file downloaded from your match record and copy its SHA-256 separately.')}</p>
      <label className="replay-file">
        <FileUp size={23}/><span><strong>{file?.name || t('Choose analysis file')}</strong><small>{t('JSON · v1-draft.1 · {limit}', { limit: t('Up to {size} MiB', { size: __MATCH_ANALYSIS_MIB__ }) })}</small></span>
        <input type="file" aria-label={t('Choose analysis file')} disabled={reading} accept=".json,application/json"
          onChange={event => { setFile(event.currentTarget.files?.[0]); setError(undefined); }}/>
      </label>
      {kind === 'ratings' && <label className="replay-digest">{t('SHA-256 from match record')}
        <input type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={digest} disabled={reading}
          placeholder={t('Paste the 64-character digest')} onChange={e => { setDigest(e.currentTarget.value); setError(undefined); }}/>
      </label>}
      {error && <strong role="alert">{t(messages[error], { size: __MATCH_ANALYSIS_MIB__ })}</strong>}
      <small>{t('Files stay in this tab. Opening a match replaces the current replay. Reloading clears it.')}</small>
    </div>
  </Modal>;
}
