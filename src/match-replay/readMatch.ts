import { decodeMatch, maxBytes } from '../../collaboration/match/decode.mjs';
import type { ImportRequest, ImportResult } from './import';

export async function readMatch(request: ImportRequest): Promise<ImportResult> {
  const { source } = request;
  const size = 'bytes' in request ? request.bytes.byteLength : request.file.size;
  if (size > maxBytes) return { error: 'size' };
  const expected = source.kind === 'ratings' ? source.digest.trim().toLowerCase() : null;
  if (expected !== null && !/^[0-9a-f]{64}$/.test(expected)) return { error: 'digest' };
  if (!globalThis.crypto?.subtle) return { error: 'secure' };
  try {
    const buffer = 'bytes' in request ? request.bytes : await request.file.arrayBuffer();
    if (buffer.byteLength !== size) return { error: 'read' };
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
