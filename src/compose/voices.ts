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

/** The General MIDI program nearest to each voice, for other software. Drums need none: they have a channel of their own. */
export const PROGRAMS: Record<VoiceId, number> = {
  mist: 89, strings: 48, choir: 52, horn: 60, piano: 0, guitar: 24, harp: 46, musicbox: 10, bells: 13, bows: 48,
  flute: 73, ocarina: 79, violin: 40, cello: 42, bass: 33, sub: 38, chip: 80, chipbass: 39,
  soft: 0, hands: 0, taiko: 0, kit: 0, retro: 0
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
