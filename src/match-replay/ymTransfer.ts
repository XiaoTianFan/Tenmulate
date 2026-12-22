import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { importMatch, prepareReader } from './import';

const ratingsOrigin = 'https://www.yemendabi.com';
export const transferFragment = '#ym-replay';

// Some browsers strip the referrer. Always send to the exact production
// origin. A different opener cannot obtain the port even with no referrer.
export function trustedReferrer(referrer: string) {
  if (!referrer) return true;
  try { return new URL(referrer).origin === ratingsOrigin; } catch { return false; }
}

export function receiveYM(
  port: MessagePort, signal: AbortSignal, read?: typeof importMatch,
): Promise<MatchPackage | null> {
  return new Promise(resolve => {
    const worker = new AbortController();
    let finished = false;
    const fail = () => finish(null);
    const timer = setTimeout(fail, 120_000);
    function finish(bundle: MatchPackage | null) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', fail);
      worker.abort();
      port.onmessage = port.onmessageerror = null;
      try { port.postMessage(bundle ? 'tenmulate:accepted:v1' : 'tenmulate:failed:v1'); }
      finally { port.close(); resolve(bundle); }
    }
    if (signal.aborted) return fail();
    signal.addEventListener('abort', fail, { once: true });
    const validate = read ?? prepareReader(worker.signal);
    port.onmessageerror = fail;
    port.onmessage = async ({ data }) => {
      // Exactly one package per channel. Cancellation during validation
      // also disposes the worker and prevents a late successful import.
      port.onmessage = fail;
      if (data?.type !== 'ym:open:v1' || !(data.bytes instanceof ArrayBuffer)
        || !data.bytes.byteLength || data.bytes.byteLength > __MATCH_ANALYSIS_MIB__ * 1024 * 1024
        || typeof data.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(data.sha256)) return fail();
      try {
        const result = await validate({ bytes: data.bytes, source: { kind: 'ratings', digest: data.sha256 } }, worker.signal);
        finish('match' in result ? result.match : null);
      } catch { fail(); }
    };
  });
}

function connect() {
  if (window.self !== window.top || !window.opener || !trustedReferrer(document.referrer)) return null;
  const { port1, port2 } = new MessageChannel();
  try {
    window.opener.postMessage('tenmulate:open:v1', ratingsOrigin, [port2]);
    window.opener = null;
    return port1;
  } catch {
    port1.close();
    port2.close();
    return null;
  }
}

type Pending = { port: MessagePort; reader: typeof importMatch; clear: () => void; take: () => void };
let pending: Pending | undefined;

/** Start the trusted channel while React fetches the replay route. A port
 * queues replies until the screen is mounted. Only the visible consumer can
 * acknowledge a validated package. Never prefetch the private payload by URL. */
export function primeYM() {
  if (location.hash !== transferFragment || pending) return;
  const port = connect();
  if (!port) return;
  const controller = new AbortController();
  const take = () => {
    pending = undefined;
    clearTimeout(timer);
    window.removeEventListener('pagehide', clear);
    window.removeEventListener('popstate', clear);
  };
  const clear = () => { take(); controller.abort(); port.close(); };
  const timer = setTimeout(clear, 25_000);
  window.addEventListener('pagehide', clear);
  window.addEventListener('popstate', clear);
  pending = { port, reader: prepareReader(controller.signal), clear, take };
}

export async function openYM(signal: AbortSignal) {
  if (signal.aborted) { pending?.clear(); return null; }
  const job = pending;
  job?.take();
  const port = job?.port ?? connect();
  if (!port) return null;
  try {
    return await receiveYM(port, signal, job?.reader);
  } finally { job?.clear(); }
}
