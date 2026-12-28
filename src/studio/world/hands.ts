import { grooveIn, GROOVES, type GrooveId } from "../../compose/inspire";
import { currentTo } from "../../compose/journeys";
import { passages } from "../../compose/perform";
import { cellSize, editSection, layersOf, setMode, writeNotes, type Piece, type Wheel } from "../../compose/piece";
import { barOf } from "../../compose/rhythm";
import { mod, sameChord, type Chord, type Mode } from "../../compose/theory";
import { within, type ThemeNote } from "../../compose/theme";
import { bringBack, during, setPassage } from "../../compose/tide";
import type { PartId } from "../../compose/voices";
import { between } from "../compose/drawing";
import { rungsOf, type Flyer } from "./score";

/** Something of the land a hand can take, and move by notches. */
export type Hold =
  | { kind: "hill"; passage: number; bar: number }
  | { kind: "bird"; bird: Flyer }
  /** A note where it is written: in the theme, or apart in one of its appearances. */
  | { kind: "note"; passage: number; apart: number | null; index: number }
  | { kind: "group"; passage: number; cell: number }
  | { kind: "water"; passage: number }
  | { kind: "wheel"; passage: number };
/** The sun is no matter of notches: it goes wherever it is taken. */
export type Grip = Hold | { kind: "sun"; passage: number };

/** Moves what a hand holds by so many notches from where it is in this piece. */
export function move(piece: Piece, hold: Hold, by: number): Piece {
  switch (hold.kind) {
    case "hill": {
      const { passage, bar } = hold;
      const chord = piece.sections[piece.tide[passage].section].chords[bar];
      return raiseHill(piece, passage, bar, rungOf(during(piece, passage).mode, chord) + by);
    }
    case "bird": {
      // A note is moved through what its group does to the theme.
      const { section, cell } = hold.bird;
      const { apart, index, notes } = sourceOf(piece, hold.bird);
      return writeNotes(piece, section, apart, shifted(notes, index, piece.sections[section].path[cell].mirror ? -by : by));
    }
    case "note": {
      const { section } = piece.tide[hold.passage];
      const { theme, path } = piece.sections[section];
      const notes = (hold.apart === null ? null : path[hold.apart].own) ?? theme;
      return writeNotes(piece, section, hold.apart, shifted(notes, hold.index, by));
    }
    case "group":
      return editSection(piece, piece.tide[hold.passage].section, ({ path }) => ({
        path: path.map((each, index) => (index === hold.cell ? { ...each, shift: between(each.shift + by, -7, 7) } : each))
      }));
    case "water":
      return setPassage(piece, hold.passage, { level: between(piece.tide[hold.passage].level + by, 1, Math.max(1, layersOf(piece).length)) });
    case "wheel": {
      const { list, at } = rhythmsOf(piece);
      return { ...piece, wheel: list[mod(at + by, list.length)].wheel };
    }
  }
}

/** What to listen to around what a hand holds: some steps of a passage, and the parts it concerns. */
export type Echo = { passage: number; from: number; steps: number; parts: PartId[] };

export function echoOf(piece: Piece, grip: Grip): Echo {
  const bar = barOf(piece.meter);
  if (grip.kind === "bird") {
    const { at, passage } = grip.bird;
    return { passage, from: at - passages(piece)[passage], steps: 1, parts: ["melody"] };
  }
  const { passage } = grip;
  const { section, level } = piece.tide[passage];
  const size = cellSize(piece, piece.sections[section]);
  const { theme, path } = piece.sections[section];
  switch (grip.kind) {
    case "sun":
      return { passage, from: 0, steps: bar, parts: ["pad", "bass", "melody"] };
    case "hill":
      return { passage, from: grip.bar * bar, steps: bar, parts: ["pad", "bass"] };
    case "note": {
      const notes = (grip.apart === null ? null : path[grip.apart].own) ?? theme;
      return { passage, from: (grip.apart ?? 0) * size + notes[grip.index].at, steps: 1, parts: ["melody"] };
    }
    case "group":
      return { passage, from: grip.cell * size, steps: size, parts: ["melody", "pad"] };
    case "water":
      // The part at the surface.
      return { passage, from: 0, steps: bar, parts: [layersOf(piece)[level - 1].id] };
    case "wheel":
      return { passage, from: 0, steps: bar, parts: ["drums", "bass", "cascade"] };
  }
}

/** Puts the sun somewhere else in the sky of a passage. */
export const shine = (piece: Piece, passage: number, mode: Mode, tempo: number): Piece =>
  bringBack(piece, passage, { ...setMode(during(piece, passage), mode), tempo });

/** The place of a chord among those of its light, or of the one that stands the nearest to it. */
export function rungOf(mode: Mode, chord: Chord): number {
  const rungs = rungsOf(mode);
  const same = rungs.findIndex((each) => sameChord(each, chord));
  return same < 0 ? rungs.findIndex(({ degree }) => degree === chord.degree) : same;
}

/** Puts another chord under a hill. Its colour stays, if it had one. */
function raiseHill(piece: Piece, passage: number, bar: number, rung: number): Piece {
  const { section, mode = piece.mode } = piece.tide[passage];
  const rungs = rungsOf(mode);
  const next = rungs[between(rung, 0, rungs.length - 1)];
  return editSection(piece, section, ({ chords }) => ({
    chords: chords.map((chord, index) => (index !== bar || sameChord(chord, next) ? chord : { ...next, ...(chord.color && { color: chord.color }) }))
  }));
}

/** Which rungs the chord before a hill is drawn to. */
export function calledTo(piece: Piece, passage: number, bar: number): boolean[] {
  const { section, mode = piece.mode } = piece.tide[passage];
  const { chords } = piece.sections[section];
  const before = chords[mod(bar - 1, chords.length)];
  return rungsOf(mode).map((chord) => currentTo(mode, before, chord) >= 0.6);
}

const shifted = (notes: ThemeNote[], index: number, by: number) => notes.map((note, at) => (at === index ? { ...note, step: within(note.step + by) } : note));

/** Where the note a bird sings is written: in the theme, or apart in its own group, and its place there. */
export function sourceOf({ sections }: Piece, { section, cell, note }: Flyer): { apart: number | null; index: number; notes: ThemeNote[] } {
  const { theme, path } = sections[section];
  const { own, backward } = path[cell];
  const notes = own ?? theme;
  return { apart: own ? cell : null, index: backward ? notes.length - 1 - note : note, notes };
}

type Rhythm = { id: GrooveId | null; wheel: Wheel };
/** The rhythms the wheel goes through as it turns: the one the piece has, then those that roll already. */
export function rhythmsOf({ meter, wheel }: Piece): { list: Rhythm[]; at: number } {
  const known = GROOVES.map((id): Rhythm => ({ id, wheel: grooveIn(meter, id) }));
  const at = known.findIndex((each) => JSON.stringify(each.wheel) === JSON.stringify(wheel));
  return at < 0 ? { list: [{ id: null, wheel }, ...known], at: 0 } : { list: known, at };
}
