import type { Floor, Point, Sample, Shot } from '../../collaboration/match/decode.mjs';
import { COURT } from '../domain/court';
import { netHeightAt } from '../engine/trajectory/physics';
import { reboundsTo, type Knot } from './flight';
import { drawing, linked } from './projection';
import type { ChartCells } from './matchFile';
import type { ReviewPoint, ReviewShot } from './reviewCues';

type Kind = 'span' | 'reply' | 'stance' | 'image' | 'zone' | 'net' | 'finish';
export type Repair = { kind: Kind; fromMs: number; toMs: number; recovered: boolean };
export type RepairRow = Repair & { point: number; shot: number; tMs: number };
export type PathGap = Pick<RepairRow, 'point' | 'shot' | 'tMs' | 'fromMs' | 'toMs'>;
// Report the least precise input involved in the drawing.
const priority: Record<Kind, number> = { span: 0, reply: 1, stance: 2, zone: 3, image: 4, net: 5, finish: 5 };
type Box = NonNullable<ChartCells['contact']>;
type Anchor = { at: Sample; kind?: 'stance' | 'image' | 'zone' };
type Assisted = { point: Point; repairs: (Repair | undefined)[] };
const floor = COURT.ballRadius;
export const hasFlight = (s: Shot) => !!s.track && s.track.samples.length > 1 &&
  s.track.samples[1][0] - s.track.samples[0][0] <= 400;
const half = COURT.singlesWidth / 2;
const side = (p: Point, s: Shot) => s.playerId === p.nearId ? -1 : 1;
const distance = (a: Sample, b: Sample) => Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]);

// Same hitter-relative five files and ten ranks as the coaching chart.
// Use an interval only if it stays in one cell on BOTH axes. A sensitivity
// rectangle crossing a boundary cannot authorize a centre-of-cell guess.
export function chartAnchor(box: ChartCells['contact'], sign: number, landing = false): Floor | undefined {
  if (!box) return;
  const [x, y] = box;
  const rank = (v: number) => [-11.885, -9.14, -6.4, -3.2, 0, 3.2, 6.4, 9.14, 11.885].filter(a => v >= a).length;
  const file = (v: number) => [-half, -half/3, half/3, half].filter(a => v >= a).length;
  if (x[0] < -8 || x[1] > 8 || y[0] < -18 || y[1] > 18 || (landing ? y[0] <= 0 : y[1] >= 0) ||
      file(x[0]) !== file(x[1]) || rank(y[0]) !== rank(y[1])) return;
  return [-sign * (x[0] + x[1]) / 2, -sign * (y[0] + y[1]) / 2];
}

// Long-lens footage can constrain width much better than depth. Keep
// a resolved file or rank. Resolve the other axis only against another
// source cue inside bounded court and reach limits, never a global grid
// centre. All these positions remain labelled and disposable.
const mid = ([a,b]: number[]) => (a+b)/2;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo,n));
function usable(box?: Box): box is Box {
  return !!box && box[0][0] >= -9 && box[0][1] <= 9 && box[0][1]-box[0][0] <= 3.5 &&
    box[1][0] >= -25 && box[1][1] <= 25 && box[1][1]-box[1][0] <= 15;
}
function constrained(box: Box, sign: number, hint: Floor): Floor {
  const axis = (bounds: [number,number], d: 0 | 1) => {
    const width = bounds[1]-bounds[0];
    const f = clamp((width-(d ? 1.7 : .7)) / (d ? 5 : 2), 0, .85);
    const aim = clamp(-sign*hint[d], bounds[0], bounds[1]);
    return -sign * (f*aim + (1-f)*mid(bounds));
  };
  return [axis(box[0],0),axis(box[1],1)];
}

