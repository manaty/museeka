import { describe, expect, it } from "vitest";
import { catchPulse } from "../../src/compose/ear/pulse";
import { catchTheme, loudnessOf, notesOf, pitchOf, type Heard, type Hummed } from "../../src/compose/ear/voice";
import { barOf, METERS, RHYTHMS, stepSeconds, type Meter } from "../../src/compose/rhythm";
import { createSeededRandom } from "../../src/generation/random";

const startsOf = (rhythm: number[]) => rhythm.flatMap((length, index) => (length > 0 ? [rhythm.slice(0, index).reduce((sum, each) => sum + Math.abs(each), 0)] : []));
const everyRhythm = METERS.flatMap((meter) =>
  ([1, 2] as const).flatMap((span) => RHYTHMS[meter][span].map((rhythm) => ({ meter, starts: startsOf(rhythm).map((start, _, [first]) => start - first) })))
).filter(({ starts }) => starts.length > 2);

/** A hand that taps a rhythm, a little early or a little late. */
const tapped = (starts: number[], meter: Meter, tempo: number, stray = () => 0) => starts.map((start) => 3 + start * stepSeconds(meter, tempo) + stray());

describe("Taps", () => {
  it("are read as the rhythm that was meant", () => {
    for (const { meter, starts } of everyRhythm) expect(catchPulse(tapped(starts, meter, 96), { meter, tempo: 96 }).starts, `${meter} ${starts}`).toEqual(starts);
  });

  it("are understood from an uneven hand", () => {
    const random = createSeededRandom(4);
    const stray = () => 0.02 * (random() + random() - 1) * 2;
    const right = everyRhythm.filter(({ meter, starts }) => String(catchPulse(tapped(starts, meter, 96, stray), { meter, tempo: 96 }).starts) === String(starts));
    expect(right.length / everyRhythm.length).toBeGreaterThan(0.9);
  });

  it("may go faster or slower than the piece", () => {
    const starts = [0, 6, 8, 16, 20, 24];
    for (const tempo of [80, 125]) {
      const { step, ...pulse } = catchPulse(tapped(starts, "4/4", tempo), { meter: "4/4", tempo: 100 });
      expect(pulse).toEqual({ starts, span: 2 });
      expect(step).toBeCloseTo(stepSeconds("4/4", tempo), 2);
    }
  });

  it("fill one bar when they are few, and never more than they are given", () => {
    expect(catchPulse(tapped([0, 4, 8], "4/4", 100), { meter: "4/4", tempo: 100 }).span).toBe(1);
    const squeezed = catchPulse(tapped([0, 4, 8, 12, 16, 24], "4/4", 100), { meter: "4/4", tempo: 100 }, 1);
    expect(squeezed.span).toBe(1);
    expect(Math.max(...squeezed.starts)).toBeLessThan(16);
    expect(catchPulse([2], { meter: "3/4", tempo: 90 })).toMatchObject({ starts: [0], span: 1 });
  });
});

const RATE = 44100;
const heightOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** A sound with the harmonics of a voice. */
const tone = (midi: number, harmonics = [1, 0.6, 0.4, 0.3, 0.2]) =>
  Float32Array.from({ length: 2048 }, (_, index) => harmonics.reduce((sum, level, order) => sum + 0.1 * level * Math.sin((2 * Math.PI * heightOf(midi) * (order + 1) * index) / RATE), 0));

describe("A voice", () => {
  it("has a pitch, from a low hum to a high whistle", () => {
    for (const midi of [40, 47.3, 57, 64.5, 76, 95]) expect(pitchOf(tone(midi), RATE), String(midi)).toBeCloseTo(midi, 0.9);
  });

  it("keeps its pitch in a telephone, which cuts the lowest harmonic", () => {
    expect(pitchOf(tone(50, [0, 0.6, 0.5, 0.4, 0.3]), RATE)).toBeCloseTo(50, 0.9);
  });

  it("is not a breath, nor silence", () => {
    const random = createSeededRandom(9);
    expect(pitchOf(Float32Array.from({ length: 2048 }, () => random() - 0.5), RATE)).toBeNull();
    expect(pitchOf(new Float32Array(2048), RATE)).toBeNull();
    expect(loudnessOf(new Float32Array(2048))).toBe(0);
  });
});

