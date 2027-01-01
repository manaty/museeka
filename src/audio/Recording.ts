import * as Tone from "tone";

/** A recording that plays in time with the notes of the audio engine, on the same clock. */
export class Recording {
  private readonly output = new Tone.Gain(1).toDestination();
  private source: Tone.ToneBufferSource | null = null;
  /** The place it started from, and when. In seconds. */
  private from = 0;
  private since = 0;

  constructor(private readonly buffer: AudioBuffer) {}

  get time(): number {
    return this.source ? Math.min(this.buffer.duration, this.from + Tone.immediate() - this.since) : this.from;
  }

  play(from: number): void {
    this.pause();
    this.from = from;
    this.since = Tone.immediate();
    this.source = new Tone.ToneBufferSource(this.buffer).connect(this.output).start(Tone.now(), from);
  }

  pause(): void {
    this.from = this.time;
    this.source?.stop().dispose();
    this.source = null;
  }

  setVolume(volume: number): void {
    this.output.gain.rampTo(volume, 0.06);
  }

  dispose(): void {
    this.pause(); // a sound that still plays stays in memory
    this.output.dispose();
  }
}
