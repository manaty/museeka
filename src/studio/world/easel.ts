import { createSeededRandom, type Random } from "../../generation/random";
import type { Point } from "../compose/drawing";
import { css, type Rgb } from "./color";
import { leanAt, seen, type Lens } from "./lens";
import type { Light } from "./lights";

/** Everything a world needs to paint what it holds. */
export type Easel = {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  lens: Lens;
  light: Light;
  /** Seconds, for what moves by itself. */
  time: number;
  /** Pixels in a hundredth of the tallest hill. */
  unit: number;
  /** The thinnest line that shows, in pixels: one dot. */
  hair: number;
  /** 0 over a flat land, 1 around a little planet. */
  round: number;
  sun: Point;
  /** The steps in sight. */
  from: number;
  to: number;
  /** Steps in a bar. */
  bar: number;
  /** Height of the land and of the tide at a step. */
  land: (step: number) => number;
  tide: (step: number) => number;
};

/** Where dots show, things stand on one. */
export const snap = (place: number, dot: number) => (dot > 1 ? Math.round(place / dot) * dot : place);

/** Draws something that stands on the land, up being towards negative numbers, in hundredths of a hill. */
export function stand({ ctx, lens, unit, hair }: Easel, step: number, height: number, size: number, draw: () => void) {
  const { x, y } = seen(lens, step, height);
  ctx.save();
  ctx.translate(snap(x, hair), snap(y, hair));
  ctx.rotate(leanAt(lens, step));
  ctx.scale(unit * size, unit * size);
  draw();
  ctx.restore();
}

/** Follows the land from one step to another, at the height given for each. */
export function trace({ ctx, lens }: Easel, from: number, to: number, count: number, heightAt: (step: number) => number, joined = false) {
  for (let index = 0; index <= count; index++) {
    const step = from + ((to - from) * index) / count;
    const { x, y } = seen(lens, step, heightAt(step));
    if (index === 0 && !joined) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

/** The land between two steps, down to a depth. */
export function body(easel: Easel, from: number, to: number, count: number, heightAt: (step: number) => number, depth: number) {
  const { ctx } = easel;
  ctx.beginPath();
  trace(easel, from, to, count, heightAt);
  trace(easel, to, from, easel.round > 0 ? count : 1, () => depth, true);
  ctx.closePath();
}

/** Fills what has just been traced with colours that change with height. */
export function pour({ ctx, lens, unit }: Easel, step: number, stops: Array<[height: number, color: string]>) {
  const { x, y } = seen(lens, step, 0);
  const [top, bottom] = [Math.max(...stops.map(([height]) => height)), Math.min(...stops.map(([height]) => height))];
  const gradient = ctx.createLinearGradient(0, -top * 100, 0, -bottom * 100);
  for (const [height, color] of stops) gradient.addColorStop((top - height) / (top - bottom || 1), color);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(leanAt(lens, step));
  ctx.scale(unit, unit);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.restore();
}

const halos = new Map<string, HTMLCanvasElement>();
/** A soft ball of light. The same colours come back all the time: each is painted once. */
export function halo({ ctx }: Pick<Easel, "ctx">, { x, y }: Point, radius: number, color: Rgb, strength: number) {
  if (strength <= 0.01 || radius <= 0) return;
  const name = color.map((part) => Math.round(part * 24)).join();
  let sprite = halos.get(name);
  if (!sprite) {
    if (halos.size > 400) halos.clear();
    sprite = document.createElement("canvas");
    sprite.width = sprite.height = 96;
    const brush = sprite.getContext("2d")!;
    const gradient = brush.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (const [at, alpha] of [[0, 1], [0.18, 0.62], [0.4, 0.26], [0.7, 0.07], [1, 0]]) gradient.addColorStop(at, css(color, alpha));
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 96, 96);
    halos.set(name, sprite);
  }
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * Math.min(1, strength);
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = before;
}

const seedOf = (name: string) => [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) | 0, 7);
/** Chance that always falls the same way for the same name. */
export const chance = (name: string): Random => createSeededRandom(seedOf(name));

const decided = new Map<string, unknown>();
/** What chance decides once for a name, and never again. */
export function once<T>(name: string, decide: (random: Random) => T): T {
  if (!decided.has(name)) {
    if (decided.size > 1000) decided.clear();
    decided.set(name, decide(chance(name)));
  }
  return decided.get(name) as T;
}

/** Half the width of a hill, in bars: neighbours overlap a little. */
export const HALF = 0.78;
const SAMPLES = 48;
export type Relief = (place: number) => number;

/** Remembers a silhouette, from -1 at its left end to 1 at its right end, so that its summit stands at 1. */
export function carved(shape: Relief): Relief {
  const heights = Array.from({ length: SAMPLES + 1 }, (_, index) => shape((index / SAMPLES) * 2 - 1));
  const top = Math.max(...heights);
  return (place) => {
    if (place <= -1 || place >= 1) return 0;
    const at = ((place + 1) / 2) * SAMPLES;
    const index = Math.min(SAMPLES - 1, Math.floor(at));
    return (heights[index] + (heights[index + 1] - heights[index]) * (at - index)) / top;
  };
}
