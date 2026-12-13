import { createContext, useContext } from 'react';
import { t } from '../i18n/locale';

export const CameraMotionContext = createContext<{
  strength: number; reduced: boolean; setStrength: (value: number) => void;
} | null>(null);

export function CameraMotionControl({ onCourt = false }: { onCourt?: boolean }) {
  const motion = useContext(CameraMotionContext);
  if (!motion) return null;
  const { strength, reduced, setStrength } = motion;
  const percent = `${Math.round(strength * 100)}%`;
  const label = reduced ? t('Reduced motion') : t('Camera motion');
  if (onCourt) return <label className="practice-camera-motion">
    <span>{label}</span>
    <select aria-label={t('Camera motion intensity')} value={strength} disabled={reduced}
      onChange={event => setStrength(Number(event.target.value))}>
      {[0, .25, .5, .75, 1].map(value => <option key={value} value={value}>{value * 100}%</option>)}
    </select>
  </label>;
  return <label className="compact-range">
    <span>{label}</span>
    <input type="range" aria-label={t('Camera motion intensity')} aria-valuetext={percent}
      min="0" max="1" step="0.25" value={strength} disabled={reduced}
      onChange={event => setStrength(Number(event.target.value))} />
    <output>{percent}</output>
  </label>;
}
