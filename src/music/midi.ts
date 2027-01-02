import * as midiModule from "@tonejs/midi";
import { youtubeLink } from "./youtube";

type MidiCtor = new (data: ArrayBufferLike) => {
  header: { tempos: { bpm: number }[]; ppq?: number; meta: { type: string; text: string }[] };
  tracks: Array<{
    channel: number;
    name: string;
    notes: Array<{ time: number; duration: number; name: string; midi: number; ticks: number; durationTicks: number; velocity: number }>;
    instrument?: { number: number };
  }>;
};
const Midi: MidiCtor = ((midiModule as unknown as { Midi?: MidiCtor }).Midi
  ?? (midiModule as unknown as { default: { Midi: MidiCtor } }).default?.Midi) as MidiCtor;
import type { InstrumentId, MusicEvent, MusicScore, MusicTrack } from "../core/types";

const DEFAULT_INSTRUMENT: InstrumentId = "piano";

/**
 * Map GM (General MIDI) program number + channel to our Museeka InstrumentId.
 * Channel 10 (= track.channel === 9) is always drums in GM.
 */
export function instrumentFromGm(program: number, channel: number): InstrumentId {
  if (channel === DRUM_CHANNEL) return "woodblock";
  // Piano family (0-7)
  if (program <= 7) return "piano";
  // Chromatic percussion (8-15): celesta, glockenspiel, music box, vibraphone, marimba, xylophone
  if (program <= 15) return "glass_bell";
  // Organ (16-23) — closest is warm sustain
  if (program <= 23) return "warm_pad";
  // Guitar (24-31)
  if (program <= 31) return "pluck";
  // Bass (32-39)
  if (program <= 39) return "low_pad";
  // Strings (40-47): violin 40, viola 41, cello 42, contrabass 43, tremolo 44, pizzicato 45, harp 46, timpani 47
  if (program === 42 || program === 43) return "cello";
  if (program === 46) return "crystal"; // harp
  if (program <= 47) return "violin";
  // Ensemble (48-55) — strings ensemble, voice — keep as violin
  if (program <= 55) return "violin";
  // Brass (56-63)
  if (program <= 63) return "warm_pad";
  // Reed (64-71) — sax, oboe, etc.
  if (program <= 71) return "flute";
  // Pipe (72-79): flute, piccolo, recorder
  if (program <= 79) return "flute";
  // Synth lead (80-87)
  if (program <= 87) return "crystal";
  // Synth pad (88-95)
  if (program <= 95) return "warm_pad";
  // Synth effects (96-103)
  if (program <= 103) return "warm_pad";
  // Ethnic (104-111)
  if (program <= 111) return "pluck";
  // Percussive (112-119)
  if (program <= 119) return "woodblock";
  // Sound effects (120-127)
  return "warm_pad";
}

/** A program for each instrument, which is read back as the same one. */
export const GM_PROGRAMS: Record<InstrumentId, number> = {
  piano: 0,
  glass_bell: 9,
  pluck: 24,
  low_pad: 33,
  violin: 40,
  cello: 42,
  crystal: 46,
  flute: 73,
  warm_pad: 89,
  woodblock: 115
};

/** General MIDI keeps channel 10, counted from 0, for drums. */
const DRUM_CHANNEL = 9;

export function isDrumTrack({ name, channel }: Pick<MusicTrack, "name" | "channel">): boolean {
  return channel === DRUM_CHANNEL || /drum|perc/i.test(name);
}

/** The library takes each byte of a name for a letter, but accents need two in most files of today. */
function inFull(name: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(name, (letter) => letter.charCodeAt(0)));
  } catch {
    return name; // an older file, where a byte is a letter
  }
}

export async function parseMidiFile(file: File): Promise<MusicScore> {
  const buffer = await file.arrayBuffer();
  return parseMidiArrayBuffer(buffer, file.name.replace(/\.[^.]+$/, ""));
}

