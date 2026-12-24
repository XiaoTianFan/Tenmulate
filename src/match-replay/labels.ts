import type { Match, Shot } from '../../collaboration/match/decode.mjs';
import { t } from '../i18n/locale';
import type { Choice } from './alternative';
import type { ReviewShot } from './reviewCues';

/** Render the sourced range with outward rounding. Do not print solver precision. */
export function serveSpeed(launch: NonNullable<ReviewShot['launch']>) {
  const value = launch.range ? Math.floor(launch.range[0]) + '–' + Math.ceil(launch.range[1])
    : String(Math.round(launch.kph));
  return value + ' ' + t('km/h');
}

const strokes: Record<Shot['stroke'], string> = {
  forehand: 'Forehand', backhand: 'Backhand', serve: 'Serve', overhead: 'Overhead', tweener: 'Tweener', unknown: 'Unknown shot',
};
const forms: Partial<Record<NonNullable<Shot['form']>, string>> = {
  slice: 'Slice', volley: 'Volley', 'half-volley': 'Half-volley', drop: 'Drop shot', lob: 'Lob',
};
export const choiceNames: Record<Choice, string> = {
  cross: 'Crosscourt', line: 'Down the line', wide: 'Wide serve', t: 'Down the T',
};
export const shotName = (shot: Shot) => {
  if (shot.stroke === 'serve' && shot.attempt === null) return t('Serve · Attempt unknown');
  if (shot.stroke === 'serve' && shot.attempt === 2) return t('Second serve');
  const form = shot.form && forms[shot.form];
  return form ? t('{stroke} · {form}', { stroke: t(strokes[shot.stroke]), form: t(form) }) : t(strokes[shot.stroke]);
};
export const letter = (match: Match, id: string) => match.players[0] === id ? 'A' : 'B';
export const playerName = (match: Match, id: string) => t('Player {id}', { id: letter(match, id) });
export const pointName = (i: number) => t('Point {n}', { n: i + 1 });
export const pointCount = (n: number) => n === 1 ? t('1 point') : t('{n} points', { n });
export const cutCount = (n: number) => n === 1 ? t('1 clip') : t('{n} clips', { n });
export function pointSummary(match: Match, index: number) {
  const point = match.points[index];
  if (point.coverage === 'gap') return t('Gap');
  const count = point.shots.length;
  const shots = count === 1 ? t('1 shot') : t('{n} shots', { n: count });
  const result = point.coverage === 'partial' ? t('Partial') : point.winnerId ? t('{id} won', { id: letter(match, point.winnerId) }) : '';
  return result ? shots + ' · ' + result : shots;
}
