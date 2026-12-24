import { ArrowUpRight, FileUp, Play } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { AppHeader, type AppRoute } from '../components/AppHeader';
import { t } from '../i18n/locale';
import { AgentReview } from './AgentReview';
import { registerReplayTools, type BrowserRequest } from './browserTools';
import { AgentImport } from './AgentImport';
import { demoSource } from './demoSource';
import type { PointFolder } from './follow';
import { ImportDialog, type ReplaySource } from './ImportDialog';
import { createReplayAgent, type AgentView, type Occupied } from './replayAgent';
import type { LocalCues } from './reviewCues';
import type { Link } from './videoLink';
import type { InitialReplay } from './agentPlan';
import { retainReplay, transferFragment } from './session';
import { openYM } from './ymTransfer';

export type Visit = {
  analysisName?: string; video?: Link;
  bundle: MatchPackage; source: ReplaySource; folder?: PointFolder; serial: number; cues?: LocalCues; initial?: InitialReplay;
};
export type VisitControls = {
  accept: (bundle: MatchPackage, source: ReplaySource, folder?: PointFolder, cues?: LocalCues,
    initial?: InitialReplay, analysisName?: string, video?: Link) => void;
  append: (bundle: MatchPackage) => void; stop: () => void;
  clear: (upload?: boolean, dropped?: File) => void;
};

