import { MapPin, RotateCcw, Scissors, Volume2, VolumeX } from 'lucide-react';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { HardCourtControls } from '../components/HardCourtControls';
import { Modal } from '../components/Modal';
import {
  isOutdoorVenue, type AudienceOccupancy, type EnvironmentConfiguration,
  type LightingPreset, type WeatherCondition,
} from '../domain/environment';
import { practiceAudio } from '../engine/audio/AudioCueEngine';
import { useAudioSettings } from '../hooks/useAudioSettings';
import { t } from '../i18n/locale';
import { courtLabel } from '../domain/venueSelection';
import { clockLabel, courtId, courtIds, courtMaterial, lightingPreset, switchCourt, timePreset, type ReplayCourtId } from './replayEnvironment';

type EnvironmentProps = {
  value: EnvironmentConfiguration;
  change: (value: EnvironmentConfiguration) => void;
};

export const venueName = (id: ReplayCourtId) => t(courtLabel(id));

function Range({ name, value, min, max, step, text, change, disabled }: {
  name: string; value: number; min: number; max: number; step: number; text: string;
  change: (value: number) => void; disabled?: boolean;
}) {
  return <label className="replay-adjust">
    <span>{name}</span><output>{text}</output>
    <input type="range" aria-label={name} aria-valuetext={text} value={value} min={min} max={max} step={step}
      disabled={disabled} onChange={event => change(event.target.valueAsNumber)}/>
  </label>;
}

function CourtOptions({ value: env, change }: EnvironmentProps) {
  const outdoor = isOutdoorVenue(env.venue);
  const patch = (values: Partial<EnvironmentConfiguration>) => change({ ...env, ...values });
  const wind = env.windSpeedMps > 0;
  return <>
    <label>{t('Replay court')}
      <select value={courtId(env)} onChange={e => change(switchCourt(e.target.value as ReplayCourtId, env))}>
        {courtIds.map(id => <option key={id} value={id}>{venueName(id)}</option>)}
      </select>
    </label>
    <div className="replay-setting-pair">
      <label>{t('Lighting')}
        <select value={env.lighting} onChange={e => patch(lightingPreset(e.target.value as LightingPreset))}>
          {outdoor ? <>
            <option value="day">{t('Day')}</option><option value="golden-hour">{t('Golden hour')}</option>
            <option value="night">{t('Night floodlights')}</option>
          </> : <>
            <option value="indoor-neutral">{t('Neutral')}</option><option value="indoor-warm">{t('Warm')}</option>
            <option value="indoor-bright">{t('Bright match')}</option>
          </>}
        </select>
      </label>
      <label>{t('Audience')}
        <select value={env.audience} disabled={!!env.hardCourtStyle}
          onChange={e => patch({ audience: e.target.value as AudienceOccupancy })}>
          <option value="empty">{t('Empty')}</option><option value="half">{t('Half seated')}</option>
          <option value="full">{t('Fully seated')}</option>
        </select>
      </label>
    </div>
    {outdoor && <Range name={t('Time of day')} value={env.timeOfDay} min={5} max={23} step={.25}
      text={clockLabel(env.timeOfDay)} change={timeOfDay => patch({ timeOfDay, lighting: timePreset(timeOfDay) })}/>}
    {courtMaterial(env) === 'hard' && <HardCourtControls environment={env}
      onChange={hardCourtColors => patch({ hardCourtColors })}/>}
    <Range name={outdoor ? t('Sun direction') : t('Light direction')} value={env.lightDirection} min={-180} max={180} step={5}
      text={env.lightDirection + '°'} change={lightDirection => patch({ lightDirection })}/>
    <Range name={t('Light level')} value={env.lightIntensity} min={.35} max={1.5} step={.05}
      text={Math.round(env.lightIntensity * 100) + '%'} change={lightIntensity => patch({ lightIntensity })}/>
    {outdoor && <>
      <label>{t('Weather')}
        <select value={env.weather} onChange={event => {
          const weather = event.target.value as WeatherCondition;
          patch({ weather, weatherIntensity: weather === 'clear' ? 0 : Math.max(.45, env.weatherIntensity) });
        }}>
          <option value="clear">{t('Clear')}</option><option value="overcast">{t('Overcast')}</option>
          <option value="rain">{t('Rain')}</option>
        </select>
      </label>
      {env.weather !== 'clear' && <Range name={t('Weather level')} value={env.weatherIntensity} min={.1} max={1} step={.05}
        text={Math.round(env.weatherIntensity * 100) + '%'} change={weatherIntensity => patch({ weatherIntensity })}/>}
      <Range name={t('Wind speed')} value={env.windSpeedMps} min={0} max={15} step={.5}
        text={env.windSpeedMps + ' ' + t('m/s')} change={windSpeedMps => patch({ windSpeedMps })}/>
      {wind && <Range name={t('Wind direction')} value={env.windDirection} min={-180} max={180} step={5}
        text={env.windDirection + '°'} change={windDirection => patch({ windDirection })}/>}
    </>}
    <p>{t('Venue settings change the view and sound. The recorded ball path and timing stay the same.')}</p>
  </>;
}

