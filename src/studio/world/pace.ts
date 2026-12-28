import { mix } from "../compose/drawing";

/** Seconds between two pictures, for a machine that keeps some of its time for hands and ears. */
const THRIFTY = 1 / 30;

/** Keeps a land within the means of its machine: fewer pictures when the script is slow, fewer dots when the painting is. */
export class Pace {
  /** Seconds between two pictures, seconds of script for one, and how often they come late, all smoothed. */
  private interval = 1 / 60;
  private work = 0;
  private late = 0;
  private thrifty = false;
  /** Fewer dots are tried once: how many pictures are left to judge them by, and what there was before. */
  private trial: { left: number; density: number; interval: number } | null = null;

  /** `density` is how many dots there are in a pixel of the page. */
  constructor(public density: number) {}

  /** Whether it is time for another picture, so many seconds after the last. */
  due(seconds: number): boolean {
    return !this.thrifty || seconds > THRIFTY - 0.005;
  }

  /** Learns from a picture: the seconds since the last, and those the script took. */
  learn(seconds: number, work: number) {
    this.work = mix(this.work, work, 0.05);
    this.thrifty = this.work > (this.thrifty ? 0.008 : 0.012);
    this.interval = mix(this.interval, seconds, 0.05);
    this.late = mix(this.late, seconds > (this.thrifty ? 0.045 : 0.024) ? 1 : 0, 0.03);
    const { trial } = this;
    if (!trial) {
      if (this.late < 0.7 || this.density <= 1) return;
      this.trial = { left: 60, density: this.density, interval: this.interval };
      this.density = Math.max(1, this.density * 0.6);
    } else if (--trial.left === 0 && this.interval > trial.interval * 0.9) {
      // It changed nothing: the screen itself is slow, as when a phone spares its battery. The dots come back.
      this.density = trial.density;
    }
  }
}
