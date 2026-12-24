import type { Piece } from "../piece";
import { barOf, beatOf } from "../rhythm";
import { climb, mod, scaleOf, STEPS } from "../theory";
import { HIGHEST, LOWEST, within, type ThemeNote } from "../theme";
import { catchPulse } from "./pulse";

/** From a low hum to a high whistle, in hertz. */
const LOW = 70;
const HIGH = 2100;
/** How little a sound may differ from itself one period later to count as a note. */
const CLEAR = 0.16;

/**
 * Pitch of a short piece of sound, as a MIDI number with decimals, or null for noise and silence. This is
 * the YIN algorithm (de Cheveigné and Kawahara, 2002): the period is the first delay after which the
 * sound looks like itself.
 */
export function pitchOf(sound: Float32Array, rate: number): number | null {
  const longest = Math.min(Math.floor(rate / LOW), sound.length >> 1);
  const window = sound.length - longest;
  const shortest = Math.floor(rate / HIGH);
  const unlike = new Float32Array(longest + 1).fill(1);
  let sum = 0;
  let period = 0;
  for (let delay = 1; delay <= longest; delay++) {
    let difference = 0;
    for (let index = 0; index < window; index++) difference += (sound[index] - sound[index + delay]) ** 2;
    sum += difference;
    unlike[delay] = sum > 0 ? (difference * delay) / sum : 1;
    // The bottom of the first deep valley.
    const last = delay - 1;
    if (last >= shortest && unlike[last] < CLEAR && unlike[delay] >= unlike[last]) {
      period = last;
      break;
    }
  }
  if (!period) return null;
  const [before, bottom, after] = [unlike[period - 1], unlike[period], unlike[period + 1]];
  const bend = before - 2 * bottom + after;
  const exact = period + (bend > 0 ? (before - after) / (2 * bend) : 0);
  return 69 + 12 * Math.log2(rate / exact / 440);
}

/** How loud a piece of sound is around its middle, from 0 to 1. */
export function loudnessOf(sound: Float32Array): number {
  const middle = sound.subarray(sound.length >> 2, sound.length - (sound.length >> 2));
  return Math.sqrt(middle.reduce((sum, value) => sum + value * value, 0) / middle.length);
}

/** What the ear hears at one moment. */
export type Heard = { time: number; midi: number | null; loud: number };
export type Hummed = { start: number; end: number; midi: number };

const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

/** Seconds: a shorter sound is not a note, a shorter gap does not separate two of them, a shorter slide belongs to the note beside it. */
const SHORTEST = 0.09;
const GAP = 0.05;
const SLIDE = 0.14;
/** Semitones between the heights a voice can hold, and how near two notes in a row are the same one. */
const FINE = 0.25;
const SAME = 0.55;
/** What it costs to leave a height, and at most to miss it for one moment. */
const LEAVE = 7;
const MISS = 4;

/**
 * The height a voice holds at each moment. Voices waver, slide from one note to the next and slip: among
 * all the ways to read them, this keeps the one that stays near what was heard with the fewest moves.
 */
function steady(pitches: Array<number | null>): number[] {
  const heard = pitches.filter((midi) => midi !== null);
  const low = Math.min(...heard);
  const count = Math.round((Math.max(...heard) - low) / FINE) + 1;
  let costs = new Float64Array(count);
  const best = () => costs.reduce((least, cost, height) => (cost < costs[least] ? height : least), 0);
  const trail = pitches.map((midi) => {
    const nearest = best();
    const moved = costs[nearest] + LEAVE;
    const from = Array.from(costs, (cost, height) => (cost <= moved ? height : nearest));
    costs = costs.map((cost, height) => Math.min(cost, moved) + (midi === null ? 0 : Math.min(MISS, ((low + height * FINE - midi) / 0.5) ** 2)));
    return from;
  });
  let height = best();
  return trail.reduceRight<number[]>((path, from) => {
    path.unshift(low + height * FINE);
    height = from[height];
    return path;
  }, []);
}

