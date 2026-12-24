import { describe, expect, it } from 'vitest';
import { proposedReferenceIssue } from '../src/video-comparison/speed/cameraMotion';
import { streakDetailCrop, markingBounds, markingToSource, markingToSurface, applyServeMark, type ServeMark } from '../src/video-comparison/speed/marking';
import { FULL_CROP } from '../src/video-comparison/crop';
import { correctLens } from '../src/video-comparison/speed/lens';
import { newServeSetup } from '../src/video-comparison/speed/types';
import type { ComparisonClip } from '../src/video-comparison/types';

const clip: ComparisonClip = {
  id: 'clip',
  name: 'serve.mp4',
  file: new File([], 'serve.mp4'),
  url: 'blob:local',
  width: 400,
  thumbnails: [],
  frame: 40,
  speed: 1,
  contact: 30,
  trim: { start: 20, end: 80 },
  index: { timestamps: Float64Array.from({ length: 100 }, (_, i) => i / 60), fps: 60, end: 100 / 60, variable: false }
};
const mark = (frame: number): ServeMark => ({ points: [{ x: 0.3, y: 0.4 }], frame, radius: 0.5, pixelFloor: 1.25 });

describe('serve marking dialog data boundaries', () => {
  it('inherits the card excerpt for court and ball marks, with stricter bounds for the flight', () => {
    const setup = newServeSetup();
    setup.bounce = { frame: 60, x: 0.5, y: 0.6, radius: 2 };
    expect(markingBounds(clip, setup, 'near')).toEqual({ start: 20, end: 80 });
    expect(markingBounds(clip, setup, 'netCenter')).toEqual({ start: 20, end: 80 });
    expect(markingBounds({ ...clip, trim: undefined }, setup, 'near')).toEqual({ start: 0, end: 99 });
    expect(markingBounds(clip, setup, 'contact')).toEqual({ start: 20, end: 80 });
    expect(markingBounds(clip, setup, 'bounce')).toEqual({ start: 31, end: 80 });
    expect(markingBounds(clip, setup, 'flight')).toEqual({ start: 31, end: 59 });
    expect(markingBounds({ ...clip, contact: null }, setup, 'contact')).toEqual({ start: 20, end: 80 });
    expect(markingBounds({ ...clip, contact: null }, setup, 'bounce')).toBeNull();
    expect(markingBounds({ ...clip, contact: 60 }, setup, 'flight')).toBeNull();
  });
  it('revising contact keeps valid observations and clears a bounce that now precedes impact', () => {
    const setup = newServeSetup();
    setup.bounce = { frame: 60, x: 0.5, y: 0.6, radius: 2 };
    setup.flight = [35, 45, 55].map((frame) => ({ frame, x: 0.4, y: 0.5, radius: 2 }));
    const next = applyServeMark(setup, 'contact', mark(40));
    expect(next.contact).toEqual({ frame: 40, x: 0.3, y: 0.4, radius: 1.25 });
    expect(next.flight.map((p) => p.frame)).toEqual([45, 55]);
    expect(next.bounce).toEqual(setup.bounce);
    const later = applyServeMark(next, 'contact', mark(65));
    expect(later.bounce).toBeUndefined();
    expect(later.flight).toEqual([]);
    expect(setup.flight).toHaveLength(3);
    expect(setup.contact).toBeUndefined();
  });
  it('keeps unrelated annotations and frame-specific line precision when saving a court draft', () => {
    const setup = newServeSetup();
    setup.contact = { frame: 30, x: 0.2, y: 0.3, radius: 2 };
    const line = {
      ...mark(5),
      points: [
        { x: 0.2, y: 0.8 },
        { x: 0.9, y: 0.8 }
      ]
    };
    const next = applyServeMark(setup, 'near', line);
    expect(next.lines.near).toEqual({ points: line.points, frame: 5, pixelFloor: 1.25 });
    expect(next.contact).toBe(setup.contact);
    expect(setup.lines.near).toBeUndefined();
  });
  it('replaces a flight observation at the same frame and removes checks beyond a revised bounce', () => {
    const setup = newServeSetup();
    setup.contact = { frame: 30, x: 0.2, y: 0.3, radius: 2 };
    setup.flight = [40, 50, 60].map((frame) => ({ frame, x: 0.4, y: 0.5, radius: 2 }));
    const revised = applyServeMark(setup, 'flight', mark(50));
    expect(revised.flight.map((p) => p.frame)).toEqual([40, 50, 60]);
    expect(revised.flight[1].x).toBe(0.3);
    expect(applyServeMark(revised, 'bounce', mark(50)).flight.map((p) => p.frame)).toEqual([40]);
  });
});

