/** A small band made of plain waves, whose notes are known: something to listen to. */

export type Played = { start: number; end: number; midi: number; velocity: number };

/** Seconds in a beat: 120 beats a minute. */
export const BEAT = 0.5;

/** Lines of a tune, as notes and their lengths in beats, one after the other. */
const LINES = {
  melody: "E5 1, G5 1, F5 .5, E5 .5, D5 1, F5 1, A5 1, G5 .5, F5 .5, E5 1, D5 1, B4 1, D5 .5, F5 .5, G5 1, E5 1, D5 1, C5 2",
  chords: "E4 2, G4 2, F4 2, A4 2, D4 2, F4 2, E4 2, G4 2",
  bass: "C3 4, F2 4, G2 4, C3 4"
};
const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export type Line = keyof typeof LINES;
export const TUNE = Object.fromEntries(
  Object.entries(LINES).map(([line, text]) => {
    let beat = 0;
    const notes = text.split(", ").map((each): Played => {
      const [name, length] = each.split(" ");
      const start = beat * BEAT;
      beat += Number(length);
      return { start, end: start + 0.9 * Number(length) * BEAT, midi: SEMITONES[name[0]] + 12 * (Number(name[1]) + 1), velocity: line === "melody" ? 0.8 : 0.5 };
    });
    return [line, notes];
  })
) as Record<Line, Played[]>;

/** Everyone together, `times` in a row, in the order the notes start. */
export function played(times = 1): Played[] {
  const whole = 16 * BEAT;
  return Array.from({ length: times }, (_, turn) => Object.values(TUNE).flat().map((note) => ({ ...note, start: note.start + turn * whole, end: note.end + turn * whole })))
    .flat()
    .sort((a, b) => a.start - b.start || a.midi - b.midi);
}

/** Notes that ring and fade like strings that are plucked: eight waves each, over a faint hiss. `lead`: seconds before the first one. */
export function soundOf(notes: Played[], { lead = 0.3, rate = 22050 } = {}): Float32Array<ArrayBuffer> {
  const sound = Float32Array.from({ length: Math.ceil((lead + Math.max(...notes.map(({ end }) => end)) + 0.5) * rate) }, (_, at) => 1e-4 * Math.sin(at * at));
  for (const { start, end, midi, velocity } of notes) {
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const first = Math.round((lead + start) * rate);
    for (let at = first; at < Math.min(sound.length, Math.round((lead + end + 0.1) * rate)); at++) {
      const time = (at - first) / rate;
      const shape = Math.min(1, time / 0.004) * Math.min(1, (end - start + 0.1 - time) / 0.1);
      for (let wave = 1; wave <= 8; wave++) sound[at] += 0.12 * velocity * shape * (Math.exp(-(1 + wave / 2) * time) / wave) * Math.sin(2 * Math.PI * frequency * wave * time);
    }
  }
  return sound;
}

/** A sound as a file that every browser can read. */
export function wavOf(sound: Float32Array, rate = 22050): Uint8Array<ArrayBuffer> {
  const bytes = new DataView(new ArrayBuffer(44 + 2 * sound.length));
  const text = (at: number, letters: string) => [...letters].forEach((letter, index) => bytes.setUint8(at + index, letter.charCodeAt(0)));
  text(0, "RIFF");
  bytes.setUint32(4, 36 + 2 * sound.length, true);
  text(8, "WAVEfmt ");
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, 1, true);
  bytes.setUint32(24, rate, true);
  bytes.setUint32(28, 2 * rate, true);
  bytes.setUint16(32, 2, true);
  bytes.setUint16(34, 16, true);
  text(36, "data");
  bytes.setUint32(40, 2 * sound.length, true);
  sound.forEach((value, index) => bytes.setInt16(44 + 2 * index, Math.max(-1, Math.min(1, value)) * 32767, true));
  return new Uint8Array(bytes.buffer);
}
