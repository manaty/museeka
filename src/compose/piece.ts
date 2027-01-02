import { choirSchema } from "./singing/model";
import { profileSchema, expressions } from "./expression";
import { schema as soundRecipe } from "../sound/recipe";
import { z } from "zod";
import { barOf, METERS, type Meter, type Swing } from "./rhythm";
import { CHORD_COLORS, MODES, type Chord } from "./theory";
import type { ThemeNote } from "./theme";
import { PARTS, VOICE_IDS } from "./voices";

/** Landscapes a piece can be played in. */
export const WORLDS = ["ocean", "forest", "village", "peaks", "deep", "stars", "arcade"] as const;
export type WorldId = (typeof WORLDS)[number];

/** What turns in the wheel, from its heart to its rim. */
export const RINGS = ["cascade", "chords", "bass", "low", "bright", "grain", "wood"] as const;
export type RingId = (typeof RINGS)[number];

/** Heights a pebble can take: up the notes of the chord, root to octave then leading on, or soft and loud. */
export const LANES: Record<RingId, number> = { cascade: 8, chords: 2, bass: 4, low: 2, bright: 2, grain: 2, wood: 2 };
export const DRUM_RINGS = ["low", "bright", "grain", "wood"] as const satisfies readonly RingId[];

/** One bar of a ring: the height of each pebble, or nothing. */
export type Ring = Array<number | null>;

const count = z.int().min(0);
const note: z.ZodType<ThemeNote> = z.object({ at: count, length: z.int().min(1), step: z.int().min(-28).max(28) });
const chord: z.ZodType<Chord> = z.object({
  degree: z.int().min(0).max(6),
  borrowed: z.object({ root: z.int().min(0).max(11), major: z.boolean() }).optional(),
  color: z.enum(CHORD_COLORS).optional()
});

const cell = z.object({
  /** Steps of the scale the theme is raised by. */
  shift: z.int().min(-7).max(7),
  mirror: z.boolean().optional(),
  backward: z.boolean().optional(),
  /** A question hangs in the air, an answer comes home. */
  ending: z.enum(["question", "answer"]).optional(),
  rest: z.boolean().optional(),
  /** Notes of its own, once the cell no longer follows the theme. */
  own: z.array(note).optional()
});
/** One appearance of the theme. */
export type Cell = z.infer<typeof cell>;

const section = z.object({
  expression: expressions.optional(),
  /** One chord per bar. */
  chords: z.array(chord).min(1).max(8),
  /** Bars the theme lasts. */
  span: z.union([z.literal(1), z.literal(2)]),
  theme: z.array(note),
  path: z.array(cell)
});
export type Section = z.infer<typeof section>;

const block = z.object({
  choir: choirSchema.optional(),
  expression: expressions.optional(),
  section: count,
  /** The tide covers this many parts, from the first. */
  level: z.int().min(1).max(PARTS.length),
  /** Its own light, when it is not that of the piece. */
  mode: z.enum(MODES).optional()
});
/** One passage of a section. */
export type Block = z.infer<typeof block>;

export const COUNTER_ROLES = ["thread", "shadow", "echo", "answer"] as const;
export type CounterRole = (typeof COUNTER_ROLES)[number];

const part = z.object({
  id: z.enum(PARTS),
  voice: z.enum(VOICE_IDS),
  recipe: soundRecipe.optional(),
  profile: profileSchema.optional(),
  /** 1 is the usual loudness. */
  volume: z.number().min(0).max(2),
  on: z.boolean()
});
export type Part = z.infer<typeof part>;

export const SLOWEST = 50;
export const FASTEST = 170;

const swing: z.ZodType<Swing> = z.object({ size: z.union([z.literal(1), z.literal(2)]), late: z.number().min(0).max(1) });

const ring = z.array(z.int().min(0).max(7).nullable());
const whole = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  name: z.string().max(80),
  tonic: z.int().min(0).max(11),
  mode: z.enum(MODES),
  tempo: z.number().min(SLOWEST).max(FASTEST),
  meter: z.enum(METERS),
  sections: z.array(section).min(1).max(3),
  tide: z.array(block).min(1).max(12),
  /** From the first the tide covers to the last. */
  parts: z.array(part).length(PARTS.length).refine((parts) => PARTS.every((id) => parts.some((part) => part.id === id))),
  wheel: z.record(z.enum(RINGS), ring),
  counter: z.enum(COUNTER_ROLES),
  /** Draws the notes that last towards the chord they sound with. */
  magnet: z.boolean(),
  /** Notes that go by pairs, long then short. Without it, they all last what is written. */
  swing: swing.optional(),
  /** Lowers the third and the seventh of the melody, whatever the chords say. */
  blue: z.boolean().optional(),
  /** A world this Studio does not know yet must not keep a piece from opening. */
  world: z.enum(WORLDS).optional().catch(undefined),
  updatedAt: z.number()
});
/** What a file must hold to be a piece. No passage can lead to a section that does not exist. */
export const pieceSchema = whole.refine(({ sections, tide }) => tide.every((passage) => passage.section < sections.length));
export type Piece = z.infer<typeof pieceSchema>;
export type Wheel = Piece["wheel"];

export const cellSize = (piece: Piece, { span }: Section) => span * barOf(piece.meter);
/** The parts that play, in the order the tide covers them. */
export const layersOf = (piece: Piece): Part[] => piece.parts.filter(({ on }) => on);

