import type { FrameIndex } from '../timeline';
import { COURT } from './courtControls';
import { projectImage } from './lens';
import type { Camera, CameraMotion, CourtAnchor, CourtLines, ServeSetup } from './types';

export const mappingLines = (s: ServeSetup, anchor: CourtAnchor): CourtLines =>
  anchor === 'second' ? (s.motion?.lines ?? {}) : s.lines;

export const forAnchor = (s: ServeSetup, anchor: CourtAnchor): ServeSetup =>
  anchor === 'first' ? s : { ...s, lines: mappingLines(s, anchor) };

export function mappingFrames(s: ServeSetup, anchor: CourtAnchor) {
  return [...new Set(Object.values(mappingLines(s, anchor)).map((mark) => mark!.frame))];
}

/** Saved line timestamps always win. An unmarked set follows its ball frame
 * until the user picks a different reference picture. */
export function mappingFrame(s: ServeSetup, anchor: CourtAnchor) {
  const frames = mappingFrames(s, anchor);
  if (frames.length) return frames.length === 1 ? frames[0] : undefined;
  return anchor === 'first'
    ? (s.motion?.firstFrame ?? s.contact?.frame)
    : (s.motion?.secondFrame ?? s.bounce?.frame);
}

export function mappingIssue(s: ServeSetup, index: FrameIndex): string | undefined {
  if (!s.motion?.enabled) return;
  const a = mappingFrame(s, 'first'),
    b = mappingFrame(s, 'second');
  if (mappingFrames(s, 'first').length > 1 || mappingFrames(s, 'second').length > 1)
    return 'Each mapping must use one picture. Choose a reference frame and redraw lines from other frames.';
  if (!s.contact || !s.bounce) return 'Mark contact and the first bounce before mapping a moving camera.';
  return referenceSpacing(index.timestamps, s.contact.frame, s.bounce.frame, a, b);
}

function referenceSpacing(
  time: FrameIndex['timestamps'],
  hit: number,
  land: number,
  a: number | undefined,
  b: number | undefined
) {
  if (
    a === undefined ||
    b === undefined ||
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    a < hit ||
    b > land ||
    a >= b ||
    !(time[b] > time[a])
  )
    return 'Choose two different frames in order from contact to bounce.';
  if (time[b] - time[a] < (time[land] - time[hit]) * 0.25 - 1e-9)
    return 'The reference frames are too close. Space them at least a quarter of the flight apart.';
}

/** Check a replacement before clearing any lines. If an older reference
 * is unusable after an endpoint change, allow repairing either set first. */
export function proposedReferenceIssue(s: ServeSetup, index: FrameIndex, anchor: CourtAnchor, frame: number) {
  if (!s.contact || !s.bounce) return mappingIssue(s, index);
  const hit = s.contact.frame,
    land = s.bounce.frame,
    time = index.timestamps;
  if (anchor === 'first') {
    const other = mappingFrame(s, 'second');
    return referenceSpacing(
      time,
      hit,
      land,
      frame,
      referenceSpacing(time, hit, land, hit, other) ? land : other
    );
  }
  const other = mappingFrame(s, 'first');
  return referenceSpacing(
    time,
    hit,
    land,
    referenceSpacing(time, hit, land, other, land) ? hit : other,
    frame
  );
}

// A 3×4 camera is homogeneous. Full DLT and sparse pinhole fits may have
// completely different scales. Align their depth at the centre of the net
// before interpolating all three rows, including the elevated-ball terms.
const scale = (p: number[][]) => p[2][1] * COURT.net + p[2][3];

export function normalizedRows(camera: Camera) {
  const z = scale(camera.p);
  return camera.p.map((row) => row.map((x) => x / z));
}

export function cameraAt(first: Camera, motion: CameraMotion | undefined, fraction: number): Camera {
  if (!motion || fraction === motion.firstFraction) return first;
  if (fraction === motion.secondFraction) return motion.second;
  const second = motion.second;
  const mix = (fraction - motion.firstFraction) / (motion.secondFraction - motion.firstFraction);
  const a = (1 - mix) / scale(first.p),
    b = mix / scale(second.p);
  const p = first.p.map((row, i) => row.map((x, j) => a * x + b * second.p[i][j]));
  return { ...first, p };
}

export function cameraMotion(
  s: ServeSetup,
  index: FrameIndex,
  width: number,
  height: number,
  first: Camera,
  second: Camera
): CameraMotion {
  const issue = mappingIssue(s, index);
  if (issue) throw new Error(issue);
  const firstFrame = mappingFrame(s, 'first')!,
    secondFrame = mappingFrame(s, 'second')!;
  const t = index.timestamps,
    start = t[s.contact!.frame],
    end = t[s.bounce!.frame];
  if (!(scale(first.p) > 1e-6 && scale(second.p) > 1e-6 && end > start))
    throw new Error('The two court mappings disagree. Check the framing and line labels.');
  const referenceDriftPixels = landmarkShift(first, second, width, height);
  const motion: CameraMotion = {
    method: 'two-frame',
    firstFrame,
    secondFrame,
    second,
    firstFraction: (t[firstFrame] - start) / (end - start),
    secondFraction: (t[secondFrame] - start) / (end - start),
    extrapolated: firstFrame !== s.contact!.frame || secondFrame !== s.bounce!.frame,
    referenceDriftPixels,
    withinMarkError: referenceDriftPixels <= Math.hypot(first.pixelError, second.pixelError),
    driftPixels: referenceDriftPixels
  };
  // Compare fixed landmarks over the entire estimated movement, including
  // any extrapolated ends. Two frames cannot compensate a cut or a large pan.
  if (motion.extrapolated) {
    motion.driftPixels = landmarkShift(cameraAt(first, motion, 0), cameraAt(first, motion, 1), width, height);
  }
  if (
    !Number.isFinite(motion.driftPixels + referenceDriftPixels) ||
    motion.driftPixels > 0.2 * Math.hypot(width, height)
  )
    throw new Error('The two court mappings disagree. Check the framing and line labels.');
  return motion;
}

function landmarkShift(from: Camera, to: Camera, width: number, height: number) {
  let sum = 0;
  for (const y of [COURT.nearService, COURT.net, COURT.farService]) {
    for (const x of [-COURT.halfWidth, 0, COURT.halfWidth]) {
      const a = projectImage(from, [x, y, 0]),
        b = projectImage(to, [x, y, 0]);
      sum += ((a.x - b.x) * width) ** 2 + ((a.y - b.y) * height) ** 2;
    }
  }
  return Math.sqrt(sum / 9);
}
