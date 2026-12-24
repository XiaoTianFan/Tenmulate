import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MatchPackage, Point, Sample } from '../collaboration/match/decode.mjs';
import { inspectRender, prepareRender } from '../src/match-replay/agentPlan';
import { defaultEye } from '../src/match-replay/camera';
import { defaultEdit, pointRanges } from '../src/match-replay/cuts';
import { exportPlan, fitRange, type ExportSelection } from '../src/match-replay/exportPlan';
import { originalFlight, ballAt } from '../src/match-replay/flight';
import { outputName } from '../src/match-replay/exportFile';
import { drawOverlay } from '../src/match-replay/exportOverlay';
import { heightLabels, timingEvidence, visibleMarks } from '../src/match-replay/timingPanel';
import { replayView, validateCues, type ReviewCues } from '../src/match-replay/reviewCues';
import { hitterChoices } from '../src/match-replay/alternative';
import { scratchMovie } from '../src/match-replay/movieStorage';
import { reconstruct } from '../src/match-replay/timeline';
import { sampleMatch } from './fixtures/replay';

const { data } = sampleMatch;
const point = data.points[0];
const selection: ExportSelection = {
  viewer: 'A', first: 0, last: data.points.length - 1, width: 640, fps: 30, stacked: false, audio: false, guide: true,
  edit: defaultEdit,
};
const options = {
  ...defaultEdit, layout: 'pov', viewer: 'A', first: 1, last: 4, width: 640, fps: 30, audio: false, guide: true,
  camera: { ...defaultEye },
};
function cues(bundle: MatchPackage = sampleMatch): ReviewCues {
  const { data, sha256 } = bundle;
  return {
    schema: 'tenmulate-replay-cues/v1', analysisId: data.analysisId, sha256, revision: data.revision,
    hands: { A: 'left', B: 'right' },
    points: data.points.map(p => ({
      pointId: p.pointId, cuts: p.startMs === null ? [] : [[p.startMs, p.endMs!]],
      shots: p.shots.map((s, i) => ({
        shotId: s.shotId, phase: s.stroke === 'serve' ? 'serve' : i === 1 ? 'return' : 'rally',
        spin: 'unknown', spinBasis: 'unknown', sourceClock: true, linked: i > 0,
        secondBounceMs: null, response: null, support: [], launch: null,
      })),
    })),
  };
}

