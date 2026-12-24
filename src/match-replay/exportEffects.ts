import { AudioBufferSource, canEncodeAudio, Quality } from 'mediabunny';
import type { EnvironmentConfiguration } from '../domain/environment';
import type { AudioLevels } from '../engine/audio/AudioCueEngine';
import { AudioPalette } from '../engine/audio/AudioPalette';
import { ImpactPalette } from '../engine/audio/ImpactPalette';
import { SoundscapeGraph } from '../engine/audio/SoundscapeGraph';
import { cueSpatialMix } from '../engine/audio/spatialCues';
import { t } from '../i18n/locale';
import { mediaDeadline } from '../video-comparison/mediaResources';
import type { Match } from '../../collaboration/match/decode.mjs';
import type { ExportPlan, Segment } from './exportPlan';
import { REPLAY_SOUND_SEED, replayCues, type ReplayCue } from './replayCues';
import { courtId, courtMaterial } from './replayEnvironment';
import type { reconstruct } from './timeline';

type Timeline = ReturnType<typeof reconstruct>;
type Voice = ReturnType<ImpactPalette['select']> & { cue: ReplayCue };
export type ReplayMix = { environment: EnvironmentConfiguration; levels: AudioLevels };
const rate = 48000, channels = 2;
const quality = new Quality({ bitrate: 128000 });

// Render a short block with its preceding room tail. Keep a bounded buffer
// even for an entire match. Never mix across edits or into a skipped point.
async function renderBlock(from: number, duration: number, voices: Voice[], mix: ReplayMix, signal: AbortSignal) {
  const overlap = Math.min(from, 2);
  const length = Math.round((duration + overlap) * rate);
  const context = new OfflineAudioContext(channels, length, rate);
  const graph = new SoundscapeGraph(context);
  try {
    graph.output.connect(context.destination);
    graph.setVenue(mix.environment.venue);
    for (const { buffer, options, cue } of voices) {
      graph.play(buffer, cue.kind, { ...options, when: cue.time - from + overlap });
    }
    const pcm = await mediaDeadline(context.startRendering(), signal);
    return { pcm, offset: Math.round(overlap * rate) };
  } finally { graph.dispose(); }
}

export async function openReplayEffects(data: Match, plan: ExportPlan, mp4: boolean, mix: ReplayMix,
  signal: AbortSignal, account: (n: number) => void) {
  const codec = mp4 ? 'aac' : 'opus';
  const supported = () => canEncodeAudio(codec, { numberOfChannels: channels, sampleRate: rate, quality }).catch(() => false);
  if (!await supported()) {
    if (mp4) {
      const encoder = await mediaDeadline(import('./encodeReplayAac'), signal);
      encoder.enableAac();
    }
    if (!await supported()) throw new Error(t('Sound encoding is unavailable. Turn off racket and bounce sounds and retry.'));
  }
  const palette = new AudioPalette(new OfflineAudioContext(channels, 1, rate));
  const material = courtMaterial(mix.environment);
  const impacts = new ImpactPalette();
  const close = () => palette.clear();
  try {
    await mediaDeadline(palette.prepare(material, false), signal);
    const source = new AudioBufferSource({ codec, quality, onEncodedPacket: packet => account(packet.byteLength) });
    const perFrame = rate / plan.fps;
    let active: Segment | undefined, cues: ReplayCue[] = [], cursor = 0, voices: Voice[] = [];
    let block: Awaited<ReturnType<typeof renderBlock>> | undefined;
    return { source, close,
      async write(frame: number, _account: (n: number) => void, timeline: Timeline) {
        const { segment, tick } = plan.at(frame);
        if (active !== segment) {
          active = segment;
          impacts.reset();
          const point = data.points[segment.point];
          cues = replayCues(point, timeline.hits).flatMap(cue => {
            const ms = point.startMs! + cue.time * 1000;
            return ms >= segment.startMs && ms < segment.endMs ?
              [{ ...cue, time: (ms - segment.startMs) / (1000 * plan.speed) }] : [];
          });
          cursor = 0;
          voices = [];
        }
        // Two seconds of context cover the longest venue impulse and strike.
        const within = tick % (plan.fps * 2);
        if (!within) {
          const start = tick / plan.fps, duration = Math.min(2, (segment.count - tick) / plan.fps);
          voices = voices.filter(v => v.cue.time >= start - 2);
          while (cursor < cues.length && cues[cursor].time < start + duration) {
            const cue = cues[cursor++];
            const level = mix.levels[cue.kind];
            if (level <= 0) continue;
            const view = timeline.frameAt(segment.startMs + cue.time * 1000 * plan.speed, plan.width / plan.panel, false,
              plan.orbit, courtId(mix.environment));
            const spatial = view && cueSpatialMix(cue.position, view.camera);
            voices.push({ cue, ...impacts.select(palette, material, cue, level, REPLAY_SOUND_SEED, spatial ?? undefined) });
          }
          block = voices.length ? await renderBlock(start, duration, voices, mix, signal) : undefined;
        }
        // Feed small interleaved packets so long renders can stream to disk.
        const chunk = plan.fps / 10;
        if (within % chunk) return;
        const length = Math.min(chunk, segment.count - tick) * perFrame;
        const samples = new AudioBuffer({ numberOfChannels: channels, sampleRate: rate, length });
        if (block) {
          const from = block.offset + within * perFrame;
          for (let channel = 0; channel < channels; ++channel) {
            samples.getChannelData(channel).set(block.pcm.getChannelData(channel).subarray(from, from + length));
          }
        }
        await mediaDeadline(source.add(samples), signal);
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}
