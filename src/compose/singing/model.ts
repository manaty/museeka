import { z } from "zod";
const fraction = z.number().min(0).max(1);
const entry = z.object({
  at: z.int().min(0).max(127),
  length: z.int().min(1).max(128),
  midi: z.int().min(32).max(88),
  text: z.string().max(96),
  sound: z.string().max(96),
  strength: fraction,
  breath: z.boolean()
});
const line = z.object({
  on: z.boolean(),
  level: fraction,
  count: z.int().min(1).max(4),
  notes: z
    .array(entry)
    .max(128)
    .refine((ns) => ns.every((n, i) => n.at + n.length <= 128 && (!i || ns[i - 1].at + ns[i - 1].length <= n.at)))
});
export const choirSchema = z.object({
  engine: z.enum(["classic", "neural"]).optional(),
  language: z.enum(["fr", "en"]),
  lyrics: z.string().max(2000),
  colour: fraction.optional(),
  air: fraction,
  vibrato: fraction,
  spread: fraction,
  lines: z.array(line).length(4)
});
export type Choir = z.infer<typeof choirSchema>;
export type Line = Choir["lines"][number];
export type Entry = Line["notes"][number];
