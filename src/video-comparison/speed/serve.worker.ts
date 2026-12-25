import { detectServe, type ServeSuggestion } from './serveDetection';
import { ServeMotion } from './serveMotion';
import { calibrate } from './geometry';
import { detectCourt } from './courtDetection';
import { missingCourtLines, reviewableCourtLines } from './courtDrafts';
import { FULL_CROP, type CropRect } from '../crop';
import type { Camera, CourtLines, ServeSetup } from './types';

type Input = { frame: number; time: number; image: ImageData };
type ScanOptions = { width: number; height: number; setup: ServeSetup; crop: CropRect; focus: number };
export type Request = { kind: 'frame'; sample: Input; options?: ScanOptions } | { kind: 'finish' };
export type ScanResult = { serve: ServeSuggestion; court?: { frame: number; lines: CourtLines } };
export type Reply = { error?: boolean; result?: ScanResult; needsCourt?: boolean };

let motion: ServeMotion, options: ScanOptions, camera: Camera | undefined, court: ScanResult['court'];
function projection(setup: ServeSetup) {
  try {
    return calibrate(setup, options.width, options.height);
  } catch {
    return undefined;
  }
}

// A map constrains which end is serving and which spots could be the
// toss and the first impact. Nothing here changes a saved court reference.
function start(input: Input, init: ScanOptions) {
  options = init;
  const { image } = input,
    { setup } = init;
  motion = new ServeMotion(image.width, image.height);
  camera = projection(setup);
  if (!camera) map(input);
}

function map({ image, frame }: Input) {
  const { setup, width, height, crop } = options;
  if (setup.lens || setup.motion?.enabled) return;
  const floor = Math.ceil(2 * Math.max(width / image.width, height / image.height));
  const found = detectCourt(image);
  const lines = reviewableCourtLines(found, frame, FULL_CROP, 0, width, height, floor);
  const visible = reviewableCourtLines(found, frame, crop, 0, width, height, floor);
  const additions = missingCourtLines(lines, setup.lines, setup.netSupports === 'doubles');
  const fitted = projection({ ...setup, lines: { ...setup.lines, ...additions } });
  if (camera && fitted?.quality !== 'good') return;
  camera = fitted;
  court = Object.keys(visible).length ? { frame, lines: visible } : undefined;
}

self.onmessage = ({ data }: MessageEvent<Request>) => {
  try {
    const reply: Reply = {};
    if (data.kind === 'frame') {
      if (data.options) start(data.sample, data.options);
      const { frame, time, image } = data.sample;
      // Retry once after a transition, title or occlusion on the first frame.
      if (
        camera?.quality !== 'good' &&
        motion.observations.length === 46 &&
        !Object.keys(options.setup.lines).length
      )
        map(data.sample);
      motion.add(frame, time, image);
    } else {
      const { setup, focus, width } = options;
      const view = { width: motion.width, height: motion.height, contactDepth: setup.contactDepth, camera };
      reply.needsCourt = !camera;
      const serve = detectServe(motion.observations, view, focus, width, setup.slowdown);
      if (serve) reply.result = { serve, court };
    }
    self.postMessage(reply);
  } catch {
    self.postMessage({ error: true });
  }
};
