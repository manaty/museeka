import { RATE, samplesFor, turnsFor } from "../../hearing/heard";

/** A sound to listen to, at the rate of the ear. It may still be coming in. */
export class Tape {
  length: number;
  ended = false;
  youtubeUrl?: string;
  /** How much of the page is hidden, on the right, by the window that plays this sound. In pixels. */
  hidden = 0;
  private waiting: Array<() => void> = [];

  constructor(private samples = new Float32Array(0)) {
    this.length = samples.length;
  }

  /** All that came in so far. */
  get sound(): Float32Array<ArrayBuffer> {
    return this.samples.subarray(0, this.length);
  }

  get seconds(): number {
    return this.length / RATE;
  }

  add(block: Float32Array): void {
    if (this.ended) return;
    const length = this.length + block.length;
    if (length > this.samples.length) {
      const longer = new Float32Array(Math.max(length, 2 * this.samples.length, 30 * RATE));
      longer.set(this.sound);
      this.samples = longer;
    }
    this.samples.set(block, this.length);
    this.length = length;
    this.tell();
  }

  /** Nothing more will come. The last samples can be left out. */
  end(without = 0): void {
    if (this.ended) return;
    this.length -= without;
    this.ended = true;
    this.tell();
  }

  /** Waits for what has to be heard at one time, or for the end. Tells whether there is anything to hear then. */
  async holds(turn: number): Promise<boolean> {
    while (!this.ended && this.length < samplesFor(turn)) await this.news();
    return turn < turnsFor(this.length);
  }

  /** Settles when something has come in, or when nothing more will. */
  news(): Promise<void> {
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  private tell(): void {
    for (const resolve of this.waiting.splice(0)) resolve();
  }
}