describe('one edit for inspection, POV and comparison', () => {
  it('inspects gaps, missing flights and empty selections without configuring an empty movie', () => {
    const noView = { ...options, first: 2, minShots: 5 };
    const { summary } = inspectRender(sampleMatch, noView);
    expect(summary.frames).toBe(0);
    expect(summary.pointNumbers).toEqual([]);
    expect(summary.review).toHaveLength(5);
    expect(summary.review[0]).toEqual({ point: 2, shot: null, tMs: null, reason: 'gap', retained: false });
    expect(summary.review.at(-1)).toEqual({ point: 4, shot: 1, tMs: 14800, reason: 'tooShort', retained: false });
    expect(() => prepareRender(sampleMatch, noView)).toThrow(/No selected/);
    const empty = { ...point, coverage: 'gap' as const, shots: [] };
    const blind = { ...point, nearId: null };
    const reasons = inspectRender({ ...sampleMatch, data: { ...data, points: [empty, blind] } },
      { ...options, last: 2 }).summary.review;
    expect(reasons.map(row => row.reason)).toEqual(['gap', 'unknownEnd', 'unknownEnd', 'unknownEnd']);
    const full = inspectRender(sampleMatch, options).summary;
    expect(full.review.at(-1)).toEqual({ point: 4, shot: 1, tMs: 14800, reason: 'noFlight', retained: false });
    const reel = prepareRender(sampleMatch, { ...options, cut: 'highlights', actor: 'viewer', stroke: 'serve' });
    expect(reel.summary.review[0]).toEqual({ point: 1, shot: 2, tMs: 1470, reason: 'filter', retained: false });
    expect(reel.summary.review.filter(r => r.shot !== null)).toHaveLength(5);
  });

  it('keeps the actual recording with discrete timing evidence, never a fabricated camera or a gap', () => {
    const opt = { ...options, layout: 'comparison', cut: 'full', retainTiming: true };
    const { plan, summary } = prepareRender(sampleMatch, opt);
    expect(plan.pointNumbers).toEqual([1, 3, 4]);
    expect(plan.coverage).toMatchObject({ contacts: 7, selected: 6, timingClips: 1, renderedTimingOnly: 1 });
    expect(summary.review.at(-1)).toEqual({ point: 4, shot: 1, tMs: 14800, reason: 'noFlight', retained: true });
    expect(summary.clips.at(-1)).toMatchObject({ point: 4, fromMs: 14400, toMs: 19200, timing: true });
    expect(prepareRender(sampleMatch, { ...opt, first: 4 }).plan.coverage.selected).toBe(0);
    expect(() => prepareRender(sampleMatch, { ...opt, layout: 'pov' })).toThrow();
    expect(prepareRender(sampleMatch, { ...opt, cut: 'compact' }).summary.coverage.timingClips).toBe(1);
    const bounce = point.shots[0].bounce!.tMs;
    expect(timingEvidence(point, 0, 399)).toBeUndefined();
    expect(timingEvidence(point, 500, 600)).toBeUndefined();
    expect(timingEvidence(point, 0, bounce - 1)?.landed).toBe(false);
    expect(timingEvidence(point, 0, bounce)?.landed).toBe(true);
  });
  it('keeps only the requested returns on the original clock when flights are absent', () => {
    const sparse = { ...point, shots: point.shots.map((s, i) => i === 1 ? { ...s, track: null } : s) };
    const bundle = { ...sampleMatch, data: { ...data, points: [sparse] } };
    const opt = { ...options, viewer: 'B', last: 1, cut: 'highlights', stroke: 'return', actor: 'viewer',
      layout: 'comparison', speed: .75, leadMs: 9000, tailMs: 9000 };
    expect(() => prepareRender(bundle, opt)).toThrow(/No selected/);
    const { summary } = prepareRender(bundle, { ...opt, retainTiming: true });
    expect(summary.clips).toHaveLength(1);
    expect(summary.clips[0]).toMatchObject({ point: 1, fromMs: 401, toMs: 2910, timing: true });
    expect(summary.review.map(r => [r.reason, r.retained]))
      .toEqual([['filter', false], ['noFlight', true], ['filter', false]]);
    expect(summary.coverage).toMatchObject({ selected: 0, renderedTimingOnly: 1, timingClips: 1 });
    expect(() => prepareRender(bundle, { ...opt, viewer: 'A', retainTiming: true })).toThrow(/No selected/);
    const mixed = prepareRender(bundle, { ...opt, actor: 'both', stroke: 'all', retainTiming: true });
    expect(mixed.plan.segments).toHaveLength(3);
    expect(mixed.plan.segments.map(s => s.timing)).toEqual([undefined, true, undefined]);
    expect(mixed.summary.coverage).toMatchObject({ selected: 2, renderedTimingOnly: 1, timingClips: 1 });
    for (const [i, s] of mixed.plan.segments.entries()) {
      if (i > 0) expect(mixed.plan.segments[i - 1].endMs).toBeLessThanOrEqual(s.startMs);
      expect(s.startMs).toBeLessThanOrEqual(point.shots[i].tMs);
      expect(s.endMs).toBeGreaterThan(point.shots[i].tMs);
    }
  });

  it('shows only observed image marks by this tick and never uses them as a 3D track', () => {
    const sparse = { ...point, shots: point.shots.map((s, i) => i === 1 ? { ...s, track: null } : s) };
    const bundle = { ...sampleMatch, data: { ...data, points: [sparse] } };
    const input = cues(bundle);
    const row = input.points[0], hit = row.shots[1];
    hit.imageMarks = { width: 1920, height: 1080, marks: [[1470, 1560, 622], [1550, 1412, 592], [1950, 1100, 400]] };
    const valid = validateCues(input, bundle);
    const before = timingEvidence(sparse, 401, 1469);
    const at = timingEvidence(sparse, 401, 1550);
    expect(visibleMarks(row, before, 1469)).toBeUndefined();
    expect(visibleMarks(row, at, 1550)?.marks).toEqual(hit.imageMarks.marks.slice(0, 2));
    expect(visibleMarks(row, at, 1900)?.marks).toHaveLength(2);
    expect(visibleMarks(row, timingEvidence(sparse, 401, 2910), 2910)).toBeUndefined();
    expect(visibleMarks(row, timingEvidence(sparse, 1600, 1710), 1710)).toBeUndefined();
    const opt = { ...options, viewer: 'B', last: 1, cut: 'highlights', stroke: 'return', actor: 'viewer' };
    const local = { data: valid, digest: '0'.repeat(64) };
    expect(inspectRender(bundle, opt, local).summary.frames).toBe(0);
    const { plan, selection: chosen } = prepareRender(bundle, { ...opt, layout: 'comparison', retainTiming: true }, local);
    expect(plan.coverage.selected).toBe(0);
    const stamp = Math.floor((1555 - plan.segments[0].startMs) * plan.fps / 1000);
    for (const guide of [false, true]) {
      const labels: string[] = [];
      const pen = new Proxy({ measureText: () => ({ width: 20 }), fillText: (label: string) => labels.push(label) },
        { get: (obj, k) => Reflect.get(obj, k) ?? (() => {}) });
      drawOverlay(pen as unknown as CanvasRenderingContext2D, bundle.data, plan, { ...chosen, guide }, stamp, null, valid);
      expect(labels.some(label => label.includes('Camera view'))).toBe(guide);
    }
    for (const change of [
      { sourceClock: false }, { imageMarks: null }, { imageMarks: { ...hit.imageMarks, width: 0 } },
      ...[[[1469, 1, 1], [1500, 1, 1]], [[1500, 1, 1], [1500, 1, 1]],
        [[1500, 1, 1], [1700, 2000, 0]], [[1500, 1, 1], [sparse.shots[1].bounce!.tMs, 1, 1]],
        [[1500, 1, 1], [1599, 1, NaN]], [[1500, 1, 1]], Array.from({ length: 65 }, (_, i) => [1500 + i, 1, 1])]
        .map(marks => ({ imageMarks: { ...hit.imageMarks, marks } })),
    ]) {
      const copy = structuredClone(input);
      Object.assign(copy.points[0].shots[1], change);
      expect(() => validateCues(copy, bundle)).toThrow();
    }
    expect(() => validateCues(input, { ...bundle, data: { ...data, points: [point] } })).toThrow();
  });

  it('shows height estimates only at impact and after net evidence, independent of the graphic guide', () => {
    const sparse = { ...point, shots: point.shots.map((s, i) => i === 1 ? { ...s, track: null } : s) };
    const bundle = { ...sampleMatch, data: { ...data, points: [sparse] } };
    const input = cues(bundle);
    const row = input.points[0], hit = row.shots[1];
    hit.heightBands = { contactCm: [80, 117], clearanceCm: [13, 46], visibleFromMs: 2055 };
    const checked = validateCues(input, bundle);
    const at = (ms: number, start = 400) => heightLabels(row, timingEvidence(sparse, start, ms), ms).map(l => l.value);
    expect(at(1469)).toEqual([]);
    expect(at(1470)).toEqual(['80–117 cm']);
    expect(at(2054)).toEqual(['80–117 cm']);
    expect(at(2055)).toEqual(['80–117 cm', '13–46 cm']);
    expect(at(2460)).toHaveLength(2);
    expect(at(2460, 1750)).toHaveLength(0);
    expect(at(2910)).toHaveLength(0);
    const request = { ...options, viewer: 'B', last: 1, cut: 'highlights', stroke: 'return', actor: 'viewer' };
    const local = { data: checked, digest: 'a'.repeat(64) };
    expect(inspectRender(bundle, request, local).summary.frames).toBe(0);
    const { plan, selection: chosen } = prepareRender(bundle,
      { ...request, layout: 'comparison', retainTiming: true, guide: false }, local);
    const stamp = (ms: number) => Math.floor((ms - plan.segments[0].startMs) * plan.fps / 1000);
    expect(plan.coverage.selected).toBe(0);
    const labels: string[] = [];
    const pen = new Proxy({ measureText: () => ({ width: 20 }), fillText: (label: string) => labels.push(label) },
      { get: (obj, k) => Reflect.get(obj, k) ?? (() => {}) });
    drawOverlay(pen as unknown as CanvasRenderingContext2D, bundle.data, plan, chosen, stamp(2020), null, checked);
    expect(labels).toContain('80–117 cm');
    expect(labels).not.toContain('13–46 cm');
    drawOverlay(pen as unknown as CanvasRenderingContext2D, bundle.data, plan, chosen, stamp(2150), null, checked);
    expect(labels).toContain('13–46 cm');
    expect(labels).not.toContain('Camera view · 2D marks');
    const bands = hit.heightBands;
    for (const part of [{ contactCm: null }, { clearanceCm: null, visibleFromMs: null }]) {
      hit.heightBands = { ...bands, ...part };
      expect(validateCues(input, bundle)).toBe(input);
      expect(at(2250)).toHaveLength(1);
    }
    hit.heightBands = bands;
    for (const change of [
      { sourceClock: false }, { heightBands: null }, { heightBands: {} },
      ...[{ extra: 0 }, { contactCm: [0, 5] }, { contactCm: [180, 180] }, { contactCm: [80, 220] },
        { contactCm: ['90', 110] }, { contactCm: [400, 425] }, { contactCm: null, clearanceCm: null, visibleFromMs: null },
        { clearanceCm: [-1, 5] }, { clearanceCm: [17, 12] }, { clearanceCm: [65, 200] }, { clearanceCm: [44, 65.5] },
        { clearanceCm: null }, { visibleFromMs: null }, { visibleFromMs: 1470 }, { visibleFromMs: 2440 },
        { visibleFromMs: 1950.5 }].map(delta => ({ heightBands: { ...bands, ...delta } })),
    ]) {
      const copy = structuredClone(input);
      Object.assign(copy.points[0].shots[1], change);
      expect(() => validateCues(copy, bundle)).toThrow();
    }
    for (const change of [{ confidence: 'low' as const }, { track: point.shots[1].track },
      { bounce: null }, { result: 'net' as const }]) {
      const copy = structuredClone(bundle);
      Object.assign(copy.data.points[0].shots[1], change);
      expect(() => validateCues(input, copy)).toThrow();
    }
  });

  it('keeps scorecards, captions and speed readouts in the upper panel unobstructed', () => {
    const request = { ...selection, stacked: true };
    const plan = exportPlan(data, request);
    let y = 0;
    const draw = (_: unknown, top: number) => expect(y + top).toBeGreaterThanOrEqual(540);
    const pen = {
      translate: (_: number, top: number) => { y += top; },
      rect: draw, fillRect: draw, arc: draw,
      fillText: (_: string, left: number, top: number) => draw(left, top),
      save() {}, restore() {}, scale() {}, beginPath() {}, fill() {}, measureText: () => ({ width: 48 }),
    };
    drawOverlay(pen as unknown as CanvasRenderingContext2D, data, plan, request, 0, null);
    expect(y).toBe(540);
  });

  it('keeps the source clock for motion, seeks the approved edit for pictures and skips removed points', () => {
    const file = cues();
    const hash = '2'.repeat(64);
    file.editor = { sha256: hash, size: 2111, durationMs: 10500, clips: [
      { point: 1, fromMs: 100, toMs: 4800, inMs: 0, outMs: 4700 },
      { point: 3, fromMs: 9700, toMs: 14400, inMs: 5200, outMs: 9900 },
    ] };
    const local = { data: validateCues(file, sampleMatch), digest: '3'.repeat(64) };
    const opt = { ...options, cut: 'editor', layout: 'comparison', audio: true };
    expect(prepareRender(sampleMatch, opt, local).summary.review.at(-1))
      .toEqual({ point: 4, shot: 1, tMs: 14800, reason: 'outsideCut', retained: false });
    const { plan, summary } = prepareRender(sampleMatch, opt, local);
    expect(plan.count).toEqual(282);
    expect(plan.pointNumbers).toEqual([1, 3]);
    expect(plan.at(0)).toMatchObject({ mediaMs: 0, timeMs: 100, sourceMs: 100 });
    expect(plan.at(141)).toMatchObject({ mediaMs: 5200, timeMs: 9700, sourceMs: 9700 });
    expect(summary.editorSha256).toBe(hash);
    expect(summary.clips[1]).toMatchObject({ editStartMs: 5200, firstFrame: 141 });
    expect(prepareRender(sampleMatch, { ...opt, cut: 'full' }, local).summary.editorSha256).toBeNull();
    expect(file.points[0].editor).toBeUndefined();
    expect(() => prepareRender(sampleMatch, opt)).toThrow();
    for (const change of [{ fromMs: 9701 }, { outMs: 9101 }, { inMs: 4500, outMs: 9200 },
      { point: 2 }, { point: 4 }, { privatePath: 'hidden' }, { inMs: 6900, outMs: 11600 }]) {
      const bad = structuredClone(file);
      Object.assign(bad.editor!.clips[1], change);
      expect(() => validateCues(bad, sampleMatch)).toThrow(/Invalid/);
    }
  });

  it('skips gaps, counts the selected contacts and includes the recorded end of two-hit play', () => {
    const { summary } = prepareRender(sampleMatch, options);
    expect(summary.pointNumbers).toEqual([1, 3]);
    expect(summary.coverage).toMatchObject({ contacts: 7, selected: 6, missingTrack: 1, tracks: 6 });
    expect(summary.clips.map(x => [x.point, x.fromMs, x.toMs])).toEqual([[1, 0, 4540], [3, 9600, 14140]]);
    const shots = point.shots.slice(0, 2);
    const row = cues().points[0];
    row.shots[1].secondBounceMs = 3240;
    expect(pointRanges({ ...point, shots }, 'B', { ...defaultEdit, tailMs: 320 }, row))
      .toEqual([{ startMs: 0, endMs: 3560 }]);
    expect(pointRanges({ ...point, shots }, 'B', { ...defaultEdit, minShots: 3 }, row)).toEqual([]);
  });

  it('trims a replaced service attempt and keeps a final fault even at zero tail', () => {
    const first = { ...point.shots[0], result: 'fault' as const };
    const last = { ...first, tMs: 2400, attempt: 2 as const, bounce: { tMs: 2930, xyM: null },
      track: { ...first.track!, samples: first.track!.samples.map(([t, x, y, z]): Sample => [t + 2000, x, y, z]) } };
    const p = { ...point, shots: [first, last] };
    expect(exportPlan({ ...data, points: [p] }, { ...selection, last: 0 }).review)
      .toEqual([{ point: 1, shot: 1, tMs: 400, reason: 'reset', retained: false }]);
    expect(pointRanges(p, 'B', { ...defaultEdit, leadMs: 0, tailMs: 0 })).toEqual([{ startMs: 2400, endMs: 2931 }]);
    expect(pointRanges(p, 'B', { ...defaultEdit, minShots: 2 })).toEqual([]);
    expect(pointRanges(p, 'B', { ...defaultEdit, cut: 'full' })).toEqual([{ startMs: 0, endMs: 4800 }]);
    expect(pointRanges(p, 'B', { ...defaultEdit, leadMs: 5000 })[0].startMs).toBeGreaterThan(930);
  });

  it('does not join across missing shots or a splice, even with overlapping handles', () => {
    const source = { ...point, shots: point.shots.map((s, i) => i === 1 ? { ...s, track: null } : s) };
    const ranges = pointRanges(source, 'A', { ...defaultEdit, leadMs: 10000, tailMs: 10000 });
    expect(ranges).toHaveLength(2);
    expect(ranges[0].endMs).toBe(1470);
    expect(ranges[1].startMs).toBeGreaterThan(2440);
    const extra = cues();
    extra.points[0].cuts = [[0, 1000], [1280, 4800]];
    extra.points[0].shots[1].linked = false;
    const edit = { ...defaultEdit, cut: 'full' as const };
    const plan = exportPlan(data, { ...selection, edit }, extra);
    expect(plan.segments[0].endMs).toBe(1000);
    expect(plan.segments[1].startMs).toBe(1280);
    expect(plan.pointNumbers).toEqual([1, 3]);
    expect(plan.skipped).toBe(2);
    expect(fitRange(plan, plan.bytes / 3)).toBeUndefined();
    const full = exportPlan({ ...data, points: [source] }, { ...selection, edit });
    expect(full.coverage.renderedTimingOnly).toBe(1);
  });

  it('selects actual returns with identical clocks at both output sizes and fractional speeds', () => {
    const opt = { ...options, viewer: 'B', cut: 'highlights', actor: 'viewer', stroke: 'return', speed: .65 };
    const { plan, summary } = prepareRender(sampleMatch, opt);
    const { plan: pair } = prepareRender(sampleMatch, { ...opt, width: 1920, layout: 'comparison' });
    expect(plan.segments).toEqual(pair.segments);
    expect(plan.coverage.selected).toBe(2);
    expect(plan.segments[0]).toMatchObject({ startMs: 620, endMs: 2910 });
    expect(plan.segments[1].startMs).toBe(10220);
    expect(plan.at(0).sourceMs).toEqual(620);
    expect(plan.at(1).sourceMs).toBeCloseTo(620 + 650 / 30);
    expect(plan.at(Math.round((1470 - 620) * 30 / 650)).timeMs).toBe(1470);
    expect(summary.contactIndex).toHaveLength(7);
    expect(summary.contactIndex[0]).toMatchObject({ clip: null, frame: null, shot: 1 });
    const returns = summary.contactIndex.filter(hit => hit.clip !== null);
    expect(returns.map(hit => [hit.point, hit.shot, hit.clip])).toEqual([[1, 2, 1], [3, 2, 2]]);
    for (const hit of returns) expect(plan.at(hit.frame!).timeMs).toBe(hit.tMs);
    expect(() => prepareRender(sampleMatch, { ...opt, viewer: 'A' })).toThrow(/No selected/);
    expect(() => prepareRender(sampleMatch, { ...opt, layout: 'comparison', audio: true })).toThrow();
  });

  it('reports the retained clip without claiming an output tick when a contact falls at the cut', () => {
    const p = { ...point, endMs: 2911, shots: point.shots.map((s, i) => i === 2 ? { ...s, track: null, bounce: null } : s) };
    const bundle = { ...sampleMatch, data: { ...data, points: [p] } };
    const { summary } = prepareRender(bundle, { ...options, last: 1, cut: 'full' });
    expect(summary.contactIndex[2]).toMatchObject({ clip: 1, tMs: 2910, frame: null });
    expect(summary.contactIndex[0]).toMatchObject({ clip: 1, tMs: 400, frame: 12 });
  });

  it('allows an explicit court camera when the chosen player has no view and keeps the same clock', () => {
    const orbit = { x: 0, z: 0, azimuth: -60, elevation: 32, radius: 18 };
    const missing = { ...point, shots: point.shots.map(s => ({ ...s, feetM: null, opponentM: null })) };
    const bundle = { ...sampleMatch, data: { ...data, points: [missing] } };
    const one = { ...options, last: 1 };
    expect(() => prepareRender(bundle, one)).toThrow(/No selected/);
    expect(inspectRender(bundle, one).summary.review.map(r => r.reason)).toEqual(['noView', 'noView', 'noView']);
    const court = prepareRender(bundle, { ...one, layout: 'court', orbit });
    const stacked = prepareRender(bundle, { ...one, layout: 'court-comparison', orbit });
    expect(stacked.plan.height).toBe(2 * court.plan.height);
    expect(stacked.summary.clips).toEqual(court.summary.clips);
    expect(court.summary.coverage).toMatchObject({ estimatedEyes: 0, courtOnly: 3, selected: 3 });
    const replay = reconstruct(bundle.data, missing, 'A');
    expect(replay.frameAt(630, 16 / 9, true)).toBeNull();
    expect(replay.frameAt(630, 16 / 9, true, orbit)?.ball).toBeTruthy();
    expect(() => prepareRender(bundle, { ...one, orbit })).toThrow(/camera/);
    expect(() => prepareRender(bundle, { ...one, layout: 'court', orbit: { ...orbit, z: -19 } })).toThrow(/camera/);
    for (const fov of [35, 102.5, 135]) {
      const locked = prepareRender(bundle, { ...one, layout: 'court', orbit: { ...orbit, fov } });
      expect(locked.summary.orbit).toEqual({ ...orbit, fov });
      expect(locked.plan.orbit?.fov).toBe(fov);
      expect(locked.selection.camera?.fov).toBe(one.camera.fov);
    }
    for (const fov of [34.9, 135.1, null, Infinity, NaN, '80']) {
      expect(() => prepareRender(bundle, { ...one, layout: 'court', orbit: { ...orbit, fov } })).toThrow(/camera/);
    }
    expect(() => prepareRender({ ...bundle, data: { ...data, points: [{ ...missing, nearId: null }] } },
      { ...one, layout: 'court' })).toThrow(/No selected/);
  });

  it('copies options, refuses an unrecognized or impossible plan and keeps the demo identifiable', () => {
    const source = structuredClone(options);
    const planned = prepareRender(sampleMatch, source);
    source.camera.height = 1.2;
    expect(planned.selection.camera?.height).toBe(defaultEye.height);
    for (const bad of [{ fps: 0 }, { speed: -1 }, { viewer: 'other' }, { first: 0 }, { last: 5 }, { actor: 'viewer' },
      { audio: true }, { camera: { ...defaultEye, height: NaN } }, { projections: true }, { width: 544 }, { url: '/demo' }]) {
      expect(() => prepareRender(sampleMatch, { ...options, ...bad })).toThrow();
    }
    expect(outputName('avc', true)).toContain('DEMO');
    expect(outputName('vp9', false)).not.toContain('DEMO');
  });
});

