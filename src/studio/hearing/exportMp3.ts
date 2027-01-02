import { RATE } from "../../hearing/heard";
import type { Encoding } from "./mp3.worker";
import type { Tape } from "./tape";

/** Keep the original recording intact for playback and subsequent edits. */
export async function segment(source: Blob | Tape, from: number, to: number): Promise<Encoding> {
  if (!(source instanceof Blob)) {
    return { rate: RATE, channels: [source.sound.slice(Math.round(from * RATE), Math.round(to * RATE))] };
  }
  // Analysis only needs 22.05 kHz. Reopen the file at music quality for export.
  const rate = 44100;
  const buffer = await new OfflineAudioContext(2, 1, rate).decodeAudioData(await source.arrayBuffer());
  const start = Math.round(from * rate);
  const end = Math.round(to * rate);
  if (buffer.numberOfChannels <= 2) {
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i).slice(start, end)
    );
    return { rate, channels };
  }
  // Let Web Audio downmix surround sound to stereo.
  const context = new OfflineAudioContext(2, Math.min(end, buffer.length) - start, rate);
  const player = context.createBufferSource();
  player.buffer = buffer;
  player.connect(context.destination);
  player.start(0, from);
  const stereo = await context.startRendering();
  return { rate, channels: [stereo.getChannelData(0), stereo.getChannelData(1)] };
}

export function encode(worker: Worker, input: Encoding): Promise<Blob> {
  return new Promise((resolve, reject) => {
    worker.onerror = worker.onmessageerror = reject;
    worker.onmessage = ({ data }: MessageEvent<Blob>) => resolve(data);
    worker.postMessage(
      input,
      input.channels.map((channel) => channel.buffer)
    );
  });
}
