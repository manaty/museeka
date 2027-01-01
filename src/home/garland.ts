import { HIGHEST, LOWEST, type Place } from "../compose/theme";
import { between, mix, rays, type Point } from "../studio/compose/drawing";
import { blend, css, hex, hue, type Rgb } from "../studio/world/color";
import { halo } from "../studio/world/easel";
import { settle } from "../studio/world/landscape";
import type { Moment, Verse } from "./music";

const EMBER = hex("#ffd98a");
const WHITE: Rgb = [1, 1, 1];
/** Points of the line in a step. */
const FINE = 5;
/** Seconds the trace of a hand lasts. */
const TRACE = 0.9;
/** Seconds the line takes to draw itself when the page opens. */
const DAWN = 1.9;

/** Where the line lives in the picture, and how large it is drawn: `left` and `right` are its first step and its last, `from` and `to` what it hangs from. */
export type Band = { scale: number; left: number; right: number; top: number; bottom: number; from: number; to: number; middle: number; floor: number };

const heightIn = ({ top, bottom }: Band, step: number) => mix(bottom, top, (step - LOWEST) / (HIGHEST - LOWEST));
const stepIn = ({ top, bottom }: Band, y: number) => mix(LOWEST, HIGHEST, (bottom - y) / (bottom - top));
/** The moment and the height a hand points at. */
export const placeIn = (band: Band, size: number, { x, y }: Point): Place => ({
  at: between(((x - band.left) / (band.right - band.left)) * size, 0, size - 0.01),
  step: stepIn(band, y)
});

/** Heights of a curve that goes through some places, from left to right, without a corner. */
function curve(through: Place[], places: number[]): number[] {
  const slope = (index: number) => {
    const [before, after] = [through[index - 1], through[index + 1]];
    return before && after ? (after.step - before.step) / (after.at - before.at) : 0;
  };
  let next = 1;
  return places.map((at) => {
    while (next < through.length - 1 && through[next].at < at) next++;
    const [from, to] = [through[next - 1], through[next]];
    const span = to.at - from.at;
    const share = between((at - from.at) / span, 0, 1);
    const [square, cube] = [share ** 2, share ** 3];
    return (
      (2 * cube - 3 * square + 1) * from.step + (cube - 2 * square + share) * span * slope(next - 1) +
      (3 * square - 2 * cube) * to.step + (cube - square) * span * slope(next)
    );
  });
}

/** The line of light and its stars. It never jumps: it flows from one appearance of the tune to the next. */
export class Garland {
  private heights: number[] = [];
  /** How present a star is at each step, and its colour. */
  private stars: number[] = [];
  private colors: Rgb[] = [];
  private dawn = 0;
  private trace: Array<Point & { age: number }> = [];

  /** Whether something still moves by itself. */
  get settled(): boolean {
    return this.dawn >= 1 && this.trace.length === 0;
  }

  /** Keeps the trace of a hand for a while. */
  mark(point: Point) {
    this.trace.push({ ...point, age: 0 });
  }

