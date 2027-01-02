/** From the brightest light to the darkest: each mode lowers a single note of the one before. */
export const MODES = ["lydian", "major", "mixolydian", "dorian", "minor", "phrygian"] as const;
export type Mode = (typeof MODES)[number];

/** `tonic` is the pitch class of home, 0 for C. */
export type Key = { tonic: number; mode: Mode };

/** Semitones from home to each step of the scale. */
export type Scale = readonly number[];

const MAJOR: Scale = [0, 2, 4, 5, 7, 9, 11];
const SCALES: Record<Mode, Scale> = {
  lydian: [0, 2, 4, 6, 7, 9, 11],
  major: MAJOR,
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10]
};

export const STEPS = 7;
export const mod = (value: number, size: number) => ((value % size) + size) % size;

export const scaleOf = (mode: Mode): Scale => SCALES[mode];

/** Modes whose home chord is minor. */
export const isShady = (mode: Mode) => SCALES[mode][2] === 3;

/** Semitones from home to a step of any octave: 7 is home again, one octave up. */
export const climb = (scale: Scale, step: number) => scale[mod(step, STEPS)] + 12 * Math.floor(step / STEPS);

// ─── Chords ──────────────────────────────────────────────────────────────

export const CHORD_COLORS = ["seventh", "ninth", "sus2", "sus4"] as const;
export type ChordColor = (typeof CHORD_COLORS)[number];

export type Chord = {
  /** Step of the scale it stands on. 0 is home. */
  degree: number;
  /** Only for a chord from another key: semitones from home to its root, and whether it is major. */
  borrowed?: { root: number; major: boolean };
  color?: ChordColor;
};

/** A note of a chord: its step of the scale, and its semitones from home. */
type Tone = { step: number; semitones: number };

/**
 * One step of every scale makes a broken, diminished chord. It lends its bass to the chord a third
 * below instead: G over B rather than B diminished.
 */
export const isSlash = (mode: Mode, { degree, borrowed }: Chord): boolean =>
  !borrowed && climb(SCALES[mode], degree + 4) - climb(SCALES[mode], degree) === 6;

/** The bass of a chord, then the two notes that complete it. */
function triadOf(mode: Mode, chord: Chord): Tone[] {
  const { degree, borrowed } = chord;
  const steps = [degree, degree + 2, degree + (isSlash(mode, chord) ? 5 : 4)];
  if (!borrowed) return steps.map((step) => ({ step, semitones: climb(SCALES[mode], step) }));
  const { root, major } = borrowed;
  return [root, root + (major ? 4 : 3), root + 7].map((semitones, index) => ({ step: steps[index], semitones }));
}

/** The scale while a chord sounds: one from another key bends the notes it needs. */
export function scaleUnder(mode: Mode, chord: Chord): Scale {
  if (!chord.borrowed) return SCALES[mode];
  const scale = [...SCALES[mode]];
  for (const { step, semitones } of triadOf(mode, chord)) scale[step % STEPS] = semitones - 12 * Math.floor(step / STEPS);
  return scale;
}

/** Steps above the root, and the semitones they must span to sound right. */
const COLORS: Record<ChordColor, { up: number; spans: number[] }> = {
  seventh: { up: 6, spans: [10, 11] },
  ninth: { up: 8, spans: [14] },
  sus2: { up: 1, spans: [2] },
  sus4: { up: 3, spans: [5] }
};

function colorTone(mode: Mode, chord: Chord, color: ChordColor): Tone | null {
  if (isSlash(mode, chord)) return null;
  const { up, spans } = COLORS[color];
  const [root] = triadOf(mode, chord);
  const step = chord.degree + up;
  const semitones = climb(scaleUnder(mode, chord), step);
  return spans.includes(semitones - root.semitones) ? { step, semitones } : null;
}

/** The colours a chord can take without leaving the scale. */
export const colorsOf = (mode: Mode, chord: Chord): ChordColor[] => CHORD_COLORS.filter((color) => colorTone(mode, chord, color));

function tonesOf(mode: Mode, chord: Chord): Tone[] {
  const [root, third, fifth] = triadOf(mode, chord);
  const extra = chord.color ? colorTone(mode, chord, chord.color) : null;
  if (!extra) return [root, third, fifth];
  // A suspended chord holds back its third.
  return chord.color === "sus2" || chord.color === "sus4" ? [root, extra, fifth] : [root, third, fifth, extra];
}

/** Semitones from home to each note of a chord, bass first. */
export const chordTones = (mode: Mode, chord: Chord): number[] => tonesOf(mode, chord).map(({ semitones }) => semitones);

/** Whether a step of the scale, in any octave, belongs to a chord. */
export function inChord(mode: Mode, chord: Chord, step: number): boolean {
  return tonesOf(mode, chord).some((tone) => mod(tone.step - step, STEPS) === 0);
}

