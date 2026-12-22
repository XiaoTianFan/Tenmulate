import type { Match } from '../../collaboration/match/decode.mjs';
import { COURT } from '../domain/court';
import type { Vec3 } from '../domain/vector';
import { t } from '../i18n/locale';
import type { ExportPlan, ExportSelection } from './exportPlan';
import { letter, playerName, pointName, shotName } from './labels';
import { shotIndex, type reconstruct, type ReplayFrame } from './timeline';

const yellow = '#ffeb36', mint = '#73f1d0';
const dark = 'rgba(4, 13, 23, .86)';
type Pen = CanvasRenderingContext2D;

function label(ctx: Pen, text: string, y: number, dot?: string, right = false) {
  ctx.font = '600 17px system-ui, sans-serif';
  const length = Math.ceil(ctx.measureText(text).width) + (dot ? 47 : 30);
  const x = right ? 940 - length : 20;
  ctx.beginPath();
  ctx.roundRect(x, y, length, 35, 9);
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

/** Project old ball positions through the *current* eye. A screen-space
 * history would leave false trails during a pan, cut or camera change. */
function trail(ctx: Pen, timeline: ReturnType<typeof reconstruct>, frame: ReplayFrame, ms: number) {
  if (!frame.ball) return;
  const camera = frame.camera, rad = Math.PI / 180;
  const yaw = camera.yaw * rad, pitch = camera.pitch * rad;
  const distance = 480 / Math.tan(camera.fov * rad / 2);
  const project = (p: Vec3) => {
    const dx = p.x - camera.lateral, dz = p.z + COURT.halfLength + camera.behindBaseline, dy = p.y - camera.eyeHeight;
    const forward = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    const scale = distance / (Math.cos(pitch) * forward + Math.sin(pitch) * dy);
    if (scale <= 0 || !Number.isFinite(scale)) return;
    return { x: 480 + (Math.sin(yaw) * dz - Math.cos(yaw) * dx) * scale,
      y: 270 - (Math.cos(pitch) * dy - Math.sin(pitch) * forward) * scale, radius: scale * .034 };
  };
  const head = project(frame.ball);
  if (!head) return;
  const index = timeline.viewAt(ms).i;
  let last = head;
  ctx.lineCap = 'round';
  ctx.strokeStyle = yellow;
  for (let i = 1; i <= 8; i++) {
    const sample = timeline.viewAt(ms - i * 8);
    if (index !== sample.i || !sample.ball) break;
    const p = project(sample.ball);
    if (!p || Math.hypot(last.x - p.x, last.y - p.y) > 85) break;
    ctx.lineWidth = (1 - i / 10) * 4;
    ctx.globalAlpha = .84 * (1 - i / 9);
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last = p;
  }
  ctx.globalAlpha = 1;
  if (head.radius < 4) {
    ctx.beginPath();
    ctx.arc(head.x, head.y, Math.max(3.4, head.radius), 0, Math.PI * 2);
    ctx.fillStyle = yellow;
    ctx.fill();
    ctx.strokeStyle = 'rgba(11, 27, 12, .75)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function drawOverlay(ctx: Pen, data: Match, plan: ExportPlan, selection: ExportSelection, frameIndex: number,
  timeline: ReturnType<typeof reconstruct>, frame: ReplayFrame | null) {
  const { point: index, timeMs, tick, segment } = plan.at(frameIndex);
  const point = data.points[index], shot = point.shots[shotIndex(point, timeMs)];
  const { viewer, stacked } = selection;
  ctx.save();
  ctx.scale(plan.width / 960, plan.width / 960);
  if (stacked) {
    label(ctx, t('Original recording'), 18, mint);
    ctx.fillStyle = '#09131d';
    ctx.fillRect(0, 538, 960, 2);
  }
  let role = '';
  if (point.serverId) role = '  ·  ' + (point.serverId === viewer ? t('Serving') : t('Returning'));
  label(ctx, pointName(index) + role, stacked ? 484 : 18, undefined, true);
  if (stacked) ctx.translate(0, 540);
  if (!frame) {
    ctx.fillStyle = '#e7f3ff';
    ctx.font = '500 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t('Player position unavailable'), 480, 270);
    ctx.textAlign = 'left';
  } else if (!selection.guide) trail(ctx, timeline, frame, timeMs);
  label(ctx, t('{player} · First person', { player: playerName(data, viewer) }), 18, yellow);
  label(ctx, frame?.estimatedPlayers ? t('Reconstruction · Estimated positions') : t('Reconstruction'), stacked ? 18 : 484, undefined, true);
  if (shot && frame?.ball) label(ctx, letter(data, shot.playerId) + '  ·  ' + shotName(shot), 484, shot.playerId === viewer ? yellow : mint);
  ctx.fillStyle = 'rgba(0, 0, 0, .45)';
  ctx.fillRect(0, 536, 960, 4);
  ctx.fillStyle = yellow;
  ctx.fillRect(0, 536, 960 * (tick + 1) / segment.count, 4);
  ctx.restore();
}
