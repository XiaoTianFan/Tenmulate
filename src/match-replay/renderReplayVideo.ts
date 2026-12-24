import {
  BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, StreamTarget, WebMOutputFormat, canEncodeVideo,
} from 'mediabunny';
import type { Match } from '../../collaboration/match/decode.mjs';
import { t } from '../i18n/locale';
import { containRect } from '../video-comparison/exportLayout';
import { MAX_EXPORT_BYTES } from '../video-comparison/exportPlan';
import { mediaDeadline } from '../video-comparison/mediaResources';
import { frameAt } from '../video-comparison/timeline';
import { readVideoFrames } from '../video-comparison/videoFrames';
import { openCourtSound } from './exportAudio';
import { openReplayEffects, type ReplayMix } from './exportEffects';
import { diskOutput, outputName, type ReplayCodec } from './exportFile';
import { drawOverlay } from './exportOverlay';
import type { ExportPlan, ExportSelection } from './exportPlan';
import type { ReplayCapture, ReplayRenderer } from './guide';
import { reconstruct } from './timeline';
import { verifyRecording } from './verifyRecording';
import { courtId } from './replayEnvironment';
import type { ReviewCues } from './reviewCues';

export type RenderProgress = { phase: 'opening' | 'verifying' | 'rendering' | 'finalizing' | 'saving'; fraction: number; remaining?: number };
type RenderOptions = {
  cues?: ReviewCues;
  destination?: { handle: FileSystemFileHandle; codec: ReplayCodec };
  mix: ReplayMix;
  data: Match; selection: ExportSelection; plan: ExportPlan; recording?: File;
  renderer: { current: ReplayRenderer | null }; signal: AbortSignal; progress: (value: RenderProgress) => void;
};

export async function getEncoder(plan: ExportPlan): Promise<ReplayCodec> {
  for (const codec of ['avc', 'vp9', 'vp8'] as const) {
    if (await canEncodeVideo(codec, {
      width: plan.width, height: plan.height, frameRate: plan.fps, quality: new Quality({ bitrate: plan.bitrate }),
    }).catch(() => false)) return codec;
  }
  throw new Error(t('Video encoding is unavailable. Try a lower resolution or another browser.'));
}

