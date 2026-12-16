import type { InstrumentId, MusicEvent, MusicScore } from "../core/types";
import { beatCounter, groupMidiNotes, isDrumTrack } from "./midi";
import { phraseNotes } from "./phrase";

/** Scores loaded from the Studio's library come without tracks: take their events apart instead. */
function singleNotes({ events }: MusicScore): Array<{ id: string; time: number; duration: number; note: string; velocity: number }> {
  return events.flatMap((event) => {
    if (event.kind === "percussion") return [];
    if (event.kind === "phrase") {
      return phraseNotes(event).map(({ dt, note, duration, velocity = event.velocity }, index) => ({ id: `${event.id}_${index}`, time: event.time + dt, duration, note, velocity }));
    }
    return event.notes.map((note, index) => ({ id: `${event.id}_${index}`, time: event.time, duration: event.duration, note, velocity: event.velocity }));
  });
}

/**
 * Merges every part into one stream for a single instrument, then regroups it.
 * One firefly follows one line: notes struck together have to become one chord,
 * even when they come from different parts. Drums have no pitch, so they are left out.
 */
export function mergeTracks(score: MusicScore, instrument: InstrumentId = "piano"): MusicScore {
  if (score.tracks?.length === 1 && score.events.every((event) => event.instrument === instrument && event.kind !== "percussion")) return score;
  const merged = score.tracks?.filter((track) => !isDrumTrack(track)).flatMap((track) => track.notes).sort((a, b) => a.time - b.time);
  const raw = (merged ?? singleNotes(score)).map(
    ({ id, time, duration, note, velocity }): MusicEvent => ({ id, time, duration, kind: "note", notes: [note], velocity, channel: 0, instrument })
  );
  return {
    ...score,
    events: groupMidiNotes(raw, { beatOf: beatCounter(score) }),
    tracks: merged && [{ id: "merged", name: "Piano", channel: 0, notes: merged }]
  };
}

/** A held note has to be heard this long before the cut, or it would end as a blip. */
const HEARD = 2;

/** Keeps the opening `seconds` of a piece. Held notes stop with it; notes it would cut as they begin are left out. */
export function keepOpening(score: MusicScore, seconds: number): MusicScore {
  if (score.duration <= seconds) return score;
  const cut = <Note extends { duration: number }>(note: Note, start: number): Note[] => {
    const left = seconds - start;
    if (note.duration <= left) return [note];
    return left >= HEARD ? [{ ...note, duration: left }] : [];
  };
  const events = score.events.flatMap((event): MusicEvent[] => {
    if (event.kind !== "phrase" || event.time + event.duration <= seconds) return cut(event, event.time);
    const phrase = phraseNotes(event).flatMap((note) => cut(note, event.time + note.dt));
    if (phrase.length === 0) return [];
    return [{ ...event, phrase, notes: phrase.map(({ note }) => note), duration: Math.max(...phrase.map(({ dt, duration }) => dt + duration)) }];
  });
  return {
    ...score,
    events,
    tracks: score.tracks?.map((track) => ({ ...track, notes: track.notes.flatMap((note) => cut(note, note.time)) })),
    duration: Math.max(1, ...events.map((event) => event.time + event.duration))
  };
}
