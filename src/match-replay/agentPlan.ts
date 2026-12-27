import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import type { EnvironmentConfiguration } from '../domain/environment';
import { renderVenues, type RenderVenue } from './replayEnvironment';
import { attentionKeys, defaultMovement, movementKeys, trackingMax, type EyeSettings } from './camera';
import { actors, cuts, strokes, type Edit } from './cuts';
import { exportPlan, REPLAY_WIDTHS, type ExportSelection } from './exportPlan';
import { replayView, type LocalCues } from './reviewCues';
import { homeOrbit, lensLimits, parisHomeOrbit, type Orbit } from './orbit';

// The optional opening serve changes the displayed shot number. Keep the
// stable file IDs and exact output clock for every contact, including cuts.
function contactIndex(view: ReturnType<typeof replayView>, plan: ReturnType<typeof exportPlan>,
  first: number, last: number, cues?: LocalCues) {
  let clip = 0;
  const result = [];
  for (let i = first; i <= last; i++) {
    const point = view.data.points[i];
    const local = cues?.data.points[i]?.opening?.shot.shotId;
    for (const [j, shot] of point.shots.entries()) {
      const { tMs, shotId } = shot;
      while (clip < plan.segments.length && plan.segments[clip].endMs <= tMs) clip++;
      const segment = plan.segments[clip];
      const kept = segment?.point === i && segment.startMs <= tMs;
      let frame = null;
      if (kept) {
        const tick = Math.min(segment.count - 1, Math.round((tMs - segment.startMs) * plan.fps / (1000 * plan.speed)));
        if (segment.contacts.get(tick) === tMs) frame = segment.firstFrame + tick;
      }
      result.push({ point: i + 1, pointId: point.pointId, shot: j + 1, shotId, tMs,
        origin: local === shotId ? 'opening' : 'analysis', clip: kept ? clip + 1 : null, frame });
    }
  }
  return result;
}

type Options = Edit & Pick<ExportSelection, 'width' | 'fps' | 'viewer' | 'first' | 'last' | 'guide' | 'audio'> & {
  camera: EyeSettings; venue?: RenderVenue; videoBelow?: boolean; layout: 'pov' | 'comparison' | 'court' | 'court-comparison' | 'diagram'; orbit?: Orbit; retainTiming?: boolean;
};

function between(number: number, low: number, high: number) {
  return Number.isFinite(number) && number >= low && number <= high;
}
function whole(number: number, low: number, high: number) {
  return Number.isInteger(number) && between(number, low, high);
}
export function onlyKeys(value: unknown, allowed: string) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(k => allowed.split(' ').includes(k));
}

export function validOrbit(orbit: Orbit) {
  return onlyKeys(orbit, 'x z azimuth elevation radius fov') &&
    (orbit.fov === undefined || between(orbit.fov, lensLimits.min, lensLimits.max)) &&
    between(orbit.x, -9, 9) && between(orbit.z, -18, 18) && between(orbit.azimuth, -180, 180) &&
    between(orbit.elevation, 1, 86) && between(orbit.radius, 1.5, 29);
}
const eyeKeys = ['height', 'setback', 'fov', 'tracking', ...attentionKeys, ...movementKeys].join(' ');
export function validEye(camera: EyeSettings) {
  return onlyKeys(camera, eyeKeys) &&
    between(camera.height, 1.1, 2.3) && between(camera.setback, 0, 2.5) &&
    (camera.fov === 0 || between(camera.fov, 50, 135)) && between(camera.tracking, 0, trackingMax) &&
    attentionKeys.every(k => camera[k] === undefined || between(camera[k]!, 0, 2)) &&
    movementKeys.every(k => camera[k] === undefined || between(camera[k]!, 0, 1));
}
export function validCut({ cut, speed, leadMs, tailMs, minShots, actor, stroke }: Edit) {
  return cuts.includes(cut) && between(speed, .25, 2) && whole(leadMs, 0, 10000) && whole(tailMs, 0, 10000) &&
    whole(minShots, 1, 512) && actors.includes(actor) && strokes.includes(stroke) &&
    (cut === 'highlights' || (actor === 'both' && stroke === 'all'));
}

/** Public options are one-based. Copy every submitted value before any
 * await and never read settings back from the interactive controls. */
