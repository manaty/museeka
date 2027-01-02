import { clamp } from "../core/vec3";
import type { HeardNote } from "./notes";

/** The line that sings above, the one that carries below, and all that is between. */
export type Voice = "melody" | "chords" | "bass";

/** Notes looked at before each one, to find where a line comes from. */
const BEFORE = 60;
/** Notes this close, in seconds, are played together. */
const TOGETHER = 0.04;
/** Semitones that cost nothing to a line, then what each more costs, and each second of silence. */
const STEP = 2;
const LEAP = 0.08;
const SILENCE = 0.4;
/** The bass stays under this note, and a melody is easiest to sing between these two. */
const BASS_TOP = 52;
const SINGABLE = [60, 86];
const STRAY = 0.08;
/** A note has company when another one begins with it, or still sounds further than this, in semitones: closer, it may belong to the same line, and ring on. */
const AWAY = 7;
/** Below this share of notes with company, there is only one voice. */
const COMPANY = 0.6;
/** A line of fewer notes than this is not a voice. */
const FEWEST = 8;

/** Follows the line whose notes are worth the most together: it goes by small steps, with no long silence. */
function lineOf(notes: HeardNote[], worthOf: (index: number) => number): Set<number> {
  const worth = new Float64Array(notes.length);
  const before = new Int32Array(notes.length).fill(-1);
  let last = -1;
  notes.forEach(({ start, midi }, index) => {
    let most = 0;
    for (let other = index - 1; other >= Math.max(0, index - BEFORE); other--) {
      const { start: from, end, midi: pitch } = notes[other];
      if (start - from < TOGETHER) continue;
      const value = worth[other] - LEAP * Math.max(0, Math.abs(midi - pitch) - STEP) - SILENCE * clamp(start - end, 0, 2);
      if (value > most) [most, before[index]] = [value, other];
    }
    worth[index] = worthOf(index) + most;
    if (last < 0 || worth[index] > worth[last]) last = index;
  });
  const line = new Set<number>();
  for (; last >= 0; last = before[last]) line.add(last);
  return line;
}

/** Tells the melody and the bass from the chords. `notes` are in the order they start. */
export function voicesOf(notes: HeardNote[]): Voice[] {
  const around = notes.map(({ start, midi }, index) => {
    let [above, below] = [0, 0];
    let inCompany = false;
    for (let other = Math.max(0, index - BEFORE); other < notes.length && notes[other].start <= start + TOGETHER; other++) {
      const { start: from, end, midi: pitch } = notes[other];
      if (other === index || end <= start + TOGETHER) continue;
      inCompany ||= start - from < TOGETHER || Math.abs(pitch - midi) > AWAY;
      if (pitch > midi) above++;
      if (pitch < midi) below++;
    }
    return { above, below, inCompany };
  });
  const loudness = notes.map(({ velocity }) => velocity).sort((a, b) => a - b)[notes.length >> 1];
  if (around.filter(({ inCompany }) => inCompany).length < COMPANY * notes.length) return notes.map(() => "melody");

  const lasting = (index: number) => Math.min(0.6, notes[index].end - notes[index].start);
  const bass = lineOf(notes, (index) => (around[index].below > 0 ? -1 : 1) - (notes[index].midi > BASS_TOP ? 1 : 0) + lasting(index));
  const melody = lineOf(notes, (index) => {
    const { midi, velocity } = notes[index];
    const { above } = around[index];
    const stray = Math.max(0, SINGABLE[0] - midi, midi - SINGABLE[1]);
    return (bass.has(index) ? -2 : 0) + (above === 0 ? 0.7 : above === 1 ? 0.4 : 0) - 0.3 - STRAY * stray + 4 * (velocity - loudness) + lasting(index);
  });
  return notes.map((_, index) => {
    if (bass.size >= FEWEST && bass.has(index)) return "bass";
    return melody.has(index) ? "melody" : "chords";
  });
}
