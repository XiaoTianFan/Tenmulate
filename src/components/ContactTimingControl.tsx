import { t } from '../i18n/locale';
import type { ContactTiming, OpponentContactTiming, ShotFamily } from '../content/types';
import { normalizeContactTiming, normalizeOpponentContactTiming, usesBounceContact } from '../engine/session/bounceContact';

type TimingControl = { family: ShotFamily; label: string } & (
  | { opponent?: false; value?: ContactTiming; onChange: (timing: ContactTiming) => void }
  | { opponent: true; value?: OpponentContactTiming; onChange: (timing: OpponentContactTiming) => void }
);

export function ContactTimingControl(props: TimingControl) {
  const { family, value, label } = props;
  if (!usesBounceContact(family)) return null;
  const halfVolley = family === 'half-volley';
  return <label className="select-field"><span>{t("Contact timing")}</span>
    <select aria-label={t(label)} value={halfVolley ? 'rise' : normalizeOpponentContactTiming(value)} disabled={halfVolley}
      onChange={event => props.opponent
        ? props.onChange(normalizeOpponentContactTiming(event.target.value))
        : props.onChange(normalizeContactTiming(event.target.value))}>
      {props.opponent && !halfVolley && <option value="auto">{t("Automatic")}</option>}
      <option value="rise">{t("On the rise")}</option>
      <option value="apex">{t("At the apex")}</option>
      <option value="descent">{t("Early descent")}</option>
    </select>
  </label>;
}
