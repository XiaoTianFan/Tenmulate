import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { DEFAULT_AUDIO_LEVELS } from '../engine/audio/AudioCueEngine';
import { loadVideoTools } from '../video-comparison/loadVideoTools';
import { importMatch } from './import';
import { defaultEye } from './camera';
import { defaultEdit } from './cuts';
import { demoSource } from './demoSource';
import { inspectRender, onlyKeys, prepareRender, type InitialReplay, type Prepared } from './agentPlan';
import type { ReplayRenderer } from './guide';
import { scratchMovie, type ScratchMovie } from './movieStorage';
import { readCues, type LocalCues } from './reviewCues';
import { defaultCourt, readCourt, renderCourt } from './replayEnvironment';
import type { RenderProgress } from './renderReplayVideo';
import { hashFile, verifyRecording } from './verifyRecording';

type Provenance = { session: string; sha256: string };
type Request = { analysis: File; sha256: string; cues?: File | null; cuesSha256?: string | null }
  | { match: File; sha256?: string };
type Host = {
  bundle: MatchPackage; cues?: LocalCues;
  renderer: { current: ReplayRenderer | null };
  environment: ReturnType<typeof readCourt>;
};
export type AgentView = Host & { prepared?: Prepared; progress?: RenderProgress; ready?: boolean; failed?: boolean };
export type Occupied = 'manual' | 'demo' | 'transfer' | null;
const digest = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export async function readAgentSource(request: Request, signal: AbortSignal) {
  if (!request || typeof request !== 'object') throw new TypeError('Use a local match File');
  const packed = 'match' in request;
  if (!onlyKeys(request, packed ? 'match sha256' : 'analysis sha256 cues cuesSha256')) throw new TypeError('Use local files only');
  const analysis = packed ? request.match : request.analysis;
  const { sha256 } = request;
  const cues = packed ? null : request.cues, cuesSha256 = packed ? null : request.cuesSha256;
  if (!(analysis instanceof File) || ((!packed || sha256 !== undefined) && !digest(sha256)) || (cues != null ?
    !(cues instanceof File) || !digest(cuesSha256) : cuesSha256 != null)) throw new TypeError('File and SHA-256 required');
  const result = await importMatch({ file: analysis, source: packed
    ? { kind: 'local', digest: sha256 } : { kind: 'ratings', digest: sha256! } }, signal);
  signal.throwIfAborted();
  if ('error' in result) throw new Error('Analysis rejected: ' + result.error +
    (packed ? '. Use match.json from coach.py match-export. See /llms.txt' : ''));
  const bundle = result.match;
  if (demoSource(bundle.data)) throw new Error('Use Open demo for the built-in example');
  const extra = cues ? await readCues(cues, bundle, signal, cuesSha256!) : result.cues;
  signal.throwIfAborted();
  const { data } = bundle;
  const court = defaultCourt(data.surface === 'clay' || data.surface === 'grass' ? data.surface : 'hard', false);
  const host: Host = { bundle, cues: extra, renderer: { current: null }, environment: readCourt(court) };
  const receipt = { ...(packed && { matchSha256: result.fileDigest ?? bundle.sha256,
    coachingRevision: extra?.coachingRevision ?? null, contactCount: data.points.reduce((n, p, i) =>
      n + p.shots.length + (extra?.data.points[i].opening ? 1 : 0), 0),
    editorSha256: extra?.data.editor?.sha256 ?? null }), session: crypto.randomUUID(), source: 'agent', sha256: bundle.sha256, analysisId: data.analysisId,
    revision: data.revision, pointCount: data.points.length, recordingSha256: data.recording.sha256, cuesSha256: extra?.digest ?? null };
  return { host, receipt, analysisName: analysis.name };
}

/** Installed on one active top-level replay route only. No URL inputs,
 * storage of source documents, postMessage listener or ambient session.
 * A manual match never enters this closure. */
