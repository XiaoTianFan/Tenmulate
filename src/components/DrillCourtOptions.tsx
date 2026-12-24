import { t } from '../i18n/locale';
import type { SurfaceId } from '../domain/court';
import {
  isOutdoorVenue,
  VENUE_LABELS,
  type EnvironmentConfiguration,
  type LightingPreset
} from '../domain/environment';
import {
  courtIds,
  courtId,
  courtMaterial,
  lightingPreset,
  switchCourt,
  type CourtId
} from '../domain/venueSelection';
import { HardCourtControls } from './HardCourtControls';

export type DrillCourtProps = {
  environment: EnvironmentConfiguration;
  surface: SurfaceId;
  onCourtChange: (environment: EnvironmentConfiguration, surface: SurfaceId) => void;
};

/** Live practice preferences belong to the scene, never to a drill draft. */
export function DrillCourtOptions({ environment: env, surface, onCourtChange }: DrillCourtProps) {
  const outdoor = isOutdoorVenue(env.venue);
  return (
    <details className="editor-section drill-court">
      <summary data-section-key="Drill court">{t('Venue & court colors')}</summary>
      <label className="stack-field">
        <span>{t('Venue')}</span>
        <select
          value={courtId(env)}
          onChange={(event) => {
            const next = switchCourt(event.target.value as CourtId, env);
            onCourtChange(next, courtMaterial(next));
          }}
        >
          {courtIds.map((id) => (
            <option key={id} value={id}>
              {t(id === 'paris' ? 'Paris practice hall · Hard' : VENUE_LABELS[id])}
            </option>
          ))}
        </select>
      </label>
      <label className="stack-field">
        <span>{t('Surface')}</span>
        <select value={surface} onChange={(event) => onCourtChange(env, event.target.value as SurfaceId)}>
          <option value="hard">{t('Hard')}</option>
          <option value="clay">{t('Clay')}</option>
          <option value="grass">{t('Grass')}</option>
        </select>
      </label>
      {surface === 'hard' && (
        <HardCourtControls
          environment={env}
          onChange={(hardCourtColors) => onCourtChange({ ...env, hardCourtColors }, surface)}
        />
      )}
      <label className="stack-field">
        <span>{t('Lighting')}</span>
        <select
          value={env.lighting}
          onChange={(e) =>
            onCourtChange({ ...env, ...lightingPreset(e.target.value as LightingPreset) }, surface)
          }
        >
          {outdoor ? (
            <>
              <option value="day">{t('Day')}</option>
              <option value="golden-hour">{t('Golden hour')}</option>
              <option value="night">{t('Night floodlights')}</option>
            </>
          ) : (
            <>
              <option value="indoor-neutral">{t('Neutral')}</option>
              <option value="indoor-warm">{t('Warm')}</option>
              <option value="indoor-bright">{t('Bright match')}</option>
            </>
          )}
        </select>
      </label>
      <small>
        {t(
          'Shared with Quick Practice in this session. Changing the surface also changes bounce. Colors only affect the view.'
        )}
      </small>
    </details>
  );
}
