/** Writes sound as a 16-bit WAV file. A loop says where it starts and ends, for the engines that read it. */
export function writeWav(channels: Float32Array[], rate: number, { loop = false, gain = 1 } = {}): Uint8Array<ArrayBuffer> {
  const frames = channels[0].length;
  const block = channels.length * 2;
  const sampler = loop ? 68 : 0;
  const bytes = new Uint8Array(44 + frames * block + sampler);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => [...value].forEach((letter, index) => view.setUint8(at + index, letter.charCodeAt(0)));
  const long = (at: number, value: number) => view.setUint32(at, value, true);
  const short = (at: number, value: number) => view.setUint16(at, value, true);

  text(0, "RIFF");
  long(4, bytes.length - 8);
  text(8, "WAVEfmt ");
  long(16, 16);
  short(20, 1);
  short(22, channels.length);
  long(24, rate);
  long(28, rate * block);
  short(32, block);
  short(34, 16);
  text(36, "data");
  long(40, frames * block);
  let at = 44;
  for (let frame = 0; frame < frames; frame++) {
    for (const channel of channels) {
      view.setInt16(at, Math.round(Math.max(-1, Math.min(1, channel[frame] * gain)) * 32767), true);
      at += 2;
    }
  }
  if (loop) {
    text(at, "smpl");
    long(at + 4, 60);
    long(at + 16, Math.round(1e9 / rate));
    long(at + 20, 60);
    long(at + 36, 1);
    // One loop, forwards, over the whole file.
    long(at + 56, frames - 1);
  }
  return bytes;
}
