import type { InstrumentId } from "../core/types";

/** The layers of a piece, each with its own role. */
export const PARTS = ["pad", "bass", "cascade", "melody", "counter", "drums"] as const;
export type PartId = (typeof PARTS)[number];

export const VOICE_IDS = [
  "mist", "strings", "choir", "horn", "piano", "guitar", "harp", "musicbox", "bells", "bows",
  "flute", "ocarina", "violin", "cello", "bass", "sub", "chip", "chipbass",
  "soft", "hands", "taiko", "kit", "retro"
] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

/** What each part can be played with, the first being the usual choice. */
export const CHOICES: Record<PartId, VoiceId[]> = {
  pad: ["mist", "strings", "choir", "horn", "piano", "guitar"],
  bass: ["bass", "sub", "cello", "chipbass"],
  cascade: ["harp", "piano", "guitar", "musicbox", "bells", "bows", "chip"],
  melody: ["flute", "piano", "violin", "musicbox", "guitar", "ocarina", "horn", "choir", "cello", "chip"],
  counter: ["cello", "horn", "flute", "violin", "choir", "musicbox"],
  drums: ["soft", "hands", "taiko", "kit", "retro"]
};

/** How other software plays a voice: its General MIDI program, and its nearest relative on the island. */
export const RELATIVES: Record<VoiceId, { program: number; island: InstrumentId }> = {
  mist: { program: 89, island: "warm_pad" },
  strings: { program: 48, island: "warm_pad" },
  choir: { program: 52, island: "warm_pad" },
  horn: { program: 60, island: "cello" },
  piano: { program: 0, island: "piano" },
  guitar: { program: 24, island: "pluck" },
  harp: { program: 46, island: "crystal" },
  musicbox: { program: 10, island: "glass_bell" },
  bells: { program: 13, island: "glass_bell" },
  bows: { program: 48, island: "violin" },
  flute: { program: 73, island: "flute" },
  ocarina: { program: 79, island: "flute" },
  violin: { program: 40, island: "violin" },
  cello: { program: 42, island: "cello" },
  bass: { program: 33, island: "low_pad" },
  sub: { program: 38, island: "low_pad" },
  chip: { program: 80, island: "pluck" },
  chipbass: { program: 39, island: "low_pad" },
  soft: { program: 0, island: "woodblock" },
  hands: { program: 0, island: "woodblock" },
  taiko: { program: 0, island: "woodblock" },
  kit: { program: 0, island: "woodblock" },
  retro: { program: 0, island: "woodblock" }
};

/** Semitones a voice moves its part by, to sing where it sounds best. */
const SHIFTS: Partial<Record<PartId, Partial<Record<VoiceId, number>>>> = {
  cascade: { musicbox: 12, bells: 24, chip: 12 },
  counter: { flute: 12, musicbox: 12 }
};
export const shiftOf = (part: PartId, voice: VoiceId): number => SHIFTS[part]?.[voice] ?? 0;

/** Lowest home each voice sings a melody from. The others start at middle C. */
const HOMES: Partial<Record<VoiceId, number>> = { musicbox: 72, horn: 52, cello: 48 };
export const homeOf = (voice: VoiceId): number => HOMES[voice] ?? 60;
