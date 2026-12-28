import type { Gesture } from "../../compose/advice";
import { FASTEST, SLOWEST, type Piece } from "../../compose/piece";
import { MODES, type Mode } from "../../compose/theory";
import { between, mix, rimIn, roomIn, type Point } from "../compose/drawing";
import { closing, type Lens } from "./lens";
import type { Score } from "./score";

/** What the camera sees: the land, how much it closes on itself, and what keeps its place in the picture. */
export type Shot = {
  lens: Lens;
  /** From 0 for a flat land to 1 for a little planet. */
  bend: number;
  sun: Point;
  wheel: Point & { radius: number };
  /** How much the water rises with each part, in heights of the tallest hill. */
  swell: number;
};

/** Where the eye goes: over the whole land when no gesture is named. */
export type Look = {
  gesture: Gesture | null;
  passage: number;
  /** What it follows, in steps. */
  step: number;
  /** The first step and the last of the figure being written. */
  cell: [from: number, to: number];
};

/** The part of the page where the land is seen whole: the rest of it goes on under the panel. */
export type Frame = { width: number; height: number };

/** The two ends of the sun's course, and its highest and lowest seats. */
export type Course = { west: number; east: number; high: number; low: number };

/** Over the whole land, a narrow page puts one above the other what stands side by side on a wide one. */
const isNarrow = (width: number) => width < 520;

/** Seen closer, the sun leaves some room for the names of the lights; over the whole land, for what is said of the piece. */
export function courseIn({ width, height }: Frame, near: boolean): Course {
  const { top, bottom, small } = roomIn(width, height);
  const under = !near && isNarrow(width);
  const east = width - (small ? 40 : 90);
  const west = near ? (small ? 160 : 180) : under ? 40 : Math.min(400, width * 0.55);
  const high = height < 420 && !under ? 84 : top + (under ? 146 : near ? (small ? 22 : 40) : 56);
  const deep = near ? (small ? 0.85 : 0.62) : small ? 0.5 : 0.45;
  // However low the page, a hand can tell each light from the next.
  return { west, east, high, low: Math.max(high + 90, mix(top, bottom, deep)) };
}

export const seatOf = ({ west, east, high, low }: Course, mode: Mode, tempo: number): Point => ({
  x: mix(west, east, (tempo - SLOWEST) / (FASTEST - SLOWEST)),
  y: mix(high, low, MODES.indexOf(mode) / (MODES.length - 1))
});

/** How each gesture looks at the land. */
type Framing = {
  /** Pixels a bar needs, and bars seen at most. */
  bar: number;
  most: number;
  /** Height of the tallest hill, in bars. */
  steep: number;
  /** Where the ground lies in the picture. */
  ground: number;
};
const FAR: Framing = { bar: 340, most: 5.2, steep: 0.95, ground: 0.74 };
const FRAMINGS: Record<Exclude<Gesture, "loop">, Framing> = {
  light: { bar: 210, most: 8.4, steep: 1.1, ground: 0.84 },
  journey: { bar: 106, most: 8.4, steep: 1.7, ground: 0.83 },
  theme: { bar: 180, most: 2.7, steep: 2, ground: 0.9 },
  stars: { bar: 106, most: 8.4, steep: 1.5, ground: 0.82 },
  wheel: FAR,
  tide: { bar: 104, most: 14, steep: 2.2, ground: 0.8 }
};

