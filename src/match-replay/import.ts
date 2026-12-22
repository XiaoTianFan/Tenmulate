import type { MatchPackage } from '../../collaboration/match/decode.mjs';

export type ImportSource = { kind: 'editor' } | { kind: 'ratings'; digest: string };
export type ImportRequest = { source: ImportSource; file: File };
export type ImportError = 'size' | 'format' | 'version' | 'digest' | 'mismatch' | 'clock' | 'read' | 'secure';
export type ImportResult = { match: MatchPackage } | { error: ImportError };

export const validDigest = (text: string) => /^[0-9a-f]{64}$/i.test(text.trim());

/** The worker owns file reads, validation and hashing. Terminating it also
 * cancels a superseded import without round-tripping a large parsed object. */
export function importMatch(request: ImportRequest, signal: AbortSignal): Promise<ImportResult> {
  return new Promise(resolve => {
    if (signal.aborted) return resolve({ error: 'read' });
    let worker: Worker | undefined;
    const finish = (result: ImportResult) => {
      signal.removeEventListener('abort', cancel);
      worker?.terminate();
      resolve(result);
    };
    const cancel = () => finish({ error: 'read' });
    try {
      worker = new Worker(new URL('./matchImport.worker.ts', import.meta.url), { type: 'module' });
      signal.addEventListener('abort', cancel, { once: true });
      worker.onmessage = (event: MessageEvent<ImportResult>) => finish(event.data);
      worker.onerror = worker.onmessageerror = cancel;
      worker.postMessage(request);
    } catch { cancel(); }
  });
}
