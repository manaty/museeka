/** The layers of a piece, each with its own role. */
export const PARTS = ["pad", "bass", "cascade", "melody", "counter", "drums"] as const;
export type PartId = (typeof PARTS)[number];

export const VOICE_IDS = [
  "mist", "strings", "choir", "horn", "piano", "guitar", "harp", "musicbox", "bells", "bows",
  "flute", "ocarina", "violin", "cello", "bass", "sub", "chip", "chipbass",
  "harpsichord", "saloon", "epiano", "organ", "reeds", "electric", "drive", "upright", "sax", "trumpet", "brass",
  "soft", "hands", "taiko", "kit", "retro", "bell", "jazz", "club"
] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

/** What each part can be played with, the first being the usual choice. */
export const CHOICES: Record<PartId, VoiceId[]> = {
  pad: ["mist", "strings", "choir", "horn", "brass", "piano", "epiano", "saloon", "harpsichord", "organ", "guitar", "electric", "drive"],
  bass: ["bass", "upright", "sub", "cello", "piano", "saloon", "chipbass"],
  cascade: ["harp", "piano", "epiano", "harpsichord", "organ", "guitar", "electric", "musicbox", "bells", "bows", "chip"],
  melody: ["flute", "piano", "epiano", "saloon", "harpsichord", "violin", "musicbox", "guitar", "electric", "drive", "ocarina", "reeds", "sax", "trumpet", "horn", "choir", "cello", "chip"],
  counter: ["cello", "piano", "horn", "trumpet", "brass", "sax", "reeds", "flute", "violin", "electric", "choir", "musicbox", "chip"],
  drums: ["soft", "hands", "bell", "taiko", "kit", "jazz", "club", "retro"]
};

/** The General MIDI program nearest to each voice, for other software. Drums need none: they have a channel of their own. */
export const PROGRAMS: Record<VoiceId, number> = {
  mist: 89, strings: 48, choir: 52, horn: 60, piano: 0, guitar: 24, harp: 46, musicbox: 10, bells: 13, bows: 48,
  flute: 73, ocarina: 79, violin: 40, cello: 42, bass: 33, sub: 38, chip: 80, chipbass: 39,
  harpsichord: 6, saloon: 3, epiano: 4, organ: 16, reeds: 20, electric: 27, drive: 30, upright: 32, sax: 65, trumpet: 56, brass: 61,
  soft: 0, hands: 0, taiko: 0, kit: 0, retro: 0, bell: 0, jazz: 0, club: 0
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
