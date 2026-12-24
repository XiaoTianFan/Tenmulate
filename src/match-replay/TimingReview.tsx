import { useLayoutEffect, useRef } from 'react';
import type { Match } from '../../collaboration/match/decode.mjs';
import { t, useLocale } from '../i18n/locale';
import { drawTiming, timingEvidence } from './timingPanel';
import { playerName, shotName } from './labels';
import { timestamp } from './useReplayClock';

export function TimingReview({ data, index, viewer, ms, start, end, demo = false }: {
  data: Match; index: number; viewer: string; ms: number; start: number; end: number; demo?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const locale = useLocale();
  const event = timingEvidence(data.points[index], start, ms);
  const text = event ? playerName(data, event.hit.playerId) + ' · ' + shotName(event.hit) + ' · ' +
    (event.landed ? t('Bounce') + ' ' + timestamp(event.hit.bounce!.tMs) : t('Contact') + ' ' + timestamp(event.hit.tMs)) :
    t('Before contact');
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    ctx.save();
    ctx.fillStyle = '#08131d';
    ctx.fillRect(0, 0, 960, 540);
    drawTiming(ctx, data, index, viewer, ms, start, end, demo);
    ctx.restore();
  }, [data, index, viewer, ms, start, end, demo, locale]);
  return <div className="replay-diagram">
    <canvas width="960" height="540" ref={ref} role="img" aria-label={t('Timing diagram') + ' · ' + text}/>
  </div>;
}
