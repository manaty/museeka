import { endsIn } from "./ends";
import { LOWEST, secondsOf, type Heard } from "./heard";
import type { Strike } from "./judge";

/** A note that was heard: when it starts and ends, in seconds, then how strong it is and how sure the ear is, from 0 to 1. */
export type HeardNote = { start: number; end: number; midi: number; velocity: number; sure: number };

/** A possible note less sure than this is an echo: it is not even shown. */
const DOUBTFUL = 0.15;
/** Frames in the shortest note. */
const SHORTEST = 4;

/** Each decibel counts for this much in the strength of a note. Low keys sound louder than they are played. */
const FORCE = 0.012;
const LOWER = 0.4;
const USUAL = 0.63;
const SOFTEST = 0.25;

/** Gives each possible note its end and its strength. */
export function notesIn(heard: Heard, strikes: Strike[]): HeardNote[] {
  const force = ({ loudness, key }: Strike) => loudness + LOWER * key;
  const forces = strikes.filter(({ sure }) => sure > 0.5).map(force).sort((a, b) => a - b);
  const usual = forces[forces.length >> 1] ?? 0;
  const possible = strikes.filter(({ sure }) => sure > DOUBTFUL);
  const ends = endsIn(heard, possible);
  return possible.map((strike, index) => ({
    start: secondsOf(strike.frame),
    end: secondsOf(Math.max(ends[index], strike.frame + SHORTEST)),
    midi: LOWEST + strike.key,
    velocity: Math.min(1, Math.max(SOFTEST, USUAL + FORCE * (force(strike) - usual))),
    sure: strike.sure
  }));
}

/** A key cannot be struck twice within this many seconds. */
const APART = 0.055;

/** Keeps the notes that are sure enough, the surest first. A note ends where the same key is struck again. */
export function pickNotes(notes: HeardNote[], least: number): HeardNote[] {
  const kept = new Map<number, HeardNote[]>();
  for (const note of notes.filter(({ sure }) => sure >= least).sort((a, b) => b.sure - a.sure)) {
    const same = kept.get(note.midi) ?? [];
    if (same.every(({ start }) => Math.abs(start - note.start) >= APART)) kept.set(note.midi, [...same, note]);
  }
  return [...kept.values()]
    .flatMap((same) => {
      const inOrder = same.sort((a, b) => a.start - b.start);
      return inOrder.map((note, index) => ({ ...note, end: Math.min(note.end, inOrder[index + 1]?.start ?? Infinity) }));
    })
    .sort((a, b) => a.start - b.start || a.midi - b.midi);
}
