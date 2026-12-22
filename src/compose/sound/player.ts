import { mod } from "../theory";
import type { Performance, Sound } from "../perform";
import type { Piece } from "../piece";
import { stepSeconds } from "../rhythm";
import type { PartId } from "../voices";
import { Band } from "./band";

/** What to play: read again at every moment, so that a change is heard at once. */
export type Programme = { piece: Piece; performance: Performance; focus?: Partial<Record<PartId, number>> };

/** How often the player looks for notes to play, and how far ahead, in seconds. */
const EVERY = 0.04;
const AHEAD = 0.16;
/** Browsers wake a hidden page once a second at most. */
const AHEAD_HIDDEN = 1.6;
/** Milliseconds the last note is left to ring. */
const RING = 1500;

/** A volume, then a limiter that keeps the loudest moments from cracking. */
function outlet(context: AudioContext): GainNode {
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -5;
  limiter.knee.value = 4;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  limiter.connect(context.destination);
  const volume = context.createGain();
  volume.connect(limiter);
  return volume;
}

/** Closes a context gently, taking with it the notes already on their way. */
function leave(context: AudioContext, volume: GainNode): void {
  volume.gain.setTargetAtTime(0, context.currentTime, 0.05);
  window.setTimeout(() => void context.close(), 400);
}

/** Plays something once, from start to end. Returns what stops it. */
export function playOnce({ piece, performance }: Programme): { stop: () => void; done: Promise<void> } {
  const context = new AudioContext();
  const volume = outlet(context);
  const band = new Band(context, volume);
  let stop = () => {};
  const done = (async () => {
    const stopped = new Promise<void>((resolve) => (stop = resolve));
    await band.prepare(piece);
    const step = stepSeconds(piece.meter, piece.tempo);
    const start = context.currentTime + 0.08;
    for (const sound of performance.sounds) band.play(sound, start + sound.at * step, step);
    await Promise.race([stopped, new Promise((resolve) => setTimeout(resolve, performance.length * step * 1000 + RING))]);
  })().finally(() => leave(context, volume));
  return { stop: () => stop(), done };
}

/** Plays a composition in a loop, live, while it is being written. */
export class Player {
  private context: AudioContext | null = null;
  private volume: GainNode | null = null;
  private band: Band | null = null;
  private timer: number | undefined;
  /** A moment of the clock and the step that sounds then. */
  private anchor = { time: 0, step: 0 };
  /** The next step to schedule. */
  private cursor = 0;
  /** Where the last start or jump landed. */
  private landing = 0;
  private pace = 0;
  private wanted = false;

  constructor(private readonly programme: () => Programme) {}

  get playing(): boolean {
    return this.timer !== undefined;
  }

  /** The first call must come from a click or a key, or the browser keeps quiet. */
  private open(): Band {
    if (!this.context) {
      const context = new AudioContext({ latencyHint: "interactive" });
      this.volume = outlet(context);
      this.context = context;
      this.band = new Band(context, this.volume);
    }
    void this.context.resume();
    return this.band!;
  }

  /** Follows a change of instruments, volumes or tempo. */
  async refresh(): Promise<void> {
    const { piece, focus } = this.programme();
    await this.band?.prepare(piece, focus);
  }

  /** Starts from a step of the piece, once every instrument is ready. */
  async play(from = 0): Promise<void> {
    if (this.playing || this.wanted) return;
    this.wanted = true;
    try {
      this.open();
      await this.refresh();
    } catch (error) {
      this.wanted = false;
      throw error;
    }
    // Someone may have changed their mind while the instruments were on their way.
    if (!this.wanted) return;
    const context = this.context!;
    this.volume!.gain.cancelScheduledValues(context.currentTime);
    this.volume!.gain.setValueAtTime(1, context.currentTime);
    this.anchor = { time: context.currentTime + 0.08, step: from };
    this.cursor = this.landing = from;
    this.pace = this.step();
    this.timer = window.setInterval(() => this.tick(), EVERY * 1000);
    this.tick();
  }

  stop(): void {
    this.wanted = false;
    if (!this.playing) return;
    window.clearInterval(this.timer);
    this.timer = undefined;
    leave(this.context!, this.volume!);
    this.context = this.volume = this.band = null;
  }

  /** Jumps to another step without stopping: what is on its way still sounds. */
  seek(step: number): void {
    if (!this.playing) return;
    this.anchor = { time: this.timeOf(this.cursor), step };
    this.cursor = this.landing = step;
  }

  /** The step being heard, or null in silence. */
  position(): number | null {
    if (!this.playing || !this.context) return null;
    const heard = this.context.currentTime - (this.context.outputLatency || this.context.baseLatency || 0);
    const step = this.anchor.step + (heard - this.anchor.time) / this.pace;
    return mod(Math.max(this.landing, step), this.programme().performance.length);
  }

  /** Lets a few notes be heard right away, to answer a gesture. */
  async taste(sounds: Sound[]): Promise<void> {
    const band = this.open();
    const ready = this.refresh();
    // The others may still be tuning up.
    await Promise.race([ready, band.ready(new Set(sounds.map(({ part }) => part)))]);
    if (band !== this.band) return;
    const { currentTime } = this.context!;
    if (!this.playing) this.volume!.gain.setValueAtTime(1, currentTime);
    const step = this.step();
    for (const sound of sounds) band.play(sound, currentTime + 0.02 + sound.at * step, step);
  }

  private step(): number {
    const { meter, tempo } = this.programme().piece;
    return stepSeconds(meter, tempo);
  }

  private timeOf(step: number): number {
    return this.anchor.time + (step - this.anchor.step) * this.pace;
  }

  private tick(): void {
    const { sounds, length } = this.programme().performance;
    const pace = this.step();
    if (pace !== this.pace) {
      // The new tempo starts from the next note, not from the first.
      this.anchor = { time: this.timeOf(this.cursor), step: this.cursor };
      this.pace = pace;
    }
    const now = this.context!.currentTime;
    // After a long sleep, the player takes the music back where it should be.
    if (this.timeOf(this.cursor) < now - 0.05) this.cursor = this.anchor.step + (now - this.anchor.time) / pace;
    const until = this.anchor.step + (now + (document.hidden ? AHEAD_HIDDEN : AHEAD) - this.anchor.time) / pace;
    while (this.cursor < until) {
      const lap = Math.floor(this.cursor / length) * length;
      const [from, to] = [this.cursor - lap, Math.min(until - lap, length)];
      for (const sound of sounds) {
        if (sound.at >= from && sound.at < to) this.band!.play(sound, this.timeOf(lap + sound.at), pace);
      }
      this.cursor = lap + to;
    }
  }
}
