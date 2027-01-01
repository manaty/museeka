import { RATE } from "../../hearing/heard";
import { resampler } from "../../hearing/resample";
import { LONGEST } from "./ear";
import { Tape } from "./tape";

/** Under this, or so much softer than the loudest moment, nothing is being played: a microphone always hears the room. */
const SILENT = 0.001;
const FAINT = 0.01;
/**
 * The silence after which a tape ends by itself. It is short after a whole song, and longer after something that may come
 * before one, like an advertisement. A door that closes is not even that. In seconds, as all that follows.
 */
const patienceAfter = (played: number) => (played < 3 ? Infinity : played < 60 ? 30 : 5);
/** What is kept of that silence. */
const REST = 0.5;

/** What to do with each block that comes in: a tape begins with the first sound, and ends after a long silence or when it is full. */
export function roll(tape: Tape): (block: Float32Array) => void {
  let [loudest, played, silence] = [0, 0, 0];
  let before: Float32Array | null = null;
  return (block) => {
    const loud = block.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    if (FAINT * loud > loudest) played = 0; // all there was before was only the room
    loudest = Math.max(loudest, loud);
    const silent = loud < Math.max(SILENT, FAINT * loudest);
    if (silent && tape.length === 0) {
      before = block;
      return;
    }
    if (before) tape.add(before); // the ear only finds a note that begins after something
    before = null;
    tape.add(block);
    if (!silent) played += block.length / RATE;
    silence = silent ? silence + block.length / RATE : 0;
    if (silence >= patienceAfter(played)) tape.end(Math.round((silence - REST) * RATE));
    else if (tape.seconds >= LONGEST) tape.end(tape.length - LONGEST * RATE);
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
  // A tablet that nobody touches falls asleep, and hears nothing more.
  const awake = navigator.wakeLock?.request("screen").catch(() => null);
  const close = () => {
    for (const track of stream.getTracks()) track.stop();
    void context.close();
    void awake?.then((lock) => lock?.release());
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
