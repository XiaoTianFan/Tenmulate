import { useState } from 'react';
import type { EnvironmentConfiguration } from '../domain/environment';
import {
  HARD_COURT_PALETTES,
  isCourtColor,
  sameColors,
  venueHardCourtColors,
  type HardCourtColors,
  type HardCourtRole
} from '../domain/hardCourtColors';
import { t } from '../i18n/locale';
import './hardCourtControls.css';

type Props = {
  environment: EnvironmentConfiguration;
  compact?: boolean;
  onChange: (colors: HardCourtColors | undefined) => void;
};

function ColorField({
  name,
  value,
  change
}: {
  name: string;
  value: string;
  change: (color: string) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const valid = draft === undefined || isCourtColor('#' + draft);
  return (
    <div className="hard-color-field">
      <span>{name}</span>
      <div>
        <input
          type="color"
          value={value}
          aria-label={name}
          title={name}
          onChange={(event) => change(event.currentTarget.value)}
        />
        <span aria-hidden="true">#</span>
        <input
          type="text"
          className="hard-color-hex"
          aria-label={t('{name} hex code', { name })}
          title={t('Six hexadecimal digits')}
          aria-invalid={!valid}
          value={draft ?? value.slice(1)}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          maxLength={7}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            const text = event.target.value.replace(/^#/, '').trim();
            setDraft(text);
            if (isCourtColor('#' + text)) change('#' + text.toLowerCase());
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            event.currentTarget.blur();
          }}
          onBlur={() => setDraft(undefined)}
        />
      </div>
    </div>
  );
}

export function HardCourtControls({ environment: env, onChange, compact }: Props) {
  const defaults = venueHardCourtColors(env.venue, env.hardCourtStyle, env.arenaStyle);
  const colors = env.hardCourtColors ?? defaults;
  const preset = HARD_COURT_PALETTES.find((pair) => sameColors(pair, colors));
  const name = !env.hardCourtColors ? 'Venue default' : (preset?.name ?? 'Custom');
  const update = (key: HardCourtRole, hex: string) => {
    const next = { ...colors, [key]: hex };
    onChange(sameColors(next, defaults) ? undefined : next);
  };
  const current = (
    <output className="hard-color-name" aria-live="polite">
      {t(name)}
    </output>
  );
  return (
    <section className="hard-colors" aria-label={t('Hard court colors')}>
      <div className="hard-color-heading">
        {compact ? current : <strong>{t('Hard court colors')}</strong>}
        <button type="button" disabled={!env.hardCourtColors} onClick={() => onChange(undefined)}>
          {t('Reset colors')}
        </button>
      </div>
      <div className="hard-color-presets" role="group" aria-label={t('Color presets')}>
        {HARD_COURT_PALETTES.map((pair) => (
          <button
            key={pair.name}
            type="button"
            title={t(pair.name)}
            aria-label={t(pair.name)}
            aria-pressed={preset === pair}
            onClick={() => onChange({ court: pair.court, runoff: pair.runoff })}
          >
            <span aria-hidden="true" style={{ backgroundColor: pair.runoff }}>
              <i style={{ backgroundColor: pair.court }} />
            </span>
          </button>
        ))}
      </div>
      {!compact && current}
      <div className="hard-color-fields">
        <ColorField name={t('Inside court')} value={colors.court} change={(hex) => update('court', hex)} />
        <ColorField name={t('Surround')} value={colors.runoff} change={(hex) => update('runoff', hex)} />
      </div>
    </section>
  );
}
