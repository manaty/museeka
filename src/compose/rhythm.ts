import { mod } from "./theory";

export const METERS = ["4/4", "3/4", "6/8"] as const;
export type Meter = (typeof METERS)[number];

/** Time is counted in sixteenth notes, the smallest step of every drawing. */
const SHAPES: Record<Meter, { bar: number; beat: number; accents: number[] }> = {
  "4/4": { bar: 16, beat: 4, accents: [1, 0.6, 0.8, 0.6] },
  "3/4": { bar: 12, beat: 4, accents: [1, 0.5, 0.6] },
  "6/8": { bar: 12, beat: 6, accents: [1, 0.75] }
};

/** Steps in a bar. */
export const barOf = (meter: Meter) => SHAPES[meter].bar;
/** Steps in a beat, the pulse that `tempo` counts per minute. */
export const beatOf = (meter: Meter) => SHAPES[meter].beat;
export const stepSeconds = (meter: Meter, tempo: number) => 60 / tempo / beatOf(meter);

/** How much a listener leans on a step, from 0 to 1 on the first beat of the bar. */
export function weightOf(meter: Meter, step: number): number {
  const { bar, beat, accents } = SHAPES[meter];
  const at = mod(step, bar);
  if (at % beat === 0) return accents[at / beat];
  return at % 2 === 0 ? 0.3 : 0.1;
}

/** Notes that go by pairs, a long one then a short one. */
export type Swing = {
  /** Steps each note of a pair is written on: 2 in jazz, 1 in hip-hop. */
  size: 1 | 2;
  /** How late the second one comes: 0 when both last as long, 1 when the first lasts twice as long. */
  late: number;
};

/** Steps written for each note of a pair, and how long the first one lasts once it swings. */
function pairOf(meter: Meter, { size, late }: Swing): [written: number, heard: number] {
  // The three notes of a 6/8 beat do not go by pairs, only what is between them.
  const half = meter === "6/8" ? 1 : size;
  return [half, half * (1 + late / 3)];
}

/** Moves the middle of a pair from one place to another, and what is around it along with it. */
function lean(at: number, half: number, from: number, to: number): number {
  const place = mod(at, 2 * half);
  return at - place + (place < from ? (place * to) / from : to + ((place - from) * (2 * half - to)) / (2 * half - from));
}

/** The moment a step is heard, once the music swings. Each beat still falls where it did. */
export function swung(meter: Meter, swing: Swing | undefined, at: number): number {
  if (!swing) return at;
  const [half, turn] = pairOf(meter, swing);
  return lean(at, half, half, turn);
}

/** The step written for what is heard at a moment. */
export function unswung(meter: Meter, swing: Swing | undefined, at: number): number {
  if (!swing) return at;
  const [half, turn] = pairOf(meter, swing);
  return lean(at, half, turn, half);
}

/** Spreads `count` hits as evenly as a circle of `size` steps allows. */
export const spread = (count: number, size: number, turn = 0): boolean[] =>
  Array.from({ length: size }, (_, step) => mod((step - turn) * count, size) < count);

/** Rhythms for a theme of one or two bars, as the length of each hop. A silence is negative. */
export const RHYTHMS: Record<Meter, Record<1 | 2, number[][]>> = {
  "4/4": {
    1: [[4, 4, 4, 4], [4, 4, 8], [6, 2, 8], [6, 6, 4], [2, 2, 4, 8], [2, 2, 2, 2, 8], [6, 2, 4, 4], [-4, 4, 4, 4]],
    2: [
      [4, 4, 4, 4, 8, 8],
      [6, 2, 8, 4, 4, 8],
      [12, 4, 12, -4],
      [2, 2, 4, 8, 2, 2, 4, 8],
      [6, 6, 4, 6, 6, 4],
      [8, 4, 4, 6, 2, 8],
      [-4, 4, 4, 4, 12, -4],
      [2, 2, 2, 2, 8, 4, 4, 8]
    ]
  },
  "3/4": {
    1: [[4, 4, 4], [8, 4], [6, 2, 4], [2, 2, 4, 4], [2, 2, 2, 2, 4], [12], [4, 8], [-4, 4, 4]],
    2: [
      [4, 4, 4, 8, 4],
      [8, 4, 12],
      [6, 2, 4, 8, 4],
      [2, 2, 4, 4, 12],
      [8, 4, 6, 2, 4],
      [2, 2, 2, 2, 4, 8, -4],
      [4, 8, 4, 8],
      [-4, 4, 4, 12]
    ]
  },
  "6/8": {
    1: [[6, 6], [4, 2, 4, 2], [4, 2, 6], [2, 2, 2, 6], [3, 1, 2, 6], [2, 2, 2, 4, 2], [8, 4], [6, 4, 2]],
    2: [
      [4, 2, 4, 2, 6, 6],
      [6, 4, 2, 12],
      [4, 2, 6, 4, 2, 6],
      [2, 2, 2, 6, 4, 2, 6],
      [3, 1, 2, 6, 3, 1, 2, 6],
      [12, 4, 2, 6],
      [2, 2, 2, 4, 2, 12],
      [6, 6, 10, 2]
    ]
  }
};