function connect(p: Point, i: number, row?: ReviewPoint) {
  const a = p.shots[i - 1], b = p.shots[i];
  if (!a || !b || b.tMs - a.tMs > 3200 || b.tMs - a.tMs < 90 ||
      (a.bounce && b.form === 'volley') || (a.bounce && b.tMs - a.bounce.tMs > 1400)) return false;
  // A reviewed pair survives a partial point. Without cues, an incomplete
  // chart cannot rule out an intervening stroke or camera cut.
  if (row) return linked(p, i, row) && row.cuts.some(([from, to]) => a.tMs >= from && b.tMs < to);
  if (a.playerId === b.playerId || b.stroke === 'serve' || !['in', 'unknown'].includes(a.result)) return false;
  return p.coverage === 'complete' || linked(p, i);
}

function reachOf(hit: Shot, row?: ReviewPoint) {
  const reach = hit.stroke === 'backhand' ? -.74 : hit.stroke === 'forehand' ? .82 : .15;
  return row?.hands?.[hit.playerId] === 'left' ? -reach : reach;
}

function supportFeet(p: Point, i: number, row?: ReviewPoint): Floor | undefined {
  if (!row) return;
  const hit = p.shots[i];
  const steps = [...(connect(p, i, row) ? row.shots[i-1].support : []), ...row.shots[i].support];
  const mark = steps.filter(m => m.playerId === hit.playerId && Math.abs(m.tMs-hit.tMs) <= 320)
    .sort((a,b) => Math.abs(a.tMs-hit.tMs)-Math.abs(b.tMs-hit.tMs))[0];
  if (mark && mark.xyM[1]*side(p,hit) > 0) return mark.xyM;
}

function nearbyFeet(p: Point, i: number, row?: ReviewPoint): Floor | undefined {
  const hit = p.shots[i];
  const prev = connect(p, i, row) ? p.shots[i-1] : undefined;
  const next = connect(p, i+1, row) ? p.shots[i+1] : undefined;
  const a = prev?.opponentM, b = next?.opponentM;
  if (a && b) {
    const f = (hit.tMs-prev!.tMs)/(next!.tMs-prev!.tMs);
    return [a[0]+f*(b[0]-a[0]), a[1]+f*(b[1]-a[1])];
  }
  return a ?? b ?? undefined;
}

function regionFeet(p: Point, i: number, row: ReviewPoint): Floor | undefined {
  const hit = p.shots[i], cue = row.shots[i], sign = side(p, hit);
  const { feet, contact } = cue.regions ?? {};
  const known = chartAnchor(feet, sign);
  if (known) return known;
  const nearby = nearbyFeet(p, i, row);
  if (usable(feet) && feet[1][1] < -.15) {
    const shallow = hit.form === 'volley' || hit.form === 'half-volley';
    const previous = connect(p, i, row) && p.shots[i-1].bounce;
    const depth = previous && previous.xyM ? Math.abs(previous.xyM[1]) +
      clamp((hit.tMs-previous.tMs)*.011, .5, 7.5) : shallow ? 4.5 : 12.15;
    const marked = usable(contact) && contact[1][1] < 0;
    const lane = marked ? mid(contact[0]) - reachOf(hit,row) : mid(feet[0]);
    if (!marked && !nearby && !previous && feet[0][1]-feet[0][0] > 1.95) return;
    const at = constrained(feet, sign, [nearby?.[0] ?? -sign*lane,
      sign*clamp(nearby ? Math.abs(nearby[1]) : depth, .5, 17.5)]);
    if (Math.abs(at[1]) <= 19) return at;
  }
  // Service tosses are often airborne. A bracket at the baseline and
  // an actual service-box mark support a stance for the drawing only.
  if (hit.stroke === 'serve' && hit.bounce?.xyM && usable(contact) &&
      contact[1][0] >= -13 && contact[1][1] <= -9 && contact[0][1]-contact[0][0] <= 1.5)
    return [-sign * (mid(contact[0])-reachOf(hit,row)), sign*12.08];
  // A reviewed service side and receiver position can place a net fault
  // on its service half, even when the server is airborne at the toss.
  if (hit.stroke === 'serve' && hit.result === 'fault' && cue.miss === 'net' && cue.side &&
      cue.sourceClock && hit.opponentM && hit.opponentM[1] * sign < 0)
    return [sign * (cue.side === 'ad' ? 1 : -1), sign*12.08];
}

