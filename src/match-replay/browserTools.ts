import { renderVenues, type RenderVenue } from './replayEnvironment';
import { defaultEdit, actors, cuts, strokes, type Edit } from './cuts';
import { defaultEye, trackingMax, type EyeSettings } from './camera';
import { lensLimits, type Orbit } from './orbit';
import { onlyKeys, validCut, validEye, validOrbit } from './agentPlan';

// The browser's model interface transports JSON. Native File objects stay
// in the existing local picker or the separate file-capable replay API.
const hash = { type: 'string', pattern: '^[a-f0-9]{64}$' };
const index = { type: 'integer', minimum: 1 };
const choices = (values: readonly string[]) => ({ type: 'string', enum: values });
const layouts = ['pov', 'court', 'comparison', 'court-comparison', 'diagram'] as const;
const range = (minimum: number, maximum: number) => ({ type: 'number', minimum, maximum });
const handle = { type: 'integer', minimum: 0, maximum: 10000 };
const fields = {
  fileKind: { ...choices(['match', 'analysis']), description: 'Choose match for one match.json, analysis for older separate files.' },
  sha256: { ...hash, description: 'SHA-256 of the entire match.json for match, or of the legacy analysis bytes.' },
  cuesSha256: { ...hash, description: 'Only for a separate legacy cues file. A match.json already has cues.' },
  viewer: { ...choices(['A', 'B']), description: 'A is the first listed player. B is the second.' },
  venue: choices(renderVenues), layout: choices(layouts), cut: choices(cuts), first: index, last: index,
  speed: range(.25, 2), leadMs: handle, tailMs: handle, minShots: { ...index, maximum: 512 },
  actor: choices(actors), stroke: choices(strokes),
  guide: { type: 'boolean', description: 'Show the flight path or available camera marks.' },
  continuity: { type: 'boolean', description: 'Fill supported gaps for display only. On by default. Inspect repairs in the plan.' },
  projections: { type: 'boolean', description: 'Explicit opt-in to labelled lower-confidence estimates. Requires cues.' },
  camera: { type: 'object', description: 'First-person view only. Height and setback in metres. Use fov 0 for adaptive framing. Tracking 1 and focus gains 1 match the demo. Split step and footwork each default to 0.25. Set either to 0 to disable it.',
    properties: { height: range(1.1, 2.3), setback: range(0, 2.5), fov: { anyOf: [{ const: 0 }, range(50, 135)] },
      tracking: range(0, trackingMax), ballFocus: range(0, 2), opponentFocus: range(0, 2), targetFocus: range(0, 2),
      splitStep: range(0, 1), footwork: range(0, 1) }, required: ['height', 'setback', 'fov', 'tracking'], additionalProperties: false },
  orbit: { type: 'object', description: 'Court view only. Target and radius in metres. Angles and optional horizontal fov in degrees.',
    properties: { x: range(-9, 9), z: range(-18, 18), radius: range(1.5, 29), azimuth: range(-180, 180),
      elevation: range(1, 86), fov: range(lensLimits.min, lensLimits.max) },
    required: ['x', 'z', 'azimuth', 'elevation', 'radius'], additionalProperties: false },
  videoBelow: { type: 'boolean', description: 'Put the recording below the reconstruction in a comparison.' },
  retainTiming: { type: 'boolean', description: 'Keep timing-only clips in comparisons if requested.' },
};
export type BrowserRequest = Edit & {
  fileKind?: 'match' | 'analysis'; sha256: string; cuesSha256?: string; venue?: RenderVenue; viewer: 'A' | 'B'; layout: typeof layouts[number];
  first: number; last?: number; videoBelow?: boolean; retainTiming: boolean; guide: boolean; camera?: EyeSettings; orbit?: Orbit;
};
export const needsMovie = (r: BrowserRequest) => ['comparison', 'court-comparison', 'diagram'].includes(r.layout);

