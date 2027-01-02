import { sing, type Singing } from "./singing/score";
import { express, type Stroke } from "./expression";
import { answersOf, melodyOf, type SungNote } from "./melody";
import { DRUM_RINGS, layersOf, type Block, type Part, type Piece, type Ring, type Section } from "./piece";
import { barOf, beatOf, stepSeconds, swung, weightOf } from "./rhythm";
import { chordTones, climb, inChord, mod, scaleUnder, type Chord } from "./theory";
import { homeOf, longestOf, PARTS, shiftOf, type PartId, type VoiceId } from "./voices";

/** One note as it is played. `at` and `length` are in steps, `velocity` goes up to 1. */
export type Sound = {
  part: PartId;
  at: number;
  length: number;
  /** For drums, the General MIDI number of the instrument. */
  midi: number;
  velocity: number;
  /** Seconds the player is late, as people are. */
  nudge: number;
  /** A note of the blues: who can bend a note slides into it. */
  blue?: boolean;
  stroke?: Stroke;
};
/** Sounds come in the order they are heard: who renders them cannot go back in time. */
export type Performance = { vocals?: Singing[]; sounds: Sound[]; length: number };

export const DRUMS: Record<(typeof DRUM_RINGS)[number], number> = { low: 36, bright: 38, grain: 42, wood: 76 };
export const CYMBAL = 49;

/** The same note within the octave that starts at `lowest`. */
const fold = (pitch: number, lowest: number) => lowest + mod(pitch - lowest, 12);

/** Home of a line, not lower than `lowest`. */
const homeIn = (piece: Piece, lowest = 60) => fold(piece.tonic, lowest);
/** The home a part is sung from, where its voice sounds best. */
const homeOfPart = (piece: Piece, part: PartId) => homeIn(piece, homeOf(piece.parts.find(({ id }) => id === part)!.voice));
export const homeOfMelody = (piece: Piece) => homeOfPart(piece, "melody");

type Hit = { bar: number; step: number; length: number; lane: number; chord: Chord; next: Chord };

/** Every pebble of a ring over a whole section, each lasting until the next or the end of the bar. */
function hits(piece: Piece, section: Section, ring: Ring): Hit[] {
  const bar = barOf(piece.meter);
  const pebbles = ring.flatMap((lane, step) => (lane === null ? [] : [{ lane, step }]));
  return section.chords.flatMap((chord, index) =>
    pebbles.map(({ lane, step }, at) => ({
      bar: index,
      step,
      lane,
      length: (pebbles[at + 1]?.step ?? bar) - step,
      chord,
      next: section.chords[(index + 1) % section.chords.length]
    }))
  );
}

/** Pitch classes of a chord. */
const classesOf = (piece: Piece, chord: Chord) =>
  new Set(chordTones(piece.mode, chord).map((semitones) => mod(piece.tonic + semitones, 12)));

/** How far the notes of two chords are from each other, both ways. */
const travel = (from: number[], to: number[]) => {
  const reach = (a: number[], b: number[]) => a.reduce((sum, x) => sum + Math.min(...b.map((y) => Math.abs(x - y))), 0);
  return reach(from, to) + reach(to, from);
};

/** The chords of a section laid out so that each finger moves as little as it can. */
export function voicings(piece: Piece, section: Section): number[][] {
  let before: number[] | null = null;
  return section.chords.map((chord) => {
    const classes = classesOf(piece, chord);
    const shapes = Array.from({ length: 13 }, (_, index) => 53 + index)
      .filter((lowest) => classes.has(lowest % 12))
      .map((lowest) => Array.from({ length: 12 }, (_, index) => lowest + index).filter((pitch) => classes.has(pitch % 12)));
    const cost = (shape: number[]) => {
      const middle = shape.reduce((sum, pitch) => sum + pitch, 0) / shape.length;
      const rubs = shape.filter((pitch, index) => pitch - shape[index - 1] === 1).length;
      return (before ? travel(before, shape) : 0) + Math.abs(middle - 63) * 0.7 + rubs * 3;
    };
    before = shapes.reduce((best, shape) => (cost(shape) < cost(best) ? shape : best));
    return before;
  });
}