/** What the ear hears of a song, sixty times a second: seconds, heights and how loud. */
const heard = (...parts: Array<[number, (time: number) => number | null, ((time: number) => number)?]>): Heard[] => {
  let start = 0;
  return parts.flatMap(([length, midi, loud = () => 0.1]) => {
    const moments = Array.from({ length: Math.round(length * 60) }, (_, index) => ({ time: start + index / 60, midi: midi(index / 60), loud: loud(index / 60) }));
    start += length;
    return moments;
  });
};
const heights = (notes: Hummed[]) => notes.map(({ midi }) => Math.round(midi));
const silent = () => null;

describe("The notes of a voice", () => {
  it("are told apart by their height, by a breath, or by the 'la' that starts them", () => {
    const la = (time: number) => (time < 0.04 ? 0.03 : 0.1);
    const notes = notesOf(heard([0.4, () => 60], [0.4, () => 64], [0.2, silent], [0.4, () => 64], [0.4, () => 64, la]));
    expect(heights(notes)).toEqual([60, 64, 64, 64]);
    expect(notes.map(({ start }) => start)).toEqual([0, 0.4, 1, 1.4].map((start) => expect.closeTo(start, 0.9)));
  });

  it("survive a vibrato, a slide and a slip of the ear", () => {
    const wavering = (midi: number) => (time: number) => midi + 0.6 * Math.sin(2 * Math.PI * 5.5 * time);
    expect(heights(notesOf(heard([0.8, wavering(60)], [0.8, wavering(65)])))).toEqual([60, 65]);
    expect(heights(notesOf(heard([0.4, () => 60], [0.1, (time) => 60 + 70 * time], [0.4, () => 67])))).toEqual([60, 67]);
    expect(heights(notesOf(heard([0.4, () => 60], [0.03, () => 72], [0.4, () => 60])))).toEqual([60]);
  });

  it("leave aside what is too short or too faint to be sung", () => {
    expect(notesOf(heard([0.4, () => 60], [0.3, silent], [0.05, () => 70]))).toHaveLength(1);
    expect(notesOf(heard([0.5, () => 60], [0.3, silent], [0.5, () => 62, () => 0.004]))).toHaveLength(1);
    expect(notesOf(heard([1, silent]))).toEqual([]);
    expect(notesOf([])).toEqual([]);
  });
});

type Setting = Parameters<typeof catchTheme>[1];
const piece: Setting = { tonic: 0, mode: "major", meter: "4/4", tempo: 100 };
const beat = 0.6;
/** Beats and heights, as a singer holds them. */
const hummed = (notes: Array<[number, number | null]>, off = 0): Hummed[] => {
  let at = 1;
  return notes.flatMap(([beats, midi]) => {
    const start = at;
    at += beats * beat;
    return midi === null ? [] : [{ start, end: at - 0.05, midi: midi + off }];
  });
};
const ode: Array<[number, number | null]> = [[1, 64], [1, 64], [1, 65], [1, 67], [1, 67], [1, 65], [1, 64], [1, 62]];

describe("A hummed theme", () => {
  const written = (notes: Hummed[], about: Partial<Setting> = {}) => catchTheme(notes, { ...piece, ...about });

  it("becomes the same theme whoever sings it, in tune or not", () => {
    const steps = [2, 2, 3, 4, 4, 3, 2, 1];
    for (const off of [0, 0.4, -5.3, -14, 24]) {
      const { theme, span } = written(hummed(ode, off));
      expect(theme.map(({ step }) => step), String(off)).toEqual(steps);
      expect(theme.every(({ length }) => length === 4)).toBe(true);
      expect(span).toBe(2);
    }
  });

  it("settles in the key and the light of the piece", () => {
    expect(written(hummed(ode), { tonic: 5 }).theme.map(({ step }) => step)).toEqual([2, 2, 3, 4, 4, 3, 2, 1]);
    const steps = written(hummed([[1, 57], [1, 60], [1, 64], [1, 62]]), { mode: "minor" }).theme.map(({ step }) => step);
    expect(steps).toEqual([0, 2, 4, 3]);
  });

  it("keeps the silences that were meant, and forgets the breaths", () => {
    expect(written(hummed([[1, 60], [1, null], [1, 64], [1, 67]])).theme.map(({ at, length }) => [at, length])).toEqual([[0, 4], [8, 4], [12, 4]]);
  });

  it("stays where it can be drawn", () => {
    const { theme } = written(hummed([[1, 48], [1, 60], [1, 72], [1, 84]]));
    expect(theme.every(({ step }) => step >= -5 && step <= 9)).toBe(true);
    expect(written([])).toEqual({ theme: [], span: 1 });
    expect(catchTheme(hummed(ode), piece, 1).theme.every(({ at, length }) => at + length <= barOf("4/4"))).toBe(true);
  });
});
