import { mod } from "../../compose/theory";
import { between, type Point } from "../compose/drawing";

/** Turns from one picture to the next, at most: a third of the way between two blades. With more, they would seem to go backwards. */
const MOST = 1 / 12 / 3;
/** Bars from one picture to the next under which the land seems to stand still. */
const STILL = 0.001;

/** Pixels around the middle of the wheel where a hand has nothing to hold: there, the least move would be half a turn. */
const HUB = 10;

/** Turns a hand gives to the wheel on its way from one place to another, clockwise. Straight through the middle, it gives none. */
export function turnOf(middle: Point, from: Point, to: Point): number {
  const [a, b] = [from, to].map(({ x, y }) => ({ x: x - middle.x, y: y - middle.y }));
  return Math.atan2(a.x * b.y - a.y * b.x, Math.max(HUB * HUB, a.x * b.x + a.y * b.y)) / 2 / Math.PI;
}

/** What the wheel turns on: whatever happens, it never goes against the land. */
export class Axle {
  /** Turns done so far, the way one goes: clockwise when the land comes from the right. */
  turn = 0;
  /** Where the eye and the music were in the last picture. */
  private from: { step: number; now: number | null } | null = null;

  /** Rolls on to the next picture. `share` is how much is done of the way to go for what sounds to be at the top. */
  follow(step: number, now: number | null, bar: number, share: number) {
    const from = this.from ?? { step, now };
    this.from = { step, now };
    const land = between((step - from.step) / bar, -MOST, MOST);
    if (now === null || land < -STILL) {
      this.turn += land;
      return;
    }
    const gone = now - (from.now ?? now);
    const music = gone > 0 && gone < bar / 16 ? gone / bar : 0; // when it jumps, the wheel does not
    // Late, the wheel hurries. Early, it waits.
    const late = mod(now / bar - this.turn - music, 1);
    this.turn += music + between((late > 0.65 ? late - 1 : late) * share, -music, Math.max(MOST - music, music));
  }
}
