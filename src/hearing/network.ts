import { fourier } from "./fourier";
import { BINS, FRAMES, KEYS } from "./heard";
import { kernels, type Kernel } from "./weights";

/** Each key is told apart in thirds of a semitone. */
const THIRDS = KEYS * 3;

/** What the ear makes of two seconds of sound, frame after frame, as likelihoods. */
export type Glimpse = {
  /** For each third of a semitone: the line of a voice. */
  lines: Float32Array;
  /** For each key: a note is held. */
  held: Float32Array;
  /** For each key: a note begins. */
  starts: Float32Array;
};

/** Values for each frame, each place in height, and each layer: a drawing with several colours. */
type Sheet = { values: Float64Array; places: number; layers: number };
type Settle = (sum: number) => number;

const positive: Settle = (sum) => (sum > 0 ? sum : 0);
const likely: Settle = (sum) => 1 / (1 + Math.exp(-sum));

/** Places on the left of the one looked at that its kernel sees. */
const leftOf = ({ wide, step }: Kernel) => Math.floor((wide - step) / 2);

/**
 * Looks at a sheet through a small window that slides over it. Each layer of the result is one thing to look for: it is
 * strong where the sheet looks like its kernel. Beyond the edges there is nothing.
 */
function look({ values, places, layers }: Sheet, kernel: Kernel, settle: Settle): Sheet {
  const { weights, bias, finds, tall, wide, step } = kernel;
  const seen = { values: new Float64Array((FRAMES * places * finds) / step), places: places / step, layers: finds };
  const above = tall >> 1;
  const row = places * layers;
  const across = wide * layers;
  const patch = new Float64Array(tall * across);
  for (let frame = 0, at = 0; frame < FRAMES; frame++) {
    for (let place = 0; place < seen.places; place++) {
      const from = (place * step - leftOf(kernel)) * layers;
      for (let line = 0, n = 0; line < tall; line++) {
        const there = frame + line - above;
        const inside = there >= 0 && there < FRAMES;
        for (let x = from; x < from + across; x++) patch[n++] = inside && x >= 0 && x < row ? values[there * row + x] : 0;
      }
      for (let find = 0, weight = 0; find < finds; find++) {
        let sum = bias[find];
        let n = 0;
        for (const most = patch.length - 3; n < most; n += 4, weight += 4) {
          sum += weights[weight] * patch[n] + weights[weight + 1] * patch[n + 1] + weights[weight + 2] * patch[n + 2] + weights[weight + 3] * patch[n + 3];
        }
        for (; n < patch.length; n++, weight++) sum += weights[weight] * patch[n];
        seen.values[at++] = settle(sum);
      }
    }
  }
  return seen;
}

/** Places to look higher for the harmonics of a note: half its frequency, itself, then two to seven times. */
const HARMONICS = [-36, 0, 36, 57, 72, 84, 93, 101];
/** Enough points for a spectrum and the reach of a kernel. */
const POINTS = 384;
const turn = fourier(POINTS);

/** The spectrum between its faintest and its loudest moment, as the network has learned to read it, and the waves that make up each frame. */
type Score = { values: Float64Array; real: Float64Array[]; imaginary: Float64Array[] };

function scoreOf(levels: Float32Array): Score {
  let [faintest, loudest] = [Infinity, -Infinity];
  for (const level of levels) {
    if (level < faintest) faintest = level;
    if (level > loudest) loudest = level;
  }
  const span = loudest - faintest;
  const values = Float64Array.from(levels, (level) => (span > 0 ? (level - faintest) / span : 0) * 2.480741 - 0.8769183);
  const real = Array.from({ length: FRAMES }, () => new Float64Array(POINTS));
  const imaginary = real.map(() => new Float64Array(POINTS));
  for (let frame = 0; frame < FRAMES; frame++) {
    real[frame].set(values.subarray(frame * BINS, (frame + 1) * BINS));
    turn(real[frame], imaginary[frame]);
  }
  return { values, real, imaginary };
}

/**
 * Looks at a note and its harmonics together, each through its own window. As it is the same spectrum every time, all the
 * windows of a kernel make a single long one, and sliding a long window is a plain product between waves. Two things are
 * looked for at once, one in the real part and one in the imaginary part.
 */