function playPad(piece: Piece, section: Section): Sound[] {
  const shapes = voicings(piece, section);
  const ring = piece.wheel.chords.some((lane) => lane !== null) ? piece.wheel.chords : [1];
  return hits(piece, section, ring).flatMap(({ bar, step, length, lane }) =>
    shapes[bar].map((midi, finger) => ({
      part: "pad" as const,
      at: bar * barOf(piece.meter) + step,
      length: ring.length === 1 ? barOf(piece.meter) : length,
      midi,
      velocity: (ring.length === 1 ? 0.68 : lane ? 0.56 : 0.38) + 0.08 * weightOf(piece.meter, step),
      nudge: finger
    }))
  );
}

/** Notes of the bass: the root, its fifth, its octave, or a step on the way to the next root. */
function playBass(piece: Piece, section: Section): Sound[] {
  const rootOf = (chord: Chord) => fold(piece.tonic + chordTones(piece.mode, chord)[0], 33);
  return hits(piece, section, piece.wheel.bass).map(({ bar, step, length, lane, chord, next }) => {
    const [root, to] = [rootOf(chord), rootOf(next)];
    const [first, , fifth] = chordTones(piece.mode, chord);
    const up = fifth - first;
    let midi = [root, root + (root > 40 ? up - 12 : up), root + 12][lane] ?? root;
    if (lane === 3 && to !== root) {
      const scale = scaleUnder(piece.mode, next);
      midi = to + climb(scale, next.degree + (to > root ? -1 : 1)) - climb(scale, next.degree);
    }
    return {
      part: "bass",
      at: bar * barOf(piece.meter) + step,
      length: length * 0.94,
      midi,
      velocity: 0.68 + 0.18 * weightOf(piece.meter, step),
      nudge: 0
    };
  });
}

/** The rungs a cascade climbs: root and fifth below, then every note of the chord. */
export function ladder(piece: Piece, chord: Chord, rungs = 8): number[] {
  const [first, , fifth] = chordTones(piece.mode, chord);
  const root = fold(piece.tonic + first, 41);
  const classes = classesOf(piece, chord);
  const notes = [root, root + fifth - first];
  for (let midi = Math.max(57, notes[1] + 1); notes.length < rungs; midi++) if (classes.has(midi % 12)) notes.push(midi);
  return notes;
}

function playCascade(piece: Piece, section: Section): Sound[] {
  const rungs = section.chords.map((chord) => ladder(piece, chord));
  return hits(piece, section, piece.wheel.cascade).map(({ bar, step, length, lane }) => ({
    part: "cascade",
    at: bar * barOf(piece.meter) + step,
    length,
    midi: rungs[bar][lane],
    velocity: 0.48 + 0.2 * weightOf(piece.meter, step) + 0.012 * lane,
    nudge: 0
  }));
}

function playMelody(piece: Piece, melody: SungNote[]): Sound[] {
  const home = homeOfMelody(piece);
  const steps = melody.map(({ step }) => step);
  const [low, high] = [Math.min(...steps), Math.max(...steps)];
  return melody.map(({ at, length, step, semitones, blue }) => ({
    part: "melody",
    at,
    length: length * 0.98,
    midi: home + semitones,
    velocity: 0.6 + 0.16 * weightOf(piece.meter, at) + (0.16 * (step - low)) / Math.max(1, high - low),
    nudge: 0,
    blue
  }));
}

