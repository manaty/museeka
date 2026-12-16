import type { InstrumentId, MusicEvent, MusicEventKind } from "../../core/types";
import type { MelodyExtractionCandidate } from "../../melody/extraction/extractor";
import { sortMelodyNotes } from "../../melody/types";
import { midiToNoteName, noteNameToMidi } from "../../music/notes";
import { phraseNotes } from "../../music/phrase";

export type RollNote = { time: number; duration: number; midi: number; kind: MusicEventKind };

/** Every note where and when it sounds, with runs in their own rhythm. */
export function rollNotes(events: MusicEvent[]): RollNote[] {
  return events.flatMap((event): RollNote[] => {
    const { time, duration, kind, notes } = event;
    if (kind === "phrase") return phraseNotes(event).map(({ dt, note, duration }) => ({ time: time + dt, duration, midi: noteNameToMidi(note), kind }));
    return notes.map((note) => ({ time, duration, midi: noteNameToMidi(note), kind }));
  });
}

/** The stretch of time and the keys a piano roll has to show, with a little air around the notes. */
export function rollFrame(notes: RollNote[]): { duration: number; lowest: number; span: number } {
  let [duration, low, high] = [1, 127, 0];
  for (const note of notes) {
    duration = Math.max(duration, note.time + note.duration);
    low = Math.min(low, note.midi);
    high = Math.max(high, note.midi);
  }
  return { duration, lowest: low - 1, span: Math.max(12, high - low + 3) };
}

/** A melody on its own, as events that play and draw like any song. */
export function melodyEvents({ melody }: MelodyExtractionCandidate): MusicEvent[] {
  const secondsPerTick = 60 / Math.max(1, melody.tempo) / melody.ppq;
  const notes = sortMelodyNotes(melody.notes);
  const start = notes[0]?.tick ?? 0;
  return notes.map(({ id, tick, durationTicks, midi, velocity }) => ({
    id,
    time: (tick - start) * secondsPerTick,
    duration: durationTicks * secondsPerTick,
    kind: "note",
    notes: [midiToNoteName(midi)],
    velocity,
    channel: 0,
    instrument: "piano"
  }));
}

export function instrumentsOf(events: MusicEvent[]): InstrumentId[] {
  return [...new Set(events.flatMap(({ instrument, phrase }) => [instrument, ...(phrase ?? []).flatMap((note) => note.instrument ?? [])]))];
}