function SoundOptions({ empty }: { empty: boolean }) {
  const { audioLevels, setAudioLevels, soundEnabled, setSoundEnabled, crowdEnabled, setCrowdEnabled } = useAudioSettings();
  const status = useSyncExternalStore(practiceAudio.subscribe, practiceAudio.getSnapshot);
  const levels = [['contact', t('Ball contact')], ['bounce', t('Ball bounce')], ['ambience', t('Ambience')], ['crowd', t('Crowd')]] as const;
  return <>
    <button type="button" className="secondary-button" onClick={() => {
      if (!soundEnabled || status === 'locked') { practiceAudio.unlock(); setSoundEnabled(true); }
      else setSoundEnabled(false);
    }}>{soundEnabled && status !== 'locked' ? <><Volume2 size={16}/>{t('Mute all sound')}</> :
      <><VolumeX size={16}/>{t('Unmute all sound')}</>}</button>
    {levels.map(([key, label]) => <Range key={key} name={label} value={audioLevels[key]} min={0} max={1} step={.05}
      text={Math.round(audioLevels[key] * 100) + '%'} disabled={key === 'crowd' && (empty || !crowdEnabled)}
      change={level => setAudioLevels(current => ({ ...current, [key]: level }))}/>)}
    <label className="check-row"><input type="checkbox" disabled={empty} checked={crowdEnabled && !empty}
      onChange={e => setCrowdEnabled(e.target.checked)}/>{t('Crowd sound')}</label>
    <p>{t('Racket contact and bounce sounds follow the replay clock. Volume settings are shared with practice and drills.')}</p>
    {status === 'fallback' && <p role="status">{t('Some sounds unavailable · available sounds remain active')}
      {' '}<button type="button" onClick={() => practiceAudio.retry()}>{t('Retry sound')}</button></p>}
    {status === 'unavailable' && <p role="status">{t('Audio is unavailable in this browser')}</p>}
  </>;
}

export function ReplaySettings({ value, change, close, fallback, startOnVenue, play, children }: EnvironmentProps & {
  close: () => void; fallback: ReplayCourtId; startOnVenue: boolean; play?: () => void; children: ReactNode;
}) {
  const [section, setSection] = useState<'edit' | 'venue' | 'sound'>(startOnVenue ? 'venue' : 'edit');
  return <Modal title={t('Configuration')} onClose={close} actions={<>
    {section === 'venue' && <button className="secondary-button" onClick={() => change(switchCourt(fallback))}>
      <RotateCcw size={15}/>{t('Reset court')}</button>}
    <button className={section === 'edit' ? 'secondary-button' : 'primary-button inline'} onClick={close}>{t('Done')}</button>
    {section === 'edit' && <button className="primary-button inline" disabled={!play} onClick={play}>{t('Play selection')}</button>}
  </>}>
    <div className="replay-settings">
      <div className="replay-segments replay-sections" role="group" aria-label={t('Replay settings')}>
        <button aria-pressed={section === 'edit'} onClick={() => setSection('edit')}><Scissors size={15}/>{t('Camera and cuts')}</button>
        <button aria-pressed={section === 'venue'} onClick={() => setSection('venue')}><MapPin size={15}/>{t('Venue')}</button>
        <button aria-pressed={section === 'sound'} onClick={() => setSection('sound')}><Volume2 size={16}/>{t('Sound')}</button>
      </div>
      <div key={section} className="replay-section-body">
        {section === 'edit' ? children : section === 'venue' ? <CourtOptions value={value} change={change}/> :
          <SoundOptions empty={value.audience === 'empty'}/>}
      </div>
    </div>
  </Modal>;
}
