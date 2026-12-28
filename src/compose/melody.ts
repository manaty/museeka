import { cellSize, type Cell, type Piece, type Section } from "./piece";
import { barOf, weightOf, type Meter } from "./rhythm";
import { climb, inChord, mod, scaleUnder, STEPS, type Chord } from "./theory";
import type { ThemeNote } from "./theme";

/** A note of the melody as it is heard. `at` counts from the start of the section, `semitones` from home. */
export type SungNote = ThemeNote & { cell: number; semitones: number };

/** The nearest step that suits, looking up first when two are as near. */
function nearest(step: number, suits: (step: number) => boolean): number | null {
  for (let distance = 0; distance <= STEPS; distance++) {
    if (suits(step + distance)) return step + distance;
    if (suits(step - distance)) return step - distance;
  }
  return null;
}

/** Twice the height of the water a theme is mirrored in. */
export const mirrorOf = (notes: ThemeNote[]) => Math.min(...notes.map(({ step }) => step)) + Math.max(...notes.map(({ step }) => step));

/** The theme as one cell turns it over, before it meets the chords. */
export function turned(section: Section, cell: Cell, size: number): ThemeNote[] {
  if (cell.rest) return [];
  let notes = cell.own ?? section.theme;
  if (cell.mirror && notes.length) {
    const sum = mirrorOf(notes);
    notes = notes.map((note) => ({ ...note, step: sum - note.step }));
  }
  if (cell.backward) notes = notes.map((note) => ({ ...note, at: size - note.at - note.length })).reverse();
  return notes.map((note) => ({ ...note, step: note.step + cell.shift }));
}

/** Closes a figure on one long note: away from home for a question, at home for an answer. */
function close(notes: ThemeNote[], ending: Cell["ending"], size: number, meter: Meter, chord: (at: number) => Pick<Harmony, "holds">): ThemeNote[] {
  if (!ending || !notes.length) return notes;
  const lands = ({ at }: ThemeNote) => at >= size / 2 && at <= size - barOf(meter) / 2 && weightOf(meter, at) >= 0.5;
  const last = notes.filter(lands).at(-1) ?? notes[notes.length - 1];
  const { holds } = chord(last.at);
  const home = (step: number) => mod(step, STEPS) === 0;
  const step = nearest(last.step, ending === "answer" ? home : (each) => !home(each) && holds(each)) ?? last.step;
  return [...notes.filter(({ at }) => at < last.at), { at: last.at, length: size - last.at, step }];
}

type Harmony = { chord: Chord; holds: (step: number) => boolean };

/** Notes the ear leans on: they last, or they open a bar. */
const leans = (meter: Meter, { at, length }: ThemeNote) =>
  at % barOf(meter) === 0 || (length >= 4 && weightOf(meter, at) >= 0.5);

/**
 * Brings the notes the ear leans on to the nearest note of their chord, keeping the line rising where
 * it rose. A short clash that slides into the chord stays: that is what makes a melody sigh.
 */
function settle(notes: ThemeNote[], meter: Meter, harmony: (at: number) => Harmony): ThemeNote[] {
  let before: { drawn: number; heard: number } | null = null;
  return notes.map((note, index) => {
    const { holds } = harmony(note.at);
    const next = notes[index + 1];
    const last = !next || next.at > note.at + note.length;
    const slides = next && !last && Math.abs(next.step - note.step) === 1 && note.length <= 4 && harmony(next.at).holds(next.step);
    let step = note.step;
    if ((last || leans(meter, note)) && !slides && !holds(step)) {
      const drawn = before ? Math.sign(note.step - before.drawn) : 0;
      const cost = (to: number) =>
        Math.abs(to - note.step) * 2 + (before && Math.sign(to - before.heard) !== drawn ? 1.5 : 0) + (to > note.step ? 0.1 : 0);
      const options = [-1, 1, -2, 2].map((by) => note.step + by).filter(holds);
      step = options.sort((a, b) => cost(a) - cost(b))[0] ?? step;
    }
    before = { drawn: note.step, heard: step };
    return { ...note, step };
  });
}

/** The melody of a whole section: the theme, turned over by each cell, meeting the chords below. */
export function melodyOf(piece: Piece, section: Section): SungNote[] {
  const { mode, meter, magnet } = piece;
  const size = cellSize(piece, section);
  const bar = barOf(meter);
  return section.path.flatMap((cell, index) => {
    const harmony = (at: number): Harmony => {
      const chord = section.chords[Math.floor((index * size + at) / bar)];
      return { chord, holds: (step) => inChord(mode, chord, step) };
    };
    const closed = close(turned(section, cell, size), cell.ending, size, meter, harmony);
    return (magnet ? settle(closed, meter, harmony) : closed).map((note) => ({
      ...note,
      at: index * size + note.at,
      cell: index,
      semitones: climb(scaleUnder(mode, harmony(note.at).chord), note.step)
    }));
  });
}
