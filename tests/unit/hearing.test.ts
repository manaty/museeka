// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { InstrumentId } from "../../src/core/types";
import { fourier } from "../../src/hearing/fourier";
import { BINS, KEPT, KEYS, nothingYet, RATE, remember, turnsFor, WINDOW, windowOf, type Heard } from "../../src/hearing/heard";
import { strikesIn } from "../../src/hearing/judge";
import { hear, understand } from "../../src/hearing/listen";
import { glimpse } from "../../src/hearing/network";
import { notesIn, pickNotes, type HeardNote } from "../../src/hearing/notes";
import { phrased } from "../../src/hearing/phrasing";
import { spectrumOf } from "../../src/hearing/spectrum";
import { voicesOf, type Voice } from "../../src/hearing/voices";
import { writeHeard, type Player } from "../../src/hearing/write";
import { GM_PROGRAMS, parseMidiArrayBuffer } from "../../src/music/midi";
import { noteNameToMidi } from "../../src/music/notes";
import { BEAT, played, soundOf, TUNE, type Played } from "./band";

/** Seconds of silence before the band plays. */
const LEAD = 0.3;
const sound = soundOf(played(2), { lead: LEAD });

/** Listens to a sound, and to the seconds of silence that follow it. No silence is perfect: in this breath, the network believes that it hears a note. */
function heardIn(sound: Float32Array, silence = 0): Heard {
  const whole = nothingYet(sound.length + silence * RATE);
  for (let turn = 0; turn < turnsFor(sound.length); turn++) remember(whole, turn, hear(windowOf(sound, turn)));
  const breath = hear(Float32Array.from({ length: WINDOW }, (_, at) => 1e-4 * Math.sin((at + 1050368) ** 2)));
  for (let turn = turnsFor(sound.length); turn < turnsFor(sound.length + silence * RATE); turn++) remember(whole, turn, breath);
  return whole;
}
const listenTo = (...said: Parameters<typeof heardIn>) => understand(heardIn(...said));

const PLAYERS: Player[] = [
  { name: "Mélodie", program: GM_PROGRAMS.violin, voices: ["melody"] },
  { name: "Accords", program: GM_PROGRAMS.piano, voices: ["chords"] },
  { name: "Basse", program: GM_PROGRAMS.cello, voices: ["bass"] }
];
const written = (...said: Parameters<typeof writeHeard>) => parseMidiArrayBuffer(writeHeard(...said).buffer, "Heard");
const heardNote = (start: number, end: number, midi: number, sure = 1): HeardNote => ({ start, end, midi, velocity: 0.6, sure });

