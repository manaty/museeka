import { BINS, KEYS, type Heard } from "./heard";
import { layers, usual } from "./weights";

/** A moment when a note may begin: how sure the judge is that it does, and how loud it is, in decibels. */
export type Strike = { frame: number; key: number; sure: number; loudness: number };

/** Below this likelihood, nothing begins. */
const LEAST = 0.25;
/** Semitones between a note and those it is taken for: its neighbours, then those that share its harmonics. */
const ALIKE = [-1, 1, 12, -12, 19, -19, 24, -24];
/** Thirds of a semitone from a note to its harmonics, then to the notes whose harmonic it could be. */
const HARMONICS = [0, 36, 57, 72, 84, 93, -36, -57];
/** A sound is compared to the loudest moment of the two seconds around it: this many frames each way. */
const AROUND = 86;
/** This many decibels under that moment, all is silence. */
const DEPTH = 70;
/** And this many under the loudest moment of the piece, there is only the breath of the recording. The softest notes are twenty decibels louder. */
const BREATH = 60;

/** The answer of a small network to what is seen around a possible beginning: from 0 to 1, how likely it is that it is real. */
function judgement(clues: number[]): number {
  let traits: ArrayLike<number> = clues.map((clue, index) => (clue - usual.mean[index]) / usual.spread[index]);
  for (const { weights, bias } of layers) {
    const before = traits;
    traits = bias.map((base, index) => {
      let sum = base;
      for (let from = 0; from < before.length; from++) sum += weights[index * before.length + from] * before[from];
      return bias.length > 1 ? Math.max(0, sum) : 1 / (1 + Math.exp(-sum));
    });
  }
  return traits[0];
}

/**
 * Finds every moment when a note may begin. The network that listens often believes that a note begins again when another
 * one is struck, or that its harmonics are played too. So a judge looks at what is around each of these moments. It has
 * learned on twelve hours of music made by chance and played by synthesizers, whose notes are known.
 */
export function strikesIn({ starts, held, levels }: Heard): Strike[] {
  const frames = starts.length / KEYS;
  const within = (frame: number) => Math.min(frames - 1, Math.max(0, frame));
  const isKey = (key: number) => key >= 0 && key < KEYS;

  /** How strong a frequency is, in the three thirds of its semitone. */
  function levelAt(frame: number, bin: number): number {
    if (bin < 0 || bin >= BINS) return -Infinity;
    const at = within(frame) * BINS + bin;
    return Math.max(levels[at], bin > 0 ? levels[at - 1] : -Infinity, bin < BINS - 1 ? levels[at + 1] : -Infinity);
  }

  const loudest = Float32Array.from({ length: frames }, (_, frame) => {
    let most = -Infinity;
    for (let at = frame * BINS; at < (frame + 1) * BINS; at++) most = Math.max(most, levels[at]);
    return most;
  });

  const least = loudest.reduce((most, each) => Math.max(most, each), -Infinity) - BREATH;

  const strikes: Strike[] = [];
  for (let frame = 1; frame < frames - 3; frame++) {
    let top: number | undefined;
    for (let key = 0; key < KEYS; key++) {
      const start = starts[frame * KEYS + key];
      if (start < LEAST || [-2, -1, 1, 2].some((step) => frame + step >= 0 && starts[(frame + step) * KEYS + key] > start)) continue;
      const loudness = Math.max(...[1, 2, 3, 4, 5].flatMap((step) => [0, 36, 57].map((shift) => levelAt(frame + step, 3 * key + shift))));
      if (loudness < least) continue;
      top ??= loudest.subarray(Math.max(0, frame - AROUND), frame + AROUND + 1).reduce((most, each) => Math.max(most, each));
      const height = top;
      const startNear = (other: number) => (isKey(other) ? Math.max(...[-1, 0, 1].map((step) => starts[within(frame + step) * KEYS + other])) : 0);
      const heldAfter = (other: number) => (isKey(other) ? [1, 2, 3, 4, 5, 6].reduce((sum, step) => sum + held[within(frame + step) * KEYS + other], 0) / 6 : 0);
      const power = (step: number, shift: number) => Math.min(0, Math.max(-DEPTH, levelAt(frame + step, 3 * key + shift) - height)) / 20;
      const highest = (steps: number[], shift: number) => Math.max(...steps.map((step) => power(step, shift)));
      const sure = judgement([
        ...[-3, -2, -1, 0, 1, 2, 3].map((step) => starts[within(frame + step) * KEYS + key]),
        ...ALIKE.map((shift) => startNear(key + shift)),
        ...[-6, -4, -2, 0, 2, 4, 8, 12].map((step) => held[within(frame + step) * KEYS + key]),
        ...[0, ...ALIKE].map((shift) => heldAfter(key + shift)),
        ...[-6, -4, -2, 0, 2, 4, 6, 10].map((step) => power(step, 0)),
        ...HARMONICS.map((shift) => highest([2, 3, 4, 5], shift) - highest([-2, -3, -4], shift)),
        ...HARMONICS.slice(1).map((shift) => power(3, shift)),
        key / (KEYS / 2) - 1
      ]);
      strikes.push({ frame, key, sure, loudness });
    }
  }
  return strikes;
}
