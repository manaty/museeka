import { islandsOf, tensionOf } from "../../compose/journeys";
import { melodyOf } from "../../compose/melody";
import { passages, perform, type Sound } from "../../compose/perform";
import { layersOf, type Piece } from "../../compose/piece";
import { barOf, beatOf } from "../../compose/rhythm";
import { mod, rootOf, sameChord, STEPS, type Chord, type Mode } from "../../compose/theory";
import { during } from "../../compose/tide";
import { homeOf, shiftOf, type PartId } from "../../compose/voices";
import { nameOf } from "../compose/chart";

/** One bar of the piece, one hill of the land. */
export type Hill = {
  /** Its first step. */
  at: number;
  passage: number;
  section: number;
  /** Its place in the section. */
  bar: number;
  chord: Chord;
  /** The same for the same chord, whatever its colour. */
  name: string;
  /** Pitch class that gives it its hue. */
  root: number;
  /** From 0, at rest, to 1 for the chord that wants the most to move on. */
  tension: number;
};

/** A note that flies over the land. */
export type Flyer = { at: number; length: number; step: number; pitch: number; passage: number; section: number; cell: number; note: number };

/** Everything a piece puts in its land. */
export type Score = {
  bar: number;
  beat: number;
  total: number;
  /** First step of each passage, then the last of all. */
  starts: number[];
  modes: Mode[];
  /** How many parts the tide wakes during each passage. */
  levels: number[];
  /** Parts in their order of entrance. */
  layers: PartId[];
  hills: Hill[];
  melody: Flyer[];
  counter: Flyer[];
  /** What the other parts play, by bar. */
  bars: Array<Partial<Record<PartId, Sound[]>>>;
};

/** The chords of a light, from the most restful to the one that wants the most to move on. */
export const rungsOf = (mode: Mode): Chord[] =>
  islandsOf(mode)
    .sort((a, b) => a.tension - b.tension)
    .map(({ chord }) => chord);

/** A step for a note that only knows its pitch. */
const stepOf = (semitones: number) => (semitones * STEPS) / 12;

export function scoreOf(piece: Piece): Score {
  const bar = barOf(piece.meter);
  const starts = passages(piece);
  const layers = layersOf(piece).map(({ id }) => id);
  const everyone = perform({ ...piece, tide: piece.tide.map((block) => ({ ...block, level: Math.max(1, layers.length) })) });
  const hills = piece.tide.flatMap(({ section }, passage) => {
    const lit = during(piece, passage);
    const rungs = rungsOf(lit.mode);
    return piece.sections[section].chords.map((chord, index): Hill => {
      const rung = rungs.findIndex((each) => sameChord(each, chord));
      return {
        at: starts[passage] + index * bar,
        passage,
        section,
        bar: index,
        chord,
        name: nameOf(chord),
        root: rootOf(lit, chord),
        // A chord this light does not know stands as high as it pulls.
        tension: rung < 0 ? tensionOf(lit.mode, chord) : rung / (rungs.length - 1)
      };
    });
  });
  const melody = piece.tide.flatMap(({ section }, passage) =>
    melodyOf(during(piece, passage), piece.sections[section]).map(({ at, length, step, cell, semitones }, note): Flyer => ({
      at: starts[passage] + at, length, step, cell, note, passage, section, pitch: mod(piece.tonic + semitones, 12)
    }))
  );
  const bars: Score["bars"] = hills.map(() => ({}));
  for (const sound of everyone.sounds) {
    const parts = bars[Math.min(bars.length - 1, Math.floor(sound.at / bar))];
    (parts[sound.part] ??= []).push(sound);
  }
  const { voice } = piece.parts.find(({ id }) => id === "counter")!;
  const home = homeOf(voice) + shiftOf("counter", voice) + mod(piece.tonic - homeOf(voice), 12);
  const counter = everyone.sounds
    .filter(({ part }) => part === "counter")
    .map(({ at, length, midi }, note): Flyer => {
      const { passage, section } = hills[Math.min(hills.length - 1, Math.floor(at / bar))];
      return { at, length, step: stepOf(midi - home), cell: 0, note, passage, section, pitch: mod(midi, 12) };
    });
  return {
    bar,
    beat: beatOf(piece.meter),
    total: starts[starts.length - 1],
    starts,
    modes: piece.tide.map(({ mode }) => mode ?? piece.mode),
    levels: piece.tide.map(({ level }) => Math.min(level, layers.length)),
    layers,
    hills,
    melody,
    counter,
    bars
  };
}

/** Whether the tide wakes a part during a passage. */
export const awake = ({ layers, levels }: Score, part: PartId, passage: number) => {
  const place = layers.indexOf(part);
  return place >= 0 && place < levels[passage];
};
