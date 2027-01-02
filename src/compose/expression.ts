import { z } from "zod";
import type { Sound } from "./perform";
import type { Part, Piece } from "./piece";
import { CHOICES, PARTS, type PartId, type VoiceId } from "./voices";

export const intentions = [
  "neutral",
  "gentle",
  "singing",
  "energetic",
  "wistful",
  "delicate",
  "dramatic",
  "detached"
] as const;
export const techniques = [
  "auto",
  "normal",
  "legato",
  "detache",
  "accent",
  "staccato",
  "breath",
  "vibrato",
  "slide",
  "pizzicato",
  "spiccato",
  "tremolo",
  "pedal",
  "mute",
  "roll",
  "ghost"
] as const;
export type Technique = (typeof techniques)[number];
const unit = z.number().min(0).max(1);
const step = z.int().min(0).max(1024);
export const profileSchema = z.object({
  mood: z.enum(intentions),
  amount: unit,
  peak: unit.min(0.05).max(0.95),
  curve: z.array(unit).length(9).optional(),
  technique: z.enum(techniques)
});
export type Profile = z.infer<typeof profileSchema>;
export const neutral: Profile = { mood: "neutral", amount: 0.85, peak: 0.65, technique: "auto" };

const phraseSchema = profileSchema
  .extend({
    from: step,
    to: step.min(1),
    marks: z.array(z.object({ at: step, finger: step, technique: z.enum(techniques) })).max(512)
  })
  .refine((p) => p.from < p.to);
export type Phrase = z.infer<typeof phraseSchema>;
export const expressions = z.partialRecord(z.enum(PARTS), z.array(phraseSchema).max(128));
export type Scope = "part" | "section" | "passage";
export type Stroke = {
  technique: Technique;
  linked: boolean;
  bend: number;
  vibrato: number;
  levels: number[];
  alternate: boolean;
};

export function family(voice: VoiceId, custom = false) {
  if (custom) return "sample";
  if (CHOICES.drums.includes(voice)) return "drums";
  if (["strings", "violin", "viola", "cello", "bows"].includes(voice)) return "bow";
  if (
    [
      "flute",
      "sax",
      "trumpet",
      "brass",
      "horn",
      "ocarina",
      "reeds",
      "clarinet",
      "oboe",
      "bassoon",
      "trombone"
    ].includes(voice)
  )
    return "wind";
  if (["piano", "epiano", "saloon", "harpsichord", "bells", "musicbox"].includes(voice)) return "keys";
  if (["guitar", "electric", "drive", "muted", "bass", "upright", "funkbass", "harp"].includes(voice)) return "pluck";
  return "synth";
}

export function available(voice: VoiceId, custom = false): Technique[] {
  const type = family(voice, custom);
  if (type === "drums") return ["auto", "normal", "accent", "ghost", "roll", "mute"];
  const items: Technique[] = ["auto", "normal", "legato", "detache", "staccato", "accent", "breath"];
  if (type === "bow") items.push("spiccato", "pizzicato", "tremolo", "vibrato", "slide");
  if (type === "wind") items.push("vibrato", "slide", "mute");
  if (type === "pluck") items.push("slide", "mute", "tremolo");
  if (type === "keys" && ["piano", "epiano", "saloon"].includes(voice)) items.push("pedal");
  if (type === "sample") items.push("vibrato", "slide", "mute");
  return items;
}

// Intensity at the edges and summit, articulation and vibrato depth in cents.
const colours: Record<Profile["mood"], [number, number, number, Technique, number]> = {
  neutral: [0.5, 0.5, 0.5, "normal", 0],
  gentle: [0.23, 0.44, 0.2, "legato", 7],
  singing: [0.37, 0.76, 0.29, "legato", 16],
  energetic: [0.62, 0.87, 0.53, "detache", 5],
  wistful: [0.39, 0.56, 0.14, "legato", 21],
  delicate: [0.23, 0.48, 0.25, "staccato", 0],
  dramatic: [0.21, 1, 0.41, "accent", 26],
  detached: [0.49, 0.63, 0.42, "detache", 0]
};

export function dynamic(p: Profile, position: number) {
  const x = Math.max(0, Math.min(1, position));
  if (p.curve) {
    const i = Math.min(7, Math.floor(x * 8));
    return p.curve[i] + (p.curve[i + 1] - p.curve[i]) * (x * 8 - i);
  }
  const [a, b, c] = colours[p.mood];
  return x < p.peak ? a + ((b - a) * x) / p.peak : b + ((c - b) * (x - p.peak)) / (1 - p.peak);
}

export function phrasesOf(piece: Piece, passage: number, id: PartId, scope: Scope) {
  const block = piece.tide[passage];
  if (scope === "part") return [];
  return (scope === "passage" ? block : piece.sections[block.section]).expression?.[id] ?? [];
}