const cut = (theme: ThemeNote[], size: number): ThemeNote[] =>
  theme.filter(({ at }) => at < size).map((each) => ({ ...each, length: Math.min(each.length, size - each.at) }));

/** Makes every piece of a composition the size the others expect. */
export function fit(piece: Piece): Piece {
  const bar = barOf(piece.meter);
  const layers = Math.max(1, layersOf(piece).length);
  return {
    ...piece,
    sections: piece.sections.map((each) => {
      const span = each.chords.length % each.span === 0 ? each.span : 1;
      const size = span * bar;
      const cells = each.chords.length / span;
      const path = Array.from({ length: cells }, (_, index) => each.path[index % each.path.length] ?? { shift: 0 });
      return {
        ...each,
        span,
        theme: cut(each.theme, size),
        path: path.map((step) => (step.own ? { ...step, own: cut(step.own, size) } : step))
      };
    }),
    tide: piece.tide
      .filter(({ section: index }) => index < piece.sections.length)
      .map((each) => ({ ...each, level: Math.min(each.level, layers) })),
    wheel: Object.fromEntries(
      RINGS.map((id) => [id, Array.from({ length: bar }, (_, step) => piece.wheel[id]?.[step] ?? null)])
    ) as Wheel
  };
}

export const newPieceId = () => `piece_${crypto.randomUUID()}`;

/** Reads a piece saved by the Studio, or null when it is something else. */
export function readPiece(value: unknown): Piece | null {
  const parsed = pieceSchema.safeParse(value);
  return parsed.success ? fit(parsed.data) : null;
}

export const editSection = (piece: Piece, index: number, change: (section: Section) => Partial<Section>): Piece =>
  fit({
    ...piece,
    sections: piece.sections.map((each, at) => (at === index ? { ...each, ...change(each) } : each))
  });

/** Writes the notes of the theme, or those of one appearance written apart from it. */
export const writeNotes = (piece: Piece, section: number, apart: number | null, notes: ThemeNote[]): Piece =>
  editSection(piece, section, ({ path }) => (apart === null ? { theme: notes } : { path: path.map((cell, index) => (index === apart ? { ...cell, own: notes } : cell)) }));

/** The same piece, where what is being written is heard as it is, whatever its place in the story does to it. */
export const layBare = (piece: Piece, section: number, apart: number | null): Piece =>
  editSection(piece, section, ({ path }) => ({
    path: path.map((cell, index) => (index !== (apart ?? 0) ? cell : apart === null ? { shift: 0 } : { shift: 0, own: cell.own }))
  }));

/** Where a step lands in another meter: two even beats of 4/4 become the long and the short of 6/8. */
function landing(from: Meter, to: Meter, step: number): number | null {
  if (from === to) return step;
  if (from === "4/4" && to === "6/8") return Math.floor(step / 8) * 6 + [0, 1, 2, 3, 4, 4, 5, 5][step % 8];
  if (from === "6/8" && to === "4/4") return Math.floor(step / 6) * 8 + [0, 1, 2, 3, 4, 6][step % 6];
  // The other changes keep the beats they share.
  return step < barOf(to) ? step : null;
}

export function setMeter(piece: Piece, meter: Meter): Piece {
  if (meter === piece.meter) return piece;
  const from = barOf(piece.meter);
  const to = barOf(meter);
  const move = (at: number) => {
    const step = landing(piece.meter, meter, at % from);
    return step === null ? null : Math.floor(at / from) * to + step;
  };
  const moveTheme = (theme: ThemeNote[], size: number): ThemeNote[] => {
    const starts = theme.flatMap((each) => {
      const at = move(each.at);
      return at === null ? [] : [{ ...each, at, end: move(each.at + each.length) ?? size }];
    });
    return starts
      .filter(({ at }, index) => at !== starts[index - 1]?.at)
      .map(({ at, end, step }, index, all) => {
        const next = all[index + 1]?.at ?? size;
        return { at, length: Math.max(1, Math.min(end, next) - at), step };
      });
  };
  return fit({
    ...piece,
    meter,
    tide: piece.tide.map(block=>{
      if (!block.choir) return block;
      const limit = piece.sections[block.section].chords.length * to;
      const lines = block.choir.lines.map(line=>{
        const notes = line.notes.flatMap(n=>{
          const at = move(n.at);
          const end = move(n.at+n.length) ?? (Math.floor(n.at/from)+1)*to;
          return at===null||at>=limit ? [] : [{...n,at,length:Math.max(1,Math.min(end,limit)-at)}];
        }).filter((n,i,all)=>!i||all[i-1].at<n.at);
        return {...line, notes:notes.map((n,i)=>({...n,length:Math.min(n.length,(notes[i+1]?.at??limit)-n.at)}))};
      });
      return {...block,choir:{...block.choir,lines}};
    }),
    sections: piece.sections.map((each) => {
      const size = each.span * to;
      return {
        ...each,
        theme: moveTheme(each.theme, size),
        path: each.path.map((step) => (step.own ? { ...step, own: moveTheme(step.own, size) } : step))
      };
    }),
    wheel: Object.fromEntries(
      RINGS.map((id) => {
        const moved: Ring = Array.from({ length: to }, () => null);
        piece.wheel[id].forEach((lane, step) => {
          const at = move(step);
          if (lane !== null && at !== null) moved[at] ??= lane;
        });
        // A fourth beat joins the three of a waltz: it answers the second.
        if (piece.meter === "3/4" && meter === "4/4") moved.splice(12, 4, ...moved.slice(4, 8));
        return [id, moved];
      })
    ) as Wheel
  });
}
