import { ALL_FORMATS, BlobSource, EncodedAudioPacketSource, EncodedPacket, EncodedPacketSink, Input } from 'mediabunny';
import { t } from '../i18n/locale';
import { mediaDeadline } from '../video-comparison/mediaResources';
import { aacClock } from './audioClock';
import { completeEditorMovie, type ExportPlan } from './exportPlan';

/** Copy compressed court sound only when explicitly requested. Do not
 * decode, play or send audio. Keep packet timestamps relative to the
 * selected point, even if a source track starts late or has dropouts. */
export async function openCourtSound(file: File, plan: ExportPlan, mp4: boolean, signal: AbortSignal) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const dispose = () => input.dispose();
  signal.addEventListener('abort', dispose, { once: true });
  const close = () => { signal.removeEventListener('abort', dispose); dispose(); };
  try {
    const track = await mediaDeadline(input.getPrimaryAudioTrack(), signal);
    const codec = track && await mediaDeadline(track.getCodec(), signal);
    const decoderConfig = track && await mediaDeadline(track.getDecoderConfig(), signal);
    if (!track || !decoderConfig || codec !== (mp4 ? 'aac' : 'opus')) throw new Error();
    const clock = mp4 ? aacClock(decoderConfig.codec, decoderConfig.numberOfChannels, decoderConfig.sampleRate) : undefined;
    if (mp4 && !clock) throw new Error();
    const sink = new EncodedPacketSink(track);
    const source = new EncodedAudioPacketSource(codec);
    let cursor = -1, packet: EncodedPacket | null = null, sent = 0;
    let copied = false;
    const continuous = completeEditorMovie(plan);
    const writePacket = (p: EncodedPacket) =>
      mediaDeadline(source.add(p, sent++ ? undefined : { decoderConfig }), signal);
    const fillGap = async (time: number, account: (bytes: number) => void) => {
      if (!clock) return;
      const target = clock.target(Math.min(plan.seconds, time));
      while (clock.cursor < target) {
        signal.throwIfAborted();
        account(clock.silence.length);
        await writePacket(new EncodedPacket(clock.silence, 'key', clock.take(), clock.seconds));
      }
    };
    return {
      source, close,
      async write(frame: number, account: (bytes: number) => void) {
        const { segment } = plan.at(frame);
        const base = continuous ? 0 : segment.firstFrame;
        const from = continuous ? 0 : (segment.editStartMs ?? segment.startMs) / 1000, start = base / plan.fps;
        if (cursor !== base) {
          cursor = base;
          packet = await mediaDeadline(sink.getPacket(from), signal)
            ?? await mediaDeadline(sink.getFirstPacket(), signal);
        }
        const until = from + (frame + 1 - base) / plan.fps;
        const end = continuous ? plan.seconds : from + Math.min((segment.endMs - segment.startMs) / 1000, segment.count / plan.fps);
        while (packet && packet.timestamp < Math.min(until, end)) {
          signal.throwIfAborted();
          // Never pull sound in from an adjacent, unselected interval.
          if (packet.timestamp >= from && packet.duration > 0 && packet.timestamp + packet.duration <= end + 1e-7) {
            const timestamp = start + (packet.timestamp - from);
            if (clock) {
              // Skip a short final packet cut by an edit list. Nonstandard
              // AAC frame lengths cannot safely use our LC silence frames.
              if (Math.abs(packet.duration - clock.seconds) > .0011 && packet.timestamp + packet.duration < end - .001) {
                throw new Error(t('Use mono or stereo AAC-LC for MP4 or Opus for WebM. To export silently, turn off audio.'));
              }
              await fillGap(timestamp, account);
            }
            if (!clock || (clock.cursor === clock.target(timestamp)
              && Math.abs(packet.duration - clock.seconds) <= .0011
              && clock.cursor < clock.target(plan.seconds))) {
              account(packet.byteLength);
              await writePacket(packet.clone({ timestamp: clock?.take() ?? timestamp, duration: clock?.seconds ?? packet.duration }));
              copied = true;
            }
          }
          packet = await mediaDeadline(sink.getNextPacket(packet), signal);
        }
        if (frame + 1 === plan.count) {
          if (!copied) throw new Error(t('No sound in this range. Turn off court audio and retry.'));
          // A trailing gap has no following packet to trigger the usual
          // padding. Preserve its silence and the reviewed end time.
          await fillGap(plan.seconds, account);
        }
      },
    };
  } catch {
    close();
    signal.throwIfAborted();
    throw new Error(t('Use mono or stereo AAC-LC for MP4 or Opus for WebM. To export silently, turn off audio.'));
  }
}
