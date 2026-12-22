import type { MatchPackage, Shot } from '../../collaboration/match/decode.mjs';
import { parisDemo, volleySample } from './sample';
import type { ReplayVenue } from './ReplayCourt';
import { Modal } from '../components/Modal';
import { t } from '../i18n/locale';
import type { Alternative } from './alternative';
import type { ReplaySource } from './ImportDialog';
import { choiceNames, playerName, pointName, shotName } from './labels';
import { timestamp } from './useReplayClock';

const sourceLabels: Record<ReplaySource, string> = {
  sample: 'Sample match', editor: 'Editor export', ratings: 'Match download', ym: 'YM Tennis Ranking',
};
export function replayTitle(data: MatchPackage['data'], source: ReplaySource) {
  return data === parisDemo.data ? t('Paris Masters practice') : t(sourceLabels[source]);
}
const sourceNotes: Record<ReplaySource, string> = {
  sample: 'Synthetic points illustrate the file format and contain no player footage.',
  editor: 'Opened locally from the video editor.',
  ratings: 'The file matched the SHA-256 you entered.',
  ym: 'Tenmulate verified this analysis against the SHA-256 from your YM match.',
};
const results: Record<Shot['result'], string> = {
  in: 'Landed in', out: 'Out of bounds', net: 'Net', winner: 'Winner', ace: 'Ace', fault: 'Fault', let: 'Let', unknown: 'Unknown',
};
const confidence: Record<Shot['confidence'], string> = { low: 'Low', medium: 'Medium', high: 'High' };

export function MatchDetails({ bundle, source, index, selected, branch, close, playAll, reset, venue, setVenue }: {
  venue?: ReplayVenue; setVenue?: (venue: ReplayVenue) => void;
  bundle: MatchPackage; source: ReplaySource; index: number; selected: number; branch: Alternative | null;
  close: () => void; playAll: () => void; reset: () => void;
}) {
  const { data } = bundle, point = data.points[index], shot = point.shots[selected];
  const player = (id: string | null) => id ? playerName(data, id) : t('Unknown');
  const surface = { hard: 'Hard', clay: 'Clay', grass: 'Grass', other: 'Other', unknown: 'Unknown' };
  return <Modal title={t('Match details')} onClose={close}
    actions={<>
      <button className="secondary-button" onClick={reset}>
        {source !== 'sample' ? t('Clear and show sample')
          : bundle === volleySample ? t('Show sample match') : t('Try a net approach')}
      </button>
      <button className="primary-button inline" onClick={close}>{t('Done')}</button>
    </>}>
    <div className="replay-details">
      <div className="replay-details-heading">
        <h3>{replayTitle(data, source)}{bundle !== parisDemo && <> · {t('Revision {n}', { n: data.revision })}</>}</h3>
        <button className="secondary-button" onClick={playAll}>{t('Play all')}</button>
      </div>
      <p>{bundle === parisDemo
        ? t('Nine points and 58 shots from practice in Paris. Follow the estimated ball flight from either end or in 3D. Select point 2 for the forehand volley. This demo shows only the court and ball.')
        : t(sourceNotes[source])}</p>
      {setVenue && <div className="replay-segments replay-court-setting" role="group" aria-label={t('Replay court')}>
        <button aria-pressed={venue === 'indoor'} onClick={() => setVenue('indoor')}>{t('Indoor court')}</button>
        {(data.surface === 'hard' || data.surface === 'unknown' || data.surface === 'other') &&
          <button aria-pressed={venue === 'paris'} onClick={() => setVenue('paris')}>{t('Paris practice hall')}</button>}
        <button aria-pressed={venue === 'outdoor'} onClick={() => setVenue('outdoor')}>{t('Outdoor court')}</button>
      </div>}
      <dl>
        {data.players.map(id => <div key={id}><dt>{player(id)}</dt><dd>{id}</dd></div>)}
        <div><dt>{t('Surface')}</dt><dd>{t(surface[data.surface])}</dd></div>
        <div><dt>{t('Recording length')}</dt><dd>{timestamp(data.recording.durationMs)}</dd></div>
      </dl>
      {(data.surface === 'unknown' || data.surface === 'other') &&
        <p>{t('The court is shown as hard court. Simulated shots are unavailable for this surface.')}</p>}
      <h3>{pointName(index)} · {point.pointId}</h3>
      <dl>
        <div><dt>{t('Source interval')}</dt><dd>{point.startMs !== null && point.endMs !== null ?
          timestamp(point.startMs) + ' – ' + timestamp(point.endMs) : t('Unknown')}</dd></div>
        <div><dt>{t('Near end in video')}</dt><dd>{player(point.nearId)}</dd></div>
        <div><dt>{t('Server')}</dt><dd>{player(point.serverId)}</dd></div>
        <div><dt>{t('Point winner')}</dt><dd>{player(point.winnerId)}</dd></div>
      </dl>
      {shot && <>
        <h3>{player(shot.playerId)} · {shotName(shot)}</h3>
        <dl>
          <div><dt>{t('Shot ID')}</dt><dd>{shot.shotId}</dd></div>
          <div><dt>{t('Source contact')}</dt><dd>{shot.timingErrorMs === undefined ? timestamp(shot.tMs)
            : t('{time} ± {error} ms', { time: timestamp(shot.tMs), error: shot.timingErrorMs })}</dd></div>
          <div><dt>{t('Original result')}</dt><dd>{t(results[shot.result])}</dd></div>
          <div><dt>{t('Confidence')}</dt><dd>{t(confidence[shot.confidence])}</dd></div>
          <div><dt>{t('Ball samples')}</dt><dd>{shot.track ?
            t(shot.track.basis === 'measured' ? 'Measured' : 'Estimated') + ' · ' + shot.track.samples.length : t('Unavailable')}</dd></div>
          {shot.bounce && <div><dt>{t('Source bounce')}</dt><dd>{timestamp(shot.bounce.tMs)}</dd></div>}
          {branch && <div><dt>{t('Simulation')}</dt><dd>{t(choiceNames[branch.choice])} · {branch.paceKmh} {t('km/h')}</dd></div>}
        </dl>
      </>}
      <p>{t('Camera and movement are reconstructed. Positions between samples and rebounds fitted to the next contact are estimates. Missing tracks stay blank.')}</p>
      {point.shots.some(s => !s.feetM || !s.opponentM) &&
        <p>{t('When positions are missing, players use nearby contacts or a neutral baseline stance. This does not supply a missing first-person view.')}</p>}
      {bundle !== parisDemo && <>
        <h3>{t('File identity')}</h3>
        <dl>
          <div><dt>{t('Analysis ID')}</dt><dd>{data.analysisId}</dd></div>
          {data.matchRef && <div><dt>{t('Match reference')}</dt><dd>{data.matchRef}</dd></div>}
          <div><dt>{t('Analysis SHA-256')}</dt><dd>{bundle.sha256}</dd></div>
          {data.previousSha256 && <div><dt>{t('Previous SHA-256')}</dt><dd>{data.previousSha256}</dd></div>}
          <div><dt>{t('Recording SHA-256')}</dt><dd>{data.recording.sha256}</dd></div>
        </dl>
      </>}
    </div>
  </Modal>;
}
