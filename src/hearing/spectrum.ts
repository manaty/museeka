import { BINS, FRAMES, HOP, RATE } from "./heard";

/** The lowest frequency, and how many there are in an octave. */
const LOWEST = 27.5;
const OCTAVE = 36;
/** Samples a wave is followed for. */
const WIDTH = 256;
const HALF = WIDTH / 2;

/** How many samples of the sound a bin needs, for all of them to be as sharp as each other. */
const lengthOf = (bin: number) => Math.ceil(RATE / (2 ** (1 / OCTAVE) - 1) / (LOWEST * 2 ** (bin / OCTAVE)));

/** A short wave for each bin of the highest octave, fading in and out. Its two halves tell how much of it a sound holds, whatever its phase. */
const waves = Array.from({ length: OCTAVE }, (_, index) => {
  const bin = BINS - OCTAVE + index;
  const length = lengthOf(bin);
  const turn = (2 * Math.PI * LOWEST * 2 ** (bin / OCTAVE)) / RATE;
  const start = Math.ceil(HALF - length / 2) - (length % 2);
  const real = new Float32Array(length);
  const imaginary = new Float32Array(length);
  for (let n = 0; n < length; n++) {
    const fade = (1 - Math.cos((2 * Math.PI * n) / length)) / length; // so that all of them add up to one
    const angle = turn * (n + Math.floor(-length / 2));
    real[n] = fade * Math.cos(angle);
    imaginary[n] = fade * Math.sin(angle);
  }
  return { start, length, real, imaginary };
});

/** Keeps the lower half of the frequencies, so that every other sample can go: a straight slope from all to nothing, and a Hamming window. */
const halving = (() => {
  const points = WIDTH + 1;
  const [open, shut] = [0.5 / 1.001, 0.5 * 1.001];
  const gains = Array.from({ length: points }, (_, index) => Math.min(1, Math.max(0, (shut - index / WIDTH) / (shut - open))));
  return Float32Array.from({ length: WIDTH }, (_, n) => {
    const sum = gains.reduce((total, gain, k) => total + (k === 0 || k === WIDTH ? 0.5 : 1) * gain * Math.cos((Math.PI * k * (n - (WIDTH - 1) / 2)) / WIDTH), 0);
    return (sum / WIDTH) * (0.54 - 0.46 * Math.cos((2 * Math.PI * n) / (WIDTH - 1)));
  });
})();

/** The same sound at half the speed of reading: an octave higher for the waves. */
function halve(sound: Float32Array): Float32Array {
  const half = new Float32Array(Math.floor((sound.length - 2) / 2) + 1);
  for (let index = 0; index < half.length; index++) {
    const start = 2 * index - HALF + 1;
    let sum = 0;
    for (let n = Math.max(0, -start), last = Math.min(WIDTH, sound.length - start); n < last; n++) sum += halving[n] * sound[start + n];
    half[index] = sum;
  }
  return half;
}

/** The sound with its first and last moments mirrored, so that the waves can follow it up to its edges. */
function mirrored(sound: Float32Array): Float32Array {
  const whole = new Float32Array(sound.length + WIDTH);
  whole.set(sound, HALF);
  for (let n = 1; n <= HALF; n++) {
    whole[HALF - n] = sound[n];
    whole[HALF + sound.length - 1 + n] = sound[sound.length - 1 - n];
  }
  return whole;
}

/**
 * How strong each frequency is at each moment of two seconds of sound, in decibels, frame after frame. All octaves are read
 * with the same short waves, the sound being slowed down by half from one to the next (Schörkhuber and Klapuri, 2010).
 */
export function spectrumOf(sound: Float32Array): Float32Array {
  const levels = new Float32Array(FRAMES * BINS);
  let heard = sound;
  for (let octave = 0, hop = HOP; hop >= 1; octave++, hop /= 2) {
    if (octave > 0) heard = halve(heard);
    const whole = mirrored(heard);
    const first = BINS - OCTAVE * (octave + 1);
    for (let index = Math.max(0, -first); index < OCTAVE; index++) {
      const { start, length, real, imaginary } = waves[index];
      const weight = lengthOf(first + index);
      for (let frame = 0; frame < FRAMES; frame++) {
        const from = frame * hop + start;
        let [a, b] = [0, 0];
        for (let n = 0; n < length; n++) {
          a += real[n] * whole[from + n];
          b += imaginary[n] * whole[from + n];
        }
        levels[frame * BINS + first + index] = 10 * Math.log10((a * a + b * b) * weight + 1e-10);
      }
    }
  }
  return levels;
}
