import { MAX_EXPORT_BYTES } from '../video-comparison/exportPlan';
import type { ReplayCodec } from './exportFile';
import type { ExportPlan } from './exportPlan';

export const hasPrivateDisk = () => typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function';

// A short 3D cut can take many minutes on software WebGL. Opening a browser
// file before its first muxed block risks an idle or stale writable. Keep
// small jobs in the same bounded buffer used by the manual export dialog.
const SHORT_MOVIE = MAX_EXPORT_BYTES / 8;

export type ScratchMovie = {
  destination: { handle: FileSystemFileHandle; codec: ReplayCodec };
  remove: () => Promise<void>;
};

/** A unique, disposable browser file. Only encoded output is written.
 * Unavailable storage is recoverable for small jobs, never for long ones. */
export async function scratchMovie(plan: ExportPlan, codec: ReplayCodec, signal: AbortSignal): Promise<ScratchMovie | undefined> {
  signal.throwIfAborted();
  if (plan.bytes <= SHORT_MOVIE) return;
  if (!hasPrivateDisk()) {
    if (plan.bytes <= MAX_EXPORT_BYTES) return;
    throw new Error('Private storage unavailable. Use direct disk saving for this range.');
  }
  const name = 'tenmulate-movie-' + crypto.randomUUID() + (codec === 'avc' ? '.mp4' : '.webm');
  try {
    const { quota, usage } = await navigator.storage.estimate();
    if (quota && quota - (usage ?? 0) < plan.bytes * 1.15) throw new Error('Not enough browser storage');
    const root = await navigator.storage.getDirectory();
    signal.throwIfAborted();
    const handle = await root.getFileHandle(name, { create: true });
    const remove = async () => {
      try { await root.removeEntry(name); }
      catch (error) { if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error; }
    };
    if (signal.aborted) { await remove(); signal.throwIfAborted(); }
    return { destination: { handle, codec }, remove };
  } catch (error) {
    signal.throwIfAborted();
    if (plan.bytes > MAX_EXPORT_BYTES) throw error;
  }
}
