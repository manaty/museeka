import type { Pulse } from "./beat";
import { frameOf, secondsOf } from "./heard";
import type { HeardNote } from "./notes";

/** What is understood of a piece: every note there may be, and its pulse. */
export type Understood = { notes: HeardNote[]; pulse: Pulse };

/** The same, in a piece that began some frames before. */
export function afterFrames({ notes, pulse }: Understood, frames: number): Understood {
  const later = (seconds: number) => secondsOf(frameOf(seconds) + frames);
  return {
    notes: notes.map((note) => ({ ...note, start: later(note.start), end: later(note.end) })),
    pulse: { ...pulse, beats: pulse.beats.map((beat) => beat + secondsOf(frames)) }
  };
}
