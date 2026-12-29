import * as THREE from "three";
import type { AudioGenerator, SoundObject } from "../core/types";

const PITCH_CLASS_BY_LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function pitchClassOf(note: string): number | null {
  const match = /^([A-G])([#b]?)-?\d+$/.exec(note);
  if (!match) return null;
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  return (PITCH_CLASS_BY_LETTER[match[1]] + accidental + 12) % 12;
}

/**
 * Hue (degrees) of a pitch class. Walks the circle of fifths rather than the
 * chromatic scale, so notes that sound close harmonically also look close: a
 * piece in C stays in one colour family and a modulation visibly shifts it.
 * C is gold; sharps run through coral and magenta to violet, flats through
 * green to teal, so the usual keys glow warm against the grass.
 */
export function pitchClassHue(pitchClass: number): number {
  return (85 - ((pitchClass * 7) % 12) * 30 + 360) % 360;
}

/** OKLCH → linear sRGB, so all twelve hues read as equally bright. */
export function oklchToLinear(lightness: number, chroma: number, hueDegrees: number): [number, number, number] {
  const hue = (hueDegrees * Math.PI) / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ];
}

export function pitchClassColor(pitchClass: number): THREE.Color {
  const [r, g, b] = oklchToLinear(0.75, 0.175, pitchClassHue(pitchClass));
  return new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
}

function leadNote(audio: AudioGenerator): string | null {
  switch (audio.generator) {
    case "note":
      return audio.baseNote;
    case "chord":
    case "drone":
      return audio.notes[0] ?? null;
    case "phrase":
      return audio.notes[0]?.note ?? null;
    case "percussion":
      return null;
  }
}

/** The light that comes from something of this colour: stronger in hue, no pale one brighter than the others and no dark one lost in the night. */
export function lightOf(color: THREE.ColorRepresentation): THREE.Color {
  const { r, g, b } = new THREE.Color(color);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const green = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const blue = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.min(0.175, Math.hypot(green, blue) * 1.3);
  const light = new THREE.Color().setRGB(...oklchToLinear(Math.max(0.62, 0.38 + lightness * 0.5), chroma, (Math.atan2(blue, green) * 180) / Math.PI), THREE.LinearSRGBColorSpace);
  return light.multiplyScalar(Math.min(1, 1.3 / (light.r + light.g + light.b)));
}

/**
 * The colour an object sings in: that of its note, not of its model. Where each
 * firefly has its own objects, that of their instrument, to tell who plays.
 */
export function glowColorFor(object: SoundObject): THREE.Color {
  if (object.singsFor) return lightOf(object.visual.color);
  const note = leadNote(object.audio);
  const pitchClass = note ? pitchClassOf(note) : null;
  return pitchClass === null ? new THREE.Color(object.visual.color) : pitchClassColor(pitchClass);
}

export type Mood = {
  zenith: THREE.Color;
  mid: THREE.Color;
  horizon: THREE.Color;
  sunGlow: THREE.Color;
  light: THREE.Color;
  lightIntensity: number;
  lightElevation: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  seaDeep: THREE.Color;
  seaShallow: THREE.Color;
  cloud: THREE.Color;
  stars: number;
  /** Brightness of the sun or moon disc; 0 while they trade places. */
  disc: number;
  /** Multiplier on everything self-lit; the island glows more as night falls. */
  glow: number;
};

type MoodSpec = { [K in keyof Mood]: Mood[K] extends THREE.Color ? string : number };

const COLOR_KEYS = ["zenith", "mid", "horizon", "sunGlow", "light", "hemiSky", "hemiGround", "seaDeep", "seaShallow", "cloud"] as const;
const NUMBER_KEYS = ["lightIntensity", "lightElevation", "hemiIntensity", "stars", "disc", "glow"] as const;

function mood(spec: MoodSpec): Mood {
  const result = {} as Mood;
  for (const key of COLOR_KEYS) result[key] = new THREE.Color(spec[key]);
  for (const key of NUMBER_KEYS) result[key] = spec[key];
  return result;
}

/** Neutral daylight for the Studio, where legibility matters more than drama. */
export const DAY_MOOD: Mood = mood({
  zenith: "#3f97dc", mid: "#8cc8f0", horizon: "#d3ebfb", sunGlow: "#4a4030",
  light: "#fff1d6", lightIntensity: 3, lightElevation: 52,
  hemiSky: "#bcdcf4", hemiGround: "#4f6b52", hemiIntensity: 1.9,
  seaDeep: "#0d5f94", seaShallow: "#3fb5b8", cloud: "#ffffff", stars: 0, disc: 1, glow: 0.8
});

/** Golden hour → sunset → blue hour → moonlit night, keyed on progress 0..1. */
const DUSK_STOPS: Array<{ at: number; mood: Mood }> = [
  {
    at: 0,
    mood: mood({
      zenith: "#3f7cc4", mid: "#f3a987", horizon: "#ffc987", sunGlow: "#ff8a3c",
      light: "#ffb56b", lightIntensity: 3.8, lightElevation: 10,
      hemiSky: "#a9c3f0", hemiGround: "#7d6650", hemiIntensity: 1.6,
      seaDeep: "#0f5788", seaShallow: "#35b3a8", cloud: "#ffd2b0", stars: 0, disc: 1, glow: 0.8
    })
  },
  {
    at: 0.34,
    mood: mood({
      zenith: "#29417f", mid: "#b9668c", horizon: "#ff9d63", sunGlow: "#ff6a35",
      light: "#ff8f5c", lightIntensity: 2.7, lightElevation: 5.5,
      hemiSky: "#9c9ad8", hemiGround: "#6d5260", hemiIntensity: 1.6,
      seaDeep: "#1a3f74", seaShallow: "#3f8fa0", cloud: "#f5998a", stars: 0.1, disc: 0.9, glow: 0.95
    })
  },
  {
    at: 0.5,
    mood: mood({
      zenith: "#17245a", mid: "#5b4a8c", horizon: "#c9778a", sunGlow: "#5c2740",
      light: "#b98cc0", lightIntensity: 0, lightElevation: 1,
      hemiSky: "#7f8ce0", hemiGround: "#4b456b", hemiIntensity: 1.75,
      seaDeep: "#142c5c", seaShallow: "#2f7490", cloud: "#94709f", stars: 0.5, disc: 0, glow: 1.1
    })
  },
  {
    at: 1,
    mood: mood({
      zenith: "#040817", mid: "#0a1738", horizon: "#1f3763", sunGlow: "#2c4674",
      light: "#b4ccff", lightIntensity: 2.4, lightElevation: 10,
      hemiSky: "#5c78c4", hemiGround: "#2a3557", hemiIntensity: 1.6,
      seaDeep: "#061530", seaShallow: "#175068", cloud: "#26355c", stars: 1, disc: 1, glow: 1.3
    })
  }
];

export function createMood(): Mood {
  return mood({
    zenith: "#000", mid: "#000", horizon: "#000", sunGlow: "#000", light: "#000", lightIntensity: 0, lightElevation: 0,
    hemiSky: "#000", hemiGround: "#000", hemiIntensity: 0, seaDeep: "#000", seaShallow: "#000", cloud: "#000", stars: 0, disc: 0, glow: 0
  });
}

export function duskMood(progress: number, target: Mood): Mood {
  const p = Math.min(1, Math.max(0, progress));
  const upper = Math.max(1, DUSK_STOPS.findIndex((stop) => stop.at >= p));
  const a = DUSK_STOPS[upper - 1];
  const b = DUSK_STOPS[upper];
  const k = (p - a.at) / (b.at - a.at);
  for (const key of COLOR_KEYS) target[key].lerpColors(a.mood[key], b.mood[key], k);
  for (const key of NUMBER_KEYS) target[key] = a.mood[key] + (b.mood[key] - a.mood[key]) * k;
  return target;
}
