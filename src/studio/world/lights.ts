import { MODES, type Mode } from "../../compose/theory";
import { blend, hex, type Rgb } from "./color";

type Colors<T> = { top: T; veil: T; middle: T; low: T; sun: T; sea: T };
/** The air a light fills, how many stars it leaves, and how much its sun gives. */
export type Light = Colors<Rgb> & { stars: number; day: number };

/** What each light does to the sky, from the brightest to the darkest. */
export const SKIES: Record<Mode, Colors<string> & { stars: number; day: number }> = {
  lydian: { top: "#4f74dd", veil: "#7f95ee", middle: "#a9b4f6", low: "#ffe6d6", sun: "#fffbe6", sea: "#5d8fd8", stars: 0, day: 1 },
  major: { top: "#2a7fd0", veil: "#4ea3e0", middle: "#7cc4ec", low: "#fff0b8", sun: "#ffe98a", sea: "#2f8fc4", stars: 0, day: 0.95 },
  mixolydian: { top: "#3b649f", veil: "#9a8bb0", middle: "#d9a06a", low: "#ffd27e", sun: "#ffc650", sea: "#3f6f97", stars: 0, day: 0.8 },
  dorian: { top: "#353a80", veil: "#6a4c92", middle: "#96609b", low: "#f8a07c", sun: "#ff9d6c", sea: "#43427f", stars: 0.35, day: 0.55 },
  minor: { top: "#141b4a", veil: "#25275f", middle: "#393672", low: "#b05f7c", sun: "#ff8468", sea: "#22265c", stars: 0.75, day: 0.3 },
  phrygian: { top: "#05061a", veil: "#0f0a26", middle: "#1a1034", low: "#4d1733", sun: "#a3263f", sea: "#0e0c26", stars: 1, day: 0.12 }
};

const LIGHTS = MODES.map((mode): Light => {
  const { stars, day, ...sky } = SKIES[mode];
  return { top: hex(sky.top), veil: hex(sky.veil), middle: hex(sky.middle), low: hex(sky.low), sun: hex(sky.sun), sea: hex(sky.sea), stars, day };
});

/** The air between two lights, while one gives way to the other. */
export function lightBetween(shares: number[]): Light {
  const total = shares.reduce((sum, share) => sum + share, 0) || 1;
  let sum = 0;
  let light = LIGHTS[0];
  LIGHTS.forEach((next, index) => {
    const share = shares[index] / total;
    if (share <= 0) return;
    sum += share;
    const part = share / sum;
    light = {
      top: blend(light.top, next.top, part),
      veil: blend(light.veil, next.veil, part),
      middle: blend(light.middle, next.middle, part),
      low: blend(light.low, next.low, part),
      sun: blend(light.sun, next.sun, part),
      sea: blend(light.sea, next.sea, part),
      stars: light.stars + (next.stars - light.stars) * part,
      day: light.day + (next.day - light.day) * part
    };
  });
  return light;
}

/** What a colour becomes in a light: `sunny` says how much of the sun reaches it. */
export function lit(color: Rgb, { top, middle, sun, day }: Light, sunny = 0.7): Rgb {
  const air = blend(top, middle, 0.6);
  const shine = (part: 0 | 1 | 2) => color[part] * (0.24 + air[part] * 0.55 + sun[part] * day * sunny * 0.68);
  // At night, the air lends its own hue to all things.
  return blend([shine(0), shine(1), shine(2)], air, (1 - day) * 0.34);
}