export function parseMidiArrayBuffer(buffer: ArrayBuffer, name = "Imported MIDI"): MusicScore {
  const midi = new Midi(buffer);
  const tempo = midi.header.tempos[0]?.bpm ?? 120;
  let youtubeUrl: string | undefined;
  for (const { type, text } of midi.header.meta) {
    if (type !== "text" || !/^https?:\/\//i.test(text)) continue;
    youtubeUrl = youtubeLink(text);
    if (youtubeUrl) break;
  }
  const trackInstruments: InstrumentId[] = midi.tracks.map((track) => {
    const program = track.instrument?.number ?? 0;
    const channel = track.channel ?? 0;
    return instrumentFromGm(program, channel);
  });
  const tracks: MusicTrack[] = midi.tracks.map((track, trackIndex) => {
    const trackName = inFull(track.name) || `Track ${trackIndex + 1}`;
    const channel = track.channel ?? trackIndex;
    return {
      id: `midi_track_${trackIndex}`,
      name: trackName,
      channel,
      notes: track.notes.map((note, noteIndex) => ({
        id: `midi_${trackIndex}_${note.ticks}_${noteIndex}`,
        time: note.time,
        duration: note.duration,
        note: note.name,
        midi: note.midi,
        ticks: note.ticks,
        durationTicks: note.durationTicks,
        velocity: note.velocity,
        channel,
        trackIndex,
        trackName
      }))
    };
  });

  // Group notes per track so chord detection happens within each instrument
  // (avoids merging notes from different instruments that happen to overlap).
  const beatOf = beatCounter({ tempo, ppq: midi.header.ppq, tracks });
  const events = tracks.flatMap((track, trackIndex) => {
    const instrument = trackInstruments[trackIndex] ?? DEFAULT_INSTRUMENT;
    const drums = isDrumTrack(track);
    const rawNotes = track.notes.map((note): MusicEvent => ({
      id: note.id,
      time: note.time,
      duration: note.duration,
      kind: drums ? "percussion" : note.duration > 2.5 ? "drone" : "note",
      notes: [note.note],
      velocity: note.velocity,
      channel: note.channel,
      instrument
    }));
    return groupMidiNotes(rawNotes, { beatOf });
  });
  events.sort((a, b) => a.time - b.time);
  // A symphony has more notes than a function takes arguments.
  const endOf = (notes: Array<{ time: number; duration: number }>) => notes.reduce((end, { time, duration }) => Math.max(end, time + duration), 0);
  const duration = Math.max(8, endOf(events), ...tracks.map((track) => endOf(track.notes)));

  return {
    id: `midi_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
    name,
    duration,
    tempo,
    ppq: midi.header.ppq,
    youtubeUrl,
    events,
    tracks
  };
}

export type GroupingOptions = {
  /** Notes starting within this many seconds sound together. */
  chordWindow?: number;
  /** Notes following each other faster than this run together as a phrase. */
  phraseGap?: number;
  /** Beat a note falls in. A phrase stays within one, so repeated figures stay alike. */
  beatOf?: (note: MusicEvent) => number;
};

/** Groups single notes into what one object can play: a note, a chord or a short run. */
export function groupMidiNotes(notes: MusicEvent[], { chordWindow = 0.05, phraseGap = 0.18, beatOf = () => 0 }: GroupingOptions = {}): MusicEvent[] {
  const onsetsOf = (some: MusicEvent[]) => {
    const onsets: MusicEvent[][] = [];
    for (const note of [...some].sort((a, b) => a.time - b.time || a.notes[0].localeCompare(b.notes[0]))) {
      const current = onsets[onsets.length - 1];
      if (current && note.time - current[0].time <= chordWindow) current.push(note);
      else onsets.push([note]);
    }
    return onsets;
  };
  const onsets = onsetsOf(notes.filter((note) => note.kind !== "percussion"));

  const together = (group: MusicEvent[], kind: MusicEvent["kind"]): MusicEvent => ({
    ...group[0],
    kind,
    notes: group.map((note) => note.notes[0]),
    duration: Math.max(...group.map((note) => note.time + note.duration)) - group[0].time,
    velocity: Math.max(...group.map((note) => note.velocity))
  });

  const grouped: MusicEvent[] = [];
  for (let index = 0; index < onsets.length; ) {
    const beat = beatOf(onsets[index][0]);
    let end = index + 1;
    while (end < onsets.length && onsets[end][0].time - onsets[end - 1][0].time <= phraseGap && beatOf(onsets[end][0]) === beat && end - index < MAX_RUN) end += 1;
    if (end - index >= MIN_RUN) {
      const run = onsets.slice(index, end).flat();
      const phrase = run.map((note) => ({ dt: note.time - run[0].time, note: note.notes[0], duration: note.duration, velocity: note.velocity }));
      grouped.push({ ...together(run, "phrase"), phrase });
      index = end;
      continue;
    }
    const [onset] = onsets.slice(index, index + 1);
    grouped.push(onset.length > 1 ? together(onset, "chord") : onset[0]);
    index += 1;
  }

  // However many drums are struck at once, it is one knock on one stone.
  for (const hits of onsetsOf(notes.filter((note) => note.kind === "percussion"))) grouped.push({ ...together(hits, "percussion"), notes: [hits[0].notes[0]] });

  return grouped.sort((a, b) => a.time - b.time).map((event, eventIndex) => ({ ...event, id: `${event.kind}_${eventIndex}_${event.notes.join("_")}` }));
}

const MIN_RUN = 3;
const MAX_RUN = 12;

/** Numbers the beats of a score, halved or doubled until one lasts about a breath. */
export function beatCounter(score: Pick<MusicScore, "tempo" | "ppq" | "tracks">): (note: MusicEvent) => number {
  const secondsPerBeat = 60 / Math.max(1, score.tempo);
  let beats = 1;
  while (secondsPerBeat * beats > 0.9) beats /= 2;
  while (secondsPerBeat * beats < 0.45) beats *= 2;
  const ticks = new Map((score.tracks ?? []).flatMap((track) => track.notes.map((note) => [note.id, note.ticks] as const)));
  const early = 1 / 12; // a played note may come slightly before its beat
  return (note) => {
    const tick = ticks.get(note.id);
    const position = tick !== undefined && score.ppq ? tick / score.ppq : note.time / secondsPerBeat;
    return Math.floor(position / beats + early);
  };
}
