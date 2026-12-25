import { EncodedPacketSink, VideoSample, type InputVideoTrack } from 'mediabunny';

/** In length-prefixed AVC, nal_ref_idc=0 on a type-1 slice means it is
 * never referenced by another picture (ITU-T H.264 section 7.4.1). Skip ONLY
 * whole access units made entirely of such slices. Unknown layout, SEI,
 * parameter changes, recovery points and damaged packets stay intact. */
export function disposableAvcPicture(data: Uint8Array) {
  let pos = 0;
  while (pos + 5 <= data.byteLength) {
    const size = data[pos] * 0x1000000 + data[pos + 1] * 0x10000 + data[pos + 2] * 256 + data[pos + 3];
    if (size < 2 || data[pos + 4] !== 1) return false;
    pos += 4 + size;
  }
  return pos > 0 && pos === data.byteLength;
}

export async function avcReader(track: InputVideoTrack) {
  if (typeof VideoDecoder === 'undefined' || typeof VideoFrame === 'undefined') return;
  const config = await track.getDecoderConfig();
  if (!config?.codec.startsWith('avc1.') || !config.description) return;
  const source = config.description;
  const header = ArrayBuffer.isView(source)
    ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    : new Uint8Array(source);
  if (header.length < 7 || header[0] !== 1 || (header[4] & 3) !== 3) return;
  const rotation = await track.getRotation();
  const flip = await track.getFlip();
  // Keep the same missing-color fallback as Mediabunny's Chromium
  // VideoSampleSink. Otherwise SD and untagged material can shift color
  // between a paused seek and playback.
  const color = config.colorSpace;
  const decoderConfig = /Chrom(e|ium)\//.test(navigator.userAgent)
    ? { ...config, colorSpace: {
        matrix: color?.matrix ?? 'bt709', primaries: color?.primaries ?? 'bt709',
        transfer: color?.transfer ?? 'bt709', fullRange: color?.fullRange ?? false
      } } satisfies VideoDecoderConfig
    : config;
  return (timestamp: number) => new AvcRun(track, decoderConfig, { rotation, flip }, timestamp);
}

/** Reuse the stream across forward reads. Each returned sample is an
 * original decoded picture, including B-frames. Only pre-roll can be skipped.
 * Fail closed to the general reader if a platform changes sample order or
 * timestamps. Restricted to interactive review and playback. */
export class AvcRun {
  private decoder: VideoDecoder;
  private packets?: ReturnType<EncodedPacketSink['packets']>;
  private pending: VideoFrame[] = [];
  private ended = false;
  private failed?: unknown;
  private wake?: () => void;
  private target: number;
  private last = -Infinity;
  constructor(private track: InputVideoTrack, config: VideoDecoderConfig,
    private transform: { rotation: 0 | 90 | 180 | 270; flip: boolean }, start: number) {
    this.target = start;
    this.decoder = new VideoDecoder({
      output: f => {
        const stamp = f.timestamp / 1e6;
        if (stamp < this.last - .000002 || this.pending.length >= 4) this.failed = new Error('Unexpected AVC output');
        this.last = stamp;
        if (this.failed || stamp < this.target - .000002 || this.decoder.state === 'closed') f.close();
        else this.pending.push(f);
        this.wake?.();
      },
      error: e => { this.failed = e; this.wake?.(); }
    });
    this.decoder.ondequeue = () => this.wake?.();
    try { this.decoder.configure(config); }
    catch (error) { this.close(); throw error; }
  }

  async read(time: number): Promise<VideoSample> {
    this.target = time;
    if (!this.packets) {
      const sink = new EncodedPacketSink(this.track);
      const first = await sink.getKeyPacket(time + .000001);
      if (!first || this.decoder.state === 'closed') throw new Error('No sync sample');
      this.packets = sink.packets(first);
    }
    for (;;) {
      if (this.failed) throw this.failed;
      if (this.decoder.state === 'closed') throw new DOMException('Aborted', 'AbortError');
      while (this.pending.length) {
        const frame = this.pending.shift()!;
        const difference = frame.timestamp / 1e6 - time;
        if (Math.abs(difference) <= .000002) {
          try { return new VideoSample(frame, this.transform); }
          catch (error) { frame.close(); throw error; }
        }
        frame.close();
        if (difference > 0) throw new Error('Unexpected AVC timestamp');
      }
      if (this.ended) throw new Error('Incomplete AVC decode');
      if (this.decoder.decodeQueueSize >= 4) {
        await new Promise<void>(resolve => { this.wake = resolve; });
        this.wake = undefined;
        continue;
      }
      const packet = await this.packets.next();
      if (packet.done) {
        this.ended = true;
        await this.decoder.flush();
        continue;
      }
      const p = packet.value;
      if (p.sideData.alpha) throw new Error('Unsupported AVC side data');
      if (p.timestamp < time - .000002 && p.type === 'delta' && disposableAvcPicture(p.data)) continue;
      this.decoder.decode(p.toEncodedVideoChunk());
    }
  }

  close() {
    this.wake?.();
    if (this.decoder.state !== 'closed') this.decoder.close();
    void this.packets?.return().catch(() => {});
    for (const f of this.pending) f.close();
    this.pending = [];
  }
}
