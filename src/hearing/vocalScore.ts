import { perform } from "../compose/perform";
import type { Sung } from "./write";
import { fit, FASTEST, SLOWEST, type Piece } from "../compose/piece";
import { on } from "../compose/notation";
import { startPiece } from "../compose/scenes";
import { entryAt, desks, type Choir } from "../compose/singing/score";
import type { Pulse } from "./beat";
import type { VocalNote } from "./vocal";

/** Put the editable choral score back on the clock of the recording. */
export function vocalEvents(piece: Piece, offset: number): Sung[] {
  const step = 15 / piece.tempo;
  return (perform(piece).vocals ?? []).map((note) => ({
    start: offset + note.at * step,
    end: offset + (note.at + note.length) * step,
    midi: note.midi,
    velocity: note.level,
    desk: note.desk,
    name: desks[note.desk],
    text: note.syllable.text
  }));
}

/** A single, editable solo. Keep leading rests, and split sustained vowels across passages. */
export function vocalScore(
  name: string,
  notes: VocalNote[],
  pulse: Pulse,
  language: Choir["language"],
  colour: number
): Piece {
  const base = startPiece("blank", name.slice(0, 80));
  const { beats, bar } = pulse;
  const periods = beats
    .slice(1)
    .map((v, i) => v - beats[i])
    .filter((x) => x > 0)
    .sort((a, b) => a - b);
  const bpm = 60 / (periods[Math.floor(periods.length / 2)] ?? 0.6);
  const span = notes.at(-1)?.end ?? 0;
  // The editor holds twelve passages of up to eight bars each.
  const tempo = Math.min(
    FASTEST,
    Math.floor((96 * bar * 60) / Math.max(span, 1)),
    Math.max(SLOWEST, Math.round(bpm))
  );
  const step = 15 / tempo;
  const steps = Math.max(1, Math.round(span / step));
  const size = bar * 4;
  const total = Math.ceil(steps / size);
  const bars = Math.min(8, total);
  const centres = notes.map((n) => n.midi).sort((a, b) => a - b);
  const centre = centres[Math.floor(centres.length / 2)] ?? 65;
  const desk = centre >= 67 ? 0 : centre >= 61 ? 1 : centre >= 53 ? 2 : 3;
  const sections = [...new Set([bars, total % bars || bars])].map((length) => ({
    ...base.sections[0],
    span: 1 as const,
    chords: Array.from({ length }, () => on(0)),
    path: [{ shift: 0 }],
    theme: []
  }));
  const tide = Array.from({ length: Math.ceil(total / bars) }, (_, passage) => {
    const start = passage * bars * size;
    const end = Math.min(total * size, start + bars * size);
    const choir: Choir = {
      language,
      engine: "neural",
      lyrics: "",
      air: 0.16,
      vibrato: 0.32,
      spread: 0,
      colour,
      lines: desks.map((_, d) => ({ on: d === desk, level: 0.9, count: 1, notes: [] }))
    };
    const line = choir.lines[desk].notes;
    for (const n of notes) {
      const from = Math.round(n.start / step);
      const to = Math.max(from + 1, Math.round(n.end / step));
      if (to <= start || from >= end) continue;
      const at = Math.max(0, from - start);
      const previous = line.at(-1);
      if (previous && previous.at === at) {
        if (previous.strength >= n.strength) continue;
        line.pop();
      } else if (previous) previous.length = Math.min(previous.length, at - previous.at);
      const note = entryAt(at, Math.min(to, end) - start - at, n.midi);
      note.strength = n.strength;
      if (from < start) note.text = note.sound = "a";
      line.push(note);
    }
    return { section: end - start < bars * size ? 1 : 0, level: 1, choir };
  });
  return fit({
    ...base,
    tempo,
    meter: bar === 3 ? "3/4" : "4/4",
    sections,
    tide,
    parts: base.parts.map((p) => ({ ...p, on: false }))
  });
}