describe('cropped measurement coordinates', () => {
  const crop = { x: 0.15, y: 0.2, width: 0.4, height: 0.6 };
  it('stores positions in the original image, not the crop or mirrored display', () => {
    const original = markingToSource({ x: 0.25, y: 0.75 }, crop, false, 0, 1920, 1080);
    expect(original.x).toBeCloseTo(0.25, 12);
    expect(original.y).toBeCloseTo(0.65, 12);
    const mirrored = markingToSource({ x: 0.25, y: 0.75 }, crop, true, 0, 1920, 1080);
    expect(mirrored.x).toBeCloseTo(0.45, 12);
    expect(mirrored.y).toBeCloseTo(0.65, 12);
    // Removing the crop must reveal the same observation at its source position.
    expect(markingToSurface(mirrored, FULL_CROP, false, 0, 1920, 1080)).toEqual(mirrored);
  });

  it.each([false, true])('keeps pins, keyboard aim and magnifier coordinates aligned with mirror=%s', (mirrored) => {
    for (const lens of [-0.5, 0, 0.5]) {
      for (const [width, height] of [[1920, 1080], [1080, 1920]]) {
        for (const point of [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0.3, y: 0.7 }]) {
          const source = markingToSource(point, crop, mirrored, lens, width, height);
          const visible = markingToSurface(source, crop, mirrored, lens, width, height);
          expect(visible.x).toBeCloseTo(point.x, 9);
          expect(visible.y).toBeCloseTo(point.y, 9);
          const corrected = correctLens(source, lens, width, height);
          expect(corrected.x).toBeCloseTo(crop.x + (mirrored ? 1 - point.x : point.x) * crop.width, 9);
          expect(corrected.y).toBeCloseTo(crop.y + point.y * crop.height, 9);
        }
      }
    }
  });
});