/** A slow line under the melody, moving from chord to chord by the smallest steps it finds. */
function thread(piece: Piece, section: Section, melody: SungNote[]): Sound[] {
  const bar = barOf(piece.meter);
  const beat = beatOf(piece.meter);
  let before = 60;
  const line = section.chords.map((chord, index) => {
    const tones = chordTones(piece.mode, chord);
    const sung = melody
      .filter(({ at }) => Math.floor(at / bar) === index)
      .reduce<SungNote | null>((longest, note) => (note.length > (longest?.length ?? 0) ? note : longest), null);
    // The third gives a chord its light; root and fifth say little more than the bass.
    const plain = [1.2, 0, 0.8, 0];
    const cost = (midi: number) => {
      const tone = tones.findIndex((semitones) => mod(piece.tonic + semitones - midi, 12) === 0);
      const doubled = sung && mod(piece.tonic + sung.semitones - midi, 12) === 0 ? 1.5 : 0;
      const move = Math.abs(midi - before);
      return (move || (index ? 1.6 : 0)) + plain[tone] + doubled;
    };
    const range = Array.from({ length: 16 }, (_, step) => 52 + step).filter((midi) => classesOf(piece, chord).has(midi % 12));
    before = range.reduce((best, midi) => (cost(midi) < cost(best) ? midi : best));
    return before;
  });
  return line.flatMap((midi, index) => {
    const to = line[index + 1] ?? midi;
    const scale = scaleUnder(piece.mode, section.chords[index]).map((semitones) => mod(piece.tonic + semitones, 12));
    const between = Array.from({ length: Math.max(0, Math.abs(to - midi) - 1) }, (_, step) => midi + Math.sign(to - midi) * (step + 1));
    const passing = Math.abs(to - midi) <= 5 ? between.filter((each) => scale.includes(each % 12)) : [];
    const sound = { part: "counter" as const, velocity: 0.62, nudge: 0 };
    if (!passing.length) return [{ ...sound, at: index * bar, length: bar * 0.98, midi }];
    const middle = passing[Math.floor((passing.length - 1) / 2)];
    return [
      { ...sound, at: index * bar, length: bar - beat, midi },
      { ...sound, at: (index + 1) * bar - beat, length: beat * 0.98, midi: middle, velocity: 0.52 }
    ];
  });
}

/** The melody again, a few notes of the chord below. */
function shadow(piece: Piece, section: Section, melody: SungNote[]): Sound[] {
  return melody.map(({ at, length, step }) => {
    const chord = section.chords[Math.floor(at / barOf(piece.meter))];
    const rests = inChord(piece.mode, chord, step);
    const below = rests ? [2, 3, 4].find((by) => inChord(piece.mode, chord, step - by)) : 2;
    const midi = homeIn(piece) + climb(scaleUnder(piece.mode, chord), step - (below ?? 2));
    return { part: "counter", at, length: length * 0.98, midi, velocity: 0.55 + 0.1 * weightOf(piece.meter, at), nudge: 0 };
  });
}

/** The melody once more, half a bar late and softer, on the notes of whatever chord it meets. */
function echo(piece: Piece, section: Section, melody: SungNote[]): Sound[] {
  const bar = barOf(piece.meter);
  const size = section.chords.length * bar;
  return melody.map((note) => {
    const at = (note.at + bar / 2) % size;
    const chord = section.chords[Math.floor(at / bar)];
    const step = [0, -1, 1, -2, 2].map((by) => note.step + by).find((each) => inChord(piece.mode, chord, each)) ?? note.step;
    const midi = homeIn(piece) + climb(scaleUnder(piece.mode, chord), step);
    return { part: "counter", at, length: Math.min(note.length, size - at) * 0.98, midi, velocity: 0.42, nudge: 0 };
  });
}

/** Someone who listens, and says in each silence what the melody has just said, in the octave where they are at ease. */
function answer(piece: Piece, section: Section): Sound[] {
  const notes = answersOf(piece, section);
  const middle = notes.reduce((sum, { semitones }) => sum + semitones, 0) / Math.max(1, notes.length);
  const home = homeOfPart(piece, "counter") - 12 * Math.round((middle - 5) / 12);
  return notes.map(({ at, length, semitones, blue }) => ({
    part: "counter", at, length: length * 0.96, midi: home + semitones, velocity: 0.6 + 0.14 * weightOf(piece.meter, at), nudge: 0, blue
  }));
}

