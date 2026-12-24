import { useLayoutEffect, useRef, useState } from 'react';
import { t } from '../i18n/locale';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import type { EditorClip, FrameClock, LocalCues } from './reviewCues';
import { localPair, previewSeconds, type Link } from './videoLink';
import { OptionalFile } from './ImportDialog';

export type Placement = 'off' | 'above' | 'below';

/** The replay owns the clock. Start native, muted playback between cuts.
 * On pause, scrubs and hard cuts, snap back to the mapped source picture. */
export function SyncedVideo({ video, ms, running, speed, clips, grid, discontinuity }: {
  video: Link; ms: number | null; running: boolean; speed: number;
  clips?: EditorClip[]; grid?: FrameClock; discontinuity: string;
}) {
  const el = useRef<HTMLVideoElement>(null);
  const [failed, fail] = useState(false);
  const [ready, setReady] = useState(false);
  const last = useRef('');
  const seconds = ms === null ? null : previewSeconds(ms, video.editor, clips, grid);
  useLayoutEffect(() => {
    const player = el.current!;
    const url = URL.createObjectURL(video.file);
    last.current = '';
    setReady(false); fail(false);
    player.src = url;
    return () => {
      player.pause();
      player.removeAttribute('src');
      player.load();
      URL.revokeObjectURL(url);
    };
  }, [video.file]);
  useLayoutEffect(() => {
    const player = el.current!;
    if (!ready || failed || seconds === null) {
      player.pause();
      last.current = '';
      return;
    }
    const cut = last.current !== discontinuity;
    last.current = discontinuity;
    const target = Math.max(0, Math.min(seconds, player.duration - .001));
    const delta = target - player.currentTime;
    if (!running) player.pause();
    if (cut || (!running && Math.abs(delta) > .0001) || (!player.seeking && Math.abs(delta) > .075)) {
      player.currentTime = target;
    }
    player.playbackRate = speed;
    if (running && player.paused && !player.ended) void player.play().catch(e => {
      if (e.name !== 'AbortError' && el.current === player) fail(true);
    });
  }, [seconds, running, speed, ready, failed, discontinuity]);
  return <div className="replay-media">
    <video ref={el} playsInline muted preload="auto" aria-label={t('Synced match video')} hidden={seconds === null || failed}
      onLoadedMetadata={() => setReady(true)} onError={() => fail(true)}/>
    {failed ? <span role="alert">{t('Cannot play this file in this browser.')}</span> :
      seconds === null && <span>{t('Outside this video cut')}</span>}
  </div>;
}

export function VideoSettings({ bundle, cues, video, attach, placement, place }: {
  bundle: MatchPackage; cues?: LocalCues; video?: Link; attach: (video?: Link, extra?: LocalCues) => void;
  placement: Placement; place: (p: Placement) => void;
}) {
  const [sidecar, setSidecar] = useState<File>();
  const [movie, setMovie] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const task = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => task.current?.abort(), []);
  const check = async () => {
    if (task.current || !movie) return;
    const job = task.current = new AbortController();
    setBusy(true); setError('');
    try {
      const pair = await localPair(bundle, cues, sidecar, movie, job.signal, () => {});
      if (!job.signal.aborted) attach(pair.video, pair.cues);
    } catch (e) {
      if (!job.signal.aborted) setError(e instanceof Error ? e.message : t('Could not verify this analysis.'));
    } finally {
      if (!job.signal.aborted) { setBusy(false); task.current = null; }
    }
  };
  return <div className="replay-link">
    {video ? <>
      <div className="replay-link-title"><bdi title={video.file.name}>{video.file.name}</bdi>
        <button className="replay-reset" onClick={() => { setMovie(undefined); setSidecar(undefined); attach(); }}>{t('Remove')}</button>
      </div>
      <div className="replay-segments" role="group" aria-label={t('Video position')}>
        {(['off', 'above', 'below'] as const).map((p, i) => <button key={p} aria-pressed={p === placement}
          onClick={() => place(p)}>{[t('Replay only'), t('Video above'), t('Video below')][i]}</button>)}
      </div>
    </> : <details>
      <summary>{t('Add synced video')}</summary>
      <OptionalFile movie label={t('Match video (optional)')} disabled={busy} file={movie}
        change={file => { setMovie(file); setError(''); }}/>
      {!cues && <OptionalFile label={t('Replay cues (optional)')} file={sidecar} disabled={busy}
        change={file => { setSidecar(file); setError(''); }}/>}
      {error && <small role="alert">{error}</small>}
      <button className="secondary-button" disabled={busy || !movie} onClick={check}>{busy ? t('Checking file…') : t('Sync video')}</button>
    </details>}
  </div>;
}
