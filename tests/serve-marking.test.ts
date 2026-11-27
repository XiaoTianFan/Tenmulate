import { describe, expect, it } from 'vitest';
import { markingBounds, markingToSource, markingToSurface, applyServeMark, type ServeMark } from '../src/video-comparison/speed/marking';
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
