import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import type { LocalCues } from './reviewCues';

export type ImportSource = { kind: 'local'; digest?: string } | { kind: 'editor' } | { kind: 'ratings'; digest: string };
export type ImportRequest = { source: ImportSource } & ({ file: File } | { bytes: ArrayBuffer });
export type ImportError = 'size' | 'package' | 'sidecar' | 'project' | 'report' | 'format' | 'version' | 'digest' | 'mismatch' | 'clock' | 'read' | 'secure';
export type ImportResult = { match: MatchPackage; cues?: LocalCues; fileDigest?: string } | { error: ImportError };

/** One import owns one cancellable worker. An authenticated handoff can start
 * loading the schema validator while the ratings tab obtains the package. */
function createWorker() {
  return new Worker(new URL('./matchImport.worker.ts', import.meta.url), { type: 'module' });
}
export function prepareReader(signal: AbortSignal): typeof importMatch {
  if (signal.aborted) return importMatch;
  let worker: Worker;
  try { worker = createWorker(); } catch { return importMatch; }
  let available = true;
  const discard = () => { available = false; worker.terminate(); };
  signal.addEventListener('abort', discard, { once: true });
  worker.onerror = worker.onmessageerror = discard;
  return (request, reading) => {
    signal.removeEventListener('abort', discard);
    if (!available) return importMatch(request, reading);
    available = false;
    return run(request, reading, worker);
  };
}

export function importMatch(request: ImportRequest, signal: AbortSignal): Promise<ImportResult> {
  return run(request, signal);
}

function run(request: ImportRequest, signal: AbortSignal, worker?: Worker): Promise<ImportResult> {
  return new Promise(resolve => {
    const finish = (result: ImportResult) => {
      signal.removeEventListener('abort', cancel);
      worker?.terminate();
      resolve(result);
    };
    const cancel = () => finish({ error: 'read' });
    try {
      if (signal.aborted) return cancel();
      worker ??= createWorker();
      signal.addEventListener('abort', cancel, { once: true });
      worker.onmessage = (event: MessageEvent<ImportResult>) => finish(event.data);
      worker.onerror = worker.onmessageerror = cancel;
      if ('bytes' in request) worker.postMessage(request, [request.bytes]);
      else worker.postMessage(request);
    } catch { cancel(); }
  });
}
