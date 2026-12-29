import { oklchToLinear, pitchClassHue } from "../../graphics/palette";
import { mix } from "../compose/drawing";

/** A colour that can be mixed and lit: red, green and blue, from 0 to 1. */
export type Rgb = readonly [number, number, number];

export const hex = (code: string): Rgb => [1, 3, 5].map((at) => parseInt(code.slice(at, at + 2), 16) / 255) as unknown as Rgb;

export const blend = (from: Rgb, to: Rgb, share: number): Rgb => [mix(from[0], to[0], share), mix(from[1], to[1], share), mix(from[2], to[2], share)];

export const css = (color: Rgb, alpha = 1): string => {
  const [red, green, blue] = color.map((part) => Math.round(Math.max(0, Math.min(1, part)) * 255));
  return alpha >= 1 ? `rgb(${red},${green},${blue})` : `rgba(${red},${green},${blue},${Math.max(0, alpha).toFixed(3)})`;
};

const curve = (part: number) => (part <= 0.0031308 ? part * 12.92 : 1.055 * part ** (1 / 2.4) - 0.055);

/** A colour given by its angle on the wheel of hues. */
export function oklch(lightness: number, chroma: number, angle: number): Rgb {
  const [red, green, blue] = oklchToLinear(lightness, chroma, angle);
  return [curve(red), curve(green), curve(blue)];
}

/** Colour of a pitch class, as `tint` gives it to a drawing. */
export const hue = (pitchClass: number, lightness: number, chroma: number): Rgb => oklch(lightness, chroma, pitchClassHue(pitchClass));
