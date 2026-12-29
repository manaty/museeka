import { z } from "zod";
import { instrumentSchema, visualSchema } from "../../data/schema";
import type { NoteLooks } from "../../generation/stones";

const KEY = "museeka.studio.looks.v1";
/** Where the Objects page used to keep named presets, before they had an effect. */
const PRESETS_KEY = "museeka.studio.objectPresets.v1";

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const looksSchema = z.partialRecord(instrumentSchema, z.object({ model: visualSchema.shape.model, color })) satisfies z.ZodType<NoteLooks>;
const presetSchema = z.object({ instrument: instrumentSchema, visual: visualSchema.shape.model, color });

const stored = (key: string): unknown => {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

/** What this visitor wants the objects of each instrument to look like, for those they changed. */
export function loadLooks(): NoteLooks {
  const looks = looksSchema.safeParse(stored(KEY));
  if (looks.success) return looks.data;
  const presets = stored(PRESETS_KEY);
  const valid = Array.isArray(presets) ? presets.flatMap((preset) => presetSchema.safeParse(preset).data ?? []) : [];
  return Object.fromEntries(valid.map(({ instrument, visual, color }) => [instrument, { model: visual, color }]));
}

export function saveLooks(looks: NoteLooks): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(looks));
  } catch {
    // Private windows and full storage: the looks live until the page closes.
  }
}
