// An MP4 sample table describes continuous audio. Leaving holes between
// compressed packets can play the next point early on a decoder that counts
// samples. Fill only those holes, never with audio from an unselected point.
export function aacClock(codec: string, channels: number, rate: number) {
  if (codec !== 'mp4a.40.2' || (channels !== 1 && channels !== 2)
    || !Number.isInteger(rate) || rate < 8000 || rate > 96000) return;
  const seconds = 1024 / rate;
  // AAC-LC raw_data_block, zero spectral bands. One single-channel
  // element or one channel pair, followed by ID_END. No ADTS header.
  const silence = channels === 1 ? new Uint8Array([0x01, 0x18, 0x20, 0x07])
    : new Uint8Array([0x21, 0x10, 0x04, 0x60, 0x8c, 0x1c]);
  let next = 0;
  return {
    seconds, silence,
    // Rounding the absolute destination, rather than individual clips,
    // bounds sync error by half a packet even after hundreds of edits.
    target: (timestamp: number) => Math.round(timestamp / seconds),
    get cursor() { return next; },
    take: () => next++ * seconds,
  };
}
