import type { Gesture } from "../../compose/advice";
import { excerpt, passages, perform, rehearse, type Sound } from "../../compose/perform";
import { layersOf, type Piece } from "../../compose/piece";
import type { Programme } from "../../compose/sound/player";
import { mod } from "../../compose/theory";
import { PARTS, type PartId } from "../../compose/voices";

/** What each gesture shapes. The last two shape the whole piece. */
const SHAPED: Partial<Record<Gesture, PartId[]>> = {
  light: ["pad", "bass", "melody"],
  journey: ["pad", "bass"],
  theme: ["melody", "pad"],
  stars: ["melody", "pad", "bass"],
  wheel: ["cascade", "pad", "bass", "drums"]
};
const BEHIND = 0.4;

/** The first gestures turn around one section, the last ones go through the whole piece. */
export const isWhole = (gesture: Gesture) => !SHAPED[gesture];

/** Some parts are always heard while they are being shaped, even those the piece leaves out. */
const withParts = (piece: Piece, shaped: readonly PartId[]): Piece => ({
  ...piece,
  parts: piece.parts.map((part) => ({ ...part, on: part.on || shaped.includes(part.id) }))
});

/** What to play during a gesture: what it shapes comes forward, the rest stays behind. A game may choose the layers instead of the tide. */
export function programmeFor(piece: Piece, gesture: Gesture, section: number, intensity: number | null = null): Programme {
  const shaped = SHAPED[gesture];
  if (!shaped && intensity !== null) {
    const layers = layersOf(piece);
    return {
      piece,
      performance: perform({ ...piece, tide: piece.tide.map((passage) => ({ ...passage, level: layers.length })) }),
      focus: Object.fromEntries(layers.map(({ id }, index) => [id, index < intensity ? 1 : 0]))
    };
  }
  if (!shaped) return { piece, performance: perform(piece) };
  return {
    piece,
    performance: rehearse(withParts(piece, shaped), section),
    focus: Object.fromEntries(PARTS.map((id) => [id, shaped.includes(id) ? 1 : BEHIND]))
  };
}

/** A few steps of some parts of a section, to hear what a gesture has just changed. */
export const sample = (piece: Piece, section: number, from: number, to: number, parts: PartId[]): Sound[] =>
  excerpt(rehearse(withParts(piece, parts), section), from, to, parts);

/** The passage of the tide that sounds at a step of the piece. */
export const passageAt = (piece: Piece, step: number) => Math.max(0, passages(piece).filter((start) => start <= step).length - 1);

/** Where the music goes on when another gesture listens to something else: on the same beat. */
export function sameMoment(piece: Piece, step: number, section: number, [from, to]: [Gesture, Gesture]): number {
  if (isWhole(from) === isWhole(to)) return step;
  const starts = passages(piece);
  if (isWhole(to)) {
    const passage = piece.tide.findIndex((each) => each.section === section);
    return passage < 0 ? 0 : starts[passage] + step;
  }
  const { length } = rehearse(piece, section);
  return mod(step - starts[passageAt(piece, step)], length);
}
