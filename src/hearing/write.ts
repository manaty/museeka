import { lyricOf, meterOf, midiFile, nameOf, noteOf, programOf, quarterOf, textOf, type Message } from "../music/midiFile";
import type { Pulse } from "./beat";
import type { HeardNote } from "./notes";
import type { Voice } from "./voices";

/** A sung syllable on the recording timeline. */
export type Sung = { start: number; end: number; midi: number; velocity: number; text: string; desk: number; name: string };
/** A line of the file: its name, its General MIDI instrument, and the voices it plays. */
export type Player = { name: string; program: number; voices: Voice[] };

/** Ticks in a beat. */
const TICKS = 480;
const DRUM_CHANNEL = 9;
/** Notes this close, in seconds, were meant together. */
const TOGETHER = 0.03;
/** A note is moved onto the beat, or a part of it, if it is this close, in seconds. */
const CLOSE = 0.045;
/** Thirds of a beat have to fit this much better than quarters. */
const THIRDS = 0.6;
const SHORTEST = 30;

/** Gives the notes of a chord the same start. */
function gathered(notes: HeardNote[]): HeardNote[] {
  const chords: HeardNote[][] = [];
  for (const note of notes) {
    const chord = chords[chords.length - 1];
    if (chord && note.start - chord[0].start <= TOGETHER) chord.push(note);
    else chords.push([note]);
  }
  return chords.flatMap((chord) => {
    const start = chord.reduce((sum, note) => sum + note.start, 0) / chord.length;
    return chord.map((note) => ({ ...note, start }));
  });
}

/** Counts beats instead of seconds, before the first beat and after the last one too. */
function counterOf(beats: number[]): (seconds: number) => number {
  const last = beats.length - 2;
  let from = 0;
  return (seconds) => {
    while (from < last && beats[from + 1] <= seconds) from++;
    while (from > 0 && beats[from] > seconds) from--;
    return from + (seconds - beats[from]) / (beats[from + 1] - beats[from]);
  };
}

/** In steady music, moves each beat's notes onto its quarters or its thirds. Runs too fast for that stay as they were played. */
function aligned(places: number[], beat: number): number[] {
  const inBeat = new Map<number, number[]>();
  places.forEach((place, index) => {
    const home = Math.floor(place + 1 / 8);
    inBeat.set(home, [...(inBeat.get(home) ?? []), index]);
  });
  const moved = [...places];
  for (const some of inBeat.values()) {
    const [quarters, thirds] = [4, 3].map((parts) => {
      const goals = some.map((index) => Math.round(places[index] * parts) / parts);
      return { goals, error: goals.reduce((sum, goal, n) => sum + (goal - places[some[n]]) ** 2, 0) };
    });
    const { goals } = thirds.error < THIRDS * quarters.error ? thirds : quarters;
    if (new Set(goals).size < new Set(some.map((index) => places[index])).size) continue;
    some.forEach((index, n) => {
      if (Math.abs(goals[n] - places[index]) * beat <= CLOSE) moved[index] = goals[n];
    });
  }
  return moved;
}

/** Writes what was heard as a MIDI file, with its tempo and its bars. The first bar is the one of the first note: silence before it is left out. */
export function writeHeard(name: string, heard: HeardNote[], voices: Voice[], { beats, bar, first, steady }: Pulse, players: Player[], youtubeUrl?: string, vocals: Sung[] = []): Uint8Array<ArrayBuffer> {
  const notes = gathered(heard);
  const placeOf = counterOf(beats);
  const played = notes.map(({ start }) => placeOf(start));
  const starts = steady ? aligned(played, beats[1] - beats[0]) : played;
  /** A note that ends as another one starts still does once that one has moved. */
  const placeOfStart = new Map(heard.map(({ start }, index) => [start, starts[index]]));
  const earliest = vocals.length ? Math.min(starts[0] ?? Infinity, placeOf(vocals[0].start)) : starts[0] ?? first;
  const opening = first + bar * Math.floor((earliest - first + 1 / 16) / bar);
  const tickOf = (place: number) => Math.max(0, Math.round((place - opening) * TICKS));

  const conductor: Message[] = [
    { tick: 0, data: nameOf(name) },
    { tick: 0, data: meterOf(bar, 4) }
  ];
  if (youtubeUrl) conductor.push({ tick: 0, data: textOf(youtubeUrl) });
  for (let beat = opening; beat <= (steady ? opening : beats.length - 2); beat++) {
    const from = Math.min(Math.max(0, beat), beats.length - 2);
    conductor.push({ tick: tickOf(beat), data: quarterOf(beats[from + 1] - beats[from]) });
  }

  const tracks = players.map((player, index) => {
    const channel = index < DRUM_CHANNEL ? index : index + 1;
    const mine = notes.flatMap(({ end, midi, velocity }, at) => (player.voices.includes(voices[at]) ? [{ midi, velocity, from: tickOf(starts[at]), to: tickOf(placeOfStart.get(end) ?? placeOf(end)) }] : []));
    const again = new Map<number, number>();
    const ended = mine.reverse().map((note) => {
      const next = again.get(note.midi) ?? Infinity;
      again.set(note.midi, note.from);
      return { ...note, to: Math.min(Math.max(note.to, note.from + SHORTEST), next) };
    });
    return [
      { tick: 0, data: nameOf(player.name) },
      { tick: 0, data: programOf(channel, player.program) },
      ...ended.filter(({ from, to }) => to > from).flatMap(({ midi, velocity, from, to }) => noteOf(channel, midi, velocity, from, to))
    ];
  });
  for (const desk of new Set(vocals.map(n => n.desk))) {
    const line = vocals.filter(n => n.desk === desk);
    const channel = 10 + desk;
    tracks.push([
      { tick: 0, data: nameOf(line[0].name) },
      { tick: 0, data: programOf(channel, 52) },
      ...line.flatMap(n => {
        const tick = tickOf(placeOf(n.start));
        return [{ tick, data: lyricOf(n.text) }, ...noteOf(channel, n.midi, n.velocity, tick, Math.max(tick + 1, tickOf(placeOf(n.end))))];
      })
    ]);
  }
  return midiFile(TICKS, [conductor, ...tracks.filter((track) => track.length > 2)]);
}
