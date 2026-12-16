import type { MusicEvent, MusicScore, SoundObject } from "../../core/types";
import { compareProduced } from "../../generation/scoreCompare";
import { simulateParcours, type ProducedNote } from "../../generation/scoreSimulator";
import { midiToNoteName, noteNameToMidi } from "../../music/notes";
import type { Creation } from "./grow";

export type Problem = {
  time: number;
  kind: "missing" | "extra" | "wrong";
  /** Scientific names, like "C#4". Empty for a drum. */
  notes: string[];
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
    problems.push({ time: moment[0].time, kind: "missing", notes: moment.flatMap(({ kind, midi }) => (kind === "percussion" ? [] : midiToNoteName(midi))) });
  }
  const offKey = matches.filter(({ status }) => status !== "matched").map(({ produced }) => produced);
  for (const [kind, notes] of [["extra", extra], ["wrong", offKey]] as const) {
    for (const visit of groupBy(notes, ({ sourceObjectId, time }) => `${sourceObjectId} ${Math.round(time)}`)) {
      problems.push({ time: visit[0].time, kind, notes: visit.flatMap((note) => (note.kind === "percussion" ? [] : note.noteName)), stone: visit[0].sourceObjectId });
    }
  }
  problems.sort((a, b) => a.time - b.time);
  return { expected: counts.expected, inPlace: counts.matched, problems, visits: countVisits(heard, stones) };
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
  if (audio.generator === "percussion") return [];
  const names = audio.generator === "note" ? [audio.baseNote] : audio.generator === "phrase" ? audio.notes.map(({ note }) => note) : audio.notes;
  return names.map((name) => midiToNoteName(noteNameToMidi(name)));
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
