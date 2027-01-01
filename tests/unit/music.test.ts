import { describe, expect, it } from "vitest";
import type { MusicEvent, MusicScore } from "../../src/core/types";
import { MIN_STOP_GAP, stopsOf } from "../../src/generation/stops";
import { keepOpening, mergeTracks } from "../../src/music/arrange";
import { GM_PROGRAMS, groupMidiNotes, instrumentFromGm, isDrumTrack, parseMidiArrayBuffer } from "../../src/music/midi";
import { midiFile, noteOf } from "../../src/music/midiFile";
import { midiToNoteName, noteNameToMidi } from "../../src/music/notes";
import { phraseNotes } from "../../src/music/phrase";

const event = (time: number, note: string, duration = 0.2): MusicEvent => ({ id: `${note}@${time}`, time, duration, kind: "note", notes: [note], velocity: 0.8, channel: 0, instrument: "piano" });
const score = (events: MusicEvent[]): MusicScore => ({ id: "s", name: "S", tempo: 120, duration: Math.max(...events.map((e) => e.time + e.duration)), events });

describe("note names", () => {
  it("round-trips every key of a piano", () => {
    for (let midi = 21; midi <= 108; midi += 1) expect(noteNameToMidi(midiToNoteName(midi))).toBe(midi);
    expect(noteNameToMidi("Bb3")).toBe(58);
  });
});

describe("grouping MIDI notes", () => {
  it("keeps the rhythm of a fast run", () => {
    const run = [0, 0.1, 0.16, 0.3].map((time, index) => event(time, ["C4", "D4", "E4", "F4"][index], 0.08));
    const [phrase] = groupMidiNotes(run);
    expect(phrase.kind).toBe("phrase");
    expect(phraseNotes(phrase).map(({ dt }) => Number(dt.toFixed(3)))).toEqual([0, 0.1, 0.16, 0.3]);
  });

  it("hears drums struck together as one knock, beside the melody", () => {
    const hit = (time: number, note: string): MusicEvent => ({ ...event(time, note), kind: "percussion", instrument: "woodblock" });
    const grouped = groupMidiNotes([hit(0, "C2"), hit(0.01, "F#2"), event(0, "C5"), hit(0.5, "D2")]);
    expect(grouped.map(({ kind, time }) => [kind, time])).toEqual([["note", 0], ["percussion", 0], ["percussion", 0.5]]);
    expect(isDrumTrack({ name: "Track 4", channel: 9 })).toBe(true);
    expect(isDrumTrack({ name: "Violin", channel: 3 })).toBe(false);
  });

  it("turns notes struck together into one chord", () => {
    const [chord, ...rest] = groupMidiNotes([event(0, "C4"), event(0.01, "E4"), event(0.02, "G4")]);
    expect(rest).toHaveLength(0);
    expect(chord).toMatchObject({ kind: "chord", notes: ["C4", "E4", "G4"] });
  });
});

/** A file with `voices` tracks of `each` eighth notes. Written byte by byte: the library takes seconds. */
function bigMidi(voices: number, each: number): ArrayBuffer {
  const number = (value: number, bytes: number) => Array.from({ length: bytes }, (_, index) => (value >> (8 * (bytes - 1 - index))) & 255);
  const name = (text: string) => [...text].map((letter) => letter.charCodeAt(0));
  const notes = Array.from({ length: each }, (_, index) => [120, 0x90, 60 + (index % 12), 80, 120, 0x80, 60 + (index % 12), 0]).flat();
  const track = [name("MTrk"), number(notes.length + 4, 4), notes, [0, 0xff, 0x2f, 0]].flat();
  const header = [name("MThd"), number(6, 4), number(1, 2), number(voices, 2), number(480, 2)].flat();
  return new Uint8Array([header, ...Array.from({ length: voices }, () => track)].flat()).buffer;
}

describe("reading a MIDI file", () => {
  it("copes with more notes than a function takes arguments", () => {
    const { events, duration } = parseMidiArrayBuffer(bigMidi(150, 1000), "Symphony");
    expect(events).toHaveLength(150_000);
    expect(duration).toBeCloseTo(250);
  });

  it("reads the accents in the name of a track, whether they take one byte or two", () => {
    const named = (bytes: number[]) => parseMidiArrayBuffer(midiFile(480, [[], [{ tick: 0, data: [255, 3, bytes.length, ...bytes] }, ...noteOf(0, 60, 0.8, 0, 480)]]).buffer).tracks![0].name;
    expect(named([77, 195, 169, 108, 111, 100, 105, 101])).toBe("Mélodie");
    expect(named([77, 233, 108, 111, 100, 105, 101])).toBe("Mélodie");
  });

  it("finds each instrument again from the program written for it", () => {
    for (const [instrument, program] of Object.entries(GM_PROGRAMS)) expect(instrumentFromGm(program, 0)).toBe(instrument);
  });
});

