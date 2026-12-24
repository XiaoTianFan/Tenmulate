import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { t } from '../i18n/locale';
import { readCues, type EditorClip, type FrameClock, type LocalCues } from './reviewCues';
import { verifyRecording } from './verifyRecording';

export type Link = { file: File; editor: boolean };

/** Only a matching local file can be paired. The original and the edit
 * have independent clocks and can even have the same byte length. */
export async function linkVideo(file: File, bundle: MatchPackage, cues: LocalCues | undefined,
  signal: AbortSignal, progress: (fraction: number) => void): Promise<Link> {
  const edit = cues?.data.editor, source = bundle.data.recording;
  for (const expected of [edit, source]) {
    if (!expected || file.size !== expected.size) continue;
    try {
      await verifyRecording(file, expected, signal, progress, expected === edit);
      signal.throwIfAborted();
      return { file, editor: expected === edit };
    } catch (error) {
      signal.throwIfAborted();
      if (expected === source || file.size !== source.size) throw error;
    }
  }
  throw new Error(edit ? t('Choose the original recording or the exact MP4 for this edit.') :
    t('Choose the original video. For an edit, include the replay JSON or its matching cues.'));
}

export async function localPair(bundle: MatchPackage, embedded: LocalCues | undefined,
  sidecar: File | undefined, movie: File | undefined, signal: AbortSignal, progress: (fraction: number) => void) {
  if (embedded && sidecar) throw new Error(t('The replay already includes cues. Remove the separate cues file.'));
  let cues = embedded;
  if (sidecar) {
    try { cues = await readCues(sidecar, bundle, signal); }
    catch { throw new Error(t('Choose replay cues for this exact revision or remove the optional file.')); }
  }
  signal.throwIfAborted();
  const video = movie && await linkVideo(movie, bundle, cues, signal, progress);
  return { cues, video };
}

/** Frame centres stay inside the approved span. A splice takes ownership
 * at its first source timestamp. Never hold a frame across missing material. */
export function previewSeconds(ms: number, editor: boolean, clips?: EditorClip[], grid?: FrameClock) {
  if (!editor) return ms / 1000;
  const clip = clips?.find(c => c.fromMs <= ms && ms < c.toMs);
  if (!clip) return null;
  const elapsed = ms - clip.fromMs;
  if (grid && clip.inFrame !== undefined && clip.outFrame !== undefined) {
    const step = grid.fps[1] / grid.fps[0];
    const frame = Math.min(clip.outFrame - 1, clip.inFrame + Math.floor(elapsed / (1000 * step) + 1e-7));
    return (frame + .5) * step;
  }
  return (clip.inMs + elapsed) / 1000;
}
