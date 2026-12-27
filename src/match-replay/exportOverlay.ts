import type { Match } from '../../collaboration/match/decode.mjs';
import { COURT } from '../domain/court';
import { t } from '../i18n/locale';
import type { ExportPlan, ExportSelection } from './exportPlan';
import { repairLabel, letter, playerName, pointName, shotName } from './labels';
import { shotIndex, type ReplayFrame } from './timeline';
import { drawTiming } from './timingPanel';
import type { ReviewCues } from './reviewCues';

const yellow = '#ffeb36';
const dark = 'rgba(4, 13, 23, .86)';
type Pen = CanvasRenderingContext2D;

function label(ctx: Pen, text: string, y: number, dot?: string, right = false) {
  ctx.font = '600 17px system-ui, sans-serif';
  const length = Math.ceil(ctx.measureText(text).width) + (dot ? 47 : 30);
  const x = right ? 940 - length : 20;
  ctx.beginPath();
  ctx.rect(x, y, length, 35);
  ctx.fillStyle = dark;
  ctx.fill();
  if (dot) {
    ctx.fillStyle = dot;
    ctx.beginPath();
    ctx.arc(x + 17, y + 17.5, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + (dot ? 32 : 15), y + 17);
}

// A distant ball must survive video compression even with the line hidden.
// Project just the current ball. Only the WebGL guide draws a trajectory.
function highlightBall(ctx: Pen, frame: ReplayFrame) {
  if (!frame.ball) return;
  const { camera, ball } = frame, rad = Math.PI / 180;
  const yaw = camera.yaw * rad, pitch = camera.pitch * rad;
  const dx = ball.x - camera.lateral, dz = ball.z + COURT.halfLength + camera.behindBaseline;
  const dy = ball.y - camera.eyeHeight, forward = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
  const depth = Math.cos(pitch) * forward + Math.sin(pitch) * dy;
  if (depth <= 0) return;
  const scale = 480 / (depth * Math.tan(camera.fov * rad / 2));
  if (scale * .034 >= 3.4) return;
  const x = 480 + (Math.sin(yaw) * dz - Math.cos(yaw) * dx) * scale;
  const y = 270 - (Math.cos(pitch) * dy - Math.sin(pitch) * forward) * scale;
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = yellow;
  ctx.fill();
  ctx.strokeStyle = 'rgba(11, 27, 12, .75)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawOverlay(ctx: Pen, data: Match, plan: ExportPlan, selection: ExportSelection, frameIndex: number,
  frame: ReplayFrame | null, cues?: ReviewCues) {
  const { point: index, timeMs, tick, segment } = plan.at(frameIndex);
  const point = data.points[index], shot = point.shots[shotIndex(point, timeMs)];
  const { viewer, stacked } = selection;
  ctx.save();
  ctx.scale(plan.width / 960, plan.width / 960);
  // Keep every pixel of the supplied panel available for scoreboards,
  // captions and speed displays. Group all labels on the reconstruction.
  if (stacked && !selection.videoBelow) ctx.translate(0, 540);
  const timing = stacked && selection.retainTiming && (segment.timing || !frame ||
    (shot && !frame.beforeHit && !frame.hasFlight));
  if (timing) {
    ctx.fillStyle = '#08131d';
    ctx.fillRect(0, 0, 960, 540);
  }
  let role = '';
  if (point.serverId) role = '  ·  ' + (point.serverId === viewer ? t('Serving') : t('Returning'));
  const source = !stacked ? '' : (plan.editor ? t('Editor cut') : t('Original recording')) + ' · ';
  label(ctx, source + pointName(index) + role, 18, undefined, true);
  if (timing) {
    drawTiming(ctx, data, index, viewer, timeMs, segment.startMs, segment.endMs, !!selection.demo,
      cues?.points[index], selection.guide);
    ctx.restore();
    return;
  }
  if (!frame) {
    ctx.fillStyle = '#e7f3ff';
    ctx.font = '500 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t('Player position unavailable'), 480, 270);
    ctx.textAlign = 'left';
  } else highlightBall(ctx, frame);
  const view = selection.orbit ? t('3D court · {player} end', { player: playerName(data, viewer) })
    : t('{player} · First person', { player: playerName(data, viewer) });
  label(ctx, (selection.demo ? t('Demo') + ' · ' : '') + view, 18, yellow);
  label(ctx, frame?.repair ? repairLabel(frame.repair.kind) : frame?.projection ? t('Lower-confidence reconstruction') : frame?.postImpact ? t('Simulated finish') : frame?.estimatedPlayers
    ? t('Reconstruction · Estimated positions') : t('Reconstruction'), 484, undefined, true);
  if (shot && frame?.ball && !frame.beforeHit)
    label(ctx, letter(data, shot.playerId) + '  ·  ' + shotName(shot), 484, shot.playerId === viewer ? yellow : '#73f1d0');
  else if (shot && frame && !frame.beforeHit && !frame.ball && !frame.hasFlight)
    label(ctx, t('No ball track'), 484);
  ctx.fillStyle = 'rgba(0, 0, 0, .45)';
  ctx.fillRect(0, 536, 960, 4);
  ctx.fillStyle = yellow;
  ctx.fillRect(0, 536, 960 * (tick + 1) / segment.count, 4);
  ctx.restore();
}
