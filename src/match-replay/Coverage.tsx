import { t } from '../i18n/locale';
import type { ExportPlan } from './exportPlan';

export function Coverage({ plan }: { plan: ExportPlan }) {
  const c = plan.coverage;
  return <>
    <small>{t('{n} of {total} contacts selected', { n: c.selected, total: c.contacts })}</small>
    {c.unnumberedServes > 0 && <small>{t('{n} local serves with unknown attempt', { n: c.unnumberedServes })}</small>}
    {(c.missingTrack > 0 || c.missingView > 0) && <small>
      {t('{balls} without a flight · {eyes} without this viewpoint', { balls: c.missingTrack, eyes: c.missingView })}
    </small>}
    {c.renderedTimingOnly > 0 && <small>{t('{n} timing-only contacts retained', { n: c.renderedTimingOnly })}</small>}
    {c.timingClips > 0 && <strong>{t('{n} clips with timing diagrams only', { n: c.timingClips })}</strong>}
    {c.estimatedEyes > 0 && <small>{t('{n} inferred camera positions', { n: c.estimatedEyes })}</small>}
    {c.courtOnly > 0 && <small>{t('{n} shown in 3D without a measured stance', { n: c.courtOnly })}</small>}
    {c.selectedProjections > 0 && <strong>{t('{n} lower-confidence flights', { n: c.selectedProjections })}</strong>}
  </>;
}