/** Split an existing range instead of losing edits outside the selection. */
export function putPhrase(piece: Piece, passage: number, id: PartId, scope: Scope, p: Phrase, remove = false): Piece {
  if (scope === "part") {
    const profile = remove ? undefined : profileSchema.parse(p);
    return { ...piece, parts: piece.parts.map((part) => (part.id === id ? { ...part, profile } : part)) };
  }
  const block = piece.tide[passage];
  const slice = (source: Phrase, from: number, to: number): Phrase => {
    const position = (x: number) => (x - source.from) / (source.to - source.from);
    const curve = Array.from({ length: 9 }, (_, i) => dynamic(source, position(from + ((to - from) * i) / 8)));
    return { ...source, from, to, curve, marks: source.marks.filter((m) => from <= m.at && m.at < to) };
  };
  const ranges = phrasesOf(piece, passage, id, scope).flatMap((old) => {
    if (old.to <= p.from || old.from >= p.to) return [old];
    return [
      ...(old.from < p.from ? [slice(old, old.from, p.from)] : []),
      ...(old.to > p.to ? [slice(old, p.to, old.to)] : [])
    ];
  });
  if (!remove) ranges.push({ ...p, marks: p.marks.filter((m) => p.from <= m.at && m.at < p.to) });
  const target = scope === "passage" ? block : piece.sections[block.section];
  const expression = { ...target.expression, [id]: ranges.sort((a, b) => a.from - b.from) };
  return scope === "passage"
    ? { ...piece, tide: piece.tide.map((b, i) => (i === passage ? { ...b, expression } : b)) }
    : { ...piece, sections: piece.sections.map((s, i) => (i === block.section ? { ...s, expression } : s)) };
}

/** Score positions are local, before swing. Chord notes keep a separate identity. */
export function express(piece: Piece, passage: number, part: Part, notes: Sound[], size: number): Sound[] {
  const ranges = [...phrasesOf(piece, passage, part.id, "passage"), ...phrasesOf(piece, passage, part.id, "section")];
  return applyProfile(part, notes, size, ranges);
}

export function applyProfile(part: Part, notes: Sound[], size: number, ranges: Phrase[] = []): Sound[] {
  if (!ranges.length && !part.profile) return notes;
  const type = family(part.voice, !!part.recipe);
  const options = available(part.voice, !!part.recipe);
  const continuous = ["bow", "wind", "sample", "synth"].includes(type);
  const seen = new Map<number, number>();
  const plan = notes
    .slice()
    .sort((a, b) => a.at - b.at)
    .map((note, i) => {
      const finger = seen.get(note.at) ?? 0;
      seen.set(note.at, finger + 1);
      const range = ranges.find((r) => r.from <= note.at && note.at < r.to);
      const p = range ?? part.profile ?? neutral;
      const mark = range?.marks.find((m) => m.at === note.at && m.finger === finger);
      const requested = mark?.technique ?? p.technique;
      const auto = colours[p.mood][3];
      const technique =
        requested !== "auto" && options.includes(requested)
          ? requested
          : type === "drums"
            ? p.mood === "delicate"
              ? "ghost"
              : p.mood === "energetic" && i % 2 === 0
                ? "accent"
                : "normal"
            : auto;
      return { note, p, range, technique };
    });
  return plan.map(({ note, p, range, technique: t }, i) => {
    if ((p.mood === "neutral" && t === "normal" && !p.curve) || !p.amount) return note;
    const from = range?.from ?? 0,
      to = range?.to ?? size;
    const mix = (target: number) => 1 + (target - 1) * p.amount;
    const volume = (at: number) => mix(0.38 + 1.24 * dynamic(p, (at - from) / (to - from)));
    const prev = plan[i - 1],
      next = plan[i + 1];
    const connects = (a: typeof prev, b: typeof prev) =>
      !!a &&
      !!b &&
      a.p === b.p &&
      a.note.at < b.note.at &&
      a.note.at + a.note.length * 1.06 >= b.note.at &&
      a.note.midi !== b.note.midi &&
      !["breath", "spiccato", "pizzicato", "staccato", "detache"].includes(a.technique);
    const linked = (t === "legato" || t === "slide") && connects(prev, plan[i]);
    const join = connects(plan[i], next) && ["legato", "slide"].includes(next.technique);
    let length =
      note.length *
      mix(
        (
          { staccato: 0.39, detache: 0.75, breath: 0.61, spiccato: 0.27, mute: 0.49, pedal: 1.32 } as Partial<
            Record<Technique, number>
          >
        )[t] ?? 1
      );
    if (join) length += (next.note.at - note.at - length + 0.09) * p.amount;
    length = Math.min(length, to - note.at);
    const factor = volume(note.at);
    const velocity = Math.min(
      1,
      note.velocity * factor * mix(t === "accent" ? 1.23 : t === "ghost" ? 0.43 : t === "spiccato" ? 1.12 : 1)
    );
    const levels =
      continuous && t !== "pizzicato"
        ? Array.from({ length: 9 }, (_, j) => volume(note.at + (length * j) / 8) / factor)
        : [];
    const vibrato =
      ["bow", "wind", "sample"].includes(type) && t !== "pizzicato"
        ? (t === "vibrato" ? 32 : colours[p.mood][4]) * p.amount
        : 0;
    const bend = linked && t === "slide" ? Math.max(-5, Math.min(5, prev.note.midi - note.midi)) * p.amount : 0;
    const nudge =
      note.nudge + (type === "drums" ? 0 : 0.022 * p.amount * Math.abs((note.at - from) / (to - from) - p.peak));
    return {
      ...note,
      velocity,
      length,
      nudge,
      stroke: { technique: t, linked, bend, vibrato, levels, alternate: i % 2 === 1 }
    };
  });
}
