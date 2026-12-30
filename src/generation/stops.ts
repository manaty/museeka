import type { AudioGenerator, InstrumentId, MusicEvent, MusicEventKind, MusicScore, PhraseNote } from "../core/types";
import { noteNameToMidi } from "../music/notes";
import { phraseNotes } from "../music/phrase";

/** Something a stone can play. Equal keys sound alike, so one stone can serve them all. */
export type Sound = {
  key: string;
  kind: MusicEventKind;
  audio: AudioGenerator;
  /** Seconds it rings. */
  length: number;
};

/** A moment of the music the firefly has to touch, and what it plays of the song. */
export type Stop = { time: number; sound: Sound; events: MusicEvent[] };

/** One instrument of a song, with the moments its firefly has to touch. */
export type Line = { instrument: InstrumentId; stops: Stop[] };

/** Closer than this, two stones cannot both be touched at a believable speed. */
export const MIN_STOP_GAP = 0.155;
/** The same in a group, where a firefly has to turn within reach of the others. */
const MIN_GROUP_GAP = 0.25;
/** A group finds room for this many stones a second, counted over `BUSY` seconds. */
const MOST_STOPS = 10;
const BUSY = 6;

/** Stones ring on a little after the firefly has gone, like struck bells. */
const MIN_NOTE_RING = 1.2;
const MIN_CHORD_RING = 0.6;
const MIN_PHRASE_RING = 0.45;
const NOTE_VELOCITY = 0.85;
const PERCUSSION_NOTE = "C5";

function chordKey(notes: string[]): string {
  return notes.map(noteNameToMidi).sort((a, b) => a - b).join("+");
}

function phraseSound(notes: PhraseNote[], instrument: InstrumentId): Sound {
  const rhythm = notes.map((note) => `${noteNameToMidi(note.note)}@${Math.round(note.dt / 0.04)}${note.instrument ?? ""}`);
  return {
    key: `phrase|${instrument}|${rhythm.join(" ")}`,
    kind: "phrase",
    audio: { generator: "phrase", instrument, notes: notes.map((note) => ({ ...note, duration: Math.max(MIN_PHRASE_RING, note.duration) })) },
    length: Math.max(...notes.map((note) => note.dt + Math.max(MIN_PHRASE_RING, note.duration)))
  };
}

/** What one event of the music sounds like on the island. */
export function soundOf(event: MusicEvent): Sound {
  const { kind, instrument, notes, velocity, duration } = event;
  switch (kind) {
    case "note": {
      const length = Math.max(MIN_NOTE_RING, duration);
      return {
        key: `note|${instrument}|${noteNameToMidi(notes[0])}`,
        kind,
        audio: { generator: "note", instrument, baseNote: notes[0], duration: length, velocity: NOTE_VELOCITY },
        length
      };
    }
    // A held note is a chord that rings for its written length: touching it once
    // is exact, whereas a field that hums while you stay inside depends on the flight.
    case "drone":
    case "chord": {
      const length = Math.max(MIN_CHORD_RING, duration);
      return { key: `chord|${instrument}|${chordKey(notes)}`, kind, audio: { generator: "chord", instrument, notes, duration: length, velocity }, length };
    }
    case "phrase":
      return phraseSound(phraseNotes(event), instrument);
    case "percussion":
      return drumSound([{ dt: 0, velocity }], instrument);
  }
}

function drumSound(pattern: Array<{ dt: number; velocity: number }>, instrument: InstrumentId): Sound {
  const hits = pattern.map(({ dt, velocity }) => `${velocity.toFixed(1)}@${Math.round(dt / 0.04)}`);
  return { key: `percussion|${instrument}|${hits.join(" ")}`, kind: "percussion", audio: { generator: "percussion", instrument, pattern }, length: 0.3 + pattern[pattern.length - 1].dt };
}

