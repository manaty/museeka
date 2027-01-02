import { KEYS, levelAt, loudestIn, type Heard } from "./heard";
import { judge } from "./weights";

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

/**
 * Finds every moment when a note may begin. The network that listens often believes that a note begins again when another
 * one is struck, or that its harmonics are played too. So a judge looks at what is around each of these moments. It has
 * learned on twelve hours of music made by chance and played by synthesizers, whose notes are known.
 */
export function strikesIn(heard: Heard): Strike[] {
  const { starts, held } = heard;
  const frames = starts.length / KEYS;
  const within = (frame: number) => Math.min(frames - 1, Math.max(0, frame));
  const isKey = (key: number) => key >= 0 && key < KEYS;

  const loudest = loudestIn(heard);
  const least = loudest.reduce((most, each) => Math.max(most, each), -Infinity) - BREATH;

  const strikes: Strike[] = [];
  for (let frame = 1; frame < frames - 3; frame++) {
    let top: number | undefined;
    for (let key = 0; key < KEYS; key++) {
      const start = starts[frame * KEYS + key];
      if (start < LEAST || [-2, -1, 1, 2].some((step) => frame + step >= 0 && starts[(frame + step) * KEYS + key] > start)) continue;
      const loudness = Math.max(...[1, 2, 3, 4, 5].flatMap((step) => [0, 36, 57].map((shift) => levelAt(heard, within(frame + step), 3 * key + shift))));
      if (loudness < least) continue;
      top ??= loudest.subarray(Math.max(0, frame - AROUND), frame + AROUND + 1).reduce((most, each) => Math.max(most, each));
      const height = top;
      const startNear = (other: number) => (isKey(other) ? Math.max(...[-1, 0, 1].map((step) => starts[within(frame + step) * KEYS + other])) : 0);
      const heldAfter = (other: number) => (isKey(other) ? [1, 2, 3, 4, 5, 6].reduce((sum, step) => sum + held[within(frame + step) * KEYS + other], 0) / 6 : 0);
      const power = (step: number, shift: number) => Math.min(0, Math.max(-DEPTH, levelAt(heard, within(frame + step), 3 * key + shift) - height)) / 20;
      const highest = (steps: number[], shift: number) => Math.max(...steps.map((step) => power(step, shift)));
      const [answer] = judge([
        ...[-3, -2, -1, 0, 1, 2, 3].map((step) => starts[within(frame + step) * KEYS + key]),
        ...ALIKE.map((shift) => startNear(key + shift)),
        ...[-6, -4, -2, 0, 2, 4, 8, 12].map((step) => held[within(frame + step) * KEYS + key]),
        ...[0, ...ALIKE].map((shift) => heldAfter(key + shift)),
        ...[-6, -4, -2, 0, 2, 4, 6, 10].map((step) => power(step, 0)),
        ...HARMONICS.map((shift) => highest([2, 3, 4, 5], shift) - highest([-2, -3, -4], shift)),
        ...HARMONICS.slice(1).map((shift) => power(3, shift)),
        key / (KEYS / 2) - 1
      ]);
      strikes.push({ frame, key, sure: 1 / (1 + Math.exp(-answer)), loudness });
    }
  }
  return strikes;
}
