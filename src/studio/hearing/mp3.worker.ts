import { Mp3Encoder } from "@breezystack/lamejs";

export type Encoding = { channels: Float32Array[]; rate: number };

const FRAME = 1152;

function pcm(samples: Float32Array, at: number): Int16Array {
  const frame = new Int16Array(Math.min(FRAME, samples.length - at));
  for (let i = 0; i < frame.length; i++) {
    frame[i] = Math.max(-32768, Math.min(32767, Math.round(samples[at + i] * 32768)));
  }
  return frame;
}

self.onmessage = ({ data: { channels, rate } }: MessageEvent<Encoding>) => {
  const encoder = new Mp3Encoder(channels.length, rate, rate === 22050 ? 80 : channels.length === 1 ? 128 : 192);
  const parts: BlobPart[] = [];
  const [left, right] = channels;
  for (let at = 0; at < left.length; at += FRAME) {
    const bytes = encoder.encodeBuffer(pcm(left, at), right && pcm(right, at));
    if (bytes.length) parts.push(new Uint8Array(bytes));
  }
  parts.push(new Uint8Array(encoder.flush()));
  self.postMessage(new Blob(parts, { type: "audio/mpeg" }));
};
