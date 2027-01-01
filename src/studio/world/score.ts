import { islandsOf, tensionOf } from "../../compose/journeys";
import { melodyOf } from "../../compose/melody";
import { homeOfMelody, passages, perform, type Sound } from "../../compose/perform";
import { layersOf, type Piece } from "../../compose/piece";
import { barOf, beatOf } from "../../compose/rhythm";
import { mod, natural, rootOf, sameChord, STEPS, type Chord, type Mode } from "../../compose/theory";
import { during } from "../../compose/tide";
import type { PartId } from "../../compose/voices";
import { nameOf } from "../compose/chart";
import { between } from "../compose/drawing";

/** One bar of the piece, one hill of the land. */
export type Hill = {
  /** Its first step. */
  at: number;
  passage: number;
  section: number;
  /** Its place in the section. */
  bar: number;
  /** As its light knows it. */
  chord: Chord;
  /** The same for the same chord, whatever its colour. */
  name: string;
  /** Pitch class that gives it its hue. */
  root: number;
  /** How high it stands on its ladder: from 0, at rest, to 1 for the chord that wants the most to move on. */
  tension: number;
};

/** A note that flies over the land. `note` is its place in its group. */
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

/** The chords a hill may stand for, from the most restful to the one that wants the most to move on. */
export type Ladder = {
  rungs: Chord[];
  /** The rung it is on, and how high that is, from 0 to 1. */
  at: number;
  height: number;
};

/** The ladder of a light. A chord it does not know stands halfway between two of its rungs. */
export function ladderOf(mode: Mode, chord: Chord): Ladder {
  const islands = islandsOf(mode).sort((a, b) => a.tension - b.tension);
  const rungs = islands.map(({ chord }) => chord);
  const { color: _, ...plain } = natural(mode, chord);
  const known = rungs.findIndex((each) => sameChord(each, plain));
  const at = known < 0 ? islands.filter(({ tension }) => tension <= tensionOf(mode, plain)).length : known;
  return {
    rungs: known < 0 ? [...rungs.slice(0, at), plain, ...rungs.slice(at)] : rungs,
    at,
    height: between((known < 0 ? at - 0.5 : at) / (rungs.length - 1), 0, 1)
  };
}

/** A step for a note that only knows its pitch. */
const stepOf = (semitones: number) => (semitones * STEPS) / 12;
/** Between the ground and the top of the sky, in steps. */
const [LOW, HIGH] = [-7, 14];

export function scoreOf(piece: Piece): Score {
  const bar = barOf(piece.meter);
  const starts = passages(piece);
  const layers = layersOf(piece).map(({ id }) => id);
  // Everything stands where it is written, in music that swings too.
  const everyone = perform({ ...piece, swing: undefined, tide: piece.tide.map((block) => ({ ...block, level: Math.max(1, layers.length) })) });
  const hills = piece.tide.flatMap(({ section }, passage) => {
    const lit = during(piece, passage);
    return piece.sections[section].chords.map((written, index): Hill => {
      const chord = natural(lit.mode, written);
      return {
        at: starts[passage] + index * bar,
        passage,
        section,
        bar: index,
        chord,
        name: nameOf(chord),
        root: rootOf(lit, chord),
        tension: ladderOf(lit.mode, chord).height
      };
    });
  });
  const melody = piece.tide.flatMap(({ section }, passage) => {
    const line = melodyOf(during(piece, passage), piece.sections[section]);
    return line.map(({ at, length, step, cell, semitones }, index): Flyer => {
      const note = index - line.findIndex((first) => first.cell === cell);
      return { at: starts[passage] + at, length, step, cell, note, passage, section, pitch: mod(piece.tonic + semitones, 12) };
    });
  });
  const bars: Score["bars"] = hills.map(() => ({}));
  for (const sound of everyone.sounds) {
    const parts = bars[Math.min(bars.length - 1, Math.floor(sound.at / bar))];
    (parts[sound.part] ??= []).push(sound);
  }
  // Both lines are drawn from the home of the melody: what sounds above it flies above it, but never out of the picture.
  const second = everyone.sounds.filter(({ part }) => part === "counter").map((sound) => ({ ...sound, step: stepOf(sound.midi - homeOfMelody(piece)) }));
  const steps = second.map(({ step }) => step);
  const shift = between(0, LOW - Math.min(...steps), HIGH - Math.max(...steps));
  const counter = second.map(({ at, length, midi, step }): Flyer => {
    const { passage, section } = hills[Math.min(hills.length - 1, Math.floor(at / bar))];
    return { at, length, step: step + shift, cell: 0, note: 0, passage, section, pitch: mod(midi, 12) };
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