export function browserRequest(input: unknown): BrowserRequest {
  const invalid = () => { throw new TypeError('Check file digests, viewpoint, layout, range and cut.'); };
  if (!onlyKeys(input, Object.keys(fields).join(' '))) return invalid();
  const supplied = structuredClone(input) as Partial<BrowserRequest>;
  const diagram = supplied.layout === 'diagram';
  const v = { ...defaultEdit, first: 1, retainTiming: diagram, guide: true, ...supplied } as BrowserRequest;
  const court = v.layout === 'court' || v.layout === 'court-comparison';
  const valid = (s: string) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
  if ((v.fileKind !== undefined && !['match', 'analysis'].includes(v.fileKind)) ||
      (v.fileKind === 'match' && v.cuesSha256 !== undefined) || !valid(v.sha256) || (v.cuesSha256 !== undefined && !valid(v.cuesSha256)) ||
      !['A', 'B'].includes(v.viewer) || !layouts.includes(v.layout) || !validCut(v) ||
      (v.venue !== undefined && (diagram || !renderVenues.includes(v.venue))) ||
      (diagram && (!v.retainTiming || v.projections || v.camera !== undefined)) ||
      (v.camera !== undefined && (court || !validEye(v.camera))) ||
      (v.orbit !== undefined && (!court || !validOrbit(v.orbit))) ||
      (v.continuity !== undefined && typeof v.continuity !== 'boolean') ||
      (v.projections !== undefined && typeof v.projections !== 'boolean') ||
      ((v.cut === 'editor' || v.projections) && v.fileKind !== 'match' && !v.cuesSha256) || typeof v.guide !== 'boolean' ||
      (['full', 'editor'].includes(v.cut) && ('leadMs' in supplied || 'tailMs' in supplied)) ||
      !Number.isSafeInteger(v.first) || v.first < 1 ||
      (v.last !== undefined && (!Number.isSafeInteger(v.last) || v.last < v.first)) ||
      (v.videoBelow !== undefined && (!needsMovie(v) || typeof v.videoBelow !== 'boolean')) ||
      typeof v.retainTiming !== 'boolean' || (v.retainTiming && !needsMovie(v))) return invalid();
  return v;
}

export function browserOptions(r: BrowserRequest, players: readonly string[], count: number) {
  return {
    ...defaultEdit, viewer: players[r.viewer === 'A' ? 0 : 1], layout: r.layout,
    ...(r.venue && { venue: r.venue }), first: r.first, last: r.last ?? count, cut: r.cut, speed: r.speed, actor: r.actor, stroke: r.stroke,
    leadMs: r.leadMs, tailMs: r.tailMs, minShots: r.minShots, projections: r.projections, continuity: r.continuity,
    ...(r.videoBelow !== undefined && { videoBelow: r.videoBelow }), retainTiming: r.retainTiming, camera: { ...defaultEye, ...r.camera }, orbit: r.orbit,
    width: 960, fps: 30, guide: r.guide, audio: false,
  };
}

type Tool = {
  name: string; description: string; inputSchema: object; annotations: { readOnlyHint: boolean };
  execute: (input: unknown, context?: { signal?: AbortSignal }) => Promise<object>;
};
type Context = { registerTool: (tool: Tool, options: { signal: AbortSignal }) => void | Promise<void> };

/** One registration per active top-level replay page. No content, files,
 * session keys or user-authored strings are returned to the browser model. */
export function registerReplayTools(root: Document, state: () => string, prepare: (request: BrowserRequest) => void) {
  const lifetime = new AbortController();
  let requested = false;
  const signal = lifetime.signal;
  const stop = () => lifetime.abort();
  const available = () => !signal.aborted && !requested && state() === 'empty';
  try {
    const context = (root as Document & { modelContext?: Context }).modelContext;
    if (!context?.registerTool) return stop;
    const register = (tool: Tool) => {
      Promise.resolve(context.registerTool(tool, { signal })).catch(stop);
    };
    register({
      name: 'tenmulate_replay_status',
      description: 'Check if the page is empty. With file access, use window.tenmulateReplay.load({match: File}) directly. See /llms.txt. Status does not prove delivery.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      async execute(input = {}, client) {
        signal.throwIfAborted();
        client?.signal?.throwIfAborted();
        if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length) {
          throw new TypeError('No parameters expected');
        }
        return { state: requested ? 'pending' : state(), canPrepare: available(), delivery: 'unverified',
          fileApi: 'window.tenmulateReplay', version: 1, guide: '/llms.txt',
          matchFile: 'match.json', schema: 'tenmulate-match/v1',
          direct: 'load({match: File}), defaults, inspect, configure, open or render' };
      },
    });
    register({
      name: 'tenmulate_prepare_replay',
      description: 'Without local File access, stage the picker for match.json (fileKind match) or legacy files on an empty page. ' +
        'Select local files and open the match to continue. Use the file API for automatic verified rendering.',
      inputSchema: { type: 'object', properties: fields, required: ['sha256', 'viewer', 'layout'], additionalProperties: false },
      annotations: { readOnlyHint: false },
      async execute(input, client) {
        signal.throwIfAborted();
        client?.signal?.throwIfAborted();
        if (!available()) throw new Error('Use an empty replay page');
        const request = browserRequest(input);
        requested = true;
        try { prepare(request); } catch (error) { requested = false; throw error; }
        const files: string[] = [request.fileKind ?? 'analysis'];
        if (request.cuesSha256) files.push('cues');
        if (needsMovie(request)) files.push(request.cut === 'editor' ? 'edit' : 'original');
        return { state: 'awaiting-local-files', files, opened: false, rendered: false };
      },
    });
  } catch { stop(); } // Optional browser feature. Keep the file API and manual entry available.
  return stop;
}
