import type { Gesture } from "../../compose/advice";
import { FASTEST, SLOWEST, type Piece } from "../../compose/piece";
import { MODES } from "../../compose/theory";
import { between, mix, roomIn, type Point } from "../compose/drawing";
import { closing, type Lens } from "./lens";
import type { Score } from "./score";

/** The page, and the part of it that nothing covers. */
export type Frame = { width: number; height: number; left: number; right: number; top: number; bottom: number; small: boolean };

/** What the camera sees: the land, how much it closes on itself, and what keeps its place in the picture. */
export type Shot = { lens: Lens; bend: number; sun: Point; wheel: Point & { radius: number } };

/** Where the eye is: over the whole land when no gesture is named. `step` is what it follows. */
export type Look = { gesture: Gesture | null; passage: number; step: number };

/** Width of the panel beside the land, and its share of the page when it lies below. */
export const SIDE = 360;
export const SHEET = 0.48;
export const NARROW = 820;

export function frameOf(width: number, height: number, near: boolean): Frame {
  const small = width <= NARROW;
  return {
    width,
    height,
    left: 0,
    right: width - (near && !small ? SIDE : 0),
    top: small ? 66 : 92,
    bottom: near && small ? height * (1 - SHEET) : height,
    small
  };
}

/** Where the sun sits for each light and each tempo: the two ends of its course. */
export function skyOf({ left, right, top, bottom, small }: Frame, near: boolean): { west: number; east: number; high: number; low: number } {
  const margin = small ? 40 : 90;
  return { west: left + margin + (near && !small ? 60 : 0), east: right - margin, high: top + (small ? 24 : 44), low: mix(top, bottom, near ? 0.62 : 0.5) };
}

export const seatOf = ({ mode, tempo }: Pick<Piece, "mode" | "tempo">, { west, east, high, low }: ReturnType<typeof skyOf>): Point => ({
  x: mix(west, east, (tempo - SLOWEST) / (FASTEST - SLOWEST)),
  y: mix(high, low, MODES.indexOf(mode) / (MODES.length - 1))
});

/** Points the camera. */
export function aim(score: Score, { mode, tempo }: Pick<Piece, "mode" | "tempo">, { gesture, passage, step }: Look, frame: Frame): Shot {
  const { bar, total, starts } = score;
  const { left, right, top, bottom, height, small } = frame;
  const [wide, tall] = [right - left, bottom - top];
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
  const near = gesture !== null;
  const sun = seatOf({ mode, tempo }, skyOf(frame, near));

  if (gesture === "loop") {
    const radius = Math.min(wide, tall) * 0.285;
    const scale = (2 * Math.PI * radius) / total;
    const lens = { step, x: middle.x, y: middle.y - radius, scale, rise: Math.min(radius * 0.5, scale * bar * 1.5), curve: closing(total, scale) };
    return { lens, bend: 1, sun, wheel: { ...middle, radius: radius * 0.62 } };
  }

  const [from, to] = [starts[passage], starts[passage + 1]];
  const bars = (to - from) / bar;
  /** How many bars fit, when each has at least so many pixels. */
  const fit = (least: number, most: number) => between(wide / least, 1.6, most);
  const shown =
    gesture === null || gesture === "wheel" ? fit(small ? 175 : 340, 5.2)
    : gesture === "tide" ? fit(small ? 84 : 110, 15)
    : Math.min(fit(small ? 175 : 215, 8.4), Math.max(2.2, bars + 0.35));
  const scale = wide / (shown * bar);
  const across = shown * bar;
  const passing = gesture === null || gesture === "wheel" || gesture === "tide";
  const center = passing
    ? step + across * 0.12
    : bars * bar <= across ? (from + to) / 2 : between(step + across * 0.1, from + across / 2 - bar * 0.2, to - across / 2 + bar * 0.2);
  // On a tall page the wheel sails below the land, on a wide one beside it.
  const ground = near ? (gesture === "light" ? 0.84 : 0.78) : small ? 0.68 : 0.74;
  const rise = Math.min(height * 0.32, tall * 0.44, scale * bar * (gesture === "tide" ? 2 : 0.95));
  const radius = small ? 42 : between(Math.min(wide, height) * 0.075, 52, 84);
  const room = roomIn(wide, height);
  const wheel =
    gesture === "wheel"
      ? { ...middle, radius: Math.min(room.right - room.left, bottom - top - 110) / 2 }
      : { x: right - radius * (small ? 2.3 : 2.75), y: near ? bottom + radius * 3 : height - (small ? 74 + radius * 0.7 : radius * 1.12), radius };
  return { lens: { step: center, x: middle.x, y: near ? mix(top, bottom, ground) : height * ground, scale, rise, curve: 0 }, bend: 0, sun, wheel };
}

/** Pixels do not grow by the same amount but by the same share, or a zoom would seem to brake. */
const grow = (from: number, to: number, share: number) => from * (to / from) ** share;

/** Moves the camera part of the way. The land is a loop: it goes the shorter way round. */
export function glide(from: Shot, to: Shot, share: number, total: number): Shot {
  const laps = Math.round((from.lens.step - to.lens.step) / total) * total;
  const scale = grow(from.lens.scale, to.lens.scale, share);
  const bend = mix(from.bend, to.bend, share);
  return {
    lens: {
      step: mix(from.lens.step, to.lens.step + laps, share),
      x: mix(from.lens.x, to.lens.x, share),
      y: mix(from.lens.y, to.lens.y, share),
      scale,
      rise: grow(from.lens.rise, to.lens.rise, share),
      curve: bend < 0.002 ? 0 : bend * closing(total, scale)
    },
    bend,
    sun: { x: mix(from.sun.x, to.sun.x, share), y: mix(from.sun.y, to.sun.y, share) },
    wheel: { x: mix(from.wheel.x, to.wheel.x, share), y: mix(from.wheel.y, to.wheel.y, share), radius: grow(from.wheel.radius, to.wheel.radius, share) }
  };
}