const COUNTERS = { thread, shadow, echo, answer };

function playDrums(piece: Piece, section: Section): Sound[] {
  return DRUM_RINGS.flatMap((ring) =>
    hits(piece, section, piece.wheel[ring]).map(({ bar, step, length, lane }) => ({
      part: "drums" as const,
      at: bar * barOf(piece.meter) + step,
      length: Math.min(length, 4),
      midi: DRUMS[ring],
      velocity: lane ? 0.8 + 0.15 * weightOf(piece.meter, step) : 0.38 + 0.08 * weightOf(piece.meter, step),
      nudge: 0
    }))
  );
}

/** Seconds between two fingers of a chord, for the voices that roll them. */
const ROLL: Partial<Record<VoiceId, number>> = { guitar: 0.016, piano: 0.006, saloon: 0.006, epiano: 0.004, harpsichord: 0.022, electric: 0.009, drive: 0.007, muted: 0.005 };
/** Seconds a player may stray from the beat. Machines never do. */
const STRAY: Record<PartId, number> = { pad: 0, bass: 0.005, cascade: 0.006, melody: 0.01, counter: 0.012, drums: 0.004 };
const MACHINES = new Set<VoiceId>(["chip", "chipbass", "retro", "club"]);

/** A number from -1 to 1 that a given note always gets, whatever changes around it. */
function whim(part: PartId, at: number, midi: number): number {
  const wave = Math.sin(PARTS.indexOf(part) * 127.1 + at * 311.7 + midi * 74.7) * 43758.5453;
  return (wave - Math.floor(wave)) * 2 - 1;
}

/** Pitches people hear and files can hold. A line drawn beyond them is played an octave or more away. */
const heardAs = (midi: number) => (midi < 12 ? fold(midi, 12) : midi > 120 ? fold(midi, 109) : midi);

/** Gives a part the hands of its player: register, short notes, rolled chords, tiny delays and accents. */
function interpret({ meter, tempo }: Piece, sounds: Sound[], { voice }: Part): Sound[] {
  const machine = MACHINES.has(voice);
  const longest = longestOf(voice) / stepSeconds(meter, tempo);
  return sounds.map((sound) => {
    const { part, at, length, midi, velocity, nudge } = sound;
    const mood = machine ? 0 : whim(part, at, midi);
    return {
      ...sound,
      length: Math.min(length, longest),
      midi: heardAs(midi + shiftOf(part, voice)),
      velocity: Math.min(1, velocity * (1 + mood * 0.05)),
      nudge: nudge * (ROLL[voice] ?? 0) + (mood + (machine ? 0 : 1)) * STRAY[part]
    };
  });
}

function playSection(piece: Piece, section: Section): Map<PartId, Sound[]> {
  const melody = melodyOf(piece, section);
  const played: Record<PartId, () => Sound[]> = {
    pad: () => playPad(piece, section),
    bass: () => playBass(piece, section),
    cascade: () => playCascade(piece, section),
    melody: () => playMelody(piece, melody),
    counter: () => COUNTERS[piece.counter](piece, section, melody),
    drums: () => playDrums(piece, section)
  };
  return new Map(layersOf(piece).map((part) => [part.id, interpret(piece, played[part.id](), part)]));
}

/** A roll of drums over the last beat, to announce what comes. It leaves alone the drums already struck: no hand strikes twice at once. */
function fill(piece: Piece, end: number, struck: Sound[]): Sound[] {
  const beat = beatOf(piece.meter);
  return Array.from({ length: beat }, (_, index): Sound => ({
    part: "drums",
    at: end - beat + index,
    length: 1,
    midi: index % 2 ? DRUMS.low : DRUMS.bright,
    velocity: 0.4 + (0.4 * index) / beat,
    nudge: 0
  })).filter(({ at, midi }) => !struck.some((sound) => sound.part === "drums" && sound.at === at && sound.midi === midi));
}