function contact(p: Point, i: number, row?: ReviewPoint): Anchor | undefined {
  const hit = p.shots[i], cue = row?.shots[i], sign = side(p, hit);
  const sample = hit.track?.samples[0];
  if (sample) return { at: sample };
  const band = cue?.heightBands?.contactCm;
  const height = band ? (band[0] + band[1]) / 200 : hit.stroke === 'serve' ? 2.67 :
    hit.stroke === 'overhead' ? 2.42 : hit.form === 'half-volley' ? .35 : hit.form === 'volley' ? 1.23 : 1.03;
  const before = connect(p, i, row) ? p.shots[i - 1] : undefined;
  const last = before?.track?.samples.at(-1);
  // An incoming calibrated track often ends a single tick before a
  // missing outgoing sample. Let it place the ball before using the feet.
  if (last && hit.tMs - last[0] <= 60 && last[2] * sign > 0 && last[3] >= .15) {
    const prior = before?.track?.samples.at(-2);
    const dt = hit.tMs - last[0];
    const r = prior && last[0] - prior[0] <= 100 && distance(prior, last) <= .06 * (last[0] - prior[0])
      ? dt / (last[0] - prior[0]) : 0;
    const predict = (d: 1 | 2 | 3) => last[d] + (last[d] - (prior?.[d] ?? last[d])) * r;
    const x = predict(1), y = predict(2), z = predict(3);
    if (z > .12 && z < 4.2 && y * sign > 0 &&
        (!hit.feetM || Math.hypot(x-hit.feetM[0], y-hit.feetM[1]) < 2.4))
      return { at: [hit.tMs, x, y, z], kind: 'stance' };
  }
  const direct = hit.feetM ?? supportFeet(p, i, row);
  const nearby = direct ?? nearbyFeet(p, i, row);
  const reach = reachOf(hit,row);
  if (nearby && sign * nearby[1] > .15 && Math.abs(nearby[0]) <= 10 && Math.abs(nearby[1]) <= 20) {
    const depth = nearby[1] - sign * Math.min(Math.abs(nearby[1]) * .5, hit.stroke === 'serve' ? .65 : .36);
    const arrived = before?.bounce?.xyM ?? (last && before?.bounce?.tMs === last[0] ? [last[1], last[2]] : undefined);
    if (direct || !arrived || (depth - arrived[1])*sign >= -.25)
      return { at: [hit.tMs, nearby[0]-sign*reach, depth, height], kind: 'stance' };
  }
  // A linked opponent may have no visible feet. A timed, located bounce
  // and the incoming path can bound the reply without claiming a stance.
  const b = before?.bounce;
  const xy = b?.xyM ?? (last && b?.tMs === last[0] ? [last[1], last[2]] : undefined);
  if (row && b && xy && xy[1]*sign > 0 && hit.tMs-b.tMs <= 1000) {
    const seconds = (hit.tMs-b.tMs)/1000;
    const prev = before?.track?.samples.at(-2);
    const vx = prev && b.tMs > prev[0] ? (xy[0]-prev[1])*1000/(b.tMs-prev[0]) : 0;
    const x = xy[0] + clamp(vx*.6*seconds, -2.5, 2.5);
    const y = xy[1] + sign * Math.min(7.5, seconds * (before!.stroke === 'serve' ? 14 : 10));
    if (Math.abs(y) < 19) return { at: [hit.tMs, x, y, height], kind: 'stance' };
  }
  if (!row) return;
  const box = cue?.regions?.contact;
  const fixed = chartAnchor(box, sign);
  if (fixed) return { at: [hit.tMs, ...fixed, height], kind: 'zone' };
  const feet = regionFeet(p, i, row);
  if (feet) {
    const target: Floor = [feet[0]-sign*reach, feet[1]-sign*(hit.stroke === 'serve' ? .65 : .36)];
    const xy = usable(box) && box[1][1] < 0 ? constrained(box,sign,target) : target;
    if (xy[1] * sign > .05 && Math.hypot(xy[0]-feet[0], xy[1]-feet[1]) <= 2.4)
      return { at: [hit.tMs, ...xy, height], kind: 'zone' };
  }
  const image = imageLane(p,i,row);
  if (image) return { at: [hit.tMs, ...image, height], kind: 'image' };
}

