import { BINS, HOP, KEYS, RATE, type Heard } from "./heard";
import type { Strike } from "./judge";

/** The pulse of a piece: when each beat falls, in seconds, how many make a bar, and which one opens the first bar. */
export type Pulse = { beats: number[]; bar: 3 | 4; first: number; steady: boolean };

const FRAMES_A_SECOND = RATE / HOP;
/** Decibels under the loudest moment that still count. */
const DEPTH = 55;
/** Keys below this one are the bass, which falls on the beat more than anything else. */
const BASS_KEYS = 28;
const BASS_WEIGHT = 3;

/** Beats a minute that are looked for, the ones people tap most, and how fast others become unlikely, in octaves. */
const SLOWEST = 40;
const FASTEST = 220;
const USUAL = 105;
const SPREAD = 0.9;
/** How much a beat may come early or late, and how much it costs. */
const WANDER = 0.25;
const TIGHTNESS = 600;
/** What a beat has to be worth. */
const COST = 0.5;

/** Blurs a curve over time. */
function blurred(curve: Float64Array, frames: number): Float64Array {
  const reach = 3 * frames;
  const bell = Float64Array.from({ length: 2 * reach + 1 }, (_, index) => Math.exp(-((index - reach) ** 2) / (2 * frames ** 2)));
  return curve.map((_, at) => {
    let [sum, weight] = [0, 0];
    for (let there = Math.max(0, at - reach); there <= Math.min(curve.length - 1, at + reach); there++) {
      sum += bell[there - at + reach] * curve[there];
      weight += bell[there - at + reach];
    }
    return sum / weight;
  });
}

/** Keeps what stands out of its surroundings, at the same scale for all curves. */
function outstanding(curve: Float64Array): Float64Array {
  const [fine, around] = [blurred(curve, 1), blurred(curve, 40)];
  const above = fine.map((value, at) => Math.max(0, value - around[at]));
  const scale = Math.sqrt(above.reduce((sum, value) => sum + value * value, 0) / above.length);
  return scale > 0 ? above.map((value) => value / scale) : above;
}

/** How strongly something begins at each moment: the notes that are struck, the low ones above all, and any noise, such as a drum. */
function accents({ levels }: Heard, strikes: Strike[]): Float64Array {
  const frames = levels.length / BINS;
  const top = levels.reduce((most, level) => Math.max(most, level), -Infinity);
  const notes = new Float64Array(frames);
  const noise = new Float64Array(frames);
  for (const { frame, key, sure, loudness } of strikes) {
    if (sure > 0.4) notes[frame] += sure * Math.max(0.2, 1 + (loudness - top + 15) / 30) * (key < BASS_KEYS ? BASS_WEIGHT : 1);
  }
  for (let at = BINS; at < levels.length; at++) {
    const rise = Math.max(top - DEPTH, levels[at]) - Math.max(top - DEPTH, levels[at - BINS]);
    if (rise > 0) noise[Math.floor(at / BINS)] += rise;
  }
  const [heard, struck] = [outstanding(notes), outstanding(noise)];
  return heard.map((value, at) => value + struck[at]);
}

/** Frames from one beat to the next: where the accents look most like themselves a moment later. */
function periodOf(accent: Float64Array): number {
  const alike = (lag: number) => {
    const [whole, part] = [Math.floor(lag), lag % 1];
    let sum = 0;
    for (let at = 0; at + whole + 1 < accent.length; at++) sum += accent[at] * ((1 - part) * accent[at + whole] + part * accent[at + whole + 1]);
    return sum / Math.max(1, accent.length - lag);
  };
  let [best, period] = [0, (60 * FRAMES_A_SECOND) / USUAL];
  for (let tempo = SLOWEST; tempo <= FASTEST; tempo *= 1.01) {
    const lag = (60 * FRAMES_A_SECOND) / tempo;
    const likely = Math.exp(-0.5 * (Math.log2(tempo / USUAL) / SPREAD) ** 2);
    const worth = (alike(lag) + alike(2 * lag) / 2 + alike(4 * lag) / 4) * likely;
    if (worth > best) [best, period] = [worth, lag];
  }
  return period;
}

/** The chain of beats that falls on the most accents while keeping its pace (Ellis, 2007). In frames. */
function chainOf(accent: Float64Array, period: number): number[] {
  const worth = new Float64Array(accent.length);
  const before = new Int32Array(accent.length).fill(-1);
  const [shortest, longest] = [Math.round(period * (1 - WANDER)), Math.round(period * (1 + WANDER))];
  for (let at = 0; at < accent.length; at++) {
    let most = 0;
    for (let gap = shortest; gap <= Math.min(longest, at); gap++) {
      const value = worth[at - gap] - TIGHTNESS * Math.log(gap / period) ** 2;
      if (value > most) [most, before[at]] = [value, at - gap];
    }
    worth[at] = accent[at] - COST + most;
  }
  let at = accent.length - 1;
  for (let other = Math.max(0, Math.round(accent.length - 1.5 * period)); other < accent.length; other++) if (worth[other] > worth[at]) at = other;
  const chain: number[] = [];
  for (; at >= 0; at = before[at]) chain.unshift(at);
  return chain;
}

