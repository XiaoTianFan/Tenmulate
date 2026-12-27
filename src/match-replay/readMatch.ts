import { decodeMatch, maxBytes } from '../../collaboration/match/decode.mjs';
import { checksum, localLimit, localMatch, matchSchema } from './matchFile';
import type { ImportRequest, ImportResult } from './import';

export async function readMatch(request: ImportRequest): Promise<ImportResult> {
  const { source } = request;
  const size = 'bytes' in request ? request.bytes.byteLength : request.file.size;
  if (size > (source.kind === 'local' ? localLimit : maxBytes)) return { error: 'size' };
  const expected = source.kind === 'editor' ? null : source.digest?.trim().toLowerCase() ?? null;
  if (expected !== null && !/^[0-9a-f]{64}$/.test(expected)) return { error: 'digest' };
  if (!globalThis.crypto?.subtle) return { error: 'secure' };
  try {
    const buffer = 'bytes' in request ? request.bytes : await request.file.arrayBuffer();
    if (buffer.byteLength !== size) return { error: 'read' };
    const sha256 = await checksum(buffer);
    if (expected !== null && sha256 !== expected) return { error: 'mismatch' };
    // An agent's local File digest covers all bytes, including the chart.
    // Service transfers and folder follow still require raw draft bytes.
    if (source.kind === 'local') {
      let file;
      try { file = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer)); }
      catch { return { error: 'format' }; }
      if (file?.schema === matchSchema || file?.schema === 'tenmulate-local-replay/v1') {
        return localMatch(file, size, sha256, bytes => readMatch({ bytes, source: { kind: 'editor' } }));
      }
      if (size > maxBytes) return { error: 'size' };
      if (file?.schema === 'tenmulate-replay-cues/v1') return { error: 'sidecar' };
      if (['courtside-project/v1', 'courtside-coach/v1', 'courtside-source-selection/v1'].includes(file?.schema))
        return { error: 'project' };
      if (file && typeof file === 'object' && !String(file.schema).startsWith('tennis-match-analysis/')) {
        if (typeof file.schema === 'string' && file.schema.startsWith('tenmulate-match/')) return { error: 'version' };
        return { error: 'report' };
      }
    }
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
