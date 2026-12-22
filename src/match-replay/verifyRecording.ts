import type { Match } from '../../collaboration/match/decode.mjs';
import { indexVideo } from '../video-comparison/localVideo';
import { t } from '../i18n/locale';

const mismatch = () => new Error(t('This recording does not match the analysis. Select the exact original file.'));

function verifyFile(file: File, digest: string, signal: AbortSignal, progress: (fraction: number) => void) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('./verifyRecording.worker.ts', import.meta.url), { type: 'module' });
    const clean = () => { worker.terminate(); signal.removeEventListener('abort', abort); };
    const abort = () => { clean(); reject(signal.reason); };
    const failed = () => { clean(); reject(new Error(t('Could not read the recording. Choose the file again.'))); };
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      if (typeof data.progress === 'number') { progress(data.progress); return; }
      if (data.error) return failed();
      clean();
      if (data.digest !== digest) reject(mismatch());
      else resolve();
    };
    worker.onerror = worker.onmessageerror = failed;
    try { worker.postMessage(file); } catch { failed(); }
  });
}

export async function verifyRecording(file: File, recording: Match['recording'], signal: AbortSignal, progress: (value: number) => void) {
  signal.throwIfAborted();
  if (file.size !== recording.size) throw mismatch();
  const task = new AbortController();
  const abort = () => task.abort();
  signal.addEventListener('abort', abort, { once: true });
  try {
    const [, index] = await Promise.all([
      verifyFile(file, recording.sha256, task.signal, progress),
      indexVideo(file, task.signal).catch(() => { throw new Error(t('Cannot read this video. Try an MP4, MOV or WebM file.')); }),
    ]);
    if (Math.abs(index.end * 1000 - recording.durationMs) > Math.max(100, 1000 / index.fps)) throw mismatch();
    return index;
  } finally {
    abort();
    signal.removeEventListener('abort', abort);
  }
}
