import type { MatchPackage, Shot } from '../../collaboration/match/decode.mjs';
import type { ReplayCourtId } from './replayEnvironment';
import { venueName } from './ReplaySettings';
import { Modal } from '../components/Modal';
import { t } from '../i18n/locale';
import type { Alternative } from './alternative';
import type { ReplaySource } from './ImportDialog';
import { choiceNames, playerName, pointName, shotName } from './labels';
import { timestamp } from './useReplayClock';

const sourceLabels: Record<ReplaySource, string> = {
  sample: 'Motion demo', study: 'Paris Masters practice', editor: 'Editor export', ratings: 'Match download', ym: 'YM Tennis Ranking',
};
export function replayTitle(source: ReplaySource) { return t(sourceLabels[source]); }

export function otherDemo(source: ReplaySource) {
  return source === 'study' ? t('Motion demo') : t('Paris ball study · 9 points');
}
const sourceNotes: Record<ReplaySource, string> = {
  sample: 'Follow the serve, approach and volley. Switch ends to see the other racket, or choose 3D to watch both players.',
  study: 'Nine points and 58 shots from practice in Paris. Follow the estimated ball flight from either end or in 3D. Select point 2 for the forehand volley. This demo shows only the court and ball.',
  editor: 'Opened locally from the video editor.',
  ratings: 'The file matched the SHA-256 you entered.',
  ym: 'Tenmulate verified this analysis against the SHA-256 from your YM match.',
};
const results: Record<Shot['result'], string> = {
  in: 'Landed in', out: 'Out of bounds', net: 'Net', winner: 'Winner', ace: 'Ace', fault: 'Fault', let: 'Let', unknown: 'Unknown',
};
const confidence: Record<Shot['confidence'], string> = { low: 'Low', medium: 'Medium', high: 'High' };

export function MatchDetails({ bundle, source, index, selected, branch, close, playAll, reset, venue, setVenue }: {
  venue?: ReplayCourtId; setVenue?: () => void;
  bundle: MatchPackage; source: ReplaySource; index: number; selected: number; branch: Alternative | null;
  close: () => void; playAll: () => void; reset: () => void;
}) {
  const demo = source === 'study' || source === 'sample';
  const { data } = bundle, point = data.points[index], shot = point.shots[selected];
  const player = (id: string | null) => id ? playerName(data, id) : t('Unknown');
  const surface = { hard: 'Hard', clay: 'Clay', grass: 'Grass', other: 'Other', unknown: 'Unknown' };
  return <Modal title={t('Match details')} onClose={close}
    actions={<>
      <button className="secondary-button" onClick={reset}>
        {demo ? otherDemo(source) : t('Clear and show sample')}
      </button>
      <button className="primary-button inline" onClick={close}>{t('Done')}</button>
    </>}>
    <div className="replay-details">
      <div className="replay-details-heading">
        <h3>{replayTitle(source)}{!demo && <> · {t('Revision {n}', { n: data.revision })}</>}</h3>
        <button className="secondary-button" onClick={playAll}>{t('Play all')}</button>
      </div>
      <p>{t(sourceNotes[source])}</p>
      {setVenue && venue && <button className="secondary-button" onClick={setVenue}>
        {t('Court & sound')} · {venueName(venue)}
      </button>}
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
      {!demo && <>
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