describe('two-frame serve annotation ownership', () => {
  const setup = () => {
    const s = applyServeMark(applyServeMark(newServeSetup(), 'contact', mark(30)), 'bounce', mark(60));
    s.motion = { enabled: true, lines: {} };
    return s;
  };
  const line = (f: number) => ({ ...mark(f), points: [{ x: .1, y: .5 }, { x: .8, y: .55 }] });
  it('locks the streak to contact, keeps the bounce and drops the streak when contact moves', () => {
    const s = setup();
    expect(markingBounds(clip, s, 'streak')).toEqual({ start: 30, end: 30 });
    expect(markingBounds({ ...clip, contact: 31 }, s, 'streak')).toBeNull();
    expect(applyServeMark(s, 'streak', mark(31)).streak).toBeUndefined();
    const next = applyServeMark(s, 'streak', mark(30));
    expect(next.bounce).toBe(s.bounce);
    expect(next.streak?.radius).toBe(1.25);
    expect(applyServeMark(next, 'contact', mark(31)).streak).toBeUndefined();
  });
  it('uses the contact and bounce pictures by default and partitions lines on reframe', () => {
    const s = setup();
    expect(markingBounds(clip, s, 'near')).toEqual({ start: 30, end: 30 });
    expect(markingBounds(clip, s, 'near', 'second')).toEqual({ start: 60, end: 60 });
    expect(markingBounds(clip, s, 'courtFrame', 'second')).toEqual({ start: 31, end: 60 });
    const a = applyServeMark(s, 'near', line(30));
    const b = applyServeMark(a, 'near', line(60), 'second');
    expect(b.lines.near?.frame).toBe(30);
    expect(b.motion?.lines.near?.frame).toBe(60);
    const c = applyServeMark(b, 'courtFrame', mark(52), 'second');
    expect(c.motion?.lines).toEqual({});
    expect(c.lines).toBe(a.lines);
    expect(markingBounds(clip, c, 'near', 'second')).toEqual({ start: 52, end: 52 });
    expect(applyServeMark(c, 'far', line(60), 'second').motion?.lines).toEqual({});
    expect(b.motion?.secondFrame).toBeUndefined();
    expect(applyServeMark(c, 'near', line(52), 'second').motion?.lines.near?.frame).toBe(52);
  });
  it('checks elapsed time before the user replaces an existing mapping', () => {
    const s = applyServeMark(setup(), 'courtFrame', mark(52), 'second');
    const index = clip.index!;
    // A quarter of the total PTS span is 7.5 frames at 60 fps.
    expect(proposedReferenceIssue(s, index, 'first', 44)).toBeUndefined();
    expect(proposedReferenceIssue(s, index, 'first', 45)).toMatch(/too close/);
    expect(proposedReferenceIssue(s, index, 'first', 54)).toMatch(/in order/);
    const changed = applyServeMark(s, 'courtFrame', mark(44));
    expect(proposedReferenceIssue(changed, index, 'second', 51)).toMatch(/too close/);
    expect(proposedReferenceIssue(changed, index, 'second', 52)).toBeUndefined();
    const t = index.timestamps.slice();
    t[51] += 0.015;
    expect(proposedReferenceIssue(changed, { ...index, timestamps: t }, 'second', 51)).toBeUndefined();
    // Editing the hit or bounce can leave either anchor outside its valid range.
    const older = applyServeMark(changed, 'bounce', mark(41));
    expect(proposedReferenceIssue(older, index, 'second', 41)).toBeUndefined();
    expect(proposedReferenceIssue(older, index, 'first', 30)).toBeUndefined();
    expect(s.motion!.secondFrame).toBe(52);
  });

  it('keeps same-frame marks when switching a mixed fixed set to two pictures', () => {
    const s = setup();
    s.motion!.enabled = false;
    const fixed = applyServeMark(applyServeMark(s, 'near', line(31)), 'far', line(36));
    fixed.motion!.enabled = true;
    expect(markingBounds(clip, fixed, 'far')).toBeNull();
    const grouped = applyServeMark(fixed, 'courtFrame', mark(31));
    expect(Object.keys(grouped.lines)).toEqual(['near']);
    expect(markingBounds(clip, grouped, 'far')).toEqual({ start: 31, end: 31 });
  });
});

describe('contact detail on a small display', () => {
  it.each([[1280, 720, 0.62], [720, 1280, 1.8], [3840, 2160, 1.45]])(
    'preserves original coordinates and the display crop at %i by %i', (w, h, aspect) => {
      const crop = { x: 0.1, y: 0.12, width: 0.8, height: 0.7 };
      for (const lens of [-0.4, 0, 0.55]) for (const mirror of [false, true]) {
        for (const pos of [{ x: 0.55, y: 0.45 }, { x: 0.001, y: 0.1 }, { x: .98, y: .996 }]) {
          const detail = streakDetailCrop(crop, pos, lens, w, h, aspect);
          expect(detail.width).toBeLessThan(crop.width);
          expect(detail.height).toBeLessThanOrEqual(crop.height);
          const point = markingToSurface(pos, detail, mirror, lens, w, h);
          for (const v of [point.x, point.y]) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(1);
          }
          const saved = markingToSource(point, detail, mirror, lens, w, h);
          expect(saved.x).toBeCloseTo(pos.x, 6);
          expect(saved.y).toBeCloseTo(pos.y, 6);
        }
      }
      expect(crop).toEqual({ x: 0.1, y: 0.12, width: 0.8, height: 0.7 });
    }
  );
});
