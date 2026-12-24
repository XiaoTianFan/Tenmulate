import { useLayoutEffect, useRef, useState } from 'react';
import type { Match } from '../../collaboration/match/decode.mjs';
import { t, useLocale } from '../i18n/locale';
import { drawTiming, heightLabels, timingEvidence, timingNotes, visibleMarks } from './timingPanel';
import type { ReviewPoint } from './reviewCues';
import { playerName, shotName } from './labels';
import { timestamp } from './useReplayClock';

export function TimingReview({ data, index, viewer, ms, start, end, demo = false, row, guide }: {
  data: Match; index: number; viewer: string; ms: number; start: number; end: number; demo?: boolean;
  row?: ReviewPoint; guide: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const node = ref.current!;
    const measure = () => setCompact(node.clientWidth < 690 && node.clientHeight > node.clientWidth * .66);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const locale = useLocale();
  const event = timingEvidence(data.points[index], start, ms);
  const marks = guide && visibleMarks(row, event, ms)?.marks.length;
  const bands = [...heightLabels(row, event, ms), ...timingNotes(row, event, ms)]
    .map(b => ' · ' + b.name + ' ' + b.value).join('');
  const text = event ? playerName(data, event.hit.playerId) + ' · ' + shotName(event.hit) + ' · ' +
    (event.landed ? t('Bounce') + ' ' + timestamp(event.hit.bounce!.tMs) : t('Contact') + ' ' + timestamp(event.hit.tMs)) :
    t('Before contact');
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    ctx.save();
    if (compact) ctx.scale(2, 2);
    ctx.fillStyle = '#08131d';
    ctx.fillRect(0, 0, compact ? 640 : 960, 540);
    drawTiming(ctx, data, index, viewer, ms, start, end, demo, row, guide, compact);
    ctx.restore();
  }, [data, index, viewer, ms, start, end, demo, locale, row, guide, compact]);
  return <div className="replay-diagram">
    <canvas width={compact ? 1280 : 960} height={compact ? 1080 : 540} ref={ref} role="img" aria-label={t('Timing diagram') + ' · ' + text + bands +
      (marks ? ' · ' + t('Camera view · 2D marks') + ' · ' + marks : '')}/>
  </div>;
}