// Old exports can have a reviewed mark in the image but no court cells.
// For a baseline camera, use it only as a rough lane, with a second spatial
// reference on a linked stroke. Never map an airborne pixel onto the floor.
function imageLane(p: Point, i: number, row: ReviewPoint): Floor | undefined {
  const h = p.shots[i], c = row.shots[i], sign = side(p,h);
  const marks = c.imageMarks;
  if (!marks || !c.sourceClock || marks.marks.length < 3 || marks.marks[0][0] !== h.tMs ||
      h.confidence === 'low' || h.form === 'volley' || h.form === 'half-volley' ||
      c.regions?.contact || c.regions?.feet) return;
  const u = marks.marks[0][1]/marks.width, v = marks.marks[0][2]/marks.height;
  if (u < .015 || u > .985 || v < .04 || v > .96) return;
  const previous = connect(p,i,row) ? p.shots[i-1] : undefined;
  const next = connect(p,i+1,row) ? p.shots[i+1] : undefined;
  const target = h.bounce?.xyM;
  if (h.stroke === 'serve') {
    if (!target || Math.abs(target[1]) > 6.7 || Math.abs(target[0]) > 4.4 ||
        target[1]*sign >= 0 || !next || !h.opponentM || !['in','unknown'].includes(h.result)) return;
    return [-Math.sign(target[0])*clamp(Math.abs(u-.5)*12,.35,2.2),sign*11.35];
  }
  if (!previous || !(previous.feetM || previous.track || (previous.bounce && next?.feetM)) ||
      !(target || (next && (next.track || next.feetM)) ||
        (previous.bounce && h.opponentM && (h.result === 'net' || h.result === 'out'))) ||
      !(previous.bounce || h.bounce || (next && h.opponentM))) return;
  const gap = previous.bounce && h.tMs - previous.bounce.tMs;
  if (gap && (gap < 85 || gap > 1150)) return;
  // Reject inconsistent or off-axis views. The coarse spans are for a
  // typical 13m near and 30m far field of view, bounded by the sidelines.
  const adjacent = [i-1, ...(next ? [i+1] : [])];
  // A player can occlude the immediately preceding mark. Reuse a camera
  // reference (never a ball position) up to one exchange further back.
  if (!row.shots[i-1].imageMarks && connect(p,i-1,row) && connect(p,i-2,row) &&
      h.tMs - p.shots[i-3].tMs <= 6000) adjacent.push(i-3);
  const refs = adjacent.flatMap(j => {
    const anchor = p.shots[j], m = row.shots[j].imageMarks;
    if (!m || m.width !== marks.width || m.height !== marks.height ||
        m.marks[0][0] !== anchor.tMs || !row.shots[j].sourceClock) return [];
    const pos = anchor.track?.samples[0];
    const x = pos?.[1] ?? (anchor.feetM && anchor.feetM[0]+sign*reachOf(anchor,row));
    const y = pos?.[2] ?? anchor.feetM?.[1];
    if (x == null || !y || Math.abs(y) < 7 || Math.abs(y) > 19 || Math.abs(x) > 7) return [];
    const center = m.marks[0][1]/marks.width - x/(sign > 0 ? 13 : 30);
    return Math.abs(center-.5) <= .14 ? [center] : [];
  });
  if (!refs.length || Math.max(...refs)-Math.min(...refs) > .145) return;
  const centre = .5 + clamp((refs.reduce((sum,a) => sum+a,0)/refs.length - .5)*.35,-.03,.03);
  const x = (u-centre)*(sign > 0 ? 30 : 13);
  const depth = gap ? clamp(9.4 + gap*.006,10.4,14.5) : 11.6;
  if (Math.abs(x) <= 7.4) return [x, sign*depth];
}

