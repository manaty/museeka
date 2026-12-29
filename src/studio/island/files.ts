import { z } from "zod";
import { keepIsland, readKeptIsland } from "../../data/keptIsland";
import { instrumentSchema, musicScoreSchema, parseIslandScene } from "../../data/schema";
import { transcribe } from "./check";
import type { Creation, Recipe } from "./grow";

const recipeSchema = z.object({
  songs: z.array(z.string()),
  length: z.number().positive().nullable(),
  sound: z.union([instrumentSchema, z.literal("original")]),
  seed: z.number()
}) satisfies z.ZodType<Recipe>;

/** What came before the second version played everything on the piano unless asked otherwise. */
const VERSION = 2;
const studioSchema = z.object({ version: z.literal(VERSION).optional(), recipe: recipeSchema, scores: z.record(z.string(), musicScoreSchema) });

/**
 * A scene like any other, so every page that reads scenes can open it, plus what
 * the Studio needs to go on working. A tenth of a millimetre is precise enough.
 */
export function writeIsland({ scene, recipe, scores }: Creation): string {
  const brief = (_key: string, value: unknown) => (typeof value === "number" ? Math.round(value * 1e4) / 1e4 : value);
  return JSON.stringify({ ...scene, studio: { version: VERSION, recipe, scores } }, brief);
}

/** Throws when the data is no island. One made elsewhere has no score: it is held to what it plays now. */
export function readIsland(data: unknown): Creation {
  const scene = parseIslandScene(data);
  const studio = studioSchema.safeParse((data as { studio?: unknown }).studio);
  if (studio.success && scene.paths.every(({ id }) => studio.data.scores[id])) {
    const { version, recipe, scores } = studio.data;
    return { scene, scores, recipe: version === undefined && recipe.sound === "piano" ? { ...recipe, sound: "original" } : recipe };
  }
  return { scene, scores: transcribe(scene), recipe: { songs: [], length: null, sound: "original", seed: scene.terrain.seed } };
}

export function loadCreation(): Creation | null {
  const data = readKeptIsland();
  if (!data) return null;
  try {
    return readIsland(data);
  } catch {
    return null;
  }
}

export const keepCreation = (creation: Creation): boolean => keepIsland(writeIsland(creation));