/** Several events too close together become one stone that plays them in rhythm. */
function mergedSound(events: MusicEvent[]): Sound {
  const start = events[0].time;
  const lead = events[0].instrument;
  if (events.every(({ kind, instrument }) => kind === "percussion" && instrument === lead)) return drumSound(events.map(({ time, velocity }) => ({ dt: time - start, velocity })), lead);
  const notes = events.flatMap((event) => {
    const late = event.time - start;
    const own = event.instrument === lead ? {} : { instrument: event.instrument };
    if (event.kind === "phrase") return phraseNotes(event).map((note) => ({ ...own, ...note, dt: note.dt + late }));
    const names = event.kind === "percussion" ? [PERCUSSION_NOTE] : event.notes;
    return names.map((note) => ({ dt: late, note, duration: event.duration, velocity: event.velocity, ...own }));
  });
  return phraseSound(notes.sort((a, b) => a.dt - b.dt), lead);
}

const stopOf = (events: MusicEvent[]): Stop => ({ time: events[0].time, sound: events.length === 1 ? soundOf(events[0]) : mergedSound(events), events });

/** One stop that plays, in rhythm, what two in a row did. */
export const joined = (first: Stop, second: Stop): Stop => stopOf([...first.events, ...second.events]);

/**
 * Takes a song apart, one line for each instrument. Where many of them hurry at
 * once, or the island is small for the song, each stone plays a little more,
 * until there is room for all. `room` is counted as in `roomFor`.
 */
export function linesOf({ events }: Pick<MusicScore, "events">, room = Infinity): Line[] {
  const instruments = [...new Set(events.map(({ instrument }) => instrument))];
  const linesWith = (gap: number) =>
    instruments
      .map((instrument) => ({ instrument, stops: stopsOf({ events: events.filter((event) => event.instrument === instrument) }, gap) }))
      .filter(({ stops }) => stops.length > 0);
  let gap = instruments.length > 1 ? MIN_GROUP_GAP : MIN_STOP_GAP;
  let lines = linesWith(gap);
  // At the very least, each has one stone that plays all it has to play.
  while (busiest(lines) > MOST_STOPS || roomFor(lines) > Math.max(room, lines.length)) lines = linesWith((gap *= 1.2));
  return lines;
}

export const stopsIn = (lines: Line[]) => lines.reduce((sum, { stops }) => sum + stops.length, 0);

/**
 * Room a song takes on the island, as a number of stones in a group: one for
 * each moment. A firefly alone goes wherever it likes and comes back over its
 * own stones, so it takes half that, and only for turns it has not made before.
 */
export const roomFor = (lines: Line[]) => (lines.length > 1 ? stopsIn(lines) : turnsIn(lines) / 2);

/** How often a song goes on from two sounds to a third as it never did before. */
const turnsIn = (lines: Line[]) => new Set(lines.flatMap(({ stops }) => stops.map(({ sound }, k) => [stops[k - 2]?.sound.key, stops[k - 1]?.sound.key, sound.key].join(" > ")))).size;

/** Most stops a second anywhere in a song, all lines together. */
function busiest(lines: Line[]): number {
  const times = lines.flatMap(({ stops }) => stops.map(({ time }) => time)).sort((a, b) => a - b);
  let most = 0;
  for (let last = 0, first = 0; last < times.length; last += 1) {
    while (times[last] - times[first] > BUSY) first += 1;
    most = Math.max(most, (last - first + 1) / BUSY);
  }
  return most;
}

/** `gap` is the least time between two stops, in seconds. */
export function stopsOf(part: Pick<MusicScore, "events">, gap = MIN_STOP_GAP): Stop[] {
  const events = part.events.filter((event) => event.notes.length > 0 || event.kind === "percussion").sort((a, b) => a.time - b.time);
  const stops: Stop[] = [];
  for (let index = 0; index < events.length; ) {
    const start = events[index].time;
    const together = [events[index]];
    for (index += 1; index < events.length && events[index].time - start < gap; index += 1) together.push(events[index]);
    stops.push(stopOf(together));
  }
  return stops;
}