/** The straight line closest to some of the values, read at a place. */
function lineAt(values: number[], from: number, to: number, place: number): number {
  const count = to - from;
  const middle = (from + to - 1) / 2;
  let [mean, slope, spread] = [0, 0, 0];
  for (let index = from; index < to; index++) {
    mean += values[index] / count;
    slope += (index - middle) * values[index];
    spread += (index - middle) ** 2;
  }
  return mean + (spread > 0 ? slope / spread : 0) * (place - middle);
}

/** A piece played by a machine or with a click keeps the same pace from end to end: its beats are this close to a straight line, in seconds. */
const STEADY = 0.03;
/** Otherwise the pace is read over this many beats each way. */
const NEARBY = 4;
/** Whoever sets a click chooses a whole number of beats a minute: the pace is rounded if no beat moves by more than this, in seconds. */
const ROUNDED = 0.02;

/** Beats as they were meant, without the little errors of the ear. */
function evenedOut(times: number[]): Pick<Pulse, "beats" | "steady"> {
  const straight = times.map((_, index) => lineAt(times, 0, times.length, index));
  const near = times.filter((time, index) => Math.abs(time - straight[index]) < STEADY).length;
  if (near < 0.9 * times.length) {
    return { beats: times.map((_, index) => lineAt(times, Math.max(0, index - NEARBY), Math.min(times.length, index + NEARBY + 1), index)), steady: false };
  }
  const middle = (times.length - 1) / 2;
  const pace = (straight[times.length - 1] - straight[0]) / (times.length - 1);
  const whole = 60 / Math.round(60 / pace);
  const kept = Math.abs(whole - pace) * middle < ROUNDED ? whole : pace;
  const center = (straight[0] + straight[times.length - 1]) / 2;
  return { beats: times.map((_, index) => center + (index - middle) * kept), steady: true };
}

const scaled = (values: number[]) => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const spread = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length) || 1;
  return values.map((value) => (value - mean) / spread);
};

/** Bars of three beats are rarer: they have to stand out more. */
const THREE = 0.6;

/** Bars begin where chords change and where the bass plays. */
function barsOf({ held }: Heard, strikes: Strike[], beats: number[]): Pick<Pulse, "bar" | "first"> {
  const frames = held.length / KEYS;
  const played = beats.map((beat) =>
    strikes.reduce((sum, { frame, key, sure }) => (sure > 0.4 && Math.abs(frame / FRAMES_A_SECOND - beat) < 0.06 ? sum + sure * (key < BASS_KEYS ? 1 : 0.3) : sum), 0)
  );
  const chords = beats.map((beat, index) => {
    const chord = new Float64Array(12);
    const end = Math.min(frames, Math.round((beats[index + 1] ?? beat) * FRAMES_A_SECOND));
    for (let frame = Math.max(0, Math.round(beat * FRAMES_A_SECOND)); frame < end; frame++) {
      for (let key = 0; key < KEYS; key++) if (held[frame * KEYS + key] > 0.3) chord[key % 12] += held[frame * KEYS + key];
    }
    return chord;
  });
  const changes = chords.map((chord, index) => {
    const before = chords[index - 1] ?? chord;
    const size = Math.hypot(...chord) * Math.hypot(...before);
    return size > 0 ? 1 - chord.reduce((sum, value, tone) => sum + value * before[tone], 0) / size : 0;
  });
  const [bass, chord] = [scaled(played), scaled(changes)];
  let [best, chosen]: [number, Pick<Pulse, "bar" | "first">] = [-Infinity, { bar: 4, first: 0 }];
  for (const bar of [4, 3] as const) {
    for (let first = 0; first < bar; first++) {
      const openings = beats.flatMap((_, index) => (index % bar === first ? [bass[index] + chord[index]] : []));
      const worth = (openings.reduce((sum, value) => sum + value, 0) / Math.sqrt(openings.length || 1)) * (bar === 3 ? THREE : 1);
      if (worth > best) [best, chosen] = [worth, { bar, first }];
    }
  }
  return chosen;
}

/** When there is nothing to count. */
const NO_PULSE: Pulse = { beats: [0, 0.5], bar: 4, first: 0, steady: false };

/** Finds the pulse of a piece in what was heard of it. */
export function pulseOf(heard: Heard, strikes: Strike[]): Pulse {
  const accent = accents(heard, strikes);
  const chain = chainOf(accent, periodOf(accent));
  if (chain.length < 2) return NO_PULSE;
  // A beat falls between two frames as often as on one.
  const times = chain.map((frame) => {
    let [sum, weight] = [0, 0];
    for (let near = Math.max(0, frame - 2); near <= Math.min(accent.length - 1, frame + 2); near++) {
      sum += near * accent[near];
      weight += accent[near];
    }
    return (weight > 0 ? sum / weight : frame) / FRAMES_A_SECOND;
  });
  // Nothing keeps the beat in the silence before the music and after it.
  const struck = strikes.filter(({ sure }) => sure > 0.4).map(({ frame }) => frame);
  const around = (chain[chain.length - 1] - chain[0]) / (chain.length - 1);
  const from = struck.reduce((a, b) => Math.min(a, b), Infinity) - around;
  const to = struck.reduce((a, b) => Math.max(a, b), 0) + around;
  const played = times.filter((_, index) => chain[index] > from && chain[index] < to);
  const { beats, steady } = evenedOut(played.length > 1 ? played : times);
  return { beats, steady, ...barsOf(heard, strikes, beats) };
}