/** Points the camera. */
export function aim(score: Score, { mode, tempo }: Pick<Piece, "mode" | "tempo">, { gesture, passage, step, cell }: Look, frame: Frame): Shot {
  const { bar, total, starts } = score;
  const { width, height } = frame;
  const room = roomIn(width, height);
  const { left, right, top, bottom, small } = room;
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
  const sun = seatOf(courseIn(frame, gesture !== null), mode, tempo);

  if (gesture === "loop") {
    // The notes that fly over the planet stay in the picture, however short its way round.
    const half = Math.min(right - left, bottom - top) / 2;
    const radius = Math.max(half * 0.5, half / (1 + (4.95 * Math.PI * bar) / total));
    const scale = (2 * Math.PI * radius) / total;
    const lens = { step, x: middle.x, y: middle.y - radius, scale, rise: (half - radius) / 1.65, curve: closing(total, scale) };
    return { lens, bend: 1, sun, wheel: { ...middle, radius: radius * 0.6 }, swell: 0.05 };
  }

  const framing = gesture ? FRAMINGS[gesture] : FAR;
  const roams = gesture === null || gesture === "wheel" || gesture === "tide";
  const [from, to] = gesture === "theme" ? cell : [starts[passage], starts[passage + 1]];
  const long = (to - from) / bar;
  // On a narrow page the wheel sails below the land, on a wide one beside it. On the lowest, the land goes out by the bottom.
  const below = gesture === null && isNarrow(width);
  let ground = Math.max(top + 40, height * (below ? 0.66 : framing.ground));
  const tallest = Math.min((ground - top) / 1.62, gesture ? Infinity : height * 0.32);
  // A low page shows more of the land, rather than flatter hills.
  const fitting = Math.max(between(width / (framing.bar * (small ? 0.44 : 1)), 1.6, framing.most), (width * framing.steep * 0.5) / tallest);
  const across = Math.min(fitting, roams ? Infinity : long + (gesture === "theme" ? 0.7 : 0.4)) * bar;
  const scale = width / across;
  const ahead = step + across * 0.1;
  const center = roams ? ahead : to - from <= across ? (from + to) / 2 : between(ahead, from + across / 2 - bar * 0.25, to - across / 2 + bar * 0.25);
  let rise = Math.min(scale * bar * framing.steep, tallest);
  if (gesture === "theme") {
    // Notes far enough from one another for a finger, even if the ground has to leave the picture.
    rise = Math.max(rise, Math.min(220, (bottom - top) / 0.8));
    ground = Math.max(ground, top + rise * 1.62);
  }
  const radius = below ? 42 : between(Math.min(width, height) * 0.075, 34, 84);
  return {
    lens: { step: center, x: width / 2, y: ground, scale, rise, curve: 0 },
    bend: 0,
    sun,
    wheel:
      gesture === "wheel"
        ? { ...middle, radius: rimIn(room) }
        : { x: width - radius * (below ? 2.75 : 3.05), y: gesture ? height + radius * 4 : height - (below ? 84 + radius : radius * 1.12), radius },
    swell: gesture === "tide" ? 0.11 : 0.05
  };
}

/** What is seen twice as large comes twice as near: sizes change by shares, or a zoom would seem to brake. */
const zoom = (from: number, to: number, share: number) => from * (to / from) ** share;
const toward = (from: Point, to: Point, share: number): Point => ({ x: mix(from.x, to.x, share), y: mix(from.y, to.y, share) });

/** Moves the camera part of the way. The land is a loop: it goes the shorter way round. */
export function glide(from: Shot, to: Shot, share: number, total: number): Shot {
  const laps = Math.round((from.lens.step - to.lens.step) / total) * total;
  const scale = zoom(from.lens.scale, to.lens.scale, share);
  const bend = Math.abs(to.bend - from.bend) < 0.002 ? to.bend : mix(from.bend, to.bend, share);
  return {
    lens: {
      step: mix(from.lens.step, to.lens.step + laps, share),
      ...toward(from.lens, to.lens, share),
      scale,
      rise: zoom(from.lens.rise, to.lens.rise, share),
      curve: bend * closing(total, scale)
    },
    bend,
    sun: toward(from.sun, to.sun, share),
    wheel: { ...toward(from.wheel, to.wheel, share), radius: zoom(from.wheel.radius, to.wheel.radius, share) },
    swell: mix(from.swell, to.swell, share)
  };
}
