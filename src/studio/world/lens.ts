import type { Point } from "../compose/drawing";

/** How the land is looked at. Along it, distances count in steps; above it, in heights of the tallest hill. */
export type Lens = {
  /** The step in the middle of the picture, and where it stands on the screen. */
  step: number;
  x: number;
  y: number;
  /** Pixels in a step, and in a height. */
  scale: number;
  rise: number;
  /** How round the land is: 0 when flat, else one over its radius in pixels. */
  curve: number;
};

const FLAT = 1e-5;

/** Where a place of the land is seen. */
export function seen({ step: middle, x, y, scale, rise, curve }: Lens, step: number, height: number): Point {
  const along = (step - middle) * scale;
  const up = height * rise;
  if (curve < FLAT) return { x: x + along, y: y - up };
  const radius = 1 / curve;
  const angle = along * curve;
  return { x: x + (radius + up) * Math.sin(angle), y: y + radius - (radius + up) * Math.cos(angle) };
}

/** Which way is up at a step, as a turn from the top of the screen. */
export const leanAt = ({ step: middle, scale, curve }: Lens, step: number) => (curve < FLAT ? 0 : (step - middle) * scale * curve);

/** The place of the land seen at a point. */
export function placeAt({ step: middle, x, y, scale, rise, curve }: Lens, point: Point): { step: number; height: number } {
  if (curve < FLAT) return { step: middle + (point.x - x) / scale, height: (y - point.y) / rise };
  const radius = 1 / curve;
  const [dx, dy] = [point.x - x, y + radius - point.y];
  return { step: middle + Math.atan2(dx, dy) / curve / scale, height: (Math.hypot(dx, dy) - radius) / rise };
}

/** How many steps can be seen on each side of the middle, with what leans in from outside. A whole turn of a little planet is seen once. */
export function reach({ x, scale, rise, curve }: Lens, width: number): number {
  const wide = Math.max(x, width - x) + Math.min(40, rise * 0.25);
  if (curve < FLAT) return wide / scale;
  const radius = 1 / curve;
  return (wide < radius ? Math.asin(wide / radius) : Math.PI) / curve / scale;
}

/** How round a land of so many steps must be to close on itself. */
export const closing = (steps: number, scale: number) => (2 * Math.PI) / (steps * scale);
