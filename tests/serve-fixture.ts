import { project, COURT } from '../src/video-comparison/speed/geometry';
import { newServeSetup, type SpeedInput } from '../src/video-comparison/speed/types';

// Independent pinhole camera: 1280 × 720, 700 px focal length, looking from
// (0, -14, 10) toward (0, 12, 0). No reconstruction/calibration code builds P.
export function fixture(reverse = false): SpeedInput {
  const length = Math.hypot(26, 10),
    c = 26 / length,
    s = 10 / length;
  const depth = 14 * c + 10 * s;
  const p = [
    [700 / 1280, 0.5 * c, -0.5 * s, 0.5 * depth],
    [
      0,
      (-700 / 720) * s + 0.5 * c,
      (-700 / 720) * c - 0.5 * s,
      (-700 / 720) * (14 * s - 10 * c) + 0.5 * depth
    ],
    [0, c, -s, depth]
  ];
  const setup = newServeSetup(),
    pair = (y: number, z = 0, x = COURT.halfWidth) =>
      [project(p, [-x, y, z]), project(p, [x, y, z])] as const;
  setup.lines = {
    near: { points: [...pair(0)], frame: 0, pixelFloor: 1 },
    far: { points: [...pair(COURT.length)], frame: 1, pixelFloor: 1 },
    service: { points: [...pair(COURT.farService)], frame: 2, pixelFloor: 1 },
    netA: {
      points: [project(p, [-6.399, COURT.net, COURT.postHeight]), project(p, [-6.399, COURT.net, 0])],
      frame: 3,
      pixelFloor: 1
    },
    netB: {
      points: [project(p, [6.399, COURT.net, COURT.postHeight]), project(p, [6.399, COURT.net, 0])],
      frame: 4,
      pixelFloor: 1
    },
    netCenter: {
      points: [project(p, [0, COURT.net, COURT.centerHeight]), project(p, [0, COURT.net, 0])],
      frame: 5,
      pixelFloor: 1
    }
  };
  setup.contactDepth = 0.4;
  setup.servingEnd = reverse ? 'far' : 'near';
  const contact = [-1, reverse ? 23.37 : 0.4, 2.6],
    bounce = [1, reverse ? 3.77 : 20, COURT.ballRadius];
  setup.contact = { ...project(p, contact), frame: 10, radius: 0 };
  setup.bounce = { ...project(p, bounce), frame: 43, radius: 0 };
  return {
    setup,
    width: 1280,
    height: 720,
    contact: 10,
    start: 0,
    end: 89,
    index: {
      timestamps: Float64Array.from({ length: 90 }, (_, i) => i / 60),
      end: 1.5,
      fps: 60,
      variable: false
    }
  };
}