export function ReplayEntry({ active, onRoute, children }: {
  active: boolean; onRoute: (route: AppRoute) => void; children: (props: Visit & VisitControls) => ReactNode;
}) {
  const [visit, setVisit] = useState<Visit | null>(null);
  const [transfer, setTransfer] = useState<'pending' | 'failed' | null>(() => location.hash === transferFragment ? 'pending' : null);
  const [demo, setDemo] = useState<'loading' | 'failed' | null>(null);
  const [upload, setUpload] = useState<{ file?: File; request?: BrowserRequest }>();
  const [agent, setAgent] = useState<AgentView | 'loading' | 'failed' | null>(null);
  const controller = useRef<ReturnType<typeof createReplayAgent> | null>(null);
  const serial = useRef(0);
  const accept: VisitControls['accept'] = useCallback((bundle, source, folder, cues, initial, analysisName, video) => {
    if (location.hash === transferFragment) history.replaceState(history.state, '', location.pathname + location.search);
    setDemo(null); setUpload(undefined); setTransfer(null);
    // A copy of the bundled example selected via the file picker is
    // still a demo. Always carry that warning through to the movie.
    const kind = demoSource(bundle.data) ? 'demo' : source;
    setVisit({ bundle, source: kind, cues, initial,
      video: video ?? (initial?.recording && { file: initial.recording, editor: initial.selection.edit?.cut === 'editor' }),
      serial: ++serial.current,
      analysisName: kind === 'demo' ? undefined : analysisName?.split(/[\\/]/).pop()?.replace(/[\u202a-\u202e\u2066-\u2069]/g, ''),
      folder: kind !== 'editor' || bundle.data.coverage === 'whole-match' ? undefined : folder });
  }, []);
  const clear: VisitControls['clear'] = useCallback((manual, file) => {
    setDemo(null); setTransfer(null); setVisit(null); setUpload(manual ? { file } : undefined);
  }, []);
  const occupied: Occupied = transfer === 'pending' ? 'transfer' : upload ? 'manual' :
    visit?.source === 'demo' || demo === 'loading' ? 'demo' : visit ? 'manual' : null;
  useLayoutEffect(() => {
    // Returning from another tool may resume a personal match, never
    // an example or a pending request to load one.
    if (!active && (visit?.source === 'demo' || demo)) clear();
  }, [active, clear, visit?.source, demo]);
  useLayoutEffect(() => {
    if (!active || window !== window.top) return;
    const owner = createReplayAgent(occupied, setAgent, (bundle, cues, initial, name) => accept(bundle, 'agent', undefined, cues, initial, name));
    controller.current = owner;
    window.tenmulateReplay = owner.api;
    const stopTools = registerReplayTools(document, () => upload?.request ? 'awaiting-local-files' : owner.api.status().state,
      request => {
        owner.reservePicker();
        setDemo(null); setTransfer(null);
        setUpload({ request });
      });
    const dismiss = () => { void owner.dismiss(); };
    window.addEventListener('pagehide', dismiss);
    return () => {
      window.removeEventListener('pagehide', dismiss);
      stopTools();
      if (window.tenmulateReplay === owner.api) delete window.tenmulateReplay;
      controller.current = null;
      void owner.dispose();
      setAgent(null);
    };
  }, [active, occupied, accept, upload?.request]);
  useLayoutEffect(() => {
    if (!active && upload?.request) clear();
  }, [active, upload?.request, clear]);
  useLayoutEffect(() => {
    if ((visit && visit.source !== 'demo') || upload || (agent && agent !== 'failed') || transfer === 'pending') return retainReplay();
  }, [visit, upload, !!agent, transfer]);
  useEffect(() => {
    if (!active || transfer !== 'pending') return;
    const job = new AbortController();
    const start = setTimeout(async () => {
      history.replaceState(history.state, '', location.pathname + location.search);
      const match = await openYM(job.signal).catch(() => null);
      if (job.signal.aborted) return;
      if (match) accept(match, 'transfer');
      else setTransfer('failed');
    }, 0);
    const abort = () => job.abort();
    window.addEventListener('pagehide', abort);
    return () => { clearTimeout(start); window.removeEventListener('pagehide', abort); abort(); };
  }, [active, transfer, accept]);
  useEffect(() => {
    if (!active || demo !== 'loading') return;
    let live = true;
    import('./sample').then(({ parisDemo }) => { if (live) accept(parisDemo, 'demo'); },
      () => { if (live) setDemo('failed'); });
    return () => { live = false; };
  }, [active, demo, accept]);

  if (visit) return children({ ...visit, accept, clear, stop: () => setVisit({ ...visit, folder: undefined }),
    append: bundle => setVisit({ ...visit, bundle, cues: undefined, video: undefined, analysisName: undefined,
      folder: bundle.data.coverage === 'whole-match' ? undefined : visit.folder }) });
  if (!active) return null;
  const busy = transfer === 'pending' || demo === 'loading' || agent === 'loading';
  return <main className="replay-shell replay-entry" onDragOver={event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  }} onDrop={event => {
    event.preventDefault();
    if (!busy && !upload && (!agent || agent === 'failed') && event.dataTransfer.files.length === 1) clear(true, event.dataTransfer.files[0]);
  }}>
    <AppHeader route="replay" onRoute={onRoute}/>
    {agent && typeof agent === 'object' ? <AgentReview view={agent}
      discard={() => void controller.current?.dismiss()} takeOver={() => controller.current?.takeOver()}/> :
      busy ? <section className="replay-transfer">
        <h1 role="status">{transfer ? t('Opening match…') : demo ? t('Opening demo…') : t('Checking file…')}</h1>
        {transfer && <p>{t('Keep both tabs open while Tenmulate verifies the analysis.')}</p>}
        <button className="secondary-button" onClick={() => {
          if (agent) void controller.current?.dismiss();
          else clear();
        }}>{t('Cancel')}</button>
      </section> :
      <section className="replay-start">
        <div className="replay-start-copy">
          <h1>{t('Match replay')}</h1>
          {transfer === 'failed' && <p role="alert">{t('Could not open this replay')} · {t('Reopen the match from the original tab or choose an analysis file here.')}</p>}
          {demo === 'failed' && <p role="alert">{t('Could not open this replay')}</p>}
          {agent === 'failed' && <p role="alert">{t('Agent import failed. No match was opened.')}</p>}
          <button type="button" className="replay-start-import" onClick={() => clear(true)}>
            <FileUp size={22}/><strong>{t('Upload JSON')}</strong><ArrowUpRight size={20}/>
          </button>
          <button type="button" aria-label={t('Open demo')} onClick={() => { setTransfer(null); setDemo('loading'); }}>
            <Play size={20}/><strong>{t('Open demo')}</strong><span>{t('Paris practice')}</span>
          </button>
          <small>{t('Drop a match analysis here. Files stay on this device.')}</small>
        </div>
        <svg className="replay-start-court" viewBox="0 0 310 250" aria-hidden="true" fill="none">
          <path fill="currentColor" fillOpacity=".045" d="M14 216 104 38H207L297 216Z"/>
          <g stroke="currentColor" strokeWidth="1.6" strokeLinejoin="miter">
            <path d="M14 216 104 38H207L297 216ZM49 216 117 38M262 216 194 38M79 137H232M110 57H201M155.5 57V137"/>
            <path d="M51 85H260M51 78V92M260 78V92" strokeWidth="3"/>
          </g>
          <g stroke="var(--accent)" strokeWidth="2"><path d="M55 189Q141 14 216 122"/><path strokeDasharray="4 5" d="M216 122Q229 88 252 79"/></g>
          <g fill="var(--accent)"><circle cx="55" cy="189" r="5"/><circle cx="216" cy="122" r="5"/></g>
        </svg>
      </section>}
    {upload?.request ? <AgentImport request={upload.request} close={() => clear()} accept={accept}/> :
      upload && <ImportDialog close={() => clear()} dropped={upload.file} accept={accept}/>}
  </main>;
}
