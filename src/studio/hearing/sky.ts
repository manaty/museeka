import { HOP, KEPT, KEYS, LOWEST, RATE } from "../../hearing/heard";

/** Seconds in what is heard at one time. */
export const TURN = (KEPT * HOP) / RATE;
/** The highest note of a piano. */
export const HIGHEST = LOWEST + KEYS - 1;

/** The part of the music in sight: from a moment on, for some seconds, between two notes. */
export type View = { from: number; seconds: number; low: number; high: number };
export type Size = { width: number; height: number };

/** A note in the sky. A faint one was heard, but is not in the song. */
export type Star = { start: number; end: number; midi: number; color: string; strength: number; faint: boolean };

/** Below this likelihood there is nothing to see. */
const FAINTEST = 0.14;
const [DUSK, GOLD] = [
  [92, 116, 255],
  [255, 217, 138]
];

/** What was heard at one time as a glow, from blue for a doubt to gold for a certainty: one point for each frame and each key. */
export function glowOf(held: Float32Array): HTMLCanvasElement {
  const glow = document.createElement("canvas");
  glow.width = held.length / KEYS;
  glow.height = KEYS;
  const context = glow.getContext("2d")!;
  const picture = context.createImageData(glow.width, KEYS);
  held.forEach((likely, at) => {
    const sure = Math.max(0, likely - FAINTEST) / (1 - FAINTEST);
    const point = 4 * ((KEYS - 1 - (at % KEYS)) * glow.width + Math.floor(at / KEYS));
    DUSK.forEach((dusk, channel) => (picture.data[point + channel] = dusk + (GOLD[channel] - dusk) * sure));
    picture.data[point + 3] = 255 * sure ** 0.7;
  });
  context.putImageData(picture, 0, 0);
  return glow;
}

/** Height of a note in the view, and how thick it is drawn. */
function rowsOf({ low, high }: View, { height }: Size) {
  const row = height / (high - low + 1);
  return { row, middle: (midi: number) => (high - midi + 0.5) * row, thick: Math.min(16, Math.max(2, row * 0.72)) };
}

/** What was heard, up to a moment. */
export function paintGlow(context: CanvasRenderingContext2D, size: Size, view: View, glows: Array<HTMLCanvasElement | undefined>, strength: number, until = Infinity): void {
  const { row, middle } = rowsOf(view, size);
  context.save();
  if (until < Infinity) {
    context.beginPath();
    context.rect(0, 0, Math.max(0, ((until - view.from) / view.seconds) * size.width), size.height);
    context.clip();
  }
  /** On whole points of the screen, or a seam would show between two glows. */
  const sharp = context.getTransform().a;
  const edgeOf = (turn: number) => Math.round(((turn * TURN - view.from) / view.seconds) * size.width * sharp) / sharp;
  context.globalAlpha = strength;
  for (let turn = Math.max(0, Math.floor(view.from / TURN)); turn < glows.length && turn * TURN < view.from + view.seconds; turn++) {
    const glow = glows[turn];
    if (glow) context.drawImage(glow, edgeOf(turn), middle(HIGHEST) - row / 2, edgeOf(turn + 1) - edgeOf(turn), KEYS * row);
  }
  context.restore();
}

/** Pixels from one stroke of the sound to the next, and how many samples are looked at for each, at most. */
const STROKE = 5;
const LOOKED_AT = 256;

/** A sound nobody has listened to yet, from a moment on: the louder, the taller. */
export function paintWave(context: CanvasRenderingContext2D, { width, height }: Size, view: View, sound: Float32Array, from: number): void {
  const each = (STROKE * view.seconds) / width;
  context.fillStyle = "rgba(255, 246, 230, 0.75)";
  for (let stroke = Math.ceil(Math.max(from, view.from) / each); stroke * each < view.from + view.seconds; stroke++) {
    const [first, last] = [stroke * each * RATE, (stroke + 1) * each * RATE].map(Math.round);
    if (first >= sound.length) return;
    let loud = 0;
    for (let at = first; at < Math.min(last, sound.length); at += Math.ceil((last - first) / LOOKED_AT)) loud = Math.max(loud, Math.abs(sound[at]));
    const tall = Math.max(2, Math.sqrt(Math.min(1, loud)) * height * 0.72);
    context.fillRect(((stroke * each - view.from) / view.seconds) * width, (height - tall) / 2, STROKE / 2, tall);
  }
}

/** The moment being listened to, where the sound turns into notes. */
export function paintReading(context: CanvasRenderingContext2D, { width, height }: Size, view: View, moment: number): void {
  const x = ((moment - view.from) / view.seconds) * width;
  const light = context.createLinearGradient(x - 46, 0, x, 0);
  light.addColorStop(0, "rgba(255, 217, 138, 0)");
  light.addColorStop(1, "rgba(255, 217, 138, 0.3)");
  context.fillStyle = light;
  context.fillRect(x - 46, 0, 46, height);
  context.fillStyle = "#ffd98a";
  context.fillRect(x - 1, 0, 2, height);
}

/** Puts what is left out of the song in the shade. */
export function paintShade(context: CanvasRenderingContext2D, { width, height }: Size, view: View, kept: { from: number; to: number }): void {
  const [from, to] = [kept.from, kept.to].map((moment) => Math.min(width, Math.max(0, ((moment - view.from) / view.seconds) * width)));
  context.fillStyle = "rgba(6, 9, 27, 0.78)";
  context.fillRect(0, 0, from, height);
  context.fillRect(to, 0, width - to, height);
}

