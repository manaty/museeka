import { mod } from "../../../compose/theory";
import { mix } from "../../compose/drawing";
import { blend, css, type Rgb } from "../color";
import { body, HALF, halo, stand, trace, type Easel } from "../easel";
import { leanAt, seen } from "../lens";
import { lit } from "../lights";
import type { Mound, Spark } from "./skin";

/** What several worlds are made of. */

const WHITE: Rgb = [1, 1, 1];

export const bump = (x: number, middle: number, width: number) => Math.exp(-(((x - middle) / width) ** 2));
/** Chance that needs no memory: always the same for the same number. */
export const dice = (seed: number) => Math.abs(Math.sin(seed * 12.9898 + 4.137) * 43758.5453) % 1;

/** Points to draw along a hill, as many as its size on the screen deserves. */
export const detail = ({ lens, bar }: Easel) => Math.max(10, Math.min(44, Math.round((lens.scale * bar) / 9)));
/** Points to draw along all the land in sight. */
export const details = ({ lens, from, to }: Easel) => Math.max(24, Math.round(((to - from) * lens.scale) / 14));

/** Where the land meets the sky far away, never above the tide in sight. */
export function horizonOf({ lens, from, to, tide }: Easel): number {
  let low = Infinity;
  for (let index = 0; index <= 8; index++) low = Math.min(low, tide(mix(from, to, index / 8)));
  return lens.y - lens.rise * Math.max(0.1, low - 0.04);
}

/** Where something far away stands: it goes by with the land, only slower, and comes back once `margin` pixels out of sight. */
export const passing = ({ width, lens }: Easel, start: number, share: number, margin: number) =>
  mod(start - lens.step * lens.scale * share + margin, width + margin * 2) - margin;

/** The lowest height to paint: the bottom of the picture, or the heart of a planet. */
export const bottomOf = ({ round, lens, height }: Easel) => (round > 0 ? -1 / lens.curve / lens.rise : (lens.y - height) / lens.rise - 0.1);