// Source axes are [time, lateral, longitudinal, height]. Integrate a
// gravity-shaped arc between fixed endpoints, with light horizontal drag.
// A net-crossing span needs sufficient clearance. Never move an endpoint
// to make an impossible join pass.
function bridge(a: Sample, b: Sample, sign: number, net = false): Sample[] | undefined {
  const dt = b[0] - a[0], seconds = dt / 1000;
  if (dt <= 0 || dt > 2750 || distance(a, b) > 78 * seconds + .045 ||
      Math.abs(a[3] - b[3]) > 21 * seconds + .03 || (b[2] - a[2]) * sign > .32 ||
      Math.max(a[3], b[3]) > 14 || Math.max(Math.abs(a[1]), Math.abs(b[1])) > 12) return;
  const steps = Math.ceil(dt / 32), drag = Math.min(.28, .19 * seconds);
  const horizontal = (u: number) => u * (1 + drag * (1 - u));
  let lift = 4.905 * seconds * seconds;
  if (!net && a[2] * b[2] < 0) {
    const f = a[2] / (a[2] - b[2]);
    const t = 2 * f / (1 + drag + Math.sqrt((1+drag)**2 - 4*drag*f));
    const required = netHeightAt(a[1] + (b[1]-a[1])*f) + floor + .095;
    const extra = (required - a[3] - (b[3]-a[3])*t) / (t*(1-t));
    if (extra > lift + Math.min(4, 10*seconds)) return;
    lift = Math.max(lift, extra);
  }
  const out: Sample[] = [];
  for (let k = 1; k < steps; k++) {
    const ms = a[0] + Math.round(k * dt / steps);
    const u = (ms - a[0]) / dt, f = horizontal(u);
    const z = a[3] + (b[3]-a[3])*u + lift*u*(1-u);
    out.push([ms, a[1] + (b[1]-a[1])*f, a[2] + (b[2]-a[2])*f, Math.max(floor, z)]);
  }
  out.push(b);
  return out;
}

function terminalZone(hit: Shot, sign: number, cue?: ReviewShot): Sample | undefined {
  const bounds = cue?.regions?.bounce, tMs = hit.bounce?.tMs;
  if (!tMs || !usable(bounds) || bounds[1][0] <= 0) return;
  const [x,y] = bounds;
  // A supported terminal result can disambiguate a depth interval, but
  // a generic miss doesn't tell us which line it crossed.
  const depth = hit.stroke === 'serve' ? 6.4 : COURT.halfLength;
  let left = x[0], right = x[1], lo = y[0], hi = Math.min(y[1], 18);
  const miss = hit.result === 'out' || hit.result === 'fault';
  // In hitter coordinates a deuce serve goes to negative x. Clip only
  // uncertain bands to the reviewed target half, never a measured bounce.
  if (hit.stroke === 'serve') {
    if (cue?.side === 'deuce') right = Math.min(0, right);
    if (cue?.side === 'ad') left = Math.max(0, left);
    if (left > right) return;
  }
  if (miss && cue?.miss === 'long') lo = Math.max(lo,depth+.05);
  else if (miss && cue?.miss === 'wide') {
    if (left >= 0) left = Math.max(left, half+.05);
    else if (right <= 0) right = Math.min(right, -half-.05);
    else return;
  } else if (hit.result === 'winner' || hit.result === 'ace' || hit.result === 'in') {
    hi = Math.min(hi,depth);
    left = Math.max(left,-half); right = Math.min(right,half);
  } else return;
  if (lo > hi || left > right) return;
  return [tMs, -sign*(left+right)/2, -sign*(lo+hi)/2, floor];
}