export function createReplayAgent(occupied: Occupied,
  display: (view: AgentView | 'loading' | 'failed' | null) => void,
  open: (bundle: MatchPackage, cues?: LocalCues, initial?: InitialReplay, analysisName?: string) => void) {
  let active = true;
  let picker = false;
  let session: Awaited<ReturnType<typeof readAgentSource>> | undefined;
  let prepared: (Prepared & { environment: Host['environment'] }) | undefined;
  let scratch: ScratchMovie | undefined;
  let pending: AbortController | undefined;
  let progress: RenderProgress | undefined;
  let ready = false;
  let failed = false;
  let finishing: Promise<void> | undefined;
  const state = () => !active ? 'inactive' : picker ? 'manual' : occupied ?? (pending ? (session ? 'rendering' : 'loading') :
    ready ? 'ready' : prepared ? 'configured' : session ? 'loaded' : 'empty');
  const requireSession = (auth: Provenance) => {
    if (!active || !session || auth?.session !== session.receipt.session || auth?.sha256 !== session.receipt.sha256) {
      throw new Error('No matching agent session');
    }
    return session;
  };
  const update = () => {
    if (active) display(session ? { ...session.host, environment: prepared?.environment ?? session.host.environment, prepared, progress, ready, failed } : failed ? 'failed' : null);
  };
  const discard = async () => {
    pending?.abort();
    const old = scratch;
    scratch = session = prepared = progress = undefined;
    ready = failed = false;
    update();
    await finishing;
    await old?.remove();
  };
  const api = Object.freeze({
    version: 1 as const,
    describe: () => ({
      matchFile: 'match.json', schema: 'tenmulate-match/v1', guide: '/llms.txt',
      load: 'load({match: File, sha256?: fileDigest})', options: 'defaults(receipt, "A" | "B", "pov" | "comparison" | "court" | "court-comparison")',
      create: 'tennis-point-edit-review · coach.py match-export · use receipt.file',
      skill: 'https://github.com/XiaoTianFan/tennis-point-edit-review/tree/main/skills/tennis-point-edit-review',
      actions: ['inspect', 'configure', 'open', 'render', 'cancel', 'release'],
      video: 'Optional File. Use cut editor for a bound MP4. No URLs or paths.',
    }),
    defaults(auth: Provenance, player: 'A' | 'B', layout: 'pov' | 'court' | 'comparison' | 'court-comparison' = 'pov') {
      const { host } = requireSession(auth);
      if ((player !== 'A' && player !== 'B') || !['pov', 'court', 'comparison', 'court-comparison'].includes(layout))
        throw new TypeError('Choose player A or B and a supported view');
      const { players, points } = host.bundle.data;
      return { ...defaultEdit, viewer: players[player === 'A' ? 0 : 1], layout, first: 1, last: points.length,
        camera: { ...defaultEye }, guide: true, width: 960, fps: 30, audio: false };
    },
    status: () => ({ state: state(), progress: progress && { ...progress } }),
    async load(request: Request) {
      if (state() !== 'empty') throw new Error('Use an empty replay page');
      failed = false;
      const job = pending = new AbortController();
      display('loading');
      try {
        const value = await readAgentSource(request, job.signal);
        job.signal.throwIfAborted();
        session = value;
        return { ...session.receipt };
      } catch (error) {
        failed = !job.signal.aborted;
        throw error;
      } finally {
        pending = undefined;
        update();
      }
    },
    inspect(auth: Provenance, input: unknown) {
      const { host, receipt } = requireSession(auth);
      // Never leave a different configured plan active after inspection.
      if (pending || ready || prepared) throw new Error('Inspect before configuring a render');
      const { summary } = inspectRender(host.bundle, input, host.cues, host.environment.hardCourtStyle === 'paris');
      return { ...receipt, ...structuredClone(summary) };
    },
    configure(auth: Provenance, input: unknown) {
      const { host, receipt } = requireSession(auth);
      if (pending || ready) throw new Error('Finish the current job first');
      // A rejected replacement must also invalidate the former plan.
      prepared = undefined;
      failed = true;
      try {
        const result = prepareRender(host.bundle, input, host.cues, host.environment.hardCourtStyle === 'paris');
        prepared = { ...result, environment: renderCourt(host.environment, result.summary.options.venue) };
        failed = false;
        return { ...receipt, ...structuredClone(prepared.summary) };
      } finally { update(); }
    },
    async open(auth: Provenance, recording?: File | null) {
      const { host, analysisName } = requireSession(auth);
      if (pending || ready) throw new Error('Finish the current job first');
      // An explicit comparison file follows this visit only. A normal
      // manual takeover can still select a recording later in Export.
      let recordingSha256: string | null = null;
      if (recording != null) {
        if (!(recording instanceof File) || !prepared?.selection.stacked) {
          throw new Error('Configure a comparison before attaching a video File');
        }
        const expected = prepared.plan.editor ?? host.bundle.data.recording;
        const job = pending = new AbortController();
        failed = false;
        progress = { phase: 'verifying', fraction: 0 };
        update();
        try {
          await verifyRecording(recording, expected, job.signal, fraction => {
            if (!job.signal.aborted) { progress = { phase: 'verifying', fraction }; update(); }
          }, !!prepared.plan.editor);
          job.signal.throwIfAborted();
          recordingSha256 = expected.sha256;
        } catch (error) {
          failed = !job.signal.aborted;
          throw error;
        } finally {
          pending = progress = undefined;
          update();
        }
      }
      const initial = prepared && { selection: prepared.selection, point: prepared.plan.segments[0].point, environment: prepared.environment,
        recording: recording ?? undefined };
      session = prepared = undefined;
      active = false;
      display(null);
      open(host.bundle, host.cues, initial, analysisName);
      return { opened: true, rendered: false, sha256: host.bundle.sha256, attachedSha256: recordingSha256 };
    },
    async render(auth: Provenance, recording?: File | null) {
      const { host, receipt } = requireSession(auth);
      if (!prepared || pending || ready) throw new Error('Configure one new render first');
      const { selection, plan, summary, view, environment } = prepared;
      if (selection.stacked ? !(recording instanceof File) : recording != null) {
        failed = true;
        update();
        throw new Error('Only comparison requires the exact linked video File');
      }
      failed = false;
      const job = pending = new AbortController();
      const { signal } = job;
      let finished!: () => void;
      finishing = new Promise<void>(done => { finished = done; });
      let output: ScratchMovie | undefined;
      const report = (value: RenderProgress) => {
        if (!signal.aborted) { progress = value; update(); }
      };
      report({ phase: 'opening', fraction: 0 });
      try {
        const tools = await loadVideoTools(() => import('./renderReplayVideo'), signal);
        const codec = await tools.getEncoder(plan);
        signal.throwIfAborted();
        output = await scratchMovie(plan, codec, signal);
        signal.throwIfAborted();
        const file = await tools.renderReplayVideo({
          selection, plan, renderer: host.renderer, recording: recording ?? undefined, data: view.data,
          cues: view.cues?.data, destination: output?.destination, signal, progress: report,
          mix: { environment, levels: DEFAULT_AUDIO_LEVELS },
        });
        signal.throwIfAborted();
        if (!file.size) throw new Error('Empty video');
        const movieSha256 = await hashFile(file, signal, fraction => report({ phase: 'saving', fraction }));
        signal.throwIfAborted();
        scratch = output;
        ready = true;
        return { file, receipt: { ...receipt, ...structuredClone(summary), codec, bytes: file.size,
          verifiedOriginal: selection.stacked && !plan.editor, verifiedEdit: selection.stacked && !!plan.editor, movieSha256 } };
      } catch (error) {
        failed = !signal.aborted;
        throw error;
      } finally {
        try { if (output && !ready) await output.remove(); }
        finally {
          progress = pending = finishing = undefined;
          finished();
          update();
        }
      }
    },
    cancel(auth: Provenance) {
      requireSession(auth);
      pending?.abort();
    },
    release(auth: Provenance) {
      requireSession(auth);
      return discard();
    },
  });
  return { api, dismiss: discard,
    // Claim the picker synchronously before the React commit so a competing
    // local client cannot start a different import in the same event turn.
    reservePicker() {
      if (state() !== 'empty') throw new Error('Use an empty replay page');
      picker = true;
    },
    takeOver() { if (session && !pending && !ready) void api.open(session.receipt); },
    dispose() { active = false; return discard(); } };
}
declare global {
  interface Window { tenmulateReplay?: ReturnType<typeof createReplayAgent>['api'] }
}
