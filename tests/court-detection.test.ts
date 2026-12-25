import { describe, expect, it } from 'vitest';
import { netPost } from '../src/video-comparison/speed/courtPosts';
import { detectCourt } from '../src/video-comparison/speed/courtDetection';
import { closestEnd, reviewableCourtLines } from '../src/video-comparison/speed/courtDrafts';
import { applyServeMark, markingToSurface } from '../src/video-comparison/speed/marking';
import { calibrate } from '../src/video-comparison/speed/geometry';
import { FULL_CROP } from '../src/video-comparison/crop';
import { newServeSetup, type Line, type Point } from '../src/video-comparison/speed/types';

// Rasterise an independent pinhole view. The ground truth is evaluated at
// true intersections, including the inside singles corners on a doubles court.
function scene({ dx = 0, roll = 0, doubles = true, noisy = false, blank = false, cover = false } = {}) {
  const width = 800,
    height = 450,
    data = new Uint8ClampedArray(width * height * 4);
  const view = (x: number, y: number, z = 0) => {
    // Eye 6 m behind and 3 m above the baseline. Positive Z is up.
    const depth = (y + 6) * Math.cos(0.205) + (3 - z) * Math.sin(0.205);
    const xx = (390 * x) / depth,
      yy = (390 * ((3 - z) * Math.cos(0.205) - (y + 6) * Math.sin(0.205))) / depth;
    return {
      x: width / 2 + dx + xx * Math.cos(roll) - yy * Math.sin(roll),
      y: height / 2 + yy * Math.cos(roll) + xx * Math.sin(roll)
    };
  };
  let seed = 12;
  const put = (x: number, y: number, value: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = 4 * (x + width * y);
    data[i] = value;
    data[i + 1] = value + 10;
    data[i + 2] = value + 25;
    data[i + 3] = 255;
  };
  function paint(a: Point, b: Point, weight = 1) {
    const n = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) * 2);
    for (let i = 0; i <= n; i++) {
      const x = Math.floor(a.x + ((b.x - a.x) * i) / n),
        y = Math.floor(a.y + ((b.y - a.y) * i) / n);
      for (let j = 0; j < weight; j++) put(x, y + j, 218);
    }
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      seed = (seed * 16807) % 2147483647;
      put(x, y, 40 + (noisy ? seed % 14 : 0));
    }
  if (!blank) {
    const edge = doubles ? 5.485 : 4.115;
    for (const x of doubles ? [-5.485, -4.115, 4.115, 5.485] : [-4.115, 4.115])
      paint(view(x, 0), view(x, 23.77));
    for (const y of [0, 23.77]) paint(view(-edge, y), view(edge, y), 2);
    for (const y of [5.485, 18.285]) paint(view(-4.115, y), view(4.115, y));
    paint(view(0, 5.485), view(0, 18.285));
    paint(view(-6.399, 11.885, 0.914), view(6.399, 11.885, 0.914), 2);
    paint(view(0, 11.885), view(0, 11.885, 0.914));
    if (cover) {
      const p = view(4.115, 5.485);
      for (let y = Math.floor(p.y) - 36; y < p.y + 18; y++)
        for (let x = Math.floor(p.x) - 35; x < p.x + 15; x++) put(x, y, 12);
    }
  }
  if (noisy) {
    // Scoreboard and strong single-sided edges.
    for (let y = 55; y < 90; y += 6) paint({ x: 20, y }, { x: 170, y });
    paint({ x: 18, y: 118 }, { x: 734, y: 114 });
  }
  return { image: { data, width, height } as ImageData, view };
}

