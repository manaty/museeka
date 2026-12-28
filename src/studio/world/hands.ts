import { grooveIn, GROOVES, type GrooveId } from "../../compose/inspire";
import { currentTo } from "../../compose/journeys";
import { cellSize, editSection, setMode, type Piece } from "../../compose/piece";
import { mod, sameChord, type Chord, type Mode } from "../../compose/theory";
import { within } from "../../compose/theme";
import { bringBack, during, setPassage } from "../../compose/tide";
import { between } from "../compose/drawing";
import { rungsOf, type Flyer } from "./score";

/** What hands do to the land, and what it does to the piece. Each move starts from the piece as it was when the hand came down. */

/** Changes a piece as it is during a passage. */
const inLight = (piece: Piece, passage: number, change: (lit: Piece) => Piece): Piece => bringBack(piece, passage, change(during(piece, passage)));

export const moveSun = (piece: Piece, passage: number, mode: Mode, tempo: number): Piece =>
  inLight(piece, passage, (lit) => ({ ...setMode(lit, mode), tempo }));

/** The place of a chord among those of its light, or of the one that stands the nearest to it. */
export function rungOf(mode: Mode, chord: Chord): number {
  const rungs = rungsOf(mode);
  const same = rungs.findIndex((each) => sameChord(each, chord));
  return same < 0 ? rungs.findIndex(({ degree }) => degree === chord.degree) : same;
}

/** Puts another chord under a hill. Its colour stays, if it had one. */
export function raiseHill(piece: Piece, passage: number, bar: number, rung: number): Piece {
  const { section, mode = piece.mode } = piece.tide[passage];
  const rungs = rungsOf(mode);
  const next = rungs[between(rung, 0, rungs.length - 1)];
  return editSection(piece, section, ({ chords }) => ({
    chords: chords.map((chord, index) => (index !== bar || sameChord(chord, next) ? chord : { ...next, ...(chord.color && { color: chord.color }) }))
  }));
}

/** The chords the one before a hill is drawn to. */
export function calledTo(piece: Piece, passage: number, bar: number): boolean[] {
  const { section, mode = piece.mode } = piece.tide[passage];
  const { chords } = piece.sections[section];
  const before = chords[mod(bar - 1, chords.length)];
  return rungsOf(mode).map((chord) => currentTo(mode, before, chord) >= 0.6);
}

/** Moves the note of the theme a bird sings, through what its group does to the theme. */
export function liftNote(piece: Piece, { section, cell, note }: Flyer, by: number): Piece {
  return editSection(piece, section, ({ theme, path }) => {
    const { own, mirror, backward } = path[cell];
    const notes = own ?? theme;
    const source = backward ? notes.length - 1 - note : note;
    const next = notes.map((each, index) => (index === source ? { ...each, step: within(each.step + (mirror ? -by : by)) } : each));
    return own ? { path: path.map((each, index) => (index === cell ? { ...each, own: next } : each)) } : { theme: next };
  });
}

/** Raises a whole group of birds. */
export const liftGroup = (piece: Piece, { section, cell }: Pick<Flyer, "section" | "cell">, by: number): Piece =>
  editSection(piece, section, ({ path }) => ({ path: path.map((each, index) => (index === cell ? { ...each, shift: between(each.shift + by, -7, 7) } : each)) }));

/** The first step of a group of birds, in its section. */
export const startOf = (piece: Piece, { section, cell }: Pick<Flyer, "section" | "cell">) => cell * cellSize(piece, piece.sections[section]);

/** Every notch of the wheel is another rhythm. The first brings back the one it had. */
export const turnWheel = (piece: Piece, notch: number): { piece: Piece; groove: GrooveId | null } => {
  const at = mod(notch, GROOVES.length + 1);
  return at === 0 ? { piece, groove: null } : { piece: { ...piece, wheel: grooveIn(piece.meter, GROOVES[at - 1]) }, groove: GROOVES[at - 1] };
};

export const flood = (piece: Piece, passage: number, level: number, most: number): Piece => setPassage(piece, passage, { level: between(level, 1, Math.max(1, most)) });