export function isMajor(mode: Mode, chord: Chord): boolean {
  const [root, third] = triadOf(mode, chord);
  return isSlash(mode, chord) || third.semitones - root.semitones === 4;
}

export const sameChord = (a: Chord, b: Chord): boolean =>
  a.degree === b.degree && a.borrowed?.root === b.borrowed?.root && a.borrowed?.major === b.borrowed?.major;

/** Forgets that a chord comes from another key when the scale already holds it: under some lights, a stranger is at home. */
export function natural(mode: Mode, chord: Chord): Chord {
  const { borrowed, ...plain } = chord;
  if (!borrowed || isSlash(mode, plain)) return chord;
  const same = climb(SCALES[mode], plain.degree) === borrowed.root && isMajor(mode, plain) === borrowed.major;
  return same ? plain : chord;
}

// ─── Names ───────────────────────────────────────────────────────────────

const LETTERS = { en: ["F", "C", "G", "D", "A", "E", "B"], fr: ["Fa", "Do", "Sol", "Ré", "La", "Mi", "Si"] };
type Language = keyof typeof LETTERS;

/** Fifths from home to each step of the major scale. */
const FIFTHS = [0, 2, 4, -1, 1, 3, 5];
const fifthsTo = (step: number, scale: Scale) => FIFTHS[step] + 7 * (scale[step] - MAJOR[step]);

/** How much light a chord sheds: the further its notes stand up the circle of fifths, the brighter. */
export function lightOf(mode: Mode, chord: Chord): number {
  const scale = scaleUnder(mode, chord);
  return triadOf(mode, chord).reduce((sum, { step }) => sum + fifthsTo(step % STEPS, scale), 0) / 3;
}

/** Name of a note by its place on the circle of fifths, where C is 0, G is 1 and F is −1. */
function nameAt(fifths: number, language: Language): string {
  const accidentals = Math.floor((fifths + 1) / 7);
  return LETTERS[language][mod(fifths + 1, 7)] + (accidentals < 0 ? "♭" : "♯").repeat(Math.abs(accidentals));
}

/** Home on the circle of fifths, spelled with as few accidentals as its scale allows. */
function homeAt({ tonic, mode }: Key): number {
  const sharp = mod(tonic * 7, 12);
  const plain = MODES.indexOf(mode) - 1;
  return Math.abs(sharp - plain) <= Math.abs(sharp - 12 - plain) ? sharp : sharp - 12;
}

/** Sharps written at the start of the staff, or flats when negative. */
export const signatureOf = (key: Key): number => homeAt(key) - MODES.indexOf(key.mode) + 1;

/** Name of a step of the scale, as a musician would spell it: G♯ in A minor, A♭ in F minor. */
export function stepName(key: Key, step: number, language: Language, scale: Scale = SCALES[key.mode]): string {
  return nameAt(homeAt(key) + fifthsTo(mod(step, STEPS), scale), language);
}

export function chordName(key: Key, chord: Chord, language: Language): string {
  const { mode } = key;
  const [root, , , extra] = chordTones(mode, chord);
  const name = stepName(key, chord.degree, language, scaleUnder(mode, chord));
  if (isSlash(mode, chord)) return `${stepName(key, chord.degree - 2, language)}/${name}`;
  const colored = chord.color && colorsOf(mode, chord).includes(chord.color) ? chord.color : null;
  const color = colored === "seventh" ? (extra - root === 11 ? "maj7" : "7") : colored === "ninth" ? "9" : (colored ?? "");
  return name + (isMajor(mode, chord) || color.startsWith("sus") ? "" : "m") + color;
}

/** Pitch class of a chord's bass, which gives it its hue. */
export const rootOf = ({ tonic, mode }: Key, chord: Chord): number => mod(tonic + chordTones(mode, chord)[0], 12);

/** Spell a sounding pitch in its local scale, including alterations borrowed by the chord. */
export function pitchName(key: Key, midi: number, language: Language, chord?: Chord): string {
  const scale = chord ? scaleUnder(key.mode, chord) : scaleOf(key.mode);
  const step = scale.findIndex((offset) => mod(key.tonic + offset - midi, 12) === 0);
  if (step >= 0) return stepName(key, step, language, scale);
  const fifths = mod(midi * 7, 12);
  return nameAt(fifths > (signatureOf(key) < 0 ? 5 : 6) ? fifths - 12 : fifths, language);
}

/** Keep the spelling of each chord degree, including suspended and added tones. */
export function chordNotes(key: Key, chord: Chord, language: Language): string[] {
  const scale = scaleUnder(key.mode, chord);
  return tonesOf(key.mode, chord).map(({ step }) => stepName(key, step, language, scale));
}
