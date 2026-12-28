import { grooveIn, GROOVES, type GrooveId } from "../../compose/inspire";
import { currentTo } from "../../compose/journeys";
import { melodyOf, mirrorOf } from "../../compose/melody";
import { passages } from "../../compose/perform";
import { cellSize, editSection, layersOf, writeNotes, type Piece, type Wheel } from "../../compose/piece";
import { barOf } from "../../compose/rhythm";
import { mod, type Chord, type Mode } from "../../compose/theory";
import { within, type ThemeNote } from "../../compose/theme";
import { bringBack, during, setPassage } from "../../compose/tide";
import type { PartId } from "../../compose/voices";
import { between } from "../compose/drawing";
import { ladderOf, type Flyer } from "./score";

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
      const { section, mode = piece.mode } = piece.tide[hold.passage];
      const chord = piece.sections[section].chords[hold.bar];
      const { rungs, at } = ladderOf(mode, chord);
      const rung = between(at + by, 0, rungs.length - 1);
      if (rung === at) return piece;
      // Its colour stays, if it had one.
      const next = { ...rungs[rung], ...(chord.color && { color: chord.color }) };
      return editSection(piece, section, ({ chords }) => ({ chords: chords.map((each, bar) => (bar === hold.bar ? next : each)) }));
    }
    case "bird":
      return leadBird(piece, hold.bird, by);
    case "note": {
      const { section } = piece.tide[hold.passage];
      const { theme, path } = piece.sections[section];
      const notes = (hold.apart === null ? null : path[hold.apart].own) ?? theme;
      return writeNotes(piece, section, hold.apart, shifted(notes, hold.index, by));
    }
    case "group":
      return shiftGroup(piece, piece.tide[hold.passage].section, hold.cell, by);
    case "water":
      return setPassage(piece, hold.passage, { level: between(piece.tide[hold.passage].level + by, 1, Math.max(1, layersOf(piece).length)) });
    case "wheel": {
      const { list, at } = rhythmsOf(piece);
      return { ...piece, wheel: list[mod(at + by, list.length)].wheel };
    }
  }
}

/** Whether two versions of a piece are the same music, whenever they were written. */
export const sameMusic = (a: Piece, b: Piece): boolean => JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0 });

/** What the arrows have done to a hold: the piece as they found it, how many notches it has moved since, and what that has made of it. */
export type Nudge = { hold: Hold; from: Piece; by: number; piece: Piece };

/**
 * One notch further, always from the piece as the arrows found it: going back gives back what was there.
 * A bird may need more than one to reach the next note that suits its chord. At the end of a course, nothing moves.
 */
export function nudge(way: Nudge, by: number): Nudge {
  for (let notches = 1; notches <= 3; notches++) {
    const next = move(way.from, way.hold, way.by + by * notches);
    if (!sameMusic(next, way.piece)) return { ...way, by: way.by + by * notches, piece: next };
  }
  return way;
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
      // The part at the surface, if any is left.
      return { passage, from: 0, steps: bar, parts: layersOf(piece).slice(level - 1, level).map(({ id }) => id) };
    case "wheel":
      return { passage, from: 0, steps: bar, parts: ["drums", "bass", "cascade"] };
  }
}

/** Puts the sun somewhere else in the sky of a passage. */
export const shine = (piece: Piece, passage: number, mode: Mode, tempo: number): Piece =>
  bringBack(piece, passage, { ...piece, mode, tempo });

/** How far from its aim a bird may be written, for its chord to bring it as near as it can. */
const AROUND = [0, 1, -1, 2, -2, 3, -3];

/**
 * Leads a bird so many steps from where it is heard. It is written through what its group does to the
 * theme, and lands as near as its chord lets it: never the other way, at worst on the next note that suits.
 */
function leadBird(piece: Piece, bird: Flyer, by: number): Piece {
  const { passage, section, cell, note, step } = bird;
  const { apart, index, notes } = sourceOf(piece, bird);
  const { mirror, shift } = piece.sections[section].path[cell];
  let [best, missed] = [piece, Infinity];
  for (const more of by === 0 ? [] : AROUND) {
    const written = shifted(notes, index, mirror ? -by - more : by + more);
    // In a mirror, moving the highest note would move all the others: the group makes up for it, as far as it can go.
    const back = mirror ? mirrorOf(notes) - mirrorOf(written) : 0;
    if (Math.abs(shift + back) > 7) continue;
    const tried = shiftGroup(writeNotes(piece, section, apart, written), section, cell, back);
    const heard = melodyOf(during(tried, passage), tried.sections[section]).filter((each) => each.cell === cell)[note].step;
    const miss = Math.abs(heard - step - by);
    if ((heard - step) * by > 0 && miss <= Math.abs(by) + 1 && miss < missed) [best, missed] = [tried, miss];
  }
  return best;
}

const shiftGroup = (piece: Piece, section: number, cell: number, by: number): Piece =>
  editSection(piece, section, ({ path }) => ({ path: path.map((each, index) => (index === cell ? { ...each, shift: between(each.shift + by, -7, 7) } : each)) }));

/** Whether the hill before one is drawn to a chord. */
export function calls(piece: Piece, passage: number, bar: number, chord: Chord): boolean {
  const { section, mode = piece.mode } = piece.tide[passage];
  const { chords } = piece.sections[section];
  return currentTo(mode, chords[mod(bar - 1, chords.length)], chord) >= 0.6;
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
