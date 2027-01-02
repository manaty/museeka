import type { Choir, Line, Entry } from "./model";
export { choirSchema, type Choir, type Line, type Entry } from "./model";
import type { Piece } from "../piece";
import { melodyOf } from "../melody";
import { barOf, swung } from "../rhythm";
import { chordTones, mod } from "../theory";
import { phonetic, ipa, syllables, type Syllable, type Language } from "./lyrics";

export const desks = ["Soprano", "Alto", "Ténor", "Basse"] as const;
export const ranges = [
  [60, 81],
  [53, 74],
  [48, 69],
  [40, 62]
];
export type Singing = {
  engine?: Choir["engine"];
  before?: string;
  after?: string;
  at: number;
  length: number;
  desk: number;
  midi: number;
  syllable: Syllable;
  level: number;
  count: number;
  colour?: number;
  air: number;
  vibrato: number;
  spread: number;
  from?: number;
  linked: boolean;
  breath: boolean;
};
export const entryAt = (at: number, length: number, midi: number): Entry => ({
  at,
  length,
  midi,
  text: "la",
  sound: "la",
  strength: 0.75,
  breath: false
});
export function distribute(notes: Entry[], words: Syllable[]): Entry[] {
  return notes.map((n, i) => {
    const s = words[i];
    if (!words.length) return { ...n, text: "la", sound: "la" };
    if (!s) return { ...n, text: "", sound: "" };
    return { ...n, text: s.text.slice(0, 96), sound: ipa(s).slice(0, 96) };
  });
}
export const setText = (score: Choir, lyrics: string, lang: Language, only = -1): Choir => {
  const words = syllables(lyrics, lang);
  return {
    ...score,
    language: lang,
    lyrics,
    lines: score.lines.map((l, d) => (only < 0 || only === d ? { ...l, notes: distribute(l.notes, words) } : l))
  };
};

/** Snapshot the passage. Inner voices favour nearby chord tones and avoid crossing. */
export function arrange(piece: Piece, index: number, language: Language): Choir {
  const { section, mode = piece.mode } = piece.tide[index];
  const part = piece.sections[section],
    bar = barOf(piece.meter),
    size = part.chords.length * bar;
  const lines: Line[] = desks.map(() => ({ level: 0.78, on: true, count: 2, notes: [] }));
  let tune = melodyOf({ ...piece, mode }, part)
    .map(({ at, length, semitones }) => ({ at, length, pitch: 60 + piece.tonic + semitones }))
    .sort((a, b) => a.at - b.at);
  if (!tune.length)
    tune = Array.from({ length: size / 4 }, (_, i) => ({ at: i * 4, length: 4, pitch: 60 + piece.tonic }));
  const middle = tune.reduce((s, n) => s + n.pitch, 0) / tune.length;
  const transpose = 12 * Math.round((69 - middle) / 12);
  for (const [i, n] of tune.entries()) {
    const length = Math.min(n.length, (tune[i + 1]?.at ?? size) - n.at);
    if (length < 1 || n.at >= size) continue;
    const pcs = chordTones(mode, part.chords[Math.floor(n.at / bar)]).map((p) => mod(p + piece.tonic, 12));
    let top = n.pitch + transpose;
    while (top < 60) top += 12;
    while (top > 81) top -= 12;
    const used = [top % 12];
    for (const [d, line] of lines.entries()) {
      const [lo, hi] = ranges[d];
      const centre = [69, 62, 55, 46][d];
      const last = line.notes.at(-1)?.midi ?? centre;
      const cost = (p: number) =>
        Math.abs(p - last) +
        0.7 * Math.abs(p - centre) +
        Math.max(0, p - top + 2) * 8 +
        (used.includes(p % 12) ? 4 : 0) +
        (d === 3 && p % 12 !== pcs[0] ? 9 : 0);
      const pitch =
        d === 0
          ? top
          : Array.from({ length: hi - lo + 1 }, (_, j) => lo + j)
              .filter((p) => pcs.includes(p % 12))
              .sort((a, b) => cost(a) - cost(b))[0];
      line.notes.push(entryAt(n.at, length, pitch));
      used.push(pitch % 12);
      top = pitch;
    }
  }
  return { engine: "neural", language, lyrics: "", air: 0.18, vibrato: 0.38, spread: 0.45, lines };
}

export function sing(
  score: Choir,
  meter: Piece["meter"],
  swing: Piece["swing"],
  size: number,
  start = 0,
  solo = -1
): Singing[] {
  const clock = (n: number) => swung(meter, swing, n);
  return score.lines
    .flatMap((l, d) => {
      if ((solo >= 0 ? solo !== d : !l.on) || !l.level) return [];
      const events: Singing[] = [];
      for (const n of l.notes) {
        if (n.at >= size || !n.text || !n.strength) continue;
        const at = start + clock(n.at),
          length = clock(Math.min(n.at + n.length, size)) - clock(n.at);
        const last = events.at(-1);
        const joined = last && !last.breath && Math.abs(last.at + last.length - at) < 0.001;
        const syllable = phonetic(n.text, n.sound);
        if (n.text === "_" && last && joined) {
          syllable.onset = "";
          syllable.vowel = last.syllable.vowel;
          syllable.coda = last.syllable.coda;
          last.syllable.coda = "";
        }
        // Pass neighbouring phonemes across a legato boundary, never across a rest.
        let before: string | undefined;
        if (last && joined) {
          last.linked = true;
          if (score.engine === "neural") {
            before = last.syllable.coda.at(-1) ?? last.syllable.vowel;
            last.after = syllable.onset[0] ?? syllable.vowel;
          }
        }
        events.push({
          engine: score.engine,
          before,
          at,
          length,
          desk: d,
          midi: n.midi,
          syllable,
          level: l.level * n.strength,
          count: l.count,
          colour: score.colour,
          air: score.air,
          vibrato: score.vibrato,
          spread: score.spread,
          from: joined ? last.midi : undefined,
          linked: false,
          breath: n.breath
        });
      }
      return events;
    })
    .sort((a, b) => a.at - b.at);
}
