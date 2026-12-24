import { decodeMatch, maxBytes } from '../../collaboration/match/decode.mjs';
import { readCues } from './reviewCues';
import type { ImportRequest, ImportResult } from './import';

export async function readMatch(request: ImportRequest): Promise<ImportResult> {
  const { source } = request;
  const size = 'bytes' in request ? request.bytes.byteLength : request.file.size;
  if (size > (source.kind === 'local' ? 48 * 1024 * 1024 : maxBytes)) return { error: 'size' };
  const expected = source.kind === 'ratings' ? source.digest.trim().toLowerCase() : null;
  if (expected !== null && !/^[0-9a-f]{64}$/.test(expected)) return { error: 'digest' };
  if (!globalThis.crypto?.subtle) return { error: 'secure' };
  try {
    const buffer = 'bytes' in request ? request.bytes : await request.file.arrayBuffer();
    if (buffer.byteLength !== size) return { error: 'read' };
    // Only the manual picker accepts a local envelope. A transfer,
    // follow folder or agent digest always identifies the exact draft bytes.
    if (source.kind === 'local') {
      const bytes = new Uint8Array(buffer);
      const prefix = new TextDecoder().decode(bytes.subarray(0, 512));
      if (size > maxBytes || prefix.includes('tenmulate-local-replay/')) {
        try {
          const file = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
          if (file?.schema !== 'tenmulate-local-replay/v1') return { error: size > maxBytes ? 'size' : 'version' };
          if (Object.keys(file).length !== 4 || typeof file.analysis !== 'string' || typeof file.cues !== 'string' ||
              typeof file.cuesSha256 !== 'string') return { error: 'format' };
          const inner = new TextEncoder().encode(file.analysis);
          const value = await readMatch({ source: { kind: 'editor' }, bytes: inner.buffer });
          if ('error' in value) return value;
          const cues = await readCues(new File([file.cues], 'cues.json'), value.match,
            new AbortController().signal, file.cuesSha256);
          return { ...value, cues };
        } catch { return { error: 'format' }; }
      }
    }
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    const sha256 = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    if (expected !== null && sha256 !== expected) return { error: 'mismatch' };
    try {
      return { match: { data: decodeMatch(new Uint8Array(buffer)), sha256 } };
    } catch (error) {
      // Keep file contents, project IDs and parser diagnostics out of the UI and logs.
      const detail = error instanceof Error ? error.message : '';
      if (detail.startsWith('Schema violation at /schema ')) return { error: 'version' };
      if (detail.startsWith('Point ')) return { error: 'clock' };
      return { error: 'format' };
    }
  } catch { return { error: 'read' }; }
}
