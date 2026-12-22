import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { importMatch } from './import';

const ratingsOrigin = 'https://www.yemendabi.com';
export const transferFragment = '#ym-replay';

// Some browsers strip the referrer. Always send to the exact production
// origin. A different opener cannot obtain the port even with no referrer.
export function trustedReferrer(referrer: string) {
  if (!referrer) return true;
  try { return new URL(referrer).origin === ratingsOrigin; } catch { return false; }
}

export function receiveYM(
  port: MessagePort, signal: AbortSignal, read = importMatch,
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
    port.onmessageerror = fail;
    port.onmessage = async ({ data }) => {
      // Exactly one package per channel. Cancellation during validation
      // also disposes the worker and prevents a late successful import.
      port.onmessage = fail;
      if (data?.type !== 'ym:open:v1' || !(data.bytes instanceof ArrayBuffer)
        || !data.bytes.byteLength || data.bytes.byteLength > __MATCH_ANALYSIS_MIB__ * 1024 * 1024
        || typeof data.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(data.sha256)) return fail();
      try {
        const file = new File([data.bytes], 'analysis.json', { type: 'application/json' });
        const result = await read({ file, source: { kind: 'ratings', digest: data.sha256 } }, worker.signal);
        finish('match' in result ? result.match : null);
      } catch { fail(); }
    };
  });
}

export async function openYM(signal: AbortSignal) {
  if (signal.aborted || window.self !== window.top || !window.opener || !trustedReferrer(document.referrer)) return null;
  const { port1, port2 } = new MessageChannel();
  try {
    window.opener.postMessage('tenmulate:open:v1', ratingsOrigin, [port2]);
    window.opener = null;
    return await receiveYM(port1, signal);
  } catch {
    port1.close();
    port2.close();
    return null;
  }
}
