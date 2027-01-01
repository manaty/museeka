import { RATE } from "../../hearing/heard";
import { resampler } from "../../hearing/resample";
import { LONGEST } from "./ear";
import { Tape } from "./tape";

/** Under this, or so much softer than the loudest moment, nothing is being played: a microphone always hears the room. */
const SILENT = 0.001;
const FAINT = 0.01;
/** A tape ends by itself when nothing has been played for this long, and keeps a little of that silence. In seconds. */
const PATIENCE = 5;
const REST = 0.5;

/** What to do with each block that comes in: a tape begins with the first sound, and ends after a long silence or when it is full. */
export function roll(tape: Tape): (block: Float32Array) => void {
  let silence = 0;
  let loudest = 0;
  return (block) => {
    const loud = block.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    loudest = Math.max(loudest, loud);
    const silent = loud < Math.max(SILENT, FAINT * loudest);
    if (silent && tape.length === 0) return;
    tape.add(block);
    silence = silent ? silence + block.length : 0;
    if (silence >= PATIENCE * RATE) tape.end(silence - REST * RATE);
    else if (tape.seconds >= LONGEST) tape.end();
  };
}

/** Hands over the sound as it comes, all channels together. It runs beside the page, where nothing makes it wait, and is written here so that an open page never has to fetch it. */
const HEAD = `registerProcessor("head", class extends AudioWorkletProcessor {
  block = new Float32Array(2048);
  filled = 0;
  process([channels]) {
    const length = channels[0]?.length ?? 128;
    for (let at = 0; at < length; at++) {
      let sum = 0;
      for (const channel of channels) sum += channel[at];
      this.block[this.filled++] = sum / (channels.length || 1);
      if (this.filled < this.block.length) continue;
      this.port.postMessage(this.block);
      this.filled = 0;
    }
    return true;
  }
});`;

/** Records what a page or a microphone plays, in the memory of this page and nowhere else. It is let go as soon as the tape ends. */
export async function record(stream: MediaStream): Promise<Tape> {
  const context = new AudioContext();
  const close = () => {
    for (const track of stream.getTracks()) track.stop();
    void context.close();
  };
  try {
    const address = URL.createObjectURL(new Blob([HEAD], { type: "text/javascript" }));
    await context.audioWorklet.addModule(address);
    URL.revokeObjectURL(address);
    const head = new AudioWorkletNode(context, "head");
    const tape = new Tape();
    const [slower, take] = [resampler(context.sampleRate, RATE), roll(tape)];
    head.port.onmessage = ({ data }: MessageEvent<Float32Array>) => take(slower(data));
    // Nothing comes out of it, but a browser only runs what leads to the speakers.
    context.createMediaStreamSource(stream).connect(head).connect(context.destination);
    for (const track of stream.getAudioTracks()) track.addEventListener("ended", () => tape.end());
    await context.resume();
    void (async () => {
      while (!tape.ended) await tape.news();
      close();
    })();
    return tape;
  } catch (error) {
    close();
    throw error;
  }
}
