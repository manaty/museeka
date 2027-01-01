import { createSeededRandom } from "../../generation/random";

const SECONDS = 2.4;

type Walls = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
/** Built once for each sampling rate: every band sits in the same one. */
const halls = new Map<number, Walls>();

/**
 * The answer of a large, warm hall to a single clap: a few walls, then a cloud of echoes that darkens as
 * it fades. Both ears hear their own.
 */
export function hall(rate: number): Walls {
  const known = halls.get(rate);
  if (known) return known;
  const walls: Walls = [
    clap(rate, 11, [0.011, 0.019, 0.029, 0.041, 0.057]),
    clap(rate, 23, [0.014, 0.023, 0.032, 0.046, 0.062])
  ];
  halls.set(rate, walls);
  return walls;
}

function clap(rate: number, seed: number, walls: number[]): Float32Array<ArrayBuffer> {
  const random = createSeededRandom(seed);
  const wave = new Float32Array(Math.round(SECONDS * rate));
  let [soft, softer, rumble] = [0, 0, 0];
  let energy = 0;
  for (let index = 0; index < wave.length; index++) {
    const t = index / rate;
    const cutoff = 900 + 7000 * Math.exp(-t / 0.45);
    const open = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
    soft += open * (random() * 2 - 1 - soft);
    softer += open * (soft - softer);
    rumble += (1 - Math.exp((-2 * Math.PI * 170) / rate)) * (softer - rumble);
    const cloud = Math.max(0, 1 - Math.exp(-(t - 0.02) / 0.035)) * Math.exp(-t / 0.42);
    wave[index] = (softer - rumble) * cloud * Math.min(1, (SECONDS - t) / 0.4);
  }
  for (const value of wave) energy += value ** 2;
  const gain = 1 / Math.sqrt(energy);
  for (let index = 0; index < wave.length; index++) wave[index] *= gain;
  walls.forEach((delay, index) => (wave[Math.round(delay * rate)] += (index % 2 ? -0.22 : 0.26) * 0.8 ** index));
  return wave;
}
