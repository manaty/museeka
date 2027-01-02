import { z } from "zod";

export const RATE = 48000;
export const MAX_BYTES = 4_000_000;
export const kinds = ["bar", "string", "sine", "triangle", "noise", "sample"] as const;
export const categories = ["instrument", "impact", "nature", "machine", "signal", "texture"] as const;
const unit = z.number().min(0).max(1);
const layerSchema = z
  .strictObject({
    kind: z.enum(kinds),
    hz: z.number().min(20).max(4000),
    gain: unit,
    attack: z.number().min(0).max(2),
    decay: z.number().min(0).max(8),
    color: unit,
    // Signed 16-bit words, four hexadecimal characters per frame.
    pcm: z
      .string()
      .min(8)
      .max(RATE * 5 * 4)
      .regex(/^[0-9a-f]+$/)
      .refine((s) => s.length % 4 === 0)
      .optional()
  })
  .refine((layer) => (layer.kind === "sample") === !!layer.pcm);

export const schema = z.strictObject({
  format: z.literal("museeka/1"),
  name: z.string().trim().min(1).max(80),
  category: z.enum(categories),
  mode: z.enum(["shot", "loop", "instrument"]),
  seconds: z.number().min(0.1).max(5),
  seed: z.number().int().min(1).max(2147483647),
  cutoff: z.number().min(80).max(20000),
  echo: unit,
  variation: unit,
  layers: z.array(layerSchema).min(1).max(4)
});
export type Recipe = z.infer<typeof schema>;
export type Layer = Recipe["layers"][number];

export function readRecipe(json: string): Recipe {
  if (new TextEncoder().encode(json).length > MAX_BYTES) throw new Error("Size");
  return schema.parse(JSON.parse(json));
}

export function layer(kind: Layer["kind"], hz = 261.63, gain = 0.6, decay = 1.4, color = 0.5, attack = 0.003): Layer {
  return { kind, hz, gain, attack, decay, color };
}

export function encodeSample(input: Float32Array): string {
  const words: string[] = [];
  for (const sample of input) {
    const value = Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
    words.push((value & 65535).toString(16).padStart(4, "0"));
  }
  return words.join("");
}

export function vary(source: Recipe): Recipe {
  const drift = () => 0.8 + Math.random() * 0.4;
  return {
    ...source,
    seed: 1 + Math.floor(Math.random() * 2147483647),
    layers: source.layers.map((l) => ({
      ...l,
      hz: Math.max(20, Math.min(4000, Math.round(l.hz * drift() * 100) / 100)),
      color: Math.round(Math.random() * 100) / 100,
      decay: Math.min(8, l.decay * drift())
    }))
  };
}

export function presets(fr: boolean): Recipe[] {
  function make(
    name: string,
    category: Recipe["category"],
    mode: Recipe["mode"],
    seconds: number,
    cutoff: number,
    echo: number,
    ...layers: Layer[]
  ): Recipe {
    return {
      format: "museeka/1",
      name,
      category,
      mode,
      seconds,
      cutoff,
      echo,
      seed: 17,
      variation: mode === "shot" ? 0.25 : 0,
      layers
    };
  }
  return [
    make(
      fr ? "Lame de cuivre" : "Copper bar",
      "instrument",
      "instrument",
      2.4,
      9400,
      0.18,
      layer("bar", 261.63, 0.78, 2.2, 0.72),
      layer("noise", 1320, 0.13, 0.07)
    ),
    make(
      fr ? "Corde de soie" : "Silk string",
      "instrument",
      "instrument",
      3,
      5800,
      0.22,
      layer("string", 261.63, 0.85, 2.6, 0.8)
    ),
    make(
      fr ? "Bois creux" : "Hollow wood",
      "impact",
      "shot",
      0.47,
      4200,
      0,
      layer("bar", 180, 0.9, 0.25, 0.24),
      layer("noise", 680, 0.65, 0.09)
    ),
    make(
      fr ? "Rivière" : "River",
      "nature",
      "loop",
      4,
      5300,
      0.14,
      layer("noise", 540, 0.78, 0, 0.62, 0),
      layer("noise", 2450, 0.28, 0, 0.86, 0)
    ),
    make(
      fr ? "Moteur" : "Motor",
      "machine",
      "loop",
      2,
      1500,
      0,
      layer("triangle", 54, 0.64, 0, 0.42, 0),
      layer("triangle", 109, 0.36, 0, 0.38, 0),
      layer("noise", 350, 0.33, 0, 0.3, 0)
    ),
    make(
      fr ? "Balise" : "Beacon",
      "signal",
      "shot",
      0.8,
      10500,
      0.43,
      layer("sine", 740, 0.55, 0.38),
      layer("sine", 1110, 0.32, 0.55, 0.2, 0.09)
    ),
    make(
      fr ? "Brume" : "Mist",
      "texture",
      "loop",
      5,
      2100,
      0.36,
      layer("sine", 164.8, 0.34, 0, 0.5, 0),
      layer("triangle", 165.7, 0.27, 0, 0.15, 0),
      layer("noise", 240, 0.28, 0, 0.45, 0)
    )
  ];
}

// Pick one of five offsets by taking a non-zero step around the ring.
// The same seed and trigger sequence give the same contour in Osage.
export function variations(recipe: Recipe) {
  let previous = 0;
  let seed = recipe.seed;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    previous = (previous + 1 + (seed >>> 30)) % 5;
    return (previous - 2) * recipe.variation;
  };
}
