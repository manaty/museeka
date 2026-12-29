import type { Block, Cell, Part, Ring, Section, Wheel } from "./piece";
import type { ThemeNote } from "./theme";
import type { Chord, ChordColor, Mode } from "./theory";
import { PARTS, type PartId, type VoiceId } from "./voices";

/** The shorthand in which the pieces that come with the Studio are written. */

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

/** A chord of the scale, by the number of steps from home to its root. */
export const on = (degree: number, color?: ChordColor): Chord => (color ? { degree, color } : { degree });

/** A chord of another key, by the semitones from home to its root. */
export const far = (degree: number, root: number, major: boolean, color?: ChordColor): Chord => ({
  ...on(degree, color),
  borrowed: { root, major }
});

/** The major chord a fifth above home, which leads back there from any light. */
export const FIVE = far(4, 7, true);

/** Chords, a theme, and what becomes of it each time it comes back. */
export const section = (chords: Chord[], theme: string, ...path: Array<Partial<Cell>>): Section => ({
  chords,
  span: (chords.length / path.length) as 1 | 2,
  theme: readTheme(theme),
  path: path.map((cell) => ({ shift: 0, ...cell }))
});

/** Parts from the first the tide covers to the last. The ones left out stay silent. */
export function parts(...voices: Array<[PartId, VoiceId, number?]>): Part[] {
  const playing = voices.map(([id, voice, volume = 1]) => ({ id, voice, volume, on: true }));
  const spare: Record<PartId, VoiceId> = { pad: "mist", bass: "bass", cascade: "harp", melody: "piano", counter: "cello", drums: "soft" };
  const silent = PARTS.filter((id) => !voices.some(([used]) => used === id)).map((id) => ({ id, voice: spare[id], volume: 1, on: false }));
  return [...playing, ...silent];
}

/** The section and the level of each passage, then its light when it has one of its own. */
export const tide = (...passages: Array<[number, number, Mode?]>): Block[] =>
  passages.map(([index, level, mode]) => ({ section: index, level, ...(mode && { mode }) }));
