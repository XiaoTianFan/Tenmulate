import { RotateCcw } from 'lucide-react';
import { t } from '../i18n/locale';
import { defaultEye, type EyeSettings } from './camera';
import { actors, cuts, defaultEdit, strokes, type Edit } from './cuts';

export type Tuning = { edit: Edit; camera: EyeSettings; retainTiming?: boolean };
export const defaults = { edit: defaultEdit, camera: defaultEye };
const cutLabel = { full: 'Full points', compact: 'Compact', highlights: 'Shot reel', editor: 'Editor cut' };
const actorLabel = { both: 'Both players', viewer: 'Viewpoint player', opponent: 'Opponent' };
const strokeLabel = {
  all: 'All strokes', serve: 'Serve', return: 'Return', forehand: 'Forehand', backhand: 'Backhand',
  volley: 'Volley', overhead: 'Overhead',
};

function Scale({ name, low, high, step, value, display, change }: {
  name: string; low: number; high: number; step: number; value: number; display: string; change: (n: number) => void;
}) {
  return <label className="replay-scale">
    <span>{name}</span><output>{display}</output>
    <input aria-label={name} aria-valuetext={display} type="range" min={low} max={high} step={step}
      value={value} onChange={e => change(e.currentTarget.valueAsNumber)}/>
  </label>;
}
export const cutName = (mode: Edit['cut']) => t(cutLabel[mode]);
export const filterName = (actor: Edit['actor'], stroke: Edit['stroke']) =>
  t(actorLabel[actor]) + ' · ' + t(strokeLabel[stroke]);

export function EditControls({ value, change, expanded = false, estimates, editor, court, changeCamera }: {
  value: Tuning; change: (v: Tuning) => void; expanded?: boolean; estimates?: boolean;
  court: boolean; changeCamera: (court: boolean) => void; editor?: boolean;
}) {
  const { edit, camera } = value;
  const set = (fields: Partial<Edit>) => change({ ...value, edit: { ...edit, ...fields } });
  const eye = (fields: Partial<EyeSettings>) => change({ ...value, camera: { ...camera, ...fields } });
  return <div className="replay-tuning">
    <div className={'replay-segments' + (editor ? ' replay-four' : '')} role="group" aria-label={t('Cut')}>
      {cuts.filter(cut => editor || cut !== 'editor').map(cut => <button key={cut} aria-pressed={edit.cut === cut}
        onClick={() => set({ cut, actor: 'both', stroke: 'all' })}>{cutName(cut)}</button>)}
    </div>
    <div className="replay-export-fields">
      {edit.cut === 'highlights' && <>
        <label>{t('Hitter')}<select value={edit.actor} onChange={e => set({ actor: e.target.value as Edit['actor'] })}>
          {actors.map(actor => <option key={actor} value={actor}>{t(actorLabel[actor])}</option>)}
        </select></label>
        <label>{t('Stroke')}<select value={edit.stroke} onChange={e => set({ stroke: e.target.value as Edit['stroke'] })}>
          {strokes.map(stroke => <option key={stroke} value={stroke}>{t(strokeLabel[stroke])}</option>)}
        </select></label>
      </>}
      <Scale name={t('Playback speed')} low={.25} high={2} step={.05} value={edit.speed}
        display={edit.speed + '×'} change={speed => set({ speed })}/>
      <label className="replay-minimum">{t('Min. shots per point')}
        <input type="number" min={1} max={512} value={edit.minShots} onChange={e => {
          const n = e.currentTarget.valueAsNumber;
          if (Number.isInteger(n)) set({ minShots: Math.max(1, Math.min(512, n)) });
        }}/>
      </label>
      {edit.cut !== 'full' && edit.cut !== 'editor' && <>
        <Scale name={t('Before contact')} low={0} high={10000} step={50} value={edit.leadMs}
          display={(edit.leadMs / 1000).toFixed(2) + ' s'} change={leadMs => set({ leadMs })}/>
        <Scale name={t('After flight')} low={0} high={10000} step={50} value={edit.tailMs}
          display={(edit.tailMs / 1000).toFixed(2) + ' s'} change={tailMs => set({ tailMs })}/>
      </>}
    </div>
    {expanded && <label className="check-row">
      <input type="checkbox" checked={!!value.retainTiming} onChange={e => change({ ...value, retainTiming: e.target.checked })}/>
      {t('Keep timing-only clips with a diagram')}
    </label>}
    {estimates && <label className="check-row">
      <input type="checkbox" checked={!!edit.projections} onChange={e => set({ projections: e.target.checked })}/>
      {t('Include less certain estimates from replay cues')}
    </label>}
    <div className="replay-segments replay-camera-kind" role="group" aria-label={t('Camera')}>
      <button aria-pressed={!court} onClick={() => changeCamera(false)}>{t('First person')}</button>
      <button aria-pressed={court} onClick={() => changeCamera(true)}>{t('3D court')}</button>
    </div>
    {court ? <small>{t('Uses the current 3D angle. Drag on the court to adjust it.')}</small> :
    <details open={expanded || undefined}>
      <summary>{t('First-person camera')}</summary>
      <div className="replay-export-fields">
        <Scale name={t('Eye height')} low={1.1} high={2.3} step={.01} value={camera.height}
          display={camera.height.toFixed(2) + ' m'} change={height => eye({ height })}/>
        <Scale name={t('Setback')} low={0} high={2.5} step={.01} value={camera.setback}
          display={camera.setback.toFixed(2) + ' m'} change={setback => eye({ setback })}/>
        <Scale name={t('Field of view')} low={49} high={135} step={1} value={camera.fov || 49}
          display={camera.fov ? camera.fov + '°' : t('Auto')} change={fov => eye({ fov: fov < 50 ? 0 : fov })}/>
        <Scale name={t('Head tracking')} low={0} high={1} step={.01} value={camera.tracking}
          display={Math.round(100 * camera.tracking) + '%'} change={tracking => eye({ tracking })}/>
      </div>
    </details>}
    <button type="button" className="replay-reset" onClick={() => change(defaults)}>
      <RotateCcw size={14}/>{t('Reset camera and cuts')}
    </button>
  </div>;
}