describe('measured and drawing layers', () => {
  it('can show an unnumbered local serve without adding a scored contact or creating an alternative', () => {
    const [serve, ...shots] = point.shots;
    const source: Point = { ...point, coverage: 'partial', shots };
    const bundle = { ...sampleMatch, data: { ...data, points: [source] } };
    const r = cues(bundle);
    const first = r.points[0];
    const shotId = point.pointId + '-serve';
    const opening = {
      shot: { ...serve, shotId, attempt: null },
      cue: { ...cues().points[0].shots[0], shotId },
    };
    first.opening = opening;
    first.shots[0].phase = 'return';
    first.shots[1].phase = 'plusOne';
    const before = JSON.stringify([bundle, r]);
    const local = { data: validateCues(r, bundle), digest: '0'.repeat(64) };
    const mapped = replayView(bundle.data, local);
    const p = mapped.data.points[0], row = mapped.cues!.data.points[0];
    expect(p.shots).toEqual([opening.shot, ...shots]);
    expect(p.coverage).toBe('partial');
    expect(row.shots.map(s => s.linked)).toEqual([false, true, true]);
    expect(row).not.toHaveProperty('opening');
    const timeline = reconstruct(mapped.data, p, 'A', null, { row });
    expect(hitterChoices(p.shots[0], timeline.hits[0], 'A', 'hard')).toEqual([]);
    const prepared = prepareRender(bundle, { ...options, last: 1, cut: 'highlights', stroke: 'serve' }, local);
    expect(prepared.summary.coverage).toMatchObject({ unnumberedServes: 1, selected: 1, contacts: 3 });
    expect(prepared.summary.contactIndex[0]).toMatchObject({ origin: 'opening', shotId, shot: 1, clip: 1 });
    expect(prepared.summary.contactIndex[1]).toMatchObject({ origin: 'analysis', shotId: shots[0].shotId,
      pointId: point.pointId, shot: 2, clip: null, frame: null });
    expect(JSON.stringify([bundle, r])).toBe(before);
    const bad = [
      { attempt: 1 }, { shotId: shots[0].shotId }, { form: 'volley' }, { playerId: 'B' }, { result: 'ace' },
      { confidence: 'low' }, { tMs: -1 }, { feetM: [900, 12] }, { score: 15 }, { track: null },
      { bounce: { tMs: shots[0].tMs, xyM: [1, 4] } }, { bounce: { ...serve.bounce, xyM: [0, -2] } },
      { track: { ...serve.track, samples: [...serve.track!.samples, [shots[0].tMs, 0, 9, 2]] } },
    ];
    for (const badShot of bad) {
      const copy = structuredClone(r);
      Object.assign(copy.points[0].opening!.shot, badShot);
      expect(() => validateCues(copy, bundle)).toThrow();
    }
    expect(() => validateCues(r, { ...bundle, data: { ...data, points: [{ ...source, coverage: 'complete' }] } })).toThrow();
    first.cuts = [[0, 1200], [1250, point.endMs!]];
    expect(() => validateCues(r, bundle)).toThrow();
  });

  it('rejects stale, out-of-bounds, reordered, airborne and cross-cut cues', () => {
    expect(validateCues(cues(), sampleMatch)).toEqual(cues());
    const variants = [
      (c: ReviewCues) => { c.revision++; },
      (c: ReviewCues) => { c.sha256 = '0'.repeat(64); },
      (c: ReviewCues) => { c.points.reverse(); },
      (c: ReviewCues) => { c.points[0].shots[0].secondBounceMs = 900; },
      (c: ReviewCues) => { c.points[0].shots[0].secondBounceMs = 1130; },
      (c: ReviewCues) => { c.points[0].shots[0].support = [{ tMs: 1500, kind: 'push', xyM: [1, 4], playerId: 'A' }]; },
      (c: ReviewCues) => { c.points[0].cuts = [[0, 1040], [1200, 4800]]; },
      (c: ReviewCues) => { c.points[0].shots[0].projection = { feet: { xyM: [0, 14], shiftM: .6 }, opponent: null, arc: null }; },
      (c: ReviewCues) => { c.points[0].shots[1].launch = { kph: 110, method: 'display', range: null }; },
    ];
    for (const change of variants) {
      const c = cues();
      change(c);
      expect(() => validateCues(c, sampleMatch)).toThrow();
    }
    expect(() => validateCues({ ...cues(), path: 'private' }, sampleMatch)).toThrow();
  });

  it('keeps an optional arc out of shared evidence and its anchors and never infers the reply from a drawing', () => {
    const source: Point = { ...point, shots: point.shots.map((s, i) => i ? s : { ...s, track: null }) };
    const bundle = { ...sampleMatch, data: { ...data, points: [source] } };
    const extra = cues(bundle);
    const samples: Sample[] = Array.from({ length: 12 }, (_, i) => {
      const u = i / 11;
      return [400 + Math.round(u * 530), .8 - 1.65 * u, -12 + 17.5 * u, 2.78 + (.034 - 2.78) * u + 1.4 * u * (1 - u)];
    });
    extra.points[0].shots[0].projection = { feet: null, opponent: null, arc: {
      samples, observations: 14, heldPx: .2, rmsPx: .1, depthShiftM: .65, landingShiftM: .2,
    } };
    const row = validateCues(extra, bundle).points[0];
    const conservative = reconstruct(bundle.data, source, 'A', null, { row });
    const preview = reconstruct(bundle.data, source, 'A', null, { row, projections: true });
    expect(conservative.viewAt(700).ball).toBeNull();
    expect(preview.frameAt(700, 1.7, false)?.projection).toBe(true);
    expect(preview.frameAt(700, 1.7, false)?.hasFlight).toBe(true);
    const mixed = { ...source, shots: source.shots.map((s, i) => i === 1 ? { ...s, track: null } : s) };
    const second = reconstruct(bundle.data, mixed, 'A', null, { row, projections: true });
    expect(second.frameAt(1500, 1.7, false)?.hasFlight).toBe(false);
    expect(preview.viewAt(700).ball).toBeTruthy();
    expect(preview.viewAt(1200).ball).toBeNull();
    expect(preview.hits[0].samples).toBeNull();
    expect(source.shots[0].track).toBeNull();
    expect(exportPlan(bundle.data, selection, extra).coverage.selected).toBe(2);
    expect(exportPlan(bundle.data, { ...selection, edit: { ...defaultEdit, projections: true } }, extra)
      .coverage.selectedProjections).toBe(1);
    samples[3] = [491, 1, 1, 30];
    expect(() => validateCues(extra, bundle)).toThrow();
  });

  it('isolates stance, hand, camera and event numbering on both sides of an edit', () => {
    const row = cues().points[0];
    row.cuts = [[0, 1080], [1300, 4800]];
    row.shots[1].linked = false;
    const settings = { row, hands: cues().hands, camera: { height: 1.8, setback: .7, tracking: 0, fov: 78 } };
    const replay = reconstruct(data, point, 'A', null, settings);
    expect(replay.frameAt(1000, 1.7, false)?.camera).toMatchObject({ eyeHeight: 1.8, fov: 78 });
    expect(replay.frameAt(1000, 1.7, false)?.motion?.event).toBeNull();
    expect(replay.viewAt(1050).ball).toBeNull();
    expect(replay.viewAt(1300).feet?.z).toBeCloseTo(-12.2);
    expect(replay.frameAt(1470, 1.7, false)?.motion?.event?.index).toBe(1);
    expect(replay.frameAt(1470, 1.7, false)?.motion?.hand).toBe('right');
    const changed = { ...point, shots: point.shots.map((s, i) => i === 1 ? { ...s, opponentM: [5, -10] as const } : s) };
    expect(reconstruct(data, changed, 'A', null, settings).frameAt(900, 1.7, true))
      .toEqual(replay.frameAt(900, 1.7, true));
  });

  it('closes only the short residual of an observed rebound at an aligned return', () => {
    const [first, second] = reconstruct(data, point, 'A').hits;
    const tail = { ...first, samples: [...first.samples!, [1400, 1.31, 1.03, 11.1], [1450, 1.31, 1.03, 11.75]] as Sample[] };
    expect(ballAt(originalFlight(tail, second), 1460).evidence).toBe('rebound');
    const jump = { ...tail, samples: [...tail.samples.slice(0, -1), [1450, 1.31, 1.03, 9.65]] as Sample[] };
    expect(ballAt(originalFlight(jump, second), 1460).ball).toBeNull();
  });
});

