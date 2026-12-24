import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '../i18n/locale';
import type { ExportPlan } from './exportPlan';
import type { CoverageIssue } from './cuts';
import { pointName } from './labels';
import { timestamp } from './useReplayClock';

const cause: Record<CoverageIssue['reason'], string> = {
  gap: 'Gap', tooShort: 'Too few shots', reset: 'Replaced serve',
  outsideCut: 'Outside cut', filter: 'Shot filter', noFlight: 'No ball track',
  unknownEnd: 'Court end unknown', noView: 'No camera position', diagram: 'Diagram selected',
};
const pageSize = 8;

function ReviewList({ rows }: { rows: CoverageIssue[] }) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(rows.length / pageSize), current = Math.min(page, pages - 1);
  const first = current * pageSize;
  return <details className="replay-issues">
    <summary>{t('Coverage details')} · {rows.length}</summary>
    <div>
      <small>{t('Recording time')}</small>
      {pages > 1 && <nav aria-label={t('Coverage details')}>
        <button type="button" aria-label={t('Previous page')} disabled={!current} onClick={() => setPage(current - 1)}>
          <ChevronLeft size={16}/>
        </button>
        <small aria-live="polite">{current + 1} / {pages}</small>
        <button type="button" aria-label={t('Next page')} disabled={current + 1 === pages} onClick={() => setPage(current + 1)}>
          <ChevronRight size={16}/>
        </button>
      </nav>}
    </div>
    {rows.slice(first, first + pageSize).map(r => <div key={r.point + '-' + r.shot}>
      <small>{pointName(r.point - 1)}{r.shot && ' · ' + t('Shot {n}', { n: r.shot })}
        {r.tMs != null && <time>{timestamp(r.tMs)}</time>}</small>
      <small>{t(cause[r.reason])}{r.retained && r.reason !== 'diagram' && <em>{t('Timing only')}</em>}</small>
    </div>)}
  </details>;
}

export function Coverage({ plan }: { plan: ExportPlan }) {
  const c = plan.coverage;
  return <>
    <small>{t('3D contacts · {n} / {total}', { n: c.selected, total: c.contacts })}
      {c.renderedTimingOnly > 0 && ' · ' + t('Timing only') + ' · ' + c.renderedTimingOnly}</small>
    {c.unnumberedServes > 0 && <small>{t('{n} local serves with unknown attempt', { n: c.unnumberedServes })}</small>}
    {(c.missingTrack > 0 || c.missingView > 0) && <small>
      {t('{balls} without a flight · {eyes} without this viewpoint', { balls: c.missingTrack, eyes: c.missingView })}
    </small>}
    {c.timingClips > 0 && <strong>{t('Diagram clips · {n}', { n: c.timingClips })}</strong>}
    {c.estimatedEyes > 0 && <small>{t('{n} inferred camera positions', { n: c.estimatedEyes })}</small>}
    {c.courtOnly > 0 && <small>{t('{n} shown in 3D without a measured stance', { n: c.courtOnly })}</small>}
    {c.selectedProjections > 0 && <strong>{t('{n} lower-confidence flights', { n: c.selectedProjections })}</strong>}
    {plan.review.length > 0 && <ReviewList rows={plan.review}/>}
  </>;
}
