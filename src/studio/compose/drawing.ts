import type { RingId } from "../../compose/piece";
import { pitchClassHue } from "../../graphics/palette";

/** Colour of a pitch class, the one its stones glow in on the island. */
export const tint = (pitchClass: number, lightness = 0.78, chroma = 0.15) => `oklch(${lightness} ${chroma} ${pitchClassHue(pitchClass)})`;

/** Hue of each ring of the wheel. */
export const RING_HUES: Record<RingId, number> = { cascade: 185, chords: 235, bass: 290, low: 350, bright: 30, grain: 70, wood: 115 };

export type Point = { x: number; y: number };

const round = (value: number) => Math.round(value * 100) / 100;
export const at = ({ x, y }: Point) => `${round(x)} ${round(y)}`;

/** A point on a circle. Turns go clockwise, from 0 at the top to 1. */
export function polar(radius: number, turn: number, center: Point = { x: 0, y: 0 }): Point {
  const angle = turn * 2 * Math.PI;
  return { x: center.x + radius * Math.sin(angle), y: center.y - radius * Math.cos(angle) };
}

/** An arc drawn clockwise between two turns, as the end of a path that already stands at `from`. */
const sweep = (radius: number, from: number, to: number, center?: Point) => {
  const half = (from + to) / 2;
  const wide = Math.abs(to - from) > 0.5 ? [half, to] : [to];
  return wide.map((turn) => `A${radius} ${radius} 0 0 ${to > from ? 1 : 0} ${at(polar(radius, turn, center))}`).join("");
};

export const arc = (radius: number, from: number, to: number, center?: Point) => `M${at(polar(radius, from, center))}${sweep(radius, from, to, center)}`;

/** The part of a ring between two radii and two turns. */
export const wedge = (inner: number, outer: number, from: number, to: number, center?: Point) =>
  `${arc(outer, from, to, center)}L${at(polar(inner, to, center))}${sweep(inner, to, from, center)}Z`;

/** A curve that goes through every point without a corner. */
export function smooth(points: Point[], closed = false): string {
  if (points.length < 2) return points.length ? `M${at(points[0])}` : "";
  const count = points.length;
  const point = (index: number) => points[closed ? (index + count) % count : Math.max(0, Math.min(count - 1, index))];
  const bends = Array.from({ length: closed ? count : count - 1 }, (_, index) => {
    const [before, from, to, after] = [-1, 0, 1, 2].map((by) => point(index + by));
    const leave = { x: from.x + (to.x - before.x) / 6, y: from.y + (to.y - before.y) / 6 };
    const reach = { x: to.x - (after.x - from.x) / 6, y: to.y - (after.y - from.y) / 6 };
    return `C${at(leave)} ${at(reach)} ${at(to)}`;
  });
  return `M${at(points[0])}${bends.join("")}${closed ? "Z" : ""}`;
}

/** Where the pointer is inside an element. */
export function pointerIn(event: PointerEvent, element: Element): Point {
  const { left, top } = element.getBoundingClientRect();
  return { x: event.clientX - left, y: event.clientY - top };
}

/** A drawing follows one finger at a time. Another may rest on the glass, or come down first. */
export const mayDraw = (event: PointerEvent, drag: { finger: number } | null) => event.button === 0 && (!drag || drag.finger === event.pointerId);

export const between = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
export const mix = (from: number, to: number, share: number) => from + (to - from) * share;

export type Room = { left: number; right: number; top: number; bottom: number; small: boolean };

/** The part of the stage that neither the steps above nor the player below cover. */
export function roomIn(width: number, height: number): Room {
  const small = width < 600;
  const margin = small ? 14 : 32;
  const [above, below] = small ? [66, 74] : [104, 92];
  // A stage that is not laid out yet measures nothing: the drawings still need some room.
  return { left: margin, right: (width || 320) - margin, top: above, bottom: Math.max(above + 40, (height || 320) - below), small };
}

/** The radius of the wheel, as large as the stage allows. */
export const rimIn = ({ left, right, top, bottom, small }: Room) => Math.min(right - left, bottom - top) / 2 - (small ? 2 : 12);

/** A star that says something is reached, in a square of 24. */
export const STAR = "M12 3.5l2.5 5.7 6.2.6-4.7 4.1 1.4 6.1L12 16.8 6.6 20l1.4-6.1-4.7-4.1 6.2-.6Z";
/** A star as eyes see a bright one, with four rays. */
export const rays = (size: number) => `M0 ${-size}Q0 0 ${size} 0Q0 0 0 ${size}Q0 0 ${-size} 0Q0 0 0 ${-size}Z`;
