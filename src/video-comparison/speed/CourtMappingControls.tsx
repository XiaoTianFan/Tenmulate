import { t } from '../../i18n/locale';
import type { ComparisonClip } from '../types';
import { mappingFrame } from './cameraMotion';
import { markingBounds } from './marking';
import type { CourtAnchor, ServeSetup } from './types';
import type { ServeCalibration } from './useCourtCalibration';

export function CourtMappingControls({
  setup,
  maps,
  clip,
  anchor,
  onSwitch,
  onEdit,
  chooseFrame
}: {
  setup: ServeSetup;
  maps: ServeCalibration;
  clip: ComparisonClip;
  anchor: CourtAnchor;
  onSwitch: (anchor: CourtAnchor) => void;
  onEdit: (edit: (setup: ServeSetup) => ServeSetup) => void;
  chooseFrame: () => void;
}) {
  const moving = !!setup.motion?.enabled;
  const frame = mappingFrame(setup, anchor);
  return (
    <>
      <div className="speed-court-actions speed-camera-modes" role="group" aria-label={t('Camera movement')}>
        {[false, true].map((enabled) => (
          <button
            type="button"
            key={String(enabled)}
            aria-pressed={moving === enabled}
            onClick={() => {
              if (enabled === moving) return;
              onSwitch('first');
              onEdit((s) => ({ ...s, motion: { lines: {}, ...s.motion, enabled } }));
            }}
          >
            {t(enabled ? 'Two frames' : 'Fixed camera')}
          </button>
        ))}
      </div>
      {moving ? (
        <div className="speed-camera-pair">
          <p className="motion-help">
            {t(
              'For gentle camera movement, map contact and bounce separately. You can choose other clear frames between them. Cuts and abrupt shakes cannot be corrected.'
            )}
          </p>
          <div className="speed-court-actions" role="group" aria-label={t('Court mappings')}>
            {(['first', 'second'] as const).map((key) => {
              const f = mappingFrame(setup, key);
              const label = key === 'first' ? 'First mapping' : 'Second mapping';
              const source =
                f === undefined
                  ? undefined
                  : f === setup.contact?.frame
                    ? 'Contact frame'
                    : f === setup.bounce?.frame
                      ? 'Bounce frame'
                      : 'Frame';
              return (
                <button type="button" key={key} aria-pressed={anchor === key} onClick={() => onSwitch(key)}>
                  <span>{t(label)}</span>
                  <small>{source && f !== undefined ? t(source) + ' · ' + (f + 1) : '—'}</small>
                  <small className={maps[key].error ? 'speed-warning' : ''}>
                    {maps[key].busy
                      ? t('Fitting…')
                      : maps[key].error
                        ? t('Check lines')
                        : maps[key].camera
                          ? t('Fit {error} px', { error: maps[key].camera.rms.toFixed(1) })
                          : t('Incomplete')}
                  </small>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={!markingBounds(clip, setup, 'courtFrame', anchor)}
            onClick={chooseFrame}
          >
            {t('Choose reference frame')}
            {frame !== undefined ? ' · ' + (frame + 1) : ''}
          </button>
          {maps.issue ? (
            <p role="status" className="speed-error">
              {t(maps.issue)}
            </p>
          ) : null}
          {maps.motion ? (
            <p role="status" className="motion-help">
              {t('Estimated court shift · {pixels} px RMS', { pixels: maps.motion.driftPixels.toFixed(1) })}
              {maps.motion.extrapolated ? ' · ' + t('Motion outside the two frames is extrapolated.') : ''}
              {maps.motion.withinMarkError
                ? ' ' +
                  t(
                    'The shift between reference frames is within marking uncertainty. Compare with Fixed camera before interpreting it as movement.'
                  )
                : ''}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="motion-help">{t('For a fixed camera, each line can use a different clear frame.')}</p>
      )}
    </>
  );
}
