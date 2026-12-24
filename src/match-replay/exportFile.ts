import type { StreamTargetChunk } from 'mediabunny';
import { t } from '../i18n/locale';
import { mediaDeadline } from '../video-comparison/mediaResources';

export type ReplayCodec = 'avc' | 'vp9' | 'vp8';
type Picker = (options: {
  suggestedName: string; excludeAcceptAllOption: boolean;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

const pickerWindow = () => window as Window & { showSaveFilePicker?: Picker };
export const diskAvailable = () => typeof window !== 'undefined' && window.top === window &&
  typeof pickerWindow().showSaveFilePicker === 'function';

export function outputName(codec: ReplayCodec, demo = false) {
  return (demo ? 'tenmulate-DEMO-paris' : 'tenmulate-replay') + (codec === 'avc' ? '.mp4' : '.webm');
}

// Must run inside a user click, before a lazy import can consume activation.
export async function chooseReplayFile(codec: ReplayCodec, recording?: File, demo = false) {
  const ext = codec === 'avc' ? 'mp4' : 'webm';
  const handle = await pickerWindow().showSaveFilePicker!({
    suggestedName: outputName(codec, demo), excludeAcceptAllOption: true,
    types: [{ description: ext.toUpperCase(), accept: { ['video/' + ext]: ['.' + ext] } }],
  });
  if (!handle.name.toLowerCase().endsWith('.' + ext) || handle.name.toLowerCase() === recording?.name.toLowerCase()) {
    throw new Error(t('Choose a new video filename with the suggested extension.'));
  }
  return handle;
}

// Mediabunny closes its target even on cancellation. Forward positional
// writes only. Commit the browser's temporary file *after* finalization.
export function diskOutput(handle: FileSystemFileHandle, signal: AbortSignal) {
  let file: FileSystemWritableFileStream | undefined;
  const writable = new WritableStream<StreamTargetChunk>({
    async write(chunk) {
      signal.throwIfAborted();
      if (!file) throw new Error(t('Could not save the video. Check disk space and retry.'));
      await file.write({ type: 'write', position: chunk.position, data: chunk.data });
    },
  });
  return {
    writable,
    async start() {
      signal.throwIfAborted();
      file = await mediaDeadline(handle.createWritable(), signal, 30_000, late => { void late.abort().catch(() => {}); });
    },
    async commit() {
      signal.throwIfAborted();
      if (!file) throw new Error(t('Could not save the video. Check disk space and retry.'));
      await file.close();
      file = undefined;
      return handle.getFile();
    },
    async abort() { await file?.abort().catch(() => {}); },
  };
}