  /** `hand` is where a mouse is, or a finger that draws. */
  paint(ctx: CanvasRenderingContext2D, band: Band, { stars, size, at: start, sung }: Verse, { now, clock, seconds, still }: Moment, hand: Point | null, held: boolean) {
    const { scale } = band;
    const wide = (band.right - band.left) / size;
    const x = (at: number) => band.left + at * wide;
    const [lead, tail] = [(band.left - band.from) / wide, (band.to - band.right) / wide];
    const count = Math.round((lead + size + tail) * FINE) + 1;
    const places = Array.from({ length: count }, (_, index) => (index / (count - 1)) * (lead + size + tail) - lead);
    const middle = stepIn(band, band.middle);
    const last = stars.at(-1);
    const goal = curve(
      [
        { at: -lead, step: middle },
        ...stars.map(({ at, step }) => ({ at, step: between(step, LOWEST - 1, HIGHEST + 2) })),
        ...(last && last.length > 5 ? [{ at: last.at + last.length * 0.55, step: last.step }] : []),
        { at: size + tail, step: middle }
      ],
      places
    );
    if (this.heights.length !== count) [this.heights, this.stars, this.colors] = [goal, [], []];
    const ease = still ? 1 : settle(seconds, held ? 0.045 : 0.15);
    this.heights = this.heights.map((height, index) => mix(height, goal[index], ease));
    this.dawn = still ? 1 : Math.min(1, this.dawn + seconds / DAWN);
    const tip = mix(-lead, size + tail, this.dawn ** 2 * (3 - 2 * this.dawn));
    for (let step = 0; step < size; step++) {
      const star = stars.find(({ at }) => at === step);
      this.stars[step] = mix(this.stars[step] ?? 0, star && step <= tip ? 1 : 0, still ? 1 : settle(seconds, 0.12));
      if (star) this.colors[step] = hue(star.pitch, 0.8, 0.16);
    }
    const y = (at: number) => heightIn(band, this.heights[Math.round(((at + lead) / (lead + size + tail)) * (count - 1))]);
    const here = now === null ? null : now - start;
    const shine = ({ at, length }: { at: number; length: number }) => {
      const since = here === null || !sung ? -1 : here - at;
      return since < 0 ? 0 : since < length ? 1 - (since / length) * 0.5 : 0.5 * Math.exp(-(since - length) / 2);
    };

    ctx.globalCompositeOperation = "lighter";
    // Each star hangs over the sea by a string of light.
    for (const star of stars) {
      const [from, shines] = [y(star.at), shine(star)];
      const string = ctx.createLinearGradient(0, from, 0, band.floor);
      string.addColorStop(0, css(this.colors[star.at], this.stars[star.at] * (0.3 + 0.5 * shines)));
      string.addColorStop(1, css(this.colors[star.at], 0));
      ctx.fillStyle = string;
      const half = (0.8 + 4.5 * shines) * scale;
      ctx.fillRect(x(star.at) - half, from, half * 2, band.floor - from);
    }
    const line = new Path2D();
    places.forEach((at, index) => line.lineTo(x(at), heightIn(band, this.heights[index])));
    const colors = ctx.createLinearGradient(band.from, 0, band.to, 0);
    const color = (at: number, rgb: Rgb) => colors.addColorStop(between((at + lead) / (lead + size + tail), 0, 1), css(rgb));
    color(-lead, EMBER);
    for (const star of stars) color(star.at, this.colors[star.at]);
    color(size + tail, EMBER);
    ctx.save();
    ctx.beginPath();
    ctx.rect(band.from, 0, x(tip) - band.from, band.floor);
    ctx.clip();
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.strokeStyle = colors;
    for (const [width, alpha] of [[22, 0.07], [12, 0.13], [6, 0.3], [2.4, 1]]) {
      ctx.lineWidth = width * scale;
      ctx.globalAlpha = alpha;
      ctx.stroke(line);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    this.traces(ctx, seconds);

    for (const star of stars) {
      const [seen, shines] = [this.stars[star.at], shine(star)];
      if (seen < 0.02) continue;
      const center = { x: x(star.at), y: y(star.at) };
      const twinkle = 0.5 + 0.5 * Math.sin(clock * 1.7 + star.at * 1.9);
      // A star grows as a hand comes near.
      const near = hand ? Math.exp(-(((hand.x - center.x) / 46) ** 2)) : 0;
      halo({ ctx }, center, (34 + 8 * twinkle + 40 * shines + 16 * near) * scale * seen, this.colors[star.at], 0.8 + 0.2 * shines);
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.scale(scale, scale);
      ctx.fillStyle = css(blend(this.colors[star.at], WHITE, 0.6 + 0.4 * Math.max(shines, near)));
      ctx.globalAlpha = seen;
      ctx.fill(new Path2D(rays(12 + twinkle * 2 + 9 * shines + 6 * near)));
      ctx.beginPath();
      ctx.arc(0, 0, 4.2 + 2 * shines + 1.5 * near, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    if (hand) halo({ ctx }, hand, held ? 46 : 30, EMBER, held ? 0.9 : 0.55);
    // The firefly draws the line as the page opens, then goes where the music is.
    if (here !== null) this.firefly(ctx, scale, between(here, 0, size), -lead, x, y);
    else if (this.dawn < 1) this.firefly(ctx, scale, tip, -lead, x, y);
    ctx.globalCompositeOperation = "source-over";
  }

  private traces(ctx: CanvasRenderingContext2D, seconds: number) {
    for (const mark of this.trace) mark.age += seconds;
    this.trace = this.trace.filter(({ age }) => age < TRACE);
    for (let index = 1; index < this.trace.length; index++) {
      const [from, to] = [this.trace[index - 1], this.trace[index]];
      const fresh = 1 - to.age / TRACE;
      ctx.strokeStyle = css(EMBER, 0.55 * fresh);
      ctx.lineWidth = 7 * fresh;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
  }

  private firefly(ctx: CanvasRenderingContext2D, scale: number, at: number, first: number, x: (at: number) => number, y: (at: number) => number) {
    for (let back = 18; back > 0; back--) {
      const behind = Math.max(first, at - back * 0.16);
      halo({ ctx }, { x: x(behind), y: y(behind) }, (15 - back * 0.6) * scale, EMBER, 0.34 * (1 - back / 19));
    }
    halo({ ctx }, { x: x(at), y: y(at) }, 40 * scale, EMBER, 0.95);
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.arc(x(at), y(at), 5 * scale, 0, 7);
    ctx.fill();
  }
}