describe('large private output', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('keeps short offline renders independent of a pending browser file', async () => {
    const storage = { getDirectory: vi.fn(), estimate: vi.fn(async () => ({ quota: 1e9 })) };
    vi.stubGlobal('navigator', { storage });
    const short = { ...exportPlan(data, selection), bytes: 32 * 1024 * 1024 };
    await expect(scratchMovie(short, 'avc', new AbortController().signal)).resolves.toBeUndefined();
    await expect(scratchMovie(short, 'avc', AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
    expect(storage.estimate).not.toHaveBeenCalled();
    expect(storage.getDirectory).not.toHaveBeenCalled();
  });

  it('supports the complete selection beyond 256 MB without splitting or buffering the movie', async () => {
    const handle = { kind: 'file' };
    const root = { getFileHandle: vi.fn(async () => handle), removeEntry: vi.fn(async () => undefined) };
    const storage = { getDirectory: async () => root, estimate: async () => ({ quota: 1e9, usage: 0 }) };
    vi.stubGlobal('navigator', { storage });
    const plan = { ...exportPlan(data, selection), bytes: 550e6 };
    const job = await scratchMovie(plan, 'avc', new AbortController().signal);
    expect(job?.destination).toMatchObject({ handle, codec: 'avc' });
    await job?.remove();
    expect(root.removeEntry).toHaveBeenCalledWith(expect.stringMatching(/^tenmulate-movie-.*\.mp4$/));
    storage.estimate = async () => ({ quota: 600e6, usage: 200e6 });
    await expect(scratchMovie(plan, 'avc', new AbortController().signal)).rejects.toThrow(/storage/);
    storage.estimate = async () => ({ quota: 600e6, usage: 599.9e6 });
    await expect(scratchMovie({ ...plan, bytes: 1e6 }, 'avc', new AbortController().signal)).resolves.toBeUndefined();
  });
});
