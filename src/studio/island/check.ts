import { flightsOf, samplePathAtTime } from "../../core/path";
import type { InstrumentId, MusicEvent, MusicScore, Path3D, SoundObject, Vec3 } from "../../core/types";
import { compareProduced } from "../../generation/scoreCompare";
import { simulateParcours, type ProducedNote } from "../../generation/scoreSimulator";
import { namesOf } from "../../generation/stones";
import { midiToNoteName, noteNameToMidi } from "../../music/notes";
import type { Creation } from "./grow";

export type Problem = {
  time: number;
  kind: "missing" | "extra" | "wrong";
  /** Scientific names, like "C#4". Empty for a drum. */
  notes: string[];
  /** Who sang, or was to sing. */
  instrument: InstrumentId;
  /** The stone that sang. A missing note has none. */
  stone?: string;
};

export type SongCheck = {
  expected: number;
  inPlace: number;
  problems: Problem[];
  /** How many times each stone is touched. */
  visits: Record<string, number>;
};

/** Plays every song on the island and compares what is heard with what is written. */
export function checkIsland({ scene, scores }: Pick<Creation, "scene" | "scores">): Record<string, SongCheck> {
  const { paths, soundObjects, terrain } = scene;
  return Object.fromEntries(
    paths.map((path) => [path.id, checkSong(soundObjects, simulateParcours(path, soundObjects, terrain).produced, scores[path.id])])
  );
}

function checkSong(stones: SoundObject[], heard: ProducedNote[], score: MusicScore): SongCheck {
  // Someone who gives a stone another voice did so on purpose: the note still counts.
  const { matches, missing, extra, counts } = compareProduced(score, heard, { anyInstrument: true });
  // A chord or a run that goes wrong is one problem, not six.
  const problems: Problem[] = [];
  for (const moment of groupBy(missing, ({ sourceEventId }) => sourceEventId)) {
    const [{ time, instrument }] = moment;
    problems.push({ time, kind: "missing", notes: moment.flatMap(({ kind, midi }) => (kind === "percussion" ? [] : midiToNoteName(midi))), instrument });
  }
  const offKey = matches.filter(({ status }) => status !== "matched").map(({ produced }) => produced);
  for (const [kind, notes] of [["extra", extra], ["wrong", offKey]] as const) {
    for (const visit of groupBy(notes, ({ sourceObjectId, time }) => `${sourceObjectId} ${Math.round(time)}`)) {
      const [{ time, instrument, sourceObjectId: stone }] = visit;
      problems.push({ time, kind, notes: visit.flatMap((note) => (note.kind === "percussion" ? [] : note.noteName)), instrument, stone });
    }
  }
  problems.sort((a, b) => a.time - b.time);
  return { expected: counts.expected, inPlace: counts.matched, problems, visits: countVisits(heard, stones) };
}

/** Where to look at a problem: the stone that sang, or else where the firefly was that had to sing. */
export function placeOf({ time, instrument, stone }: Problem, song: Path3D, stones: SoundObject[]): Vec3 {
  const sang = stones.find(({ id }) => id === stone);
  return sang?.transform.position ?? samplePathAtTime(flightsOf(song).find((flight) => flight.instrument === instrument) ?? song, time);
}

function groupBy<Item>(items: readonly Item[], keyOf: (item: Item) => string): Item[][] {
  const groups = new Map<string, Item[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return [...groups.values()];
}

function countVisits(heard: ProducedNote[], stones: SoundObject[]): Record<string, number> {
  const notes: Record<string, number> = {};
  for (const { sourceObjectId, kind } of heard) if (kind !== "drone-off") notes[sourceObjectId] = (notes[sourceObjectId] ?? 0) + 1;
  const perVisit = new Map(stones.map(({ id, audio }) => [id, audio.generator === "percussion" ? audio.pattern.length : notesOf(audio).length]));
  return Object.fromEntries(Object.entries(notes).map(([id, count]) => [id, Math.round(count / (perVisit.get(id) || 1))]));
}

/** Names of the notes a stone sings, in order and spelled with sharps; none for a drum. */
export function notesOf(audio: SoundObject["audio"]): string[] {
  return namesOf(audio).map((name) => midiToNoteName(noteNameToMidi(name)));
}

/** What the island plays today, written down as the music to keep to. */
export function transcribe({ paths, soundObjects, terrain }: Creation["scene"]): Record<string, MusicScore> {
  return Object.fromEntries(
    paths.map((path) => {
      const events = simulateParcours(path, soundObjects, terrain).produced.flatMap(({ time, duration, noteName, velocity, instrument, kind }, index): MusicEvent[] =>
        kind === "drone-off" ? [] : [{ id: `heard_${index}`, time, duration, kind: kind === "percussion" ? "percussion" : "note", notes: [kind === "percussion" ? "C4" : noteName], velocity, channel: 0, instrument }]
      );
      return [path.id, { id: path.id, name: path.name, duration: path.duration, tempo: 120, events }];
    })
  );
}