async function acquireCourt({ renderer, signal, plan }: RenderOptions) {
  const until = performance.now() + 45_000;
  while (performance.now() < until) {
    signal.throwIfAborted();
    const status = renderer.current?.replayReadiness(!!plan.orbit);
    if (status === 'error') break;
    if (status === 'ready') return renderer.current!.beginReplayCapture(plan.width, plan.panel);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(t('The court or player model could not load. Reload and try again.'));
}

const tooLarge = () => new Error(t('Export exceeds 256 MB. Choose a shorter range or lower resolution.'));

async function originalFrames({ selection, recording, data, progress, signal, plan }: RenderOptions) {
  if (!selection.stacked) return;
  if (!recording) throw new Error(plan.editor ? t('Choose editor MP4') : t('Choose original video'));
  const index = await verifyRecording(recording, plan.editor ?? data.recording, signal,
    fraction => progress({ phase: 'verifying', fraction }), !!plan.editor);
  // Analysis stamps are integer milliseconds. Allow for the rounding of
  // fractional presentation timestamps without assuming a constant rate.
  const at = (i: number) => {
    const { mediaMs, segment } = plan.at(i);
    const end = (segment.editStartMs ?? segment.startMs) + segment.endMs - segment.startMs;
    return frameAt(index, Math.min(end - .001, mediaMs + .5) / 1000);
  };
  return readVideoFrames(recording, index, { length: plan.count, at }, signal);
}

/** Offline rendering: one real presentation time and one reconstructed
 * camera sample per output tick. Never record a live screen in real time. */
export async function renderReplayVideo(options: RenderOptions) {
  const { selection, recording, plan, data, signal, progress } = options;
  const { destination } = options;
  if (!plan.count || (!destination && plan.bytes > MAX_EXPORT_BYTES)) throw tooLarge();
  const { width, height, panel, fps, bitrate } = plan;
  const codec = destination?.codec ?? await getEncoder(plan);
  signal.throwIfAborted();
  const mp4 = codec === 'avc';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // A timing-only job composites decoded frames and text for the encoder.
  // Avoid a per-frame transfer through a software WebGL adapter in that case.
  const pen = canvas.getContext('2d', { alpha: false, willReadFrequently: !plan.coverage.selected });
  if (!pen) throw new Error(t('Cannot open a drawing surface. Try a lower resolution.'));
  const file = destination && diskOutput(destination.handle, signal);
  const target = file ? new StreamTarget(file.writable, { chunked: true, chunkSize: 2 * 1024 * 1024 }) : new BufferTarget();
  const output = new Output({ target, format: mp4 ? new Mp4OutputFormat({ fastStart: 'reserve' }) : new WebMOutputFormat() });
  let bytes = 0, packets = 0;
  const account = (n: number) => { bytes += n; };
  const source = new CanvasSource(canvas, { codec, quality: new Quality({ bitrate }), keyFrameInterval: 2,
    onEncodedPacket(packet) { account(packet.byteLength); packets++; } });
  output.addVideoTrack(source, { frameRate: fps, maximumPacketCount: plan.count + 1 });
  let capture: ReplayCapture | undefined, frames: Awaited<ReturnType<typeof originalFrames>>;
  let sound: Awaited<ReturnType<typeof openCourtSound | typeof openReplayEffects>> | undefined;
  try {
    frames = await originalFrames(options);
    signal.throwIfAborted();
    if (recording && selection.stacked && selection.audio) {
      sound = await openCourtSound(recording, plan, mp4, signal);
    } else if (selection.effects) {
      sound = await openReplayEffects(data, plan, mp4, options.mix, signal, account);
    }
    if (sound) output.addAudioTrack(sound.source, { maximumPacketCount: Math.ceil(plan.seconds * 192) + 2 });
    progress({ phase: 'opening', fraction: 0 });
    if (plan.coverage.selected) capture = await acquireCourt(options);
    await mediaDeadline(output.start(), signal);
    let previous = -1;
    let timeline: ReturnType<typeof reconstruct> | undefined;
    let lastUpdate = -Infinity, started = 0;
    for (let i = 0; i < plan.count; i++) {
      signal.throwIfAborted();
      if (!file && bytes > MAX_EXPORT_BYTES) throw tooLarge();
      const { point, timeMs, tick, segment } = plan.at(i);
      if (!timeline || previous !== point) {
        timeline = reconstruct(data, data.points[point], selection.viewer, null, {
          camera: selection.camera, row: options.cues?.points[point], hands: options.cues?.hands,
          projections: selection.edit?.projections,
        });
        previous = point;
      }
      const original = await frames?.next();
      if (original?.done) throw new Error(t('The original video ended too soon.'));
      try {
        signal.throwIfAborted();
        pen.fillStyle = '#08131d';
        pen.fillRect(0, 0, width, height);
        if (original) {
          const sample = original.value;
          const rect = containRect(sample.width, sample.height, { x: 0, y: 0, width, height: panel });
          sample.draw(pen, rect.x, rect.y, rect.width, rect.height);
        }
        const frame = segment.timing ? null : timeline.frameAt(timeMs, width / panel, selection.guide, plan.orbit,
          courtId(options.mix.environment));
        // Copy the default WebGL buffer synchronously before yielding.
        if (frame && capture) pen.drawImage(capture.draw(frame), 0, height - panel, width, panel);
        drawOverlay(pen, data, plan, selection, i, frame, options.cues);
      } finally { original?.value.close(); }
      await mediaDeadline(source.add(i / fps, 1 / fps, { keyFrame: tick === 0 }), signal, 30_000);
      if (sound) await sound.write(i, account, timeline);
      const now = performance.now();
      if (now - lastUpdate > 100) {
        lastUpdate = now;
        if (!started) started = now;
        const remaining = i > 10 && now - started > 2000
          ? Math.round((now - started) / i * (plan.count - i - 1) / 1000) : undefined;
        progress({ phase: 'rendering', fraction: (i + 1) / plan.count, remaining });
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    signal.throwIfAborted();
    progress({ phase: 'finalizing', fraction: 1 });
    source.close();
    sound?.source.close();
    await mediaDeadline(output.finalize(), signal, 60_000);
    signal.throwIfAborted();
    if (packets !== plan.count) throw new Error(t('Could not finish the video. Try a smaller export.'));
    if (file) {
      progress({ phase: 'saving', fraction: 1 });
      return await file.commit();
    }
    if (!(target instanceof BufferTarget) || !target.buffer?.byteLength) throw new Error(t('Could not finish the video. Try a smaller export.'));
    if (target.buffer.byteLength > MAX_EXPORT_BYTES) throw tooLarge();
    return new File([target.buffer], outputName(codec, selection.demo),
      { type: mp4 ? 'video/mp4' : 'video/webm' });
  } finally {
    capture?.release();
    sound?.close();
    await frames?.return(undefined).catch(() => {});
    await file?.abort();
    if (output.state !== 'finalized') await output.cancel().catch(() => {});
    canvas.width = canvas.height = 0;
  }
}
