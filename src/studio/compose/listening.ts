import type { Gesture } from "../../compose/advice";
import { DRUMS, excerpt, passages, perform, rehearse, type Sound } from "../../compose/perform";
import { DRUM_RINGS, layersOf, type Piece, type RingId } from "../../compose/piece";
import type { Programme } from "../../compose/sound/player";
import { mod } from "../../compose/theory";
import { during } from "../../compose/tide";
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

/** The first gestures turn around one section, the last ones go through the whole piece, and so does who makes none. */
export const isWhole = (gesture: Gesture | null) => gesture === null || !SHAPED[gesture];

/** Some parts are always heard while they are being shaped, even those the piece leaves out. */
const withParts = (piece: Piece, shaped: readonly PartId[], others = layersOf(piece).map(({ id }) => id)): Piece => ({
  ...piece,
  parts: piece.parts.map((part) => ({ ...part, on: others.includes(part.id) || shaped.includes(part.id) }))
});

const inFront = (shaped: readonly PartId[]) => Object.fromEntries(PARTS.map((id) => [id, shaped.includes(id) ? 1 : BEHIND]));

/** What to play during a gesture: what it shapes comes forward, the rest stays behind. A game may choose the layers instead of the tide. */
export function programmeFor(piece: Piece, gesture: Gesture | null, section: number, intensity: number | null = null): Programme {
  const shaped = gesture && SHAPED[gesture];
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
    focus: inFront(shaped)
  };
}

/** The parts the tide wakes during a passage, unless a game chooses how many. */
const wakenIn = (piece: Piece, passage: number, intensity: number | null = null) =>
  layersOf(piece)
    .slice(0, intensity ?? piece.tide[passage].level)
    .map(({ id }) => id);

/** The same in a land, where each passage keeps its light and its tide. Only what the hand shapes joins in. */
export function programmeIn(piece: Piece, gesture: Gesture | null, passage: number, intensity: number | null = null): Programme {
  const shaped = gesture && SHAPED[gesture];
  if (!shaped) return programmeFor(piece, gesture, 0, intensity);
  const near = during(piece, passage);
  return { piece: near, performance: rehearse(withParts(near, shaped, wakenIn(piece, passage)), piece.tide[passage].section, passage), focus: inFront(shaped) };
}

/** Who plays in the wheel: its rings, and the melody that goes with them. */
export type Instrument = RingId | "melody";

/** The part of the piece an instrument belongs to. */
export const partOf = (instrument: Instrument): PartId =>
  instrument === "bass" || instrument === "cascade" || instrument === "melody" ? instrument : instrument === "chords" ? "pad" : "drums";

/** Lets some instruments rest, so that the others are heard better. A fader answers at once, even during a long chord, but all the drums share one: their rings are told apart note by note. */
export function without({ piece, performance, focus }: Programme, resting: readonly Instrument[]): Programme {
  const still = DRUM_RINGS.filter((ring) => resting.includes(ring)).map((ring) => DRUMS[ring]);
  const parts = resting.map(partOf).filter((part) => part !== "drums");
  return {
    piece,
    performance: { ...performance, sounds: performance.sounds.filter(({ part, midi }) => part !== "drums" || !still.includes(midi)) },
    focus: { ...focus, ...Object.fromEntries(parts.map((part) => [part, 0])) }
  };
}

/** How present each part looks in a land: as much as it is heard, and less around the passage a hand works on. */
export function presenceIn(piece: Piece, gesture: Gesture | null, passage: number, intensity: number | null = null): (part: PartId, at: number) => number {
  const shaped = gesture && SHAPED[gesture];
  const awake = piece.tide.map((_, at) => wakenIn(piece, at, intensity));
  return (part, at) => {
    const heard = awake[at].includes(part);
    if (!shaped) return heard ? 1 : 0;
    if (at !== passage) return heard ? 0.35 : 0;
    return shaped.includes(part) ? 1 : heard ? 0.5 : 0;
  };
}

/** A few steps of some parts of a section, to hear what a gesture has just changed. */
export const sample = (piece: Piece, section: number, from: number, to: number, parts: PartId[]): Sound[] =>
  excerpt(rehearse(withParts(piece, parts), section), from, to, parts);

/** The passage of the tide that sounds at a step of the piece. */
export const passageAt = (piece: Piece, step: number) => Math.max(0, passages(piece).filter((start) => start <= step).length - 1);

/** Where the music goes on when another gesture listens to something else: on the same beat, in the passage that was worked on when it is known. */
export function sameMoment(piece: Piece, step: number, section: number, [from, to]: Array<Gesture | null>, passage = piece.tide.findIndex((each) => each.section === section)): number {
  if (isWhole(from) === isWhole(to)) return step;
  const starts = passages(piece);
  if (isWhole(to)) return passage < 0 ? 0 : starts[passage] + step;
  const { length } = rehearse(piece, section);
  return mod(step - starts[passageAt(piece, step)], length);
}

/** Milliseconds before a page says that instruments are on their way: most are here before anyone notices. */
const PATIENCE = 300;

/** Asked at every image, tells whether what is waited for has been long to come. */
export function patience(): (waiting: boolean, time: number) => boolean {
  let ready = 0;
  return (waiting, time) => {
    if (!waiting) ready = time;
    return time - ready > PATIENCE;
  };
}