type Bend = { at: Sample; zone?: true };
function landing(hit: Shot, sign: number, last: Sample, next?: Sample, cue?: ReviewShot): Bend | undefined {
  const bounce = hit.bounce;
  if (bounce?.xyM) return { at: [bounce.tMs, ...bounce.xyM, floor] };
  if (!next || sign * next[2] >= 0) {
    const at = terminalZone(hit,sign,cue);
    return at && { at, zone: true };
  }
  // Keep known bounce times. A volley bypasses this bend entirely.
  // A drawing bend creates no bounce event or corresponding sound.
  const dt = next[0] - last[0];
  const ms = bounce?.tMs ?? last[0] + Math.round(dt * (hit.stroke === 'serve' ? .59 : .72));
  const t = (ms - last[0]) / dt;
  if (t <= 0 || t >= 1) return;
  const depth = hit.stroke === 'serve' ? 6.4 : COURT.halfLength;
  // First try the two anchors with a slower horizontal speed after
  // impact. Use a chart band only to resolve an unsupported location.
  const f = t / (t + (1-t) * .65);
  const z = Math.min(depth-.22, Math.abs(next[2]) * .92, -sign*(last[2] + f*(next[2]-last[2])));
  const fraction = last[2] === next[2] ? t : (-sign*z - last[2]) / (next[2] - last[2]);
  const x = last[1] + (next[1] - last[1]) * fraction;
  const usableBend = z >= .4 && fraction >= .05 && fraction < 1 && Math.abs(x) <= half+.15;
  const bounds = cue?.regions?.bounce;
  if (usable(bounds) && bounds[1][0] > 0 && (!usableBend || -sign*x < bounds[0][0]-.75 ||
      -sign*x > bounds[0][1]+.75 || z < bounds[1][0]-1 || z > bounds[1][1]+1)) {
    const mark = chartAnchor(bounds,sign,true) ?? constrained(bounds, sign, [x, -sign*z]);
    const at: Sample = [ms, ...mark, floor];
    if ((mark[1]-next[2])*sign >= 0 && Math.abs(mark[1]) <= depth+.15 && Math.abs(mark[0]) <= half+.15 &&
        bridge(last,at,sign) && bridge(at,next,sign)) return { at, zone: true };
  }
  if (usableBend) return { at: [ms, x, -sign*z, floor] };
}

// Convert only the axes used by originalFlight's continuity test. Avoid a
// second, subtly different definition of when an existing rebound is intact.
const world = (p: Sample): Knot => [p[0], p[1], p[3], p[2]];

// Audit the same interval rules as the renderer. Check links in a
// retained cut even if a contact has no path at all. Ignore dead time,
// intentional edits and the lead-in before the first contact.
export function pathGaps(point: Point, row: ReviewPoint | undefined, projections: boolean | undefined,
  spans: { startMs: number; endMs: number; timing?: true }[], pointNumber: number, gaps: PathGap[]) {
  if (!spans.length) return;
  const record = (i: number, from: number, to: number) => {
    for (const span of spans) {
      const fromMs = Math.max(span.startMs, from), toMs = Math.min(span.endMs, to);
      if (!span.timing && toMs > fromMs)
        gaps.push({ point: pointNumber, shot: i+1, tMs: point.shots[i].tMs, fromMs, toMs });
    }
  };
  point.shots.forEach((hit,i) => {
    const knots = hit.track?.samples ?? [];
    for (let j = 1; j < knots.length; j++)
      if (knots[j][0]-knots[j-1][0] > 400) record(i,knots[j-1][0],knots[j][0]);
    const last = knots.at(-1), prior = knots.at(-2);
    const stop = last?.[0] ?? hit.tMs;
    const next = point.shots[i+1];
    if (!next || !linked(point,i+1,row)) {
      if (hit.bounce && hit.bounce.tMs > stop) record(i,stop,hit.bounce.tMs);
      return;
    }
    if (stop >= next.tMs) return;
    const contact = next.track?.samples[0];
    if (contact && last && hit.result === 'in' &&
        (point.coverage === 'complete' || row?.shots[i+1].linked) &&
        !(projections && (row?.shots[i].projection?.arc || row?.shots[i+1].projection?.arc)) &&
        reboundsTo(world(last), prior && world(prior), world(contact), hit.bounce?.tMs)) return;
    record(i,stop,next.tMs);
  });
}

