import { ALL_FORMATS, BlobSource, EncodedPacketSink, Input } from 'mediabunny';
import { createFrameIndex, frameAt } from './timeline';

self.onmessage = async (event: MessageEvent<File>) => {
  const input = new Input({ source: new BlobSource(event.data), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('No readable video frames.');
    const packets: { timestamp: number; duration: number; key: boolean }[] = [];
    const sink = new EncodedPacketSink(track);
    for await (const packet of sink.packets(undefined, undefined, { metadataOnly: true })) {
      packets.push({ timestamp: packet.timestamp, duration: packet.duration, key: packet.type === 'key' });
      if (packets.length > 1_000_000) throw new Error('This clip is too long. Choose a shorter excerpt.');
    }
    const index = createFrameIndex(packets);
    const sync = new Uint8Array(Math.ceil(index.timestamps.length / 8));
    for (const p of packets) {
      if (p.key && p.timestamp >= 0) {
        const frame = frameAt(index, p.timestamp);
        sync[frame >> 3] |= 1 << (frame & 7);
      }
    }
    self.postMessage({ index: { ...index, sync } }, { transfer: [index.timestamps.buffer, sync.buffer] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error && error.message === 'This clip is too long. Choose a shorter excerpt.'
      ? error.message : 'Cannot read this video. Try an MP4, MOV or WebM file.' });
  } finally { input.dispose(); }
};
