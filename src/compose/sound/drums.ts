import { createSeededRandom, type Random } from "../../generation/random";
import { CYMBAL, DRUMS } from "../perform";

export const KITS = ["soft", "hands", "taiko", "kit", "retro"] as const;
export type KitId = (typeof KITS)[number];

/** Sound of one drum at each moment, in seconds after the hit. */
type Stroke = (t: number) => number;
type Tools = { rate: number; random: Random };

const fall = (t: number, seconds: number) => Math.exp(-t / seconds);
const rise = (t: number, seconds: number) => 1 - Math.exp(-t / seconds);
const TURN = 2 * Math.PI;

/** A skin that drops from one pitch to another. */
function skin(from: number, to: number, slide: number, decay: number, soft = 0.0015): Stroke {
  return (t) => Math.sin(TURN * (to * t + (from - to) * slide * (1 - fall(t, slide)))) * rise(t, soft) * fall(t, decay);
}

/** Pure tones that ring together, each with its own strength and length. */
function ring(tones: Array<[number, number, number]>): Stroke {
  return (t) => tones.reduce((sum, [pitch, strength, decay]) => sum + Math.sin(TURN * pitch * t) * strength * fall(t, decay), 0);
}

/** Noise between two pitches. */
function hiss({ rate, random }: Tools, low: number, high: number, decay: number, attack = 0.0005): Stroke {
  const [open, close] = [1 - Math.exp((-TURN * high) / rate), 1 - Math.exp((-TURN * low) / rate)];
  let [first, second, floor, base] = [0, 0, 0, 0];
  return (t) => {
    first += open * (random() * 2 - 1 - first);
    second += open * (first - second);
    floor += close * (second - floor);
    const above = second - floor;
    base += close * (above - base);
    return (above - base) * rise(t, attack) * fall(t, decay);
  };
}

/** The rough noise of old consoles: a random level held for a moment. */
function crackle({ random }: Tools, pitch: number, decay: number): Stroke {
  let [slot, level] = [-1, 0];
  return (t) => {
    const next = Math.floor(t * pitch);
    if (next !== slot) [slot, level] = [next, random() < 0.5 ? -1 : 1];
    return level * fall(t, decay);
  };
}

/** Dozens of clashing tones, as in a sheet of metal. */
function metal(tools: Tools, low: number, high: number, decay: number, attack = 0.001): Stroke {
  const tones = Array.from({ length: 24 }, (): [number, number, number] => [
    low * (high / low) ** tools.random(), 0.12, decay * (0.4 + tools.random() * 0.8)
  ]);
  const [bells, air] = [ring(tones), hiss(tools, low, high * 1.4, decay * 0.7)];
  return (t) => (bells(t) + air(t) * 0.9) * rise(t, attack);
}

const mix = (...parts: Array<[Stroke, number]>): Stroke => (t) => parts.reduce((sum, [stroke, gain]) => sum + stroke(t) * gain, 0);

type Drum = { seconds: number; gain: number; stroke: (tools: Tools) => Stroke };
const drum = (seconds: number, gain: number, stroke: Drum["stroke"]): Drum => ({ seconds, gain, stroke });

