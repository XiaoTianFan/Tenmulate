import type { Match, Point } from '../../collaboration/match/decode.mjs';
import { t } from '../i18n/locale';
import { letter, playerName, shotName } from './labels';
import { shotIndex } from './timeline';
import { timestamp } from './useReplayClock';
import type { ReviewPoint } from './reviewCues';

type Pen = CanvasRenderingContext2D;
const lime = '#dcff54', mint = '#73f1d0', grey = '#a2b5c2';

export function timingEvidence(point: Point, start: number, ms: number) {
  const index = shotIndex(point, ms);
  const hit = point.shots[index];
  if (!hit || hit.tMs < start) return;
  return { hit, index, landed: !!hit.bounce && hit.bounce.tMs <= ms };
}

/** Original image coordinates stay independent of court orientation, camera
 * depth and the optional 3D solve. Only show marks observed by this tick. */
export function visibleMarks(row: ReviewPoint | undefined, event: ReturnType<typeof timingEvidence>, ms: number) {
  if (!event) return;
  const cue = row?.shots[event.index];
  if (!cue?.imageMarks || cue.shotId !== event.hit.shotId) return;
  const { width, height, marks } = cue.imageMarks;
  const visible = marks.filter(m => m[0] <= ms);
  return visible.length ? { width, height, marks: visible } : undefined;
}

/** A stacked export can retain real footage across a missing flight.
 * Keep marks discrete. Feet are at impact and no arc connects them. */
export function drawTiming(ctx: Pen, data: Match, i: number, viewer: string, ms: number,
  start: number, end: number, demo: boolean, row?: ReviewPoint) {
  const p = data.points[i];
  const event = timingEvidence(p, start, ms);
  const image = visibleMarks(row, event, ms);
  const ink = (x: number, y: number, value: string, size: number, color = '#fff', max = 500) => {
    ctx.fillStyle = color;
    ctx.font = '600 ' + size + 'px system-ui, sans-serif';
    ctx.fillText(value, x, y, max);
  };
  ctx.textBaseline = 'middle';
  ink(34, 36, (demo ? t('Demo') + ' · ' : '') + t('Timing diagram'), 21, lime);
  ink(34, 121, t('Recording time'), 20, grey);
  ink(34, 169, timestamp(ms), 38, '#fff', 218);
  const lead = event?.hit;
  ink(34, 234, lead ? t('Shot {n}', { n: event.index + 1 }) : t('Before contact'), 19, grey);
  if (lead) {
    ink(34, 274, playerName(data, lead.playerId), 26);
    ink(34, 310, shotName(lead), 24, '#fff', 218);
    ink(34, 370, event.landed ? t('Bounce') + '  ·  ' + timestamp(lead.bounce!.tMs) :
      t('Contact') + '  ·  ' + timestamp(lead.tMs), 20, mint, 223);
  }
  if (image) {
    const scale = Math.min(348 / image.width, 236 / image.height);
    const w = image.width * scale, h = image.height * scale, x = 455 - w / 2, y = 265 - h / 2;
    ink(271, 108, t('Camera view · 2D marks') + '  ·  ' + image.marks.length, 19, grey, 360);
    ctx.fillStyle = '#102432';
    ctx.fillRect(x, y, w, h);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#304858';
    ctx.strokeRect(x, y, w, h);
    for (const f of [1 / 3, 2 / 3]) {
      ctx.fillStyle = '#223b4b';
      ctx.fillRect(x + f * w, y, 1, h);
      ctx.fillRect(x, y + f * h, w, 1);
    }
    // Dots only, no extrapolation through missing observations. An old
    // sample is never highlighted as the live ball after a gap.
    for (const [tMs, u, v] of image.marks) {
      const live = ms - tMs <= 48 && !event?.landed;
      ctx.fillStyle = live ? lime : '#74cfd8';
      ctx.beginPath();
      ctx.arc(x + u * scale, y + v * scale, live ? 4.5 : 2.4, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  ink(34, 446, p.nearId ? t('Positions at contact') + '  ·  ' + t('{player} end', { player: playerName(data, viewer) })
    : t('Court end unknown'), 18, grey);
  if (p.nearId) {
    const scale = 12.4, cx = 744, cy = 278, sign = viewer === p.nearId ? 1 : -1;
    const x = (v: number) => cx + v * scale * sign, y = (v: number) => cy - v * scale * sign;
    ctx.fillStyle = '#143844';
    ctx.fillRect(cx - 5.485 * scale, cy - 11.885 * scale, 10.97 * scale, 23.77 * scale);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#7a98a6';
    for (const w of [5.485, 4.115]) ctx.strokeRect(cx - w * scale, cy - 11.885 * scale, w * scale * 2, 23.77 * scale);
    ctx.strokeRect(cx - 4.115 * scale, cy - 6.4 * scale, 8.23 * scale, 12.8 * scale);
    ctx.fillStyle = '#7a98a6';
    ctx.fillRect(cx - 1, cy - scale * 6.4, 2, 12.8 * scale);
    ctx.fillStyle = '#e6f3f4';
    ctx.fillRect(cx - 6.4 * scale, cy - 1.5, 12.8 * scale, 3);
    const mark = (xy: readonly number[] | null, player?: string) => {
      if (!xy || Math.abs(xy[0]) > 13 || Math.abs(xy[1]) > 15.6) return;
      const left = x(xy[0]), top = y(xy[1]);
      ctx.fillStyle = player ? (viewer === player ? lime : mint) : '#ffad55';
      ctx.beginPath();
      ctx.arc(left, top, player ? 12 : 6, 0, Math.PI * 2);
      ctx.fill();
      if (player) ink(left - 5.5, top, letter(data, player), 15, '#051012');
    };
    if (lead) {
      mark(lead.feetM, lead.playerId);
      mark(lead.opponentM, data.players.find(id => id !== lead.playerId));
      if (event.landed) mark(lead.bounce!.xyM);
    }
  }
  const at = (t: number) => 34 + 892 * (t - start) / (end - start);
  ctx.fillStyle = '#354958';
  ctx.fillRect(34, 498, 892, 4);
  ctx.fillStyle = lime;
  ctx.fillRect(34, 498, at(ms) - 34, 4);
  for (const hit of p.shots) {
    if (hit.tMs < start || hit.tMs > ms) continue;
    ctx.fillStyle = hit.playerId === viewer ? lime : mint;
    ctx.fillRect(at(hit.tMs), 490, 3, 20);
  }
}
