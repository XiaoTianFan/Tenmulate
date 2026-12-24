import type { Match, Point } from '../../collaboration/match/decode.mjs';
import { t } from '../i18n/locale';
import { letter, playerName, serveSpeed, shotName } from './labels';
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

/** Each row appears only after its evidence. A delayed observation
 * of the receiver is not a reaction time. Never reveal the point call. */
export function timingNotes(row: ReviewPoint | undefined, event: ReturnType<typeof timingEvidence>, ms: number) {
  if (!event || ms < event.hit.tMs) return [];
  const cue = row?.shots[event.index], hit = event.hit;
  const known = cue?.shotId === hit.shotId && cue.sourceClock ? cue : undefined;
  const notes: { name: string; value: string; slot: number }[] = [];
  if (event.landed && known) {
    notes.push({ name: t('Hit to bounce'), value: t('{n} ms', { n: hit.bounce!.tMs - hit.tMs }), slot: 0 });
    if (known.launch) notes.push({ name: t(known.launch.range ? 'Estimated launch speed' : 'Serve speed'),
      value: serveSpeed(known.launch), slot: 1 });
  }
  const reply = known?.response;
  if (reply && reply.tMs <= ms && !notes.some(n => n.slot === 1)) {
    notes.push({ name: t('Response'), value: t(reply.action) + ' · ' + timestamp(reply.tMs, 2), slot: 1 });
  }
  return notes;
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

/** A sensitivity range is a readout, never a ball track or a point estimate. */
export function heightLabels(row: ReviewPoint | undefined, event: ReturnType<typeof timingEvidence>, ms: number) {
  if (!event || ms < event.hit.tMs) return [];
  const cue = row?.shots[event.index];
  if (!cue?.heightBands || cue.shotId !== event.hit.shotId) return [];
  const { contactCm, clearanceCm, visibleFromMs } = cue.heightBands;
  const labels: { name: string; value: string; slot: number }[] = [];
  const cm = ([lo, hi]: [number, number]) => lo + '–' + hi + ' ' + t('cm');
  if (contactCm) labels.push({ name: t('Est. contact height'), value: cm(contactCm), slot: 0 });
  if (clearanceCm && visibleFromMs !== null && ms >= visibleFromMs) {
    labels.push({ name: t('Est. net clearance'), value: cm(clearanceCm), slot: 1 });
  }
  return labels;
}

/** A stacked export can retain real footage across a missing flight.
 * Keep marks discrete. Feet are at impact and no arc connects them. */
export function drawTiming(ctx: Pen, data: Match, i: number, viewer: string, ms: number,
  start: number, end: number, demo: boolean, row?: ReviewPoint, guide = true, compact = false) {
  const p = data.points[i];
  const event = timingEvidence(p, start, ms);
  const image = guide && visibleMarks(row, event, ms);
  const ink = (x: number, y: number, value: string, size: number, color = '#fff', max = 500) => {
    ctx.fillStyle = color;
    ctx.font = '600 ' + size + 'px system-ui, sans-serif';
    ctx.fillText(value, x, y, max);
  };
  ctx.textBaseline = 'middle';
  const title = (demo ? t('Demo') + ' · ' : '') + t('Timing diagram');
  const lead = event?.hit;
  const number = lead ? t('Shot {n}', { n: event.index + 1 }) : t('Before contact');
  const action = !lead ? '' : event.landed ? t('Bounce') + '  ·  ' + timestamp(lead.bounce!.tMs) :
    t('Contact') + '  ·  ' + timestamp(lead.tMs);
  if (compact) {
    ink(22, 24, title, 21, lime, 330);
    ink(22, 68, timestamp(ms), 36, '#fff', 195);
    ink(242, 68, number, 22, grey, 130);
    if (lead) {
      ink(22, 115, playerName(data, lead.playerId) + ' · ' + shotName(lead), 24, '#fff', 340);
      ink(390, 43, action, 21, mint, 230);
    }
  } else {
    ink(34, 36, title, 21, lime);
    ink(34, 121, t('Recording time'), 20, grey);
    ink(34, 169, timestamp(ms), 38, '#fff', 218);
    ink(34, 234, number, 19, grey);
    if (lead) {
      ink(34, 274, playerName(data, lead.playerId), 26);
      ink(34, 310, shotName(lead), 24, '#fff', 218);
      ink(34, 370, action, 20, mint, 223);
    }
  }
  if (image) {
    const scale = Math.min(348 / image.width, (compact ? 202 : 236) / image.height);
    const w = image.width * scale, h = image.height * scale;
    const x = (compact ? 196 : 455) - w / 2, y = (compact ? 295 : 265) - h / 2;
    ink(compact ? 22 : 271, compact ? 165 : 108, t('Camera view · 2D marks') + '  ·  ' + image.marks.length, 20, grey, 350);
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
  // If there are no verified image observations, keep the contact clock
  // visible. The absence of a trajectory is never drawn as a stationary ball.
  if (!image && lead && guide) {
    const x = compact ? 22 : 271, y = compact ? 165 : 108;
    ink(x, y, t('Since contact'), 20, grey, 345);
    ink(x, y + 52, t('{n} ms', { n: Math.floor(ms - lead.tMs) }), 33, '#fff', 345);
    if (lead.timingErrorMs !== undefined)
      ink(x, y + 94, t('Contact ± {n} ms', { n: lead.timingErrorMs }), 20, grey, 345);
  }
  const labels = heightLabels(row, event, ms);
  for (const item of timingNotes(row, event, ms)) if (!labels.some(l => l.slot === item.slot)) labels.push(item);
  for (const { name, value, slot } of labels) {
    const x = compact ? 22 + 186 * slot : 271 + 195 * slot;
    ink(x, compact ? 424 : 417, name, compact ? 20 : 18, grey, 172);
    ink(x, compact ? 461 : 450, value, compact ? 26 : 25, '#fff', 172);
  }
  if (compact) {
    ink(393, 424, p.nearId ? t('Positions at contact') : t('Court end unknown'), 20, grey, 225);
    if (p.nearId) ink(393, 461, t('{player} end', { player: playerName(data, viewer) }), 21, grey, 225);
  } else if (p.nearId && labels.length) {
    ink(34, 417, t('Positions at contact'), 18, grey, 218);
    ink(34, 450, t('{player} end', { player: playerName(data, viewer) }), 20, grey, 218);
  } else {
    ink(34, 446, p.nearId ? t('Positions at contact') + '  ·  ' + t('{player} end', { player: playerName(data, viewer) })
      : t('Court end unknown'), 18, grey);
  }
  if (p.nearId) {
    const scale = compact ? 9.3 : 12.4, cx = compact ? 504 : 744, cy = compact ? 235 : 278;
    const sign = viewer === p.nearId ? 1 : -1;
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
      const cue = row?.shots[event!.index];
      const supports = cue?.sourceClock && cue.shotId === lead.shotId
        ? cue.support.filter(m => m.tMs <= ms && Math.abs(m.xyM[0]) <= 11 && Math.abs(m.xyM[1]) <= 15.6) : [];
      if (supports.length) {
        for (const m of supports) {
          ctx.strokeStyle = m.playerId === viewer ? lime : mint;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x(m.xyM[0]), y(m.xyM[1]), 5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ink(compact ? 393 : 659, compact ? 64 : 87, t('Footwork marks') + ' · ' + supports.length,
          compact ? 16 : 18, grey, compact ? 210 : 240);
      }
    }
  }
  const left = compact ? 22 : 34, span = compact ? 596 : 892;
  const at = (t: number) => left + span * (t - start) / (end - start);
  ctx.fillStyle = '#354958';
  ctx.fillRect(left, 498, span, 4);
  ctx.fillStyle = lime;
  ctx.fillRect(left, 498, at(ms) - left, 4);
  for (const hit of p.shots) {
    if (hit.tMs < start || hit.tMs > ms) continue;
    ctx.fillStyle = hit.playerId === viewer ? lime : mint;
    ctx.fillRect(at(hit.tMs), 490, 3, 20);
  }
}
