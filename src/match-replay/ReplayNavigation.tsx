import { ChevronDown, ChevronRight, Info, List, ListVideo, Play, Upload, Video } from 'lucide-react';
import { memo, useLayoutEffect, useRef } from 'react';
import type { Match } from '../../collaboration/match/decode.mjs';
import { t, useLocale } from '../i18n/locale';
import type { ReplaySource } from './ImportDialog';
import { letter, pointName, pointSummary, shotName } from './labels';
import { otherDemo, replayTitle } from './MatchDetails';
import { timestamp } from './useReplayClock';

export function Switch({ checked }: { checked: boolean }) {
  return <span className={'replay-switch' + (checked ? ' on' : '')} aria-hidden="true"/>;
}

export const ReplayNavigation = memo(function ReplayNavigation({ data, source, current, auto, setAuto, select, playAll, open, changeDemo }: {
  changeDemo: () => void;
  data: Match; source: ReplaySource; current: number; auto: boolean;
  setAuto: (value: boolean) => void; select: (point: number) => void; playAll: () => void; open: (dialog: 'import' | 'details' | 'export') => void;
}) {
  useLocale();
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = list.current, row = box?.children[current] as HTMLElement;
    if (box && row && (row.offsetTop < box.scrollTop || row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight)) {
      box.scrollTop = row.offsetTop - Math.max(0, (box.clientHeight - row.offsetHeight) / 2);
    }
  }, [current]);
  const count = data.points.length;
  const demoLink = source === 'sample' || source === 'study' ? otherDemo(source) : null;
  return <aside className="replay-rail" aria-label={t('Match replay')}>
    <h1>{t('Match replay')}</h1>
    <div className="replay-actions">
      <button className="replay-import-open" aria-label={t('Open JSON')} title={t('Open a local analysis file')} onClick={() => open('import')}>
        <Upload size={18}/><span>{t('Open JSON')}</span>
      </button>
      <button className="replay-export-open" aria-label={t('Export video')} title={t('Export video')} onClick={() => open('export')}>
        <Video size={18}/><span>{t('Export video')}</span>
      </button>
    </div>
    <button className="replay-info" aria-label={t('Match details')} title={t('Match details')} onClick={() => open('details')}>
      <span><strong>{replayTitle(source)}</strong>
        <small>{count === 1 ? t('1 point') : t('{n} points', { n: count })} · {t(data.coverage === 'excerpt' ? 'Excerpt' : 'Full match')}</small></span>
      <Info size={17}/>
    </button>
    {demoLink && <button className="replay-demo-link" onClick={changeDemo}>{demoLink}<ChevronRight size={16}/></button>}
    <div className="replay-inventory"><h2>{t('Points')}</h2>
      <button onClick={playAll}><ListVideo size={17}/>{t('Play all')}</button>
    </div>
    <div className="replay-points" ref={list}>
      {data.points.map((point, i) => <button key={point.pointId} aria-current={current === i ? 'true' : undefined}
        onClick={() => select(i)}>
        <Play size={15}/><span><strong>{pointName(i)}</strong><small>{pointSummary(data, i)}</small></span><ChevronRight size={17}/>
      </button>)}
    </div>
    <label className="replay-point-picker">
      <List size={17}/><span>{pointName(current)} / {count}</span><ChevronDown size={15}/>
      <select aria-label={t('Choose point')} value={current}
        onChange={e => e.currentTarget.value === 'demo' ? changeDemo() : select(Number(e.currentTarget.value))}>
        {data.points.map((point, i) => <option key={point.pointId} value={i}>{pointName(i)} · {pointSummary(data, i)}</option>)}
        {demoLink && <option value="demo">{demoLink}</option>}
      </select>
    </label>
    <button className="replay-auto" role="switch" aria-checked={auto} aria-label={t('Play next point')}
      title={t('Play next point')} onClick={() => setAuto(!auto)}>
      <span>{t('Play next point')}</span><span className="replay-compact">{t('Auto')}</span><Switch checked={auto}/>
    </button>
  </aside>;
});

export const ShotStrip = memo(function ShotStrip({ data, current, index, select }: {
  data: Match; current: number; index: number; select: (index: number) => void;
}) {
  useLocale();
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = row.current, button = box?.children[index] as HTMLElement;
    if (box && button && (button.offsetLeft < box.scrollLeft || button.offsetLeft + button.offsetWidth > box.scrollLeft + box.clientWidth)) {
      box.scrollLeft = button.offsetLeft - Math.max(0, (box.clientWidth - button.offsetWidth) / 2);
    }
    if (box && button && (button.offsetTop < box.scrollTop || button.offsetTop + button.offsetHeight > box.scrollTop + box.clientHeight)) {
      box.scrollTop = button.offsetTop - Math.max(0, (box.clientHeight - button.offsetHeight) / 2);
    }
  }, [current, index]);
  const point = data.points[current];
  if (!point.shots.length) return null;
  return <div className="replay-shots" role="group" aria-label={t('Shot contacts')} ref={row}>
    {point.shots.map((shot, i) => <button key={shot.shotId} aria-current={i === index ? 'true' : undefined}
      title={t('Source contact') + ' · ' + timestamp(shot.tMs)} onClick={() => select(i)}>
      <span>{String(i + 1).padStart(2, '0')}</span>
      <span><strong>{letter(data, shot.playerId)} · {shotName(shot)}</strong>
        <small>{timestamp(shot.tMs - point.startMs!)}{!shot.track ? ' · ' + t('Timing only') : shot.confidence === 'low' ? ' · ' + t('Low confidence') : ''}</small>
      </span>
    </button>)}
  </div>;
});
