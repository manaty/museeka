import type { Ring, Wheel } from "./piece";
import type { ThemeNote } from "./theme";

/** "4:0 2:- 2:4" is a note at home for four steps, two steps of silence, then the fifth above. */
export function readTheme(text: string): ThemeNote[] {
  let at = 0;
  return text.split(/\s+/).flatMap((token) => {
    const [length, step] = token.split(":");
    at += Number(length);
    return step === "-" ? [] : [{ at: at - Number(length), length: Number(length), step: Number(step) }];
  });
}

/** One character per step: a dot for nothing, x for a soft pebble, X for a loud one, or the height it lies at. */
export const readRing = (text: string): Ring =>
  [...text].map((mark) => (mark === "." ? null : mark === "x" ? 0 : mark === "X" ? 1 : Number(mark)));

/** Rings given from the heart of the wheel to its rim. */
export function readWheel(rings: Record<keyof Wheel, string>): Wheel {
  return Object.fromEntries(Object.entries(rings).map(([id, text]) => [id, readRing(text)])) as Wheel;
}
