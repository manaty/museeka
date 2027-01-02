import type { InstrumentId } from "../core/types";
import type { HeardNote } from "./notes";
import type { Voice } from "./voices";

/** Instruments that hold a note as loud as it began. The others are struck or plucked: their notes fade, and may ring over the next ones. */
const HOLDING: InstrumentId[] = ["violin", "cello", "flute", "warm_pad", "low_pad"];
/** Notes this close, in seconds, are played together. */
const TOGETHER = 0.04;
/** Notes this close, in semitones, grate when one is held under the other. */
const STEP = 2;

/**
 * Gives each note the length its instrument will play. Notes last as long as they were heard, but for a line on an
 * instrument that holds its notes: there, a note stops when another one a step away begins. `notes` are in the order they
 * start.
 */
export function phrased(notes: HeardNote[], voices: Voice[], players: Record<Voice, InstrumentId>): HeardNote[] {
  return notes.map((note, index) => {
    const voice = voices[index];
    if (voice === "chords" || !HOLDING.includes(players[voice])) return note;
    for (let later = index + 1; later < notes.length && notes[later].start < note.end; later++) {
      const { start, midi } = notes[later];
      if (voices[later] === voice && start - note.start > TOGETHER && Math.abs(midi - note.midi) <= STEP) return { ...note, end: start };
    }
    return note;
  });
}