/** Layers of land that stay behind when the near one goes by. A shape gives heights, in hundredths of a hill. */
export function ridges(easel: Easel, horizon: number, color: Rgb, shape: (x: number, layer: number) => number, { layers = 3, grain = 6 } = {}) {
  const { ctx, width, lens, light, unit, round } = easel;
  if (round >= 1) return;
  ctx.globalAlpha = 1 - round;
  for (let layer = 0; layer < layers; layer++) {
    const near = (layer + 1) / layers;
    const shift = lens.step * lens.scale * (0.02 + 0.18 * near ** 1.6);
    const length = unit * (140 - 50 * near);
    ctx.beginPath();
    ctx.moveTo(-8, horizon + 2);
    for (let x = -8; x <= width + 8; x += grain) ctx.lineTo(x, horizon - Math.max(0, shape((x + shift) / length, layer)) * unit);
    ctx.lineTo(width + 8, horizon + 2);
    ctx.fillStyle = css(blend(lit(color, light, 0.9), light.low, 0.88 - 0.38 * near));
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** One side of a hill looks at the sun, the other is in the shade. */
export function shaded(easel: Easel, step: number, heightAt: (step: number) => number, foot: number, depth = 0.42) {
  const { ctx, lens, sun, light, bar } = easel;
  const center = seen(lens, step, 0);
  const away = Math.sign(center.x - sun.x) || 1;
  const shade = ctx.createLinearGradient(center.x - away * lens.scale * bar * 0.35, 0, center.x + away * lens.scale * bar * 0.7, 0);
  const dark = blend(light.top, [0, 0, 0.1], 0.5);
  shade.addColorStop(0, css(light.sun, 0.12 * light.day));
  shade.addColorStop(0.35, css(dark, 0));
  shade.addColorStop(1, css(dark, depth));
  body(easel, step - HALF * bar, step + HALF * bar, detail(easel), (at) => Math.max(heightAt(at), foot + 0.01), foot);
  ctx.fillStyle = shade;
  ctx.fill();
}

/** Heights along a hill. */
export const slopeOf = ({ step, height, relief }: Mound, bar: number) => (at: number) => height * relief((at - step) / (HALF * bar));

/** The path the sun lays on the water, between two heights of the screen. */
export function glitter({ ctx, light, sun, time, unit }: Easel, top: number, bottom: number, strength: number) {
  ctx.fillStyle = css(blend(light.sun, WHITE, 0.35));
  const rows = Math.max(1, Math.round((bottom - top) / (unit * 2.6)));
  for (let row = 0; row < rows; row++) {
    const down = row / rows;
    const y = top + down ** 1.25 * (bottom - top);
    const wide = unit * (6 + down * 26);
    ctx.globalAlpha = strength * (1 - down) ** 1.3 * (0.3 + light.day * 0.7);
    for (let dash = 0; dash < 3; dash++) {
      const drift = Math.sin(row * 12.9 + dash * 4.1 + time * (0.5 + dash * 0.23));
      const long = wide * (0.2 + 0.5 * Math.abs(Math.sin(row * 7.7 + dash * 2.9 + time * 0.8)));
      ctx.fillRect(sun.x + drift * wide * 0.6 - long / 2, y, long, Math.max(1, unit * (0.25 + down * 0.6)));
    }
  }
  ctx.globalAlpha = 1;
}

/** Light that falls from the sun in wide beams. */
export function beams({ ctx, width, height, light, sun, time, round }: Easel, strength: number) {
  const long = Math.hypot(width, height);
  const glow = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, long * 0.8);
  const color = blend(light.sun, WHITE, 0.4);
  glow.addColorStop(0, css(color, strength * light.day * (1 - round)));
  glow.addColorStop(1, css(color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  for (let beam = 0; beam < 6; beam++) {
    const turn = Math.PI * (0.13 + 0.148 * beam) + Math.sin(time * 0.13 + beam * 2.1) * 0.06;
    const half = 0.045 + 0.045 * dice(beam);
    ctx.moveTo(sun.x, sun.y);
    ctx.lineTo(sun.x + Math.cos(turn - half) * long, sun.y + Math.sin(turn - half) * long);
    ctx.lineTo(sun.x + Math.cos(turn + half) * long, sun.y + Math.sin(turn + half) * long);
    ctx.closePath();
  }
  ctx.fill();
}

/** Everything under a line, down to the bottom of the picture or to the heart of the planet. Colours go by height, from the highest. */
export function below(easel: Easel, heightAt: (step: number) => number, stops: Array<[height: number, color: Rgb, alpha?: number]>) {
  const { ctx, lens, from, to, round } = easel;
  body(easel, from, to, details(easel), heightAt, bottomOf(easel));
  const [top, bottom] = [stops[0][0], stops[stops.length - 1][0]];
  const radius = 1 / lens.curve;
  const heart = { x: lens.x, y: lens.y + radius };
  const paint =
    round > 0
      ? ctx.createRadialGradient(heart.x, heart.y, radius + top * lens.rise, heart.x, heart.y, Math.max(0, radius + bottom * lens.rise))
      : ctx.createLinearGradient(0, lens.y - top * lens.rise, 0, lens.y - bottom * lens.rise);
  for (const [height, color, alpha = 1] of stops) paint.addColorStop((top - height) / (top - bottom), css(color, alpha));
  ctx.fillStyle = paint;
  ctx.fill();
}

/** A plain that comes towards the eye: folds, the lower the darker. */
export function folds(easel: Easel, heights: number[], color: Rgb, alpha: number) {
  const { ctx, from, to } = easel;
  ctx.fillStyle = css(color, alpha);
  for (const [fold, height] of heights.entries()) {
    const wide = 0.42 - fold * 0.08;
    body(easel, from, to, details(easel), (at) => height + 0.03 * Math.sin(at * wide + fold * 2.4) + 0.012 * Math.sin(at * wide * 2.7 + fold), bottomOf(easel));
    ctx.fill();
  }
}

/** Rings that widen from where something was struck. */
export function rings({ ctx }: Easel, size: number, color: Rgb, glow: number) {
  ctx.strokeStyle = css(blend(color, WHITE, 0.5), glow * 0.85);
  ctx.lineWidth = 0.6;
  for (const wide of [1, 1.8]) {
    ctx.beginPath();
    ctx.ellipse(0, 1, size * (1.4 + (1 - glow) * 5) * wide, size * 0.34 * (1 + (1 - glow) * 4) * wide, 0, 0, 7);
    ctx.stroke();
  }
}

/** A light under the surface, as long as its note. */
export function glowUnder(easel: Easel, { step, length, color, glow, awake }: Spark, height: number) {
  const { ctx, lens, unit } = easel;
  const middle = seen(lens, step + length / 2, height);
  ctx.save();
  ctx.translate(middle.x, middle.y);
  ctx.rotate(leanAt(lens, step + length / 2));
  ctx.scale(Math.max(1, (length * lens.scale) / (unit * 14)), 1);
  halo(easel, { x: 0, y: 0 }, unit * (9 + glow * 5), color, awake * (0.4 + glow * 0.6));
  ctx.restore();
}

/** Something struck on the tide: it hops, and rings go away from it. */
export function hop(easel: Easel, { step, color, glow, awake }: Spark, size: number, height: number, draw: () => void) {
  stand(easel, step, easel.tide(step), 1, () => {
    if (glow > 0.02) {
      rings(easel, size, color, glow);
      halo(easel, { x: 0, y: -1 }, size * (3 + glow * 4), color, glow * awake);
    }
    easel.ctx.translate(0, -glow * height);
    draw();
  });
}

/** Smoke that goes away in the wind, in the unit in use. */
export function smoke({ ctx, light, time }: Easel, x: number, y: number, size: number, count = 5) {
  for (let puff = 0; puff < count; puff++) {
    const age = (time * 0.22 + puff / count) % 1;
    ctx.fillStyle = css(blend(light.low, WHITE, 0.4), 0.34 * (1 - age));
    ctx.beginPath();
    ctx.arc(x - age * size * 9, y - age * size * 3 - Math.sin(age * 5 + puff) * size * 0.3, size * (0.5 + age * 1.4), 0, 7);
    ctx.fill();
  }
}

/** A line along the land, at a height given for each step. */
export function edge(easel: Easel, heightAt: (step: number) => number, color: string, thick: number) {
  const { ctx, from, to, hair } = easel;
  ctx.beginPath();
  trace(easel, from, to, details(easel), heightAt);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(hair, thick);
  ctx.stroke();
}
