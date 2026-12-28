import { melodyOf } from "../../compose/melody";
import { DRUMS, passages, perform } from "../../compose/perform";
import { layersOf, type Piece } from "../../compose/piece";
import { barOf } from "../../compose/rhythm";
import { mod, rootOf } from "../../compose/theory";
import { during } from "../../compose/tide";
import { arc, mix, polar, smooth, tint, wedge, type Point } from "./drawing";

/** A piece seen from above, once around the clock, in a circle of radius 100. */
export type Rosette = {
  /** How far the tide reaches during each passage. */
  petals: string[];
  /** One stone per bar, in the colour of its chord. */
  chords: Array<{ shape: string; color: string }>;
  /** The melody, one thread per passage that sings it, and its notes with the turns they sound between. */
  threads: string[];
  notes: Array<{ shape: string; color: string; from: number; to: number }>;
  /** Drums, along the rim. */
  beats: Array<Point & { size: number }>;
};

const HEART = 25;
const STONES = 33;
/** The melody lives between these two radii, whatever its range. */
const [LOW, HIGH] = [42, 84];
const RIM = 94;

export function rosetteOf(piece: Piece): Rosette {
  const starts = passages(piece);
  const total = starts[starts.length - 1];
  const bar = barOf(piece.meter);
  const layers = layersOf(piece);
  const melodies = piece.tide.map(({ section }, index) => melodyOf(during(piece, index), piece.sections[section]));
  const heights = melodies.flat().map(({ semitones }) => semitones);
  const [lowest, highest] = [Math.min(...heights), Math.max(...heights)];
  const radius = (semitones: number) => mix(LOW, HIGH, highest === lowest ? 0.5 : (semitones - lowest) / (highest - lowest));
  const sings = (level: number) => layers.slice(0, level).some(({ id }) => id === "melody");

  const sung = piece.tide.map(({ level }, index) =>
    sings(level) ? melodies[index].map((note) => ({ ...note, at: starts[index] + note.at })) : []
  );
  return {
    petals: piece.tide.map(({ level }, index) =>
      wedge(HEART, mix(STONES, 100, level / Math.max(1, layers.length)), starts[index] / total, starts[index + 1] / total)
    ),
    chords: piece.tide.flatMap(({ section }, index) =>
      piece.sections[section].chords.map((chord, at) => {
        const start = starts[index] + at * bar;
        return { shape: wedge(HEART, STONES, (start + bar * 0.04) / total, (start + bar * 0.96) / total), color: tint(rootOf(during(piece, index), chord)) };
      })
    ),
    threads: sung.map((notes) => smooth(notes.map(({ at, length, semitones }) => polar(radius(semitones), (at + length * 0.3) / total)))),
    notes: sung.flat().map(({ at, length, semitones }) => ({
      shape: arc(radius(semitones), at / total, (at + Math.max(0.6, length - 1)) / total),
      color: tint(mod(piece.tonic + semitones, 12), 0.82, 0.14),
      from: at / total,
      to: (at + length) / total
    })),
    beats: perform(piece)
      .sounds.filter(({ part, midi }) => part === "drums" && (midi === DRUMS.low || midi === DRUMS.bright))
      .map(({ at, midi, velocity }) => ({ ...polar(midi === DRUMS.low ? RIM : RIM - 4.5, at / total), size: 0.5 + velocity * 1.1 }))
  };
}