/** Moves every note to the moment it is heard, in music that swings. */
function dance({ meter, swing }: Piece, sounds: Sound[]): Sound[] {
  if (!swing) return sounds;
  const lean = (at: number) => swung(meter, swing, at);
  return sounds.map((sound) => ({ ...sound, at: lean(sound.at), length: lean(sound.at + sound.length) - lean(sound.at) }));
}

/** Steps from the start of the piece to each passage of the tide, then to its end. */
export function passages(piece: Piece): number[] {
  const bar = barOf(piece.meter);
  let at = 0;
  return [0, ...piece.tide.map(({ section }) => (at += piece.sections[section].chords.length * bar))];
}

/** Seconds a piece lasts before it starts again. */
export const secondsOf = (piece: Piece): number => passages(piece).at(-1)! * stepSeconds(piece.meter, piece.tempo);

/** Plays a piece from start to end: the tide says which parts are heard, and how loud. */
export function perform(piece: Piece): Performance {
  const layers = layersOf(piece);
  /** A section sounds the same each time it comes back in the same light. */
  const played = new Map<string, Map<PartId, Sound[]>>();
  const hear = ({ section, mode = piece.mode }: Block) => {
    const name = `${section} ${mode}`;
    if (!played.has(name)) played.set(name, playSection({ ...piece, mode }, piece.sections[section]));
    return played.get(name)!;
  };
  const starts = passages(piece);
  const rise = 2 * barOf(piece.meter);
  const sounds = piece.tide.flatMap((block, index) => {
    const { section, level } = block;
    const [start, end] = [starts[index], starts[index + 1]];
    const before = piece.tide[index - 1];
    const after = piece.tide[index + 1];
    const heard = layers.slice(0, level);
    const strength = 0.82 + (0.18 * Math.min(level, layers.length)) / Math.max(1, layers.length);
    const growing = after && after.level > level ? 0.12 : 0;
    const passage = heard.flatMap((part) =>
      express(piece, index, part, hear(block).get(part.id) ?? [], end - start).map((sound) => {
        const at = start + sound.at;
        const swell = 1 + growing * Math.max(0, 1 - (end - at) / rise);
        return { ...sound, at, velocity: Math.min(1, sound.velocity * strength * swell) };
      })
    );
    if (!heard.some(({ id }) => id === "drums")) return passage;
    if (after && (after.section !== section || after.level > level)) passage.push(...fill(piece, end, passage));
    if (before && before.level < level) {
      passage.push({ part: "drums", at: start, length: 8, midi: CYMBAL, velocity: 0.7, nudge: 0 });
    }
    return passage;
  });
  const vocals = piece.tide.flatMap(({choir},i) => choir ? sing(choir, piece.meter, piece.swing, starts[i+1]-starts[i], starts[i]) : []);
  return { ...(vocals.length ? {vocals} : {}), sounds: dance(piece, sounds).sort((a, b) => a.at - b.at), length: starts.at(-1)! };
}

/** One section over and over, with every part, to work on it. */
export const rehearse = (piece: Piece, section: number, passage = piece.tide.findIndex(block => block.section === section)): Performance =>
  perform({ ...piece, tide: [{ section, choir: piece.tide[passage]?.choir, expression: piece.tide[passage]?.expression, level: PARTS.length }] });

/** What some parts play between two moments, as if it started now. */
export const excerpt = ({ sounds }: Performance, from: number, to: number, parts: readonly PartId[] = PARTS): Sound[] =>
  sounds.filter(({ part, at }) => at >= from && at < to && parts.includes(part)).map((sound) => ({ ...sound, at: sound.at - from }));