describe("The ear", () => {
  it("counts waves as a plain sum would", () => {
    for (const points of [8, 128, 384]) {
      const values = Array.from({ length: points }, (_, n) => Math.sin(n * n));
      const [real, imaginary] = [Float64Array.from(values), new Float64Array(points)];
      fourier(points)(real, imaginary);
      for (const k of [0, 1, points / 2, points - 3]) {
        const part = (wave: (angle: number) => number) => values.reduce((sum, value, n) => sum + value * wave((-2 * Math.PI * k * n) / points), 0);
        expect(real[k], `${k} of ${points}`).toBeCloseTo(part(Math.cos), 8);
        expect(imaginary[k], `${k} of ${points}`).toBeCloseTo(part(Math.sin), 8);
      }
    }
  });

  it("hears what the network it comes from hears", () => {
    // Said by Basic Pitch about these very seconds: a frame, then a key or a frequency, then what is there.
    const HELD = [[5, 37, 0.099], [50, 55, 0.829], [55, 79, 0.407], [62, 43, 0.73], [85, 70, 0.318], [88, 39, 0.511], [142, 46, 0.765], [168, 55, 0.623]];
    const STARTS = [[5, 40, 0.109], [19, 38, 0.112], [41, 27, 0.951], [41, 43, 0.972], [84, 77, 0.453], [126, 68, 0.738], [127, 80, 0.36], [148, 67, 0.777]];
    const LEVELS = [[60, 99, -84.2], [60, 84, -37.9], [60, 123, -60.2], [100, 180, -52.7], [120, 200, -44.8], [150, 60, -72.2]];
    const levels = spectrumOf(windowOf(sound, 0));
    const { held, starts } = glimpse(levels);
    for (const [frame, bin, decibels] of LEVELS) expect(Math.abs(levels[frame * BINS + bin] - decibels), `${frame}, ${bin}`).toBeLessThan(0.1);
    for (const [frame, key, likely] of HELD) expect(Math.abs(held[frame * KEYS + key] - likely), `held ${frame}, ${key}`).toBeLessThan(0.001);
    for (const [frame, key, likely] of STARTS) expect(Math.abs(starts[frame * KEYS + key] - likely), `starts ${frame}, ${key}`).toBeLessThan(0.001);
  });

  it("finds the notes of a tune, its voices and its pulse, and writes them down", () => {
    const { notes: possible, pulse } = listenTo(sound);
    const notes = pickNotes(possible, 0.5);
    const voices = voicesOf(notes);
    const found = (line: Played[], voice: Voice, turn: number) =>
      line.filter(({ midi, start }) => notes.some((note, index) => voices[index] === voice && note.midi === midi && Math.abs(note.start - LEAD - start - turn * 16 * BEAT) < 0.05)).length;
    for (const [line, theirs] of Object.entries(TUNE)) expect([found(theirs, line as Voice, 0), found(theirs, line as Voice, 1)], line).toEqual([theirs.length, theirs.length]);
    expect(notes.length).toBeLessThanOrEqual(played(2).length + 1);

    expect(pulse).toMatchObject({ steady: true, bar: 4 });
    expect(pulse.beats[1] - pulse.beats[0]).toBeCloseTo(BEAT, 6);
    expect((pulse.beats[pulse.first] - LEAD + 0.02) % (4 * BEAT)).toBeLessThan(0.04);

    const { tracks, events } = written("Tune", notes, voices, pulse, PLAYERS);
    expect(tracks!.map(({ name }) => name)).toEqual(["Mélodie", "Accords", "Basse"]);
    expect(new Set(events.map(({ instrument }) => instrument))).toEqual(new Set<InstrumentId>(["violin", "piano", "cello"]));
    // Without the silence before, and each note exactly where it was meant.
    expect(tracks![0].notes.map(({ time, note }) => [Math.round(time * 1e4) / 1e4, noteNameToMidi(note)])).toEqual([0, 1].flatMap((turn) => TUNE.melody.map(({ start, midi }) => [start + turn * 16 * BEAT, midi])));
  });

  it("follows a note until it stops sounding, even when others are played over it", () => {
    const strings = [55, 62].map((midi): Played => ({ start: 0, end: 4, midi, velocity: 0.6 }));
    const line = [74, 76, 77, 79, 81, 79, 77, 76, 74, 72, 71, 72, 74, 76, 77, 74].map((midi, step): Played => ({ start: step / 4, end: step / 4 + 0.22, midi, velocity: 0.7 }));
    const notes = pickNotes(listenTo(soundOf([...strings, ...line], { lead: LEAD })).notes, 0.5);
    const lengthOf = ({ start, midi }: Played) => notes.filter((note) => note.midi === midi && Math.abs(note.start - LEAD - start) < 0.05).map((note) => note.end - note.start);
    for (const string of strings) expect(Math.abs(lengthOf(string)[0] - 4), `string ${string.midi}`).toBeLessThan(0.4);
    for (const note of line) expect(Math.abs(lengthOf(note)[0] - 0.22), `note ${note.midi} at ${note.start}`).toBeLessThan(0.05);
    expect(voicesOf(notes)).toEqual(notes.map(({ midi }) => (midi < 70 ? "chords" : "melody")));
  });

  it("finds nothing in the silence after a tune, and keeps its tempo", () => {
    const { notes, pulse } = listenTo(soundOf(played(1), { lead: LEAD }), 20);
    expect(notes.filter(({ start }) => start > LEAD + 16 * BEAT)).toEqual([]);
    expect(pulse.steady).toBe(true);
    expect(pulse.beats[1] - pulse.beats[0]).toBeCloseTo(BEAT, 6);
  });

  it("finds nothing in silence, nor in no sound at all", () => {
    expect(listenTo(new Float32Array(50_000)).notes).toEqual([]);
    expect(listenTo(new Float32Array(0))).toMatchObject({ notes: [], pulse: { steady: false } });
  });

  it("puts what it hears end to end, and stops with the sound", () => {
    const samples = 2.5 * KEPT * 256;
    const whole = nothingYet(samples);
    expect(turnsFor(samples)).toBe(3);
    for (let turn = 0; turn < 3; turn++) remember(whole, turn, { held: new Float32Array(KEPT * KEYS).fill(turn + 1), starts: new Float32Array(KEPT * KEYS), levels: new Float32Array(KEPT * BINS) });
    expect([0, 1, 2].map((turn) => whole.held[turn * KEPT * KEYS])).toEqual([1, 2, 3]);
    expect(whole.held.length).toBe(2.5 * KEPT * KEYS);
    expect(whole.held.includes(0)).toBe(false);
  });
});