function extend(point: Point, i: number, row: ReviewPoint | undefined,
  anchors: (Anchor | undefined)[], repairs: Assisted['repairs'], projections?: boolean): Shot {
  const hit = point.shots[i], cue = row?.shots[i], sign = side(point, hit);
  const recorded = hit.track?.samples;
  const start = anchors[i];
  if (!start || start.at[2] * sign < 0) return hit;
  const cut = row?.cuts.find(([from, to]) => hit.tMs >= from && hit.tMs < to);
  if (row && !cut) return hit;
  const until = Math.min(point.endMs!, cut?.[1] ?? Infinity, point.shots[i+1]?.tMs ?? Infinity,
    cue?.secondBounceMs ?? Infinity);
  const next = connect(point, i + 1, row) ? anchors[i+1] : undefined;
  const end = recorded?.at(-1) ?? start.at;
  const prior = recorded?.at(-2);
  const originalJoin = next && !next.kind && hit.result === 'in' &&
    (point.coverage === 'complete' || row?.shots[i+1].linked) &&
    !(projections && (cue?.projection?.arc || row?.shots[i+1].projection?.arc)) &&
    reboundsTo(world(end), prior && world(prior), world(next.at), hit.bounce?.tMs);
  const net = (hit.result === 'net' || (hit.result === 'fault' && cue?.miss === 'net')) &&
    end[2] * sign > .15 && !hit.bounce;
  const finish = i === point.shots.length-1 && hit.result === 'out' && cue?.miss === 'long' &&
    !hit.bounce && !recorded && cue.sourceClock && (cue.imageMarks?.marks.length ?? 0) >= 3;
  const bounce = hit.bounce && hit.bounce.tMs > end[0] && hit.bounce.tMs < until;
  const sparse = recorded?.some((b,j) => j > 0 && b[0] - recorded[j-1][0] > 400);
  if (!sparse && !net && !finish && !bounce && (!next || originalJoin)) return hit;

  let fromMs = Infinity, toMs = -Infinity, kind: Kind = 'span';
  const samples: Sample[] = [start.at];
  function add(b: Sample, reason: Kind, net = false) {
    const a = samples.at(-1)!;
    const part = bridge(a, b, sign, net);
    if (!part) return false;
    samples.push(...part);
    fromMs = Math.min(fromMs, a[0]);
    toMs = b[0];
    if (priority[reason] >= priority[kind]) kind = reason;
    return true;
  }
  // A missing middle segment never replaces the recorded samples on
  // either side. Rejected joins stay disconnected, including in the guide.
  for (let j = 1; j < (recorded?.length ?? 0); j++) {
    const b = recorded![j], a = samples.at(-1)!;
    if (b[0] >= until || b[0] - a[0] <= 400 || !add(b, 'span')) samples.push(b);
  }
  if (net) {
    const v = prior ? (prior[2]-end[2]) * sign * 1000 / (end[0]-prior[0]) : 0;
    const speed = v >= 5 && v < 65 ? v : hit.stroke === 'serve' ? 35 : 21;
    const ms = end[0] + Math.max(25, Math.round(1000 * Math.abs(end[2]) / speed));
    const x = prior ? end[1] + (end[1]-prior[1]) * (ms-end[0]) / (end[0]-prior[0]) : end[1];
    if (ms < until && ms - end[0] <= 900 && Math.abs(x) <= COURT.doublesWidth / 2)
      add([ms, x, 0, .69], 'net', true);
  } else if (finish) {
    // The error and the last seen ball bound a finish, never a line call.
    // A very steep ascent near the top of the image needs a longer arc.
    const { marks, height } = cue.imageMarks!;
    const rise = (marks[0][2]-Math.min(...marks.map(m => m[2])))/height;
    const seen = marks.at(-1)![0] - hit.tMs;
    const duration = Math.max(seen + 40, hit.form === 'lob' || rise > .32 ? 1850 : 1100);
    if (duration <= 2500 && hit.tMs + duration < until) {
      const x = clamp(end[1]*.45, -half, half);
      add([hit.tMs+duration, x, -sign*(COURT.halfLength+.7), floor], 'finish');
    }
  } else if (!originalJoin && hit.result !== 'net') {
    const reply = next?.at;
    const guessBend = !hit.bounce && reply && point.shots[i+1].form !== 'volley' &&
      reply[0] - end[0] >= 360 && end[2] * sign > .1 && reply[2] * sign < -2;
    const bend = bounce || guessBend ? landing(hit, sign, end, reply, cue) : undefined;
    const via = bend?.at, zone = bend?.zone;
    // For a guessed bounce both spans must be feasible. A real timed
    // landing stands on its own even when the following reply is lost.
    if (via && via[0] < until && (bounce || !reply || bridge(via, reply, sign))) {
      add(via, start.kind === 'image' ? 'image' : zone ? 'zone' : start.kind ?? (guessBend ? next?.kind ?? 'reply' : 'span'));
    }
    const a = samples.at(-1)!;
    if (reply && reply[0] === until && (!hit.bounce || a[0] >= hit.bounce.tMs)) {
      const reason = start.kind === 'image' || next.kind === 'image' ? 'image' :
        start.kind === 'zone' || next.kind === 'zone' ? 'zone' : start.kind ?? next.kind ?? 'reply';
      add(reply, reason);
    }
  }
  if (!Number.isFinite(fromMs)) return hit;
  const out = { ...hit, track: { basis: 'estimated' as const, samples } };
  repairs[i] = { fromMs, toMs, kind, recovered: !hasFlight(hit) && hasFlight(out) };
  return out;
}