const BOOKS: Record<KitId, Record<number, Drum>> = {
  // Felt, brushes and a shaker.
  soft: {
    [DRUMS.low]: drum(0.7, 0.8, (tools) => mix([skin(78, 50, 0.03, 0.17, 0.005), 1], [hiss(tools, 60, 700, 0.02), 0.5])),
    [DRUMS.bright]: drum(0.5, 0.3, (tools) => mix([hiss(tools, 900, 6500, 0.09, 0.012), 1], [ring([[190, 0.12, 0.05]]), 1])),
    [DRUMS.grain]: drum(0.2, 0.17, (tools) => hiss(tools, 4500, 12000, 0.028, 0.012)),
    [DRUMS.wood]: drum(0.2, 0.22, (tools) => mix([ring([[880, 0.6, 0.028], [1420, 0.35, 0.018]]), 1], [hiss(tools, 1500, 6000, 0.004), 0.5])),
    [CYMBAL]: drum(3, 0.3, (tools) => metal(tools, 2200, 7500, 0.8, 0.16))
  },
  // Frame drum, slaps, egg and tambourine.
  hands: {
    [DRUMS.low]: drum(0.8, 0.75, (tools) => mix([ring([[82, 1, 0.2], [131, 0.35, 0.1], [177, 0.2, 0.07]]), 1], [hiss(tools, 150, 2200, 0.012), 0.7])),
    [DRUMS.bright]: drum(0.4, 0.42, (tools) => mix([ring([[310, 0.8, 0.055], [497, 0.45, 0.04], [742, 0.3, 0.03]]), 1], [hiss(tools, 1200, 7000, 0.016), 0.9])),
    [DRUMS.grain]: drum(0.2, 0.2, (tools) => hiss(tools, 3500, 10000, 0.03, 0.008)),
    [DRUMS.wood]: drum(0.5, 0.22, (tools) => mix([metal(tools, 5200, 11000, 0.09), 1], [hiss(tools, 5000, 12000, 0.03), 0.5])),
    [CYMBAL]: drum(1.6, 0.26, (tools) => metal(tools, 4200, 10500, 0.42, 0.03))
  },
  // Great drums heard across a valley.
  taiko: {
    [DRUMS.low]: drum(1.8, 0.9, (tools) =>
      mix([skin(104, 62, 0.045, 0.42), 1], [ring([[99, 0.4, 0.22], [133, 0.28, 0.15], [171, 0.18, 0.1]]), 1], [hiss(tools, 90, 1400, 0.025), 0.9])
    ),
    [DRUMS.bright]: drum(0.8, 0.5, (tools) =>
      mix([skin(262, 208, 0.02, 0.12), 0.8], [ring([[331, 0.35, 0.08], [447, 0.25, 0.05]]), 1], [hiss(tools, 700, 5200, 0.014), 0.8])
    ),
    [DRUMS.grain]: drum(0.2, 0.22, (tools) => mix([ring([[1340, 0.5, 0.016], [2210, 0.4, 0.012]]), 1], [hiss(tools, 1800, 8000, 0.006), 0.6])),
    [DRUMS.wood]: drum(0.3, 0.26, (tools) => mix([ring([[720, 0.7, 0.03], [1130, 0.4, 0.022]]), 1], [hiss(tools, 900, 5000, 0.005), 0.6])),
    [CYMBAL]: drum(4, 0.4, (tools) => mix([metal(tools, 700, 6500, 1.3, 0.02), 1], [skin(88, 60, 0.05, 0.6), 0.5]))
  },
  // The drums of a band.
  kit: {
    [DRUMS.low]: drum(0.5, 0.85, (tools) => mix([skin(150, 52, 0.022, 0.13, 0.0008), 1], [hiss(tools, 800, 4500, 0.004), 0.45])),
    [DRUMS.bright]: drum(0.5, 0.5, (tools) => mix([ring([[186, 0.5, 0.07], [331, 0.28, 0.045]]), 1], [hiss(tools, 1100, 9000, 0.07), 0.95])),
    [DRUMS.grain]: drum(0.15, 0.2, (tools) => mix([metal(tools, 6500, 11500, 0.022), 0.7], [hiss(tools, 7000, 14000, 0.022), 0.8])),
    [DRUMS.wood]: drum(0.2, 0.24, (tools) => mix([ring([[410, 0.5, 0.02], [1680, 0.45, 0.014]]), 1], [hiss(tools, 1500, 7000, 0.006), 0.6])),
    [CYMBAL]: drum(2.6, 0.3, (tools) => metal(tools, 3000, 11000, 0.65))
  },
  // Four channels and a cartridge.
  retro: {
    [DRUMS.low]: drum(0.25, 0.6, () => {
      const sweep = skin(210, 44, 0.03, 0.07, 0.0003);
      return (t) => Math.round(sweep(t) * 7) / 7;
    }),
    [DRUMS.bright]: drum(0.3, 0.26, (tools) => crackle(tools, 9000, 0.055)),
    [DRUMS.grain]: drum(0.1, 0.12, (tools) => crackle(tools, 22000, 0.014)),
    [DRUMS.wood]: drum(0.12, 0.16, () => (t) => Math.sign(Math.sin(TURN * (t < 0.03 ? 990 : 1320) * t)) * fall(t, 0.03)),
    [CYMBAL]: drum(0.9, 0.22, (tools) => crackle(tools, 14000, 0.25))
  }
};

export type DrumWave = { samples: Float32Array<ArrayBuffer>; gain: number };

/** Computes the sound of every drum of a kit, the same each time. */
export function beatKit(id: KitId, rate: number): Map<number, DrumWave> {
  return new Map(
    Object.entries(BOOKS[id]).map(([number, { seconds, gain, stroke }], index) => {
      const play = stroke({ rate, random: createSeededRandom(KITS.indexOf(id) * 10 + index + 1) });
      const samples = new Float32Array(Math.round(seconds * rate));
      let peak = 0;
      for (let step = 0; step < samples.length; step++) {
        const left = (samples.length - step) / rate;
        samples[step] = play(step / rate) * Math.min(1, left / 0.02);
        peak = Math.max(peak, Math.abs(samples[step]));
      }
      for (let step = 0; step < samples.length; step++) samples[step] /= peak;
      return [Number(number), { samples, gain }];
    })
  );
}