describe("writing a MIDI file", () => {
  it("lets go of a key before it strikes it again, in whatever order the notes come", () => {
    const [first, second] = [noteOf(0, 60, 0.8, 0, 480), noteOf(0, 60, 0.8, 480, 960)];
    expect(midiFile(480, [[...second, ...first]])).toEqual(midiFile(480, [[...first, ...second]]));
  });
});

describe("arranging for one firefly", () => {
  const track = (id: string, notes: Array<[number, string]>) => ({
    id,
    name: id,
    channel: 0,
    notes: notes.map(([time, note]) => ({ id: `${id}${time}`, note, midi: noteNameToMidi(note), time, duration: 0.4, ticks: 0, durationTicks: 0, velocity: 0.7 }))
  });
  const duet: MusicScore = { ...score([event(0, "C4"), event(1, "D4")]), duration: 3, tracks: [track("right", [[0, "C5"], [1, "D5"]]), track("left", [[0, "C3"], [2, "G3"]])] } as MusicScore;

  it("merges two hands into one line", () => {
    const { events, tracks } = mergeTracks(duet);
    expect(tracks).toHaveLength(1);
    expect(events.map(({ time, notes }) => [time, [...notes].sort()])).toEqual([[0, ["C3", "C5"]], [1, ["D5"]], [2, ["G3"]]]);
  });

  it("needs no raw tracks, and changes the instrument", () => {
    const { tracks: _, ...stored } = { ...duet, events: [event(0, "C5"), event(0, "C3"), event(1, "D5"), { ...event(2, "C2"), kind: "percussion" as const }] };
    const { events, tracks } = mergeTracks(stored, "flute");
    expect(tracks).toBeUndefined();
    expect(events.map(({ kind, instrument }) => [kind, instrument])).toEqual([["chord", "flute"], ["note", "flute"]]);
  });

  it("keeps an opening without cutting a note short", () => {
    const { events, duration, tracks } = keepOpening(mergeTracks(duet), 1.5);
    expect(events).toHaveLength(2);
    expect(duration).toBeLessThanOrEqual(1.5);
    expect(tracks?.[0].notes).toHaveLength(3);
  });

  it("ends a held note with the opening instead of losing it, and leaves out notes it would cut as they begin", () => {
    const { events, duration } = keepOpening(score([event(0, "C2", 120), event(4, "E4"), event(9.5, "G4", 1)]), 10);
    expect(events.map(({ time, duration, notes }) => [time, duration, ...notes])).toEqual([[0, 10, "C2"], [4, 0.2, "E4"]]);
    expect(duration).toBe(10);
  });

  it("does the same inside a fast run over a held note", () => {
    const run = groupMidiNotes([event(0, "C2", 120), event(0, "C4"), event(0.1, "E4"), event(0.2, "G4")]);
    expect(run.map(({ kind }) => kind)).toEqual(["phrase"]);
    const { events } = keepOpening(score(run), 10);
    expect(phraseNotes(events[0]).map(({ note, duration }) => [note, duration])).toEqual([["C2", 10], ["C4", 0.2], ["E4", 0.2], ["G4", 0.2]]);
  });
});

describe("stops", () => {
  it("never asks for two stones closer than the firefly can fly", () => {
    const crowded = Array.from({ length: 40 }, (_, index) => event(index * 0.09, midiToNoteName(60 + (index % 5))));
    const stops = stopsOf(score(crowded));
    for (let index = 1; index < stops.length; index += 1) expect(stops[index].time - stops[index - 1].time).toBeGreaterThanOrEqual(MIN_STOP_GAP);
    const notes = stops.reduce((sum, { sound: { audio } }) => sum + (audio.generator === "phrase" ? audio.notes.length : 1), 0);
    expect(notes).toBe(crowded.length);
  });

  it("gives the same sound the same key, so a stone can be used again", () => {
    const [first, second, third] = stopsOf(score([event(0, "C4"), event(1, "D4"), event(2, "C4", 0.5)]));
    expect(first.sound.key).toBe(third.sound.key);
    expect(first.sound.key).not.toBe(second.sound.key);
  });
});
