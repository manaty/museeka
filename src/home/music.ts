import { melodyOf } from "../compose/melody";
import { passages, perform, type Performance } from "../compose/perform";
import { cellSize, layersOf, type Piece } from "../compose/piece";
import { climb, mod, scaleOf } from "../compose/theory";
import type { ThemeNote } from "../compose/theme";
import { during } from "../compose/tide";
import { PARTS, type PartId } from "../compose/voices";
import { scoreOf, type Score } from "../studio/world/score";

/** A star of the sky: a note, and the pitch class that colours it. */
export type Star = ThemeNote & { pitch: number };

/** One appearance of the line, from a step of the piece on. Nobody sings it while the tide leaves the melody out. */
export type Verse = { at: number; size: number; stars: Star[]; sung: boolean };

/** A piece, with all that its pictures read in it. */
export type Music = { piece: Piece; performance: Performance; score: Score; verses: Verse[] };

export function read(piece: Piece): Music {
  const starts = passages(piece);
  const voice = layersOf(piece).findIndex(({ id }) => id === "melody");
  const verses = piece.tide.flatMap(({ section: index, level }, passage) => {
    const section = piece.sections[index];
    const size = cellSize(piece, section);
    const melody = melodyOf(during(piece, passage), section);
    return section.path.map((_, cell): Verse => {
      const notes = melody.filter((note) => note.cell === cell);
      return {
        at: starts[passage] + cell * size,
        size,
        stars: notes.map(({ at, length, step, semitones }) => ({ at: at - cell * size, length, step, pitch: mod(piece.tonic + semitones, 12) })),
        sung: voice >= 0 && voice < level
      };
    });
  });
  return { piece, performance: perform(piece), score: scoreOf(piece), verses };
}

/** A line as a hand leaves it, before any chord meets it. */
export const sketch = ({ tonic, mode }: Piece, line: ThemeNote[], { size }: Verse): Verse => ({
  at: 0,
  size,
  stars: line.map((note) => ({ ...note, pitch: mod(tonic + climb(scaleOf(mode), note.step), 12) })),
  sung: false
});

export const verseAt = ({ verses }: Music, step: number): Verse => verses.find(({ at, size }) => step >= at && step < at + size) ?? verses[0];

/** What the pictures need to know of an instant. */
export type Moment = {
  /** The step being heard, as it is written, or null in silence. */
  now: number | null;
  /** Seconds since the page opened, then since the last picture. */
  clock: number;
  seconds: number;
  /** How strongly each part still sounds, from 0 to 1. */
  glow: Record<PartId, number>;
  /** Whether the visitor asked for less motion. */
  still: boolean;
};

/** Steps it takes each part to fade. */
const FADES: Record<PartId, number> = { melody: 3, counter: 6, cascade: 2, pad: 9, bass: 4, drums: 1.6 };

/** How strongly each part still sounds at a step that is heard. */
export function glowOf({ performance: { sounds } }: Music, heard: number | null): Record<PartId, number> {
  const glow = Object.fromEntries(PARTS.map((id) => [id, 0])) as Record<PartId, number>;
  if (heard === null) return glow;
  for (const { part, at, velocity } of sounds) {
    if (at > heard) break;
    glow[part] = Math.max(glow[part], Math.min(1, velocity * 1.3) * Math.exp((at - heard) / FADES[part]));
  }
  return glow;
}