function harmonicLook(kernel: Kernel, settle: Settle): (score: Score) => Sheet {
  const { weights, bias, finds, tall, wide, layers, step } = kernel;
  const places = THIRDS / step;
  const above = tall >> 1;
  const size = POINTS / step;
  const back = step === 1 ? turn : fourier(size);
  const pairs = Array.from({ length: finds / 2 }, (_, pair) =>
    Array.from({ length: tall }, (_, line) => {
      const [one, other] = [0, 1].map((side) => {
        const real = new Float64Array(POINTS);
        const imaginary = new Float64Array(POINTS);
        for (let tap = 0; tap < wide * layers; tap++) {
          const shift = HARMONICS[tap % layers] + Math.floor(tap / layers) - leftOf(kernel);
          real[(shift + POINTS) % POINTS] += weights[((2 * pair + side) * tall + line) * wide * layers + tap];
        }
        turn(real, imaginary);
        return { real, imaginary };
      });
      // Backwards in time, as a window is compared and not mirrored: the imaginary parts change sign.
      return { real: one.real.map((value, k) => value + other.imaginary[k]), imaginary: one.imaginary.map((value, k) => other.real[k] - value) };
    })
  );
  /** What the long window sees and the short ones do not: beyond the lowest and the highest key there is nothing. */
  const strays: Array<{ place: number; bin: number; tap: number }> = [];
  for (let place = 0; place < places; place++) {
    for (let tap = 0; tap < wide * layers; tap++) {
      const third = place * step + Math.floor(tap / layers) - leftOf(kernel);
      const bin = third + HARMONICS[tap % layers];
      if ((third < 0 || third >= THIRDS) && bin >= 0 && bin < BINS) strays.push({ place, bin, tap });
    }
  }
  const real = new Float64Array(size);
  const imaginary = new Float64Array(size);

  return (score) => {
    const values = new Float64Array(FRAMES * places * finds);
    for (let frame = 0; frame < FRAMES; frame++) {
      const start = frame * places * finds;
      const [first, last] = [Math.max(0, above - frame), Math.min(tall, FRAMES + above - frame)];
      for (let pair = 0; pair < pairs.length; pair++) {
        real.fill(0);
        imaginary.fill(0);
        for (let line = first; line < last; line++) {
          const window = pairs[pair][line];
          const [a, b, c, d] = [window.real, window.imaginary, score.real[frame + line - above], score.imaginary[frame + line - above]];
          // Only one place in three is needed: waves that look the same there are added up.
          for (let k = 0, j = 0; k < POINTS; k++) {
            real[j] += a[k] * c[k] - b[k] * d[k];
            imaginary[j] += a[k] * d[k] + b[k] * c[k];
            if (++j === size) j = 0;
          }
        }
        back(imaginary, real); // the two parts swapped: the way back
        for (let place = 0, at = start + 2 * pair; place < places; place++, at += finds) {
          values[at] = real[place] / POINTS + bias[2 * pair];
          values[at + 1] = imaginary[place] / POINTS + bias[2 * pair + 1];
        }
      }
      for (let line = first; line < last; line++) {
        const there = (frame + line - above) * BINS;
        for (const { place, bin, tap } of strays) {
          const value = score.values[there + bin];
          for (let find = 0; find < finds; find++) values[start + place * finds + find] -= weights[(find * tall + line) * wide * layers + tap] * value;
        }
      }
    }
    return { values: values.map(settle), places, layers: finds };
  };
}

const shapesIn = harmonicLook(kernels.shapes, positive);
const strikesIn = harmonicLook(kernels.strikes, positive);

/** Puts one sheet before others: what is already known first. */
function beside(known: Sheet, others: Sheet): Sheet {
  const layers = others.layers + 1;
  const values = new Float64Array(known.values.length * layers);
  for (let place = 0; place < known.values.length; place++) {
    values[place * layers] = known.values[place];
    for (let layer = 1; layer < layers; layer++) values[place * layers + layer] = others.values[place * others.layers + layer - 1];
  }
  return { values, places: known.places, layers };
}

/** Finds the notes in a spectrum of two seconds: first the lines, then what is held in them, then where each note begins. */
export function glimpse(levels: Float32Array): Glimpse {
  const score = scoreOf(levels);
  const lines = look(shapesIn(score), kernels.lines, likely);
  const held = look(look(lines, kernels.spans, positive), kernels.held, likely);
  const starts = look(beside(held, strikesIn(score)), kernels.starts, likely);
  return { lines: Float32Array.from(lines.values), held: Float32Array.from(held.values), starts: Float32Array.from(starts.values) };
}