/** One deterministic plan for clip selection, preview and encoding. The
 * augmented coordinates are ephemeral and cannot change the evidence. */
export function assisted(source: Point, row?: ReviewPoint, projections?: boolean, enabled = true): Assisted {
  const point = drawing(source, row, projections);
  const repairs: Assisted['repairs'] = [];
  if (!enabled || !point.nearId || point.coverage === 'gap' || point.endMs == null) return { point, repairs };
  // Resolve all contact anchors against the unmodified drawing first.
  // No synthetic point may become evidence for a second estimate.
  const anchors = point.shots.map((_,i) => contact(point,i,row));
  const shots = point.shots.map((_,i) => extend(point, i, row, anchors, repairs, projections));
  if (row) {
    point.shots.forEach((hit, i) => {
      const box = row.shots[i].regions?.receiver;
      let { feetM, opponentM } = hit;
      if (!opponentM && usable(box) && box[1][0] > .15 && box[1][1] <= 20) {
        const sign = side(point,hit);
        const estimate = chartAnchor(box,sign,true) ?? constrained(box,sign,[-sign*mid(box[0]),-sign*12.15]);
        if (Math.abs(estimate[1]) < 19) opponentM = estimate;
      }
      if (!feetM) feetM = supportFeet(point,i,row) ?? regionFeet(point,i,row) ?? null;
      if (!feetM && anchors[i]?.kind === 'image') {
        const a = anchors[i]!.at, sign = side(point,hit);
        feetM = [a[1]+sign*reachOf(hit,row), a[2]+sign*(hit.stroke === 'serve' ? .65 : .36)];
      }
      if (opponentM !== hit.opponentM || feetM !== hit.feetM)
        shots[i] = { ...shots[i], feetM, opponentM };
    });
  }
  return { point: shots.some((s,i) => s !== point.shots[i]) ? { ...point, shots } : point, repairs };
}