/** Cuts a voice into notes: where it falls silent, where it moves to another height, and where it says "la" again. */
export function notesOf(track: Heard[]): Hummed[] {
  const loudest = Math.max(0, ...track.map(({ loud }) => loud));
  const gate = Math.max(0.004, loudest * 0.1);
  const pitches = track.map(({ midi, loud }) => (loud >= gate ? midi : null));
  if (pitches.every((midi) => midi === null)) return [];
  const heights = steady(pitches);
  /** A dip between two louder moments, within a tenth of a second on each side. */
  const spokenAgain = (index: number) => {
    const { time, loud } = track[index];
    const around = (from: number, to: number) => Math.max(0, ...track.filter((each) => each.time >= time + from && each.time <= time + to).map((each) => each.loud));
    return loud < 0.62 * Math.min(around(-0.11, 0), around(0, 0.11)) && loud <= Math.min(track[index - 1]?.loud ?? 0, track[index + 1]?.loud ?? 0);
  };

  /** Moments that make a note, and whether the voice went on from the note before without a new breath or word. */
  const groups: Array<{ moments: number[]; tied: boolean }> = [];
  let last = -1;
  for (const [index, midi] of pitches.entries()) {
    if (midi === null) continue;
    const tied = last >= 0 && track[index].time - track[last].time <= GAP && !spokenAgain(index);
    if (tied && Math.abs(heights[index] - heights[last]) < SAME) groups[groups.length - 1].moments.push(index);
    else groups.push({ moments: [index], tied });
    last = index;
  }

  const frame = track.length > 1 ? (track[track.length - 1].time - track[0].time) / (track.length - 1) : 0;
  const notes: Hummed[] = [];
  let slide: number | null = null;
  for (const [index, { moments, tied }] of groups.entries()) {
    const start: number = (tied && slide) || track[moments[0]].time;
    const end = track[moments[moments.length - 1]].time + frame;
    const brief = end - start < SLIDE;
    slide = brief && groups[index + 1]?.tied ? start : null;
    if (slide !== null || end - start < SHORTEST) continue;
    if (brief && tied && notes.length) {
      notes[notes.length - 1].end = end;
      continue;
    }
    // Voices slide up to a note and let go of it: its middle says what it is.
    const middle = moments.slice(Math.floor(moments.length * 0.25), Math.max(1, Math.ceil(moments.length * 0.9)));
    notes.push({ start, end, midi: median(middle.map((moment) => pitches[moment]!)) });
  }
  return notes;
}

/** How much tunes like each step of the scale: folk songs mostly stand on home, the third and the fifth. */
const LIKED = [0.9, 0.7, 0.9, 0.5, 1, 0.3, 0.2];

/**
 * The steps of a hummed tune. Nobody sings exactly in tune, nor in the key of the piece: the tune moves as
 * a whole to where it sounds most at home, then each note settles on its nearest step.
 */
export function settle(hummed: Hummed[], { tonic, mode }: Pick<Piece, "tonic" | "mode">): number[] {
  const scale = scaleOf(mode);
  const weights = hummed.map(({ start, end }) => Math.sqrt(end - start));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const place = (shift: number) =>
    hummed.map(({ midi }) => {
      const height = midi + shift - 60 - tonic;
      const octave = Math.floor(height / 12) * STEPS;
      const near = Array.from({ length: STEPS + 1 }, (_, index) => ({ step: octave + index, off: Math.abs(climb(scale, octave + index) - height) }));
      return near.reduce((best, each) => (each.off < best.off ? each : best));
    });
  const fit = (shift: number) => {
    const pleasure = place(shift).map(({ step, off }, index) => weights[index] * (Math.exp(-((off / 0.4) ** 2)) + 0.2 * LIKED[mod(step, STEPS)]));
    // Who has just heard the piece often sings in its key.
    return pleasure.reduce((sum, each) => sum + each, 0) / total + (Math.abs(shift) < 0.8 ? 0.03 : 0);
  };
  const shifts = Array.from({ length: 121 }, (_, index) => (index - 60) / 10);
  return place(shifts.reduce((best, each) => (fit(each) > fit(best) ? each : best))).map(({ step }) => step);
}

/** Writes what was hummed as a theme of one or two bars, `most` at most. */
export function catchTheme(hummed: Hummed[], piece: Pick<Piece, "tonic" | "mode" | "meter" | "tempo">, most: 1 | 2 = 2): { theme: ThemeNote[]; span: 1 | 2 } {
  const { meter } = piece;
  if (hummed.length === 0) return { theme: [], span: 1 };
  const steps = settle(hummed, piece);
  // The same tune an octave or two away, where it can be drawn.
  const outside = (octave: number) => steps.filter((step) => step + octave * STEPS < LOWEST || step + octave * STEPS > HIGHEST).length;
  const middle = steps.reduce((sum, step) => sum + step, 0) / steps.length;
  const octave = [-4, -3, -2, -1, 0, 1, 2, 3, 4].reduce((best, each) => {
    const cost = (octave: number) => outside(octave) * 10 + Math.abs(middle + octave * STEPS - 2.5);
    return cost(each) < cost(best) ? each : best;
  });

  const { starts, span, step } = catchPulse(hummed.map(({ start }) => start), piece, most);
  const size = span * barOf(meter);
  const beat = beatOf(meter);
  return {
    span,
    theme: starts.map((at, index) => {
      const until = starts[index + 1] ?? size;
      // A silence of a beat or more was meant. A shorter one is only breath.
      const sung = Math.max(2, Math.round((hummed[index].end - hummed[index].start) / step / 2) * 2);
      const length = until - at - sung >= beat ? sung : until - at;
      return { at, length, step: within(steps[index] + octave * STEPS) };
    })
  };
}