export function inspectRender(bundle: MatchPackage, input: unknown, cues?: LocalCues, paris = false) {
  const options = structuredClone(input) as Options;
  if (!onlyKeys(options, 'viewer layout venue width fps first last guide audio cut speed leadMs tailMs minShots actor stroke camera projections continuity orbit retainTiming videoBelow')
    || !onlyKeys(options.camera, eyeKeys)) throw new TypeError('Unknown replay option');
  const { layout, viewer, width, fps, first, last, guide, audio, cut, speed, leadMs, tailMs, minShots, actor, stroke, camera } = options;
  const diagram = layout === 'diagram';
  const stacked = diagram || layout === 'comparison' || layout === 'court-comparison';
  const court = layout === 'court' || layout === 'court-comparison';
  const orbit = options.orbit;
  if (orbit !== undefined && (!court || !validOrbit(orbit))) {
    throw new RangeError('Use a valid 3D camera for a court layout');
  }
  if ((options.venue !== undefined && (diagram || !renderVenues.includes(options.venue))) ||
      (!stacked && !court && layout !== 'pov') || !bundle.data.players.includes(viewer) || !REPLAY_WIDTHS.includes(width) ||
      ![30, 60].includes(fps) || !whole(first, 1, bundle.data.points.length) || !whole(last, first, bundle.data.points.length) ||
      typeof guide !== 'boolean' || typeof audio !== 'boolean' || (audio && (!stacked || speed !== 1)) ||
      (options.continuity !== undefined && typeof options.continuity !== 'boolean') ||
      (options.projections !== undefined && (typeof options.projections !== 'boolean' || (options.projections && !cues))) ||
      (diagram && (options.projections || options.retainTiming === false)) ||
      (cut === 'editor' && !cues?.data.editor) ||
      (options.retainTiming !== undefined && (typeof options.retainTiming !== 'boolean' ||
        (options.retainTiming && !stacked))) ||
      (options.videoBelow !== undefined && (typeof options.videoBelow !== 'boolean' || !stacked)) ||
      !validCut(options) || !validEye(camera)) {
    throw new RangeError('Invalid replay options for this analysis');
  }
  const compactHall = options.venue ? options.venue === 'practice-hall-1' : paris;
  const selection: ExportSelection = {
    viewer, stacked, videoBelow: options.videoBelow, width, fps, first: first - 1, last: last - 1, guide, audio, effects: false, camera: { ...defaultMovement, ...camera },
    retainTiming: diagram || options.retainTiming,
    orbit: court ? orbit ?? (compactHall ? parisHomeOrbit : homeOrbit) : undefined,
    edit: { cut, speed, leadMs, tailMs, minShots, actor, stroke, projections: options.projections, continuity: options.continuity, diagram },
  };
  const view = replayView(bundle.data, cues);
  const plan = exportPlan(view.data, selection, view.cues?.data);
  const { height, count: frames, seconds, pointNumbers, skipped, coverage } = plan;
  const clips = plan.segments.map(s => ({ point: s.point + 1, fromMs: s.startMs, toMs: s.endMs,
    firstFrame: s.firstFrame, frames: s.count, ...(s.editStartMs === undefined ? {} : { editStartMs: s.editStartMs }),
    ...(s.editFrames ? { editFrames: s.editFrames } : {}),
    ...(s.timing ? { timing: true } : {}) }));
  return { selection, plan, view, summary: { options, width, height, fps, frames, seconds, pointNumbers, skipped, coverage, clips, review: plan.review, repairs: plan.repairs, gaps: plan.gaps,
    contactIndex: contactIndex(view, plan, first - 1, last - 1, cues),
    editorSha256: plan.editor?.sha256 ?? null, orbit: selection.orbit ?? null } };
}
export function prepareRender(bundle: MatchPackage, input: unknown, cues?: LocalCues, paris = false) {
  const result = inspectRender(bundle, input, cues, paris);
  if (!result.plan.count) throw new RangeError('No selected points with a supported camera and ball track. Inspect coverage before rendering.');
  return result;
}
export type Prepared = ReturnType<typeof prepareRender>;
export type InitialReplay = { selection: ExportSelection; point: number; recording?: File; environment?: EnvironmentConfiguration };
