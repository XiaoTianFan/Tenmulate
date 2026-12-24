import { ChevronDown, Maximize, Minimize, Pause, Play, SkipBack, SkipForward, Spline } from 'lucide-react';
import { memo } from 'react';
import type { Point } from '../../collaboration/match/decode.mjs';
import { t } from '../i18n/locale';
import { timestamp, type useReplayClock } from './useReplayClock';
import { Switch } from './ReplayNavigation';

const Ticks = memo(function Ticks({ point, offset, length }: { point: Point; offset: number; length: number }) {
  return point.shots.filter(hit => hit.tMs >= offset && hit.tMs < offset + length)
    .map(hit => <i key={hit.shotId} style={{ left: (hit.tMs - offset) / length * 100 + '%' }}/>);
});

export function Transport({ point, offset, length, playback, branch, guide, toggleGuide, expanded, expand, prev, next }: {
  offset: number;
  point: Point; length: number; playback: ReturnType<typeof useReplayClock>; branch: boolean;
  guide: boolean; toggleGuide: () => void; expanded: boolean; expand: () => void;
  prev: (() => void) | null; next: (() => void) | null;
}) {
  const { elapsed, running, speed, setSpeed, toggle, seek } = playback;
  const playLabel = running ? t('Pause') : t('Play');
  const sizeLabel = expanded ? t('Exit expanded view') : t('Expand court');
  const gap = point.coverage === 'gap';
  const progress = gap ? 0 : Math.min(100, elapsed / length * 100);
  return <div className="replay-transport">
    <div className="replay-seek">
      <div className="replay-track" aria-hidden="true">
        <div style={{ width: progress + '%' }}/>
        {!branch && !gap && <Ticks point={point} offset={offset} length={length}/>}
      </div>
      <input aria-label={branch ? t('Simulation time') : t('Point time')} type="range" disabled={gap}
        min={0} max={length} step={1} value={gap ? 0 : Math.round(elapsed)}
        aria-valuetext={gap ? t('Gap') : timestamp(elapsed)}
        onChange={e => seek(e.currentTarget.valueAsNumber)}/>
    </div>
    <div className="replay-buttons">
      <button title={t('Previous point')} aria-label={t('Previous point')} disabled={!prev} onClick={() => prev?.()}><SkipBack size={17} fill="currentColor"/></button>
      <button className="replay-play" title={playLabel} aria-label={playLabel} onClick={toggle} disabled={gap && !running && !next}>
        {running ? <Pause size={19} fill="currentColor"/> : <Play size={19} fill="currentColor"/>}
      </button>
      <button title={t('Next point')} aria-label={t('Next point')} disabled={!next} onClick={() => next?.()}><SkipForward size={17} fill="currentColor"/></button>
      <span className="replay-time">{gap ? t('Gap') : <>{timestamp(elapsed, 2)} <span>/ {timestamp(length, 2)}</span></>}</span>
      <label className="replay-speed">{speed}× <ChevronDown size={14}/>
        <select aria-label={t('Playback speed')} value={speed} onChange={e => setSpeed(Number(e.currentTarget.value))}>
          {[...new Set([.25, .5, .75, 1, 1.25, 1.5, 2, speed])].sort((a, b) => a - b)
            .map(n => <option value={n} key={n}>{n}×</option>)}
        </select>
      </label>
      <button className="replay-guide" title={t('Show flight path')} aria-label={t('Show flight path')}
        aria-pressed={guide} onClick={toggleGuide}><Spline size={19}/><span className="replay-guide-label">{t('Trajectory')}</span>
        <Switch checked={guide}/></button>
      <button aria-label={sizeLabel} title={sizeLabel} onClick={expand}>
        {expanded ? <Minimize size={18}/> : <Maximize size={18}/>}
      </button>
    </div>
  </div>;
}
