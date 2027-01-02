import { mod } from "../theory";
import type { Performance, Sound } from "../perform";
import type { Piece } from "../piece";
import { stepSeconds } from "../rhythm";
import type { PartId } from "../voices";
import { Band } from "./band";

/** What to play: read again at every moment, so that a change is heard at once. */
export type Programme = { deskLevels?: number[]; piece: Piece; performance: Performance; focus?: Partial<Record<PartId, number>> };

/** How often the player looks for notes to play, and how far ahead, in seconds. */
const EVERY = 0.04;
const AHEAD = 0.16;
/** Browsers wake a hidden page once a second at most. */
const AHEAD_HIDDEN = 1.6;
/** Milliseconds the last note is left to ring. */
export const RING = 1500;
/** Milliseconds after which nothing can be heard of a few notes tried in silence, not even their hall. */
const FADE = 6000;

/** A volume, then a limiter that keeps the loudest moments from cracking. */
export function outlet(context: AudioContext): GainNode {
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
export function leave(context: AudioContext, volume: GainNode): void {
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
    await band.prepare(piece, performance);
    const step = stepSeconds(piece.meter, piece.tempo);
    const start = context.currentTime + 0.08;
    for (const sound of performance.sounds) band.play(sound, start + sound.at * step, step);
    for (const note of performance.vocals ?? []) band.singers.play(note, start + note.at * step, step);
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
  private asked = false;
  /** Sends the clock to sleep once a few notes have rung out. */
  private rest: number | undefined;

  constructor(private readonly programme: () => Programme) {}

  get playing(): boolean {
    return this.timer !== undefined;
  }

  /** Whether music was asked for, be it heard already or still tuning up. */
  get wanted(): boolean {
    return this.asked;
  }

  /** Whether the browser keeps quiet, until someone clicks. */
  get hushed(): boolean {
    return this.context !== null && this.context.state !== "running";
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
    const { piece, performance, focus, deskLevels } = this.programme();
    if (deskLevels) this.band?.singers.balance(deskLevels);
    await this.band?.prepare(piece, performance, focus);
  }

  /** Starts from a step of the piece, once every instrument is ready. */
  async play(from = 0): Promise<void> {
    if (this.asked) return;
    const band = this.open();
    this.asked = true;
    this.cursor = from;
    try {
      await this.refresh();
    } catch (error) {
      if (band === this.band) this.asked = false;
      throw error;
    }
    // Someone may have changed their mind while the instruments were on their way: the band has gone.
    if (band !== this.band) return;
    const { currentTime } = this.context!;
    this.volume!.gain.cancelScheduledValues(currentTime);
    this.volume!.gain.setValueAtTime(1, currentTime);
    this.anchor = { time: currentTime + 0.08, step: this.cursor };
    this.landing = this.cursor;
    this.pace = this.step();
    this.timer = window.setInterval(() => this.tick(), EVERY * 1000);
    this.tick();
  }

  /** Sends the band home. Nothing is left running, even after a few notes tried in silence. */
  stop(): void {
    this.asked = false;
    window.clearInterval(this.timer);
    window.clearTimeout(this.rest);
    this.timer = undefined;
    if (this.context) leave(this.context, this.volume!);
    this.context = this.volume = this.band = null;
  }

  /** Jumps to another step without stopping: what is on its way still sounds. */
  seek(step: number): void {
    this.anchor = { time: this.timeOf(this.cursor), step };
    this.cursor = this.landing = step;
  }

  /** Goes on in other music on the same beat. `there` tells where a step of the old one is in the new one. */
  carry(there: (step: number) => number): void {
    const heard = this.position();
    this.seek(there(this.cursor));
    if (heard !== null) this.landing = Math.min(this.landing, there(heard));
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
    // A hall costs as much to run empty as full.
    const length = Math.max(0, ...sounds.map(({ at, length }) => at + length)) * step;
    window.clearTimeout(this.rest);
    this.rest = window.setTimeout(() => this.asked || void this.context?.suspend(), length * 1000 + FADE);
  }

  private step(): number {
    const { meter, tempo } = this.programme().piece;
    return stepSeconds(meter, tempo);
  }

  private timeOf(step: number): number {
    return this.anchor.time + (step - this.anchor.step) * this.pace;
  }

  private tick(): void {
    const { sounds, length, vocals } = this.programme().performance;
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
      for (const note of vocals ?? []) {
        if (note.at >= from && note.at < to) this.band!.singers.play(note, this.timeOf(lap + note.at), pace);
      }
      this.cursor = lap + to;
    }
    // The laps already made are forgotten: the piece may grow or shrink at any time.
    const laps = Math.floor(this.cursor / length) * length;
    this.anchor.step -= laps;
    this.landing -= laps;
    this.cursor -= laps;
  }
}