describe('local court suggestions', () => {
  it.each([{ roll: 0 }, { roll: 0.047, noisy: true }, { roll: -0.027, doubles: false }])(
    'identifies singles intersections, the centre and the net in %o',
    (options) => {
      const { image, view } = scene(options);
      const lines = detectCourt(image);
      const across = (depth: number): Line => [view(-4.115, depth), view(4.115, depth)];
      const expected = {
        near: across(0),
        nearService: across(5.485),
        service: across(18.285),
        far: across(23.77),
        nearCenter: [view(0, 5.485), view(0, 11.885)],
        netCenter: [view(0, 11.885, 0.914), view(0, 11.885)]
      };
      for (const [key, ends] of Object.entries(expected)) {
        const line = lines[key as keyof typeof expected];
        expect(line, key).toBeDefined();
        ends.forEach((end, i) => {
          const p = line!.points[i];
          expect(Math.hypot(p.x * image.width - end.x, p.y * image.height - end.y), key).toBeLessThan(3.5);
        });
      }
      const marks = reviewableCourtLines(lines, 0, FULL_CROP, 0, image.width, image.height, 2);
      const camera = calibrate({ ...newServeSetup(), lines: marks }, image.width, image.height);
      expect(camera.quality).toBe('good');
    }
  );
  it('does not give a cropped corner or occluded service end a full span', () => {
    const { image } = scene({ dx: 185, cover: true });
    const marks = detectCourt(image);
    expect(marks.near).toBeUndefined();
    expect(marks.nearService?.span).toBe('half');
    expect(marks.far).toBeDefined();
  });
  it('checks both ends of a post and the tape before adding a net support', () => {
    const width = 240,
      height = 160,
      grey = new Uint8Array(width * height).fill(125);
    const paint = { width, height, grey, mask: new Uint8Array(), ridges: [] };
    const foot = { x: 60, y: 115 };
    for (let y = 65; y <= 115; y++) for (let x = 58; x <= 62; x++) grey[y * width + x] = 24;
    expect(netPost(paint, foot, 50, 0, 1)).toBeUndefined();
    for (let x = 63; x < 170; x++) {
      grey[65 * width + x] = grey[66 * width + x] = 240;
      grey[115 * width + x] = 23;
    }
    const post = netPost(paint, foot, 50, 0, 1);
    expect(post).toBeDefined();
    expect(post![0].y).toBeCloseTo(65, 0);
    expect(post![1].y).toBe(115);
    expect(netPost(paint, foot, 50, 0, -1)).toBeUndefined();
  });
  it('declines blank and unrelated frames', () => {
    expect(detectCourt(scene({ blank: true }).image)).toEqual({});
    expect(detectCourt(scene({ blank: true, noisy: true }).image)).toEqual({});
  });
});

describe('line review', () => {
  const near: Line = [
    { x: 0.15, y: 0.85 },
    { x: 0.95, y: 0.88 }
  ];
  const far: Line = [
    { x: 0.38, y: 0.33 },
    { x: 0.64, y: 0.34 }
  ];
  it('keeps visible pairs only and applies the corrected full-frame transform exactly once', () => {
    const crop = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
    const lines = reviewableCourtLines(
      { near: { points: near }, far: { points: far, span: 'half' } },
      9,
      crop,
      0.32,
      1920,
      1080,
      3
    );
    expect(lines.near).toBeUndefined();
    expect(lines.far).toMatchObject({ frame: 9, pixelFloor: 3, span: 'half' });
    const p = markingToSurface(lines.far!.points[0], crop, true, 0.32, 1920, 1080);
    expect(p.x).toBeCloseTo(1 - (far[0].x - crop.x) / crop.width, 6);
    expect(p.y).toBeCloseTo((far[0].y - crop.y) / crop.height, 6);
  });
  it('selects in display pixels and respects the active end at a shared intersection', () => {
    const a: Line = [
      { x: 0.3, y: 0.4 },
      { x: 0.5, y: 0.6 }
    ];
    const b: Line = [a[1], { x: 0.6, y: 0.58 }];
    expect(closestEnd({ near: a, service: b }, 'service', a[1], 400, 200)).toMatchObject({
      kind: 'service',
      index: 0
    });
    // Even a touch on the neighbouring line's other end can only
    // update an endpoint on the selected line.
    expect(closestEnd({ near: a, service: b }, 'near', b[1], 340, 180)).toMatchObject({
      kind: 'near',
      index: 1
    });
    expect(closestEnd({ service: b }, 'near', b[0], 340, 180)).toBeUndefined();
    expect(closestEnd({ near: a }, 'near', { x: 0.36, y: 0.6 }, 500, 100)).toMatchObject({
      kind: 'near',
      index: 0
    });
  });
  it('adds only new reviewed lines from this frame and protects the other reference', () => {
    const setup = newServeSetup();
    const old = { frame: 10, pixelFloor: 2, points: near };
    setup.lines.near = old;
    setup.motion = {
      enabled: true,
      firstFrame: 10,
      secondFrame: 30,
      lines: { far: { ...old, frame: 30, points: far } }
    };
    const mark = {
      frame: 10,
      points: [],
      radius: 0,
      pixelFloor: 1,
      newLines: {
        far: { ...old, points: far },
        near: { ...old, points: far },
        nearService: { ...old, frame: 11 }
      }
    };
    const next = applyServeMark(setup, 'nearService', mark);
    expect(next.lines).toEqual({ near: old, far: mark.newLines.far });
    expect(next.motion).toBe(setup.motion);
    expect(applyServeMark(setup, 'near', mark, 'second')).toEqual(setup);
    expect(setup.lines).toEqual({ near: old });
  });
});