describe("Heard notes", () => {
  it("does not cut a note that seems to begin twice, but ends it where its key is struck again", () => {
    const struck = [0, 1.5].map((start): Played => ({ start, end: start + 1.5, midi: 60, velocity: 0.7 }));
    const heard = heardIn(soundOf(struck, { lead: LEAD }));
    const strikes = strikesIn(heard).filter(({ sure }) => sure > 0.5);
    const twice = strikes.flatMap((strike) => [strike, { ...strike, frame: strike.frame + 3 }]);
    expect(twice).toHaveLength(4);
    notesIn(heard, twice).forEach(({ end }, index) => expect(Math.abs(end - LEAD - [1.5, 1.5, 3, 3][index]), `note ${index}`).toBeLessThan(0.1));
  });

  it("keeps the surest of two beginnings of a key, and ends a note where the next one starts", () => {
    const notes = [heardNote(1, 3, 60, 0.9), heardNote(1.03, 3, 60, 0.95), heardNote(2, 4, 60, 0.7), heardNote(1, 5, 64, 0.4)];
    expect(pickNotes(notes, 0.5).map(({ start, end, midi }) => [start, end, midi])).toEqual([[1.03, 2, 60], [2, 4, 60]]);
    expect(pickNotes(notes, 0.3)).toHaveLength(3);
  });

  it("gives a single voice to a line that nobody accompanies, even with a pedal", () => {
    for (const pedal of [0, 1.5]) expect(new Set(voicesOf(TUNE.melody.map((note) => ({ ...note, end: note.end + pedal, sure: 1 })))), `${pedal} s`).toEqual(new Set(["melody"]));
  });

  it("finds the same voices when notes ring over the next ones", () => {
    const tune = Object.entries(TUNE).flatMap(([line, notes]) => notes.map((note) => ({ ...note, line, sure: 1 }))).sort((a, b) => a.start - b.start || a.midi - b.midi);
    const ringing = tune.map((note) => ({ ...note, end: (Math.floor(note.start / (4 * BEAT)) + 1) * 4 * BEAT }));
    expect(voicesOf(ringing)).toEqual(voicesOf(tune));
  });

  it("does not hold a note under its neighbour on a violin, and lets chords and pianos ring", () => {
    const notes = [heardNote(0, 1.4, 60), heardNote(0.5, 2.5, 64), heardNote(0.52, 3, 62), heardNote(1, 1.2, 65), heardNote(2, 9, 72), heardNote(2.02, 9, 74)];
    const voices: Voice[] = ["melody", "melody", "chords", "melody", "melody", "melody"];
    const ends = (melody: InstrumentId) => phrased(notes, voices, { melody, chords: "warm_pad", bass: "cello" }).map(({ end }) => end);
    expect(ends("violin")).toEqual([1.4, 1, 3, 1.2, 9, 9]);
    expect(ends("piano")).toEqual([1.4, 2.5, 3, 1.2, 9, 9]);
  });

  it("keeps a YouTube URL as conductor text without changing any notes", () => {
    const source = "https://www.youtube.com/watch?v=a-B_c1234_5&t=30";
    const args: Parameters<typeof writeHeard> = ["Solo", [heardNote(0, 0.4, 65)], ["melody"], { beats: [0, 0.5, 1], bar: 4, first: 0, steady: true }, PLAYERS];
    const plain = written(...args);
    args[5] = source;
    const linked = written(...args);
    expect(plain.youtubeUrl).toBeUndefined();
    expect(linked.youtubeUrl).toBe(source);
    expect(linked.events).toEqual(plain.events);
  });

  it("moves the end of a note with the next one it touches", () => {
    const beats = [0, 0.5, 1, 1.5, 2];
    const notes = [heardNote(0, 0.53, 60), heardNote(0.53, 1.02, 62), heardNote(1.02, 1.3, 64)];
    const [line] = written("Together", notes, notes.map(() => "melody"), { beats, bar: 4, first: 0, steady: true }, PLAYERS).tracks!;
    expect(line.notes.map(({ time, duration }) => [time, time + duration].map((at) => Math.round(at * 1000) / 1000))).toEqual([[0, 0.5], [0.5, 1], [1, 1.3]]);
  });

  it("keeps free music as it was played, with a tempo that follows it", () => {
    // Slower and slower: each beat lasts a little longer than the one before.
    const beats = Array.from({ length: 17 }, (_, beat) => 1 + beat * 0.5 + beat * beat * 0.01);
    const notes = beats.slice(0, 16).flatMap((time, beat) => [heardNote(time + 0.013, time + 0.3, 60 + (beat % 5)), heardNote(time + 0.21, time + 0.5, 72)]);
    const [line] = written("Free", notes, notes.map(() => "melody"), { beats, bar: 4, first: 0, steady: false }, PLAYERS).tracks!;
    const starts = notes.map(({ start }) => start).sort((a, b) => a - b);
    const times = line.notes.map(({ time }) => time).sort((a, b) => a - b);
    times.forEach((time, index) => expect(Math.abs(time - times[0] - (starts[index] - starts[0])), `note ${index}`).toBeLessThan(0.003));
    expect(times).toHaveLength(32);
  });

  it("writes one track for voices that share an instrument, and none for a voice that rests", () => {
    const notes = [heardNote(0, 1, 48), heardNote(0, 1, 60), heardNote(0, 1, 72)];
    const band: Player[] = [{ name: "Piano", program: GM_PROGRAMS.piano, voices: ["melody", "bass"] }];
    const { tracks } = written("Three", notes, ["bass", "chords", "melody"], { beats: [0, 0.5, 1], bar: 4, first: 0, steady: true }, band);
    expect(tracks!.map(({ name, notes }) => [name, notes.map(({ note }) => noteNameToMidi(note)).sort()])).toEqual([["Piano", [48, 72]]]);
  });
});
