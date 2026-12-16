import type { MusicEvent, PhraseNote } from "../core/types";

/** A phrase's notes in their own rhythm, or spread evenly when the source gives none. */
export function phraseNotes(event: MusicEvent): PhraseNote[] {
  if (event.phrase) return event.phrase;
  const step = event.duration / Math.max(1, event.notes.length);
  return event.notes.map((note, index) => ({ dt: index * step, note, duration: Math.max(0.08, step * 0.85), velocity: event.velocity }));
}
