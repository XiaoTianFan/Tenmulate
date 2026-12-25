import { useMemo, useRef, useState } from 'react';
import { t } from '../i18n/locale';
import { playerName } from './labels';
import { ReplayCourt } from './ReplayCourt';
import type { AgentView } from './replayAgent';
import { reconstruct, type ReplayFrame } from './timeline';
import { timestamp } from './useReplayClock';
import { Coverage } from './Coverage';
import { TimingReview } from './TimingReview';
import { courtId, courtLabel } from '../domain/venueSelection';
import { replayView } from './reviewCues';

export function AgentReview({ view, discard, takeOver }: { view: AgentView; discard: () => void; takeOver: () => void }) {
  const { bundle, prepared, environment, renderer, progress, ready } = view;
  const { data, cues } = useMemo(() => prepared?.view ?? replayView(bundle.data, view.cues), [bundle, prepared, view.cues]);
  const [rig, setRig] = useState<'loading' | 'ready' | 'error' | 'unsupported'>('loading');
  const first = prepared?.plan.segments.find(s => !s.timing) ?? prepared?.plan.segments[0];
  const orbit = useMemo(() => prepared?.selection.orbit ? { current: prepared.selection.orbit } : undefined, [prepared]);
  const index = first?.point ?? Math.max(0, data.points.findIndex(p => p.shots.length && p.nearId));
  const point = data.points[index], viewer = prepared?.selection.viewer ?? data.players[0];
  const timeline = useMemo(() => reconstruct(data, point, viewer, null, {
    row: cues?.data.points[index], hands: cues?.data.hands, camera: prepared?.selection.camera,
    projections: prepared?.selection.edit?.projections,
  }), [data, viewer, point, index, cues, prepared]);
  const clock = useRef(0), listener = useRef<ReplayFrame['camera'] | null>(null);
  return <section className="replay-agent" aria-label={t('Local agent')}>
    <div className="replay-agent-info">
      <strong>{t('Local agent')} · {t('Revision {n}', { n: data.revision })}</strong>
      <span>{data.analysisId} · {bundle.sha256.slice(0, 12)}</span>
      <span>{playerName(data, viewer)} · {t('{n} points', { n: prepared?.plan.pointNumbers.length ?? data.points.length })}</span>
      {prepared && <>
        <span>{prepared.selection.videoBelow ? (prepared.plan.editor ? t('Replay above edit') : t('Replay above original')) :
          !prepared.plan.coverage.selected ? (prepared.plan.editor ? t('Edit above diagram') : t('Original above diagram')) :
          !prepared.selection.stacked ? (orbit ? t('3D only') : t('First person only')) :
          prepared.plan.editor ? (orbit ? t('Edit above 3D') : t('Edit above POV')) :
          (orbit ? t('Original above 3D') : t('Original above POV'))}</span>
        {prepared.plan.coverage.selected > 0 && <span>{t(courtLabel(courtId(environment)))}</span>}
        {prepared.plan.editor && <span>{t('Editor cut')} · {prepared.plan.editor.sha256.slice(0, 10)}</span>}
        <span>{prepared.plan.width} × {prepared.plan.height} · {timestamp(prepared.plan.seconds * 1000, 1)}</span>
        <Coverage plan={prepared.plan}/>
      </>}
      <strong role={view.failed ? 'alert' : 'status'}>{view.failed ? t('Agent request failed. No video was delivered.') :
        ready ? t('Movie ready for download') :
        progress?.phase === 'saving' || progress?.phase === 'verifying' ? t('Checking video…') :
        progress ? t('Rendering video…') : prepared ? t('Ready to render') : t('Analysis verified')}</strong>
      {progress && <progress aria-label={t('Export progress')} max={1} value={progress.fraction}/>}
      {!!prepared?.plan.coverage.selected && (rig === 'error' || rig === 'unsupported') &&
        <strong role="alert">{t('3D renderer unavailable')}</strong>}
      {!progress && !ready && <button className="primary-button inline" onClick={takeOver}>{t('Open match')}</button>}
      <button className="secondary-button" onClick={discard}>{progress ? t('Cancel export') : t('Close match')}</button>
    </div>
    <div className="replay-stage">
      {first?.timing ? <TimingReview data={data} index={index} viewer={viewer} start={first.startMs}
        row={cues?.data.points[index]} guide={prepared?.selection.guide ?? true}
        end={first.endMs} ms={point.shots.find(s => s.tMs >= first.startMs && s.tMs < first.endMs)?.tMs ?? first.startMs}/> :
        !prepared ? <div className="replay-missing"><strong>{t('Analysis verified')}</strong></div> :
        <ReplayCourt environment={environment} listener={listener} timeline={timeline} clock={clock} orbit={orbit}
        offset={first?.startMs ?? point.shots[0]?.tMs ?? 0} guide={prepared?.selection.guide ?? true}
        renderer={renderer} onRigState={setRig}/>}
    </div>
  </section>;
}
