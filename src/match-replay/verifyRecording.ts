import type { Match } from '../../collaboration/match/decode.mjs';
import { indexVideo } from '../video-comparison/localVideo';
import { t } from '../i18n/locale';
import type { FrameClock } from './reviewCues';
import type { FrameIndex } from '../video-comparison/timeline';

export function sameEditorClock(index: FrameIndex, grid: FrameClock) {
  const step = grid.fps[1] / grid.fps[0];
  return index.timestamps.length === grid.frames && Math.abs(index.end - grid.frames * step) < .001 &&
    index.timestamps.every((t, i) => Math.abs(t - i * step) < .001);
}

export function hashFile(file: File, signal: AbortSignal, progress: (fraction: number) => void = () => {}) {
  return new Promise<string>((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('./verifyRecording.worker.ts', import.meta.url), { type: 'module' });
    const clean = () => { worker.terminate(); signal.removeEventListener('abort', abort); };
    const abort = () => { clean(); reject(signal.reason); };
    const failed = () => { clean(); reject(new Error(t('Could not read the recording. Choose the file again.'))); };
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      if (typeof data.progress === 'number') { progress(data.progress); return; }
      if (data.error || typeof data.digest !== 'string' || !/^[0-9a-f]{64}$/.test(data.digest)) return failed();
      clean();
      resolve(data.digest);
    };
    worker.onerror = worker.onmessageerror = failed;
    try { worker.postMessage(file); } catch { failed(); }
  });
}

export async function verifyRecording(file: File, recording: Match['recording'] & { frameClock?: FrameClock }, signal: AbortSignal,
  progress: (value: number) => void, editor = false) {
  const mismatch = () => new Error(editor ? t('Choose the exact editor MP4 linked to these cues.')
    : t('This recording does not match the analysis. Select the exact original file.'));
  signal.throwIfAborted();
  if (file.size !== recording.size) throw mismatch();
  const task = new AbortController();
  const abort = () => task.abort();
  signal.addEventListener('abort', abort, { once: true });
  try {
    const [, index] = await Promise.all([
      hashFile(file, task.signal, progress).then(hash => { if (hash !== recording.sha256) throw mismatch(); }),
      indexVideo(file, task.signal).catch(() => { throw new Error(t('Cannot read this video. Try an MP4, MOV or WebM file.')); }),
    ]);
    if (Math.abs(index.end * 1000 - recording.durationMs) > Math.max(100, 1000 / index.fps)) throw mismatch();
    if (editor && recording.frameClock && !sameEditorClock(index, recording.frameClock)) throw mismatch();
    return index;
  } finally {
    abort();
    signal.removeEventListener('abort', abort);
  }
}