/** The shape of a note, from its left edge and the middle of its height. */
function capsule(context: CanvasRenderingContext2D, x: number, y: number, long: number, tall: number): void {
  const round = tall / 2;
  context.beginPath();
  context.arc(x + round, y, round, Math.PI / 2, 1.5 * Math.PI);
  context.arc(x + Math.max(tall, long) - round, y, round, -Math.PI / 2, Math.PI / 2);
  context.closePath();
}

/** Draws the notes in sight. Those sounding at `now` shine. */
export function paintStars(context: CanvasRenderingContext2D, size: Size, view: View, stars: Star[], now: number, strength: number): void {
  const { middle, thick } = rowsOf(view, size);
  const across = size.width / view.seconds;
  for (const { start, end, midi, color, strength: force, faint } of stars) {
    if (end < view.from || start > view.from + view.seconds) continue;
    const [x, y, long] = [(start - view.from) * across, middle(midi), (end - start) * across - 1];
    if (faint) {
      context.globalAlpha = 0.45 * strength;
      context.strokeStyle = color;
      context.lineWidth = 1;
      capsule(context, x, y, long, thick * 0.8);
      context.stroke();
      continue;
    }
    const shining = start <= now && now < end;
    if (shining) {
      context.globalAlpha = 0.28 * strength;
      context.fillStyle = color;
      capsule(context, x - thick, y, long + 2 * thick, thick * 3);
      context.fill();
    }
    const fade = context.createLinearGradient(x, 0, x + Math.max(thick, long), 0);
    fade.addColorStop(0, shining ? "#fff" : color);
    fade.addColorStop(1, `${color}66`);
    context.globalAlpha = (shining ? 1 : 0.55 + 0.45 * force) * strength;
    context.fillStyle = fade;
    capsule(context, x, y, long, thick);
    context.fill();
  }
  context.globalAlpha = 1;
}

/** A ring around the note in hand. */
export function paintRing(context: CanvasRenderingContext2D, size: Size, view: View, { start, end, midi }: Star): void {
  const { middle, thick } = rowsOf(view, size);
  const across = size.width / view.seconds;
  context.strokeStyle = "#fff6e6";
  context.lineWidth = 2;
  capsule(context, (start - view.from) * across - 5, middle(midi), Math.max(thick, (end - start) * across - 1) + 10, thick + 10);
  context.stroke();
}

/** A thin upright line at each of these moments. */
export function paintMoments(context: CanvasRenderingContext2D, { width, height }: Size, view: View, moments: number[], color: string): void {
  context.fillStyle = color;
  for (const moment of moments) {
    if (moment >= view.from && moment <= view.from + view.seconds) context.fillRect(Math.round(((moment - view.from) / view.seconds) * width), 0, 1, height);
  }
}

/** The note closest to a point, if it is within reach of a finger. Of two in the same place, it is the one drawn over the other. */
export function starAt<Item extends { start: number; end: number; midi: number }>(stars: Item[], size: Size, view: View, x: number, y: number, reach = 16): Item | null {
  const { middle } = rowsOf(view, size);
  const across = size.width / view.seconds;
  let [closest, least]: [Item | null, number] = [null, reach];
  for (const star of stars) {
    const [left, right] = [(star.start - view.from) * across, (star.end - view.from) * across];
    const away = Math.hypot(Math.max(0, left - x, x - right), y - middle(star.midi));
    if (away <= least) [closest, least] = [star, away];
  }
  return closest;
}

type Spot = { start: number; end: number; midi: number };
/** A second counts for this many semitones, when looking for the note above another one. */
const ASIDE = 10;

/**
 * The note an arrow key leads to: before or after another one in time, or the closest one above or below that sounds with it.
 * From a mere moment, under all its notes, the first one that comes.
 */
export function starFrom<Item extends Spot>(stars: Item[], here: Spot, key: string): Item | null {
  const order = (a: Spot, b: Spot) => a.start - b.start || a.midi - b.midi;
  const inOrder = [...stars].sort(order);
  if (key === "ArrowLeft") return inOrder.filter((star) => order(star, here) < 0).pop() ?? null;
  if (key === "ArrowRight" || here.midi === -Infinity) return inOrder.find((star) => order(star, here) > 0) ?? null;
  const above = (star: Item) => (key === "ArrowUp" ? star.midi - here.midi : here.midi - star.midi);
  const away = (star: Item) => above(star) + ASIDE * Math.abs(star.start - here.start);
  const together = inOrder.filter((star) => above(star) > 0 && star.start < here.end && here.start < star.end);
  return together.sort((a, b) => away(a) - away(b))[0] ?? null;
}

/** Makes a canvas as sharp as the screen, and clears it. */
export function prepared(canvas: HTMLCanvasElement): { context: CanvasRenderingContext2D; size: Size } {
  const size = { width: canvas.clientWidth, height: canvas.clientHeight };
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  const [wide, tall] = [Math.round(size.width * sharp), Math.round(size.height * sharp)];
  if (canvas.width !== wide || canvas.height !== tall) Object.assign(canvas, { width: wide, height: tall });
  const context = canvas.getContext("2d")!;
  context.setTransform(sharp, 0, 0, sharp, 0, 0);
  context.clearRect(0, 0, size.width, size.height);
  return { context, size };
}
