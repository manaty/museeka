/** The layers of a piece, each with its own role. */
export const PARTS = ["pad", "bass", "cascade", "melody", "counter", "drums"] as const;
export type PartId = (typeof PARTS)[number];

export const VOICE_IDS = [
  "mist", "strings", "choir", "horn", "piano", "guitar", "harp", "musicbox", "bells", "bows",
  "flute", "ocarina", "violin", "cello", "bass", "sub", "chip", "chipbass",
  "harpsichord", "saloon", "epiano", "organ", "reeds", "electric", "drive", "muted", "upright", "funkbass", "sax", "trumpet", "brass",
  "viola", "oboe", "clarinet", "bassoon", "trombone",
  "soft", "hands", "taiko", "kit", "retro", "bell", "jazz", "club"
] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

/** What each part can be played with, the first being the usual choice. */
export const CHOICES: Record<PartId, VoiceId[]> = {
  pad: ["mist", "viola", "trombone", "strings", "choir", "horn", "brass", "piano", "epiano", "saloon", "harpsichord", "organ", "guitar", "electric", "muted", "drive", "chip"],
  bass: ["bass", "bassoon", "trombone", "funkbass", "upright", "sub", "cello", "piano", "saloon", "chipbass"],
  cascade: ["harp", "piano", "epiano", "saloon", "harpsichord", "organ", "guitar", "electric", "musicbox", "bells", "bows", "chip"],
  melody: ["flute", "viola", "oboe", "clarinet", "bassoon", "trombone", "piano", "epiano", "saloon", "harpsichord", "organ", "violin", "musicbox", "guitar", "electric", "drive", "ocarina", "reeds", "sax", "trumpet", "horn", "choir", "cello", "chip"],
  counter: ["cello", "viola", "oboe", "clarinet", "bassoon", "trombone", "piano", "horn", "trumpet", "brass", "sax", "reeds", "flute", "violin", "electric", "choir", "musicbox", "chip"],
  drums: ["soft", "hands", "bell", "taiko", "kit", "jazz", "club", "retro"]
};

/** The General MIDI program nearest to each voice, for other software. Drums need none: they have a channel of their own. */
export const PROGRAMS: Record<VoiceId, number> = {
  mist: 89, strings: 48, choir: 52, horn: 60, piano: 0, guitar: 24, harp: 46, musicbox: 10, bells: 13, bows: 48,
  flute: 73, ocarina: 79, violin: 40, cello: 42, bass: 33, sub: 38, chip: 80, chipbass: 39,
  harpsichord: 6, saloon: 3, epiano: 4, organ: 16, reeds: 22, electric: 27, drive: 30, muted: 28, upright: 32, funkbass: 36, sax: 65, trumpet: 56, brass: 61,
  viola: 41, oboe: 68, clarinet: 71, bassoon: 70, trombone: 57,
  soft: 0, hands: 0, taiko: 0, kit: 0, retro: 0, bell: 0, jazz: 0, club: 0
};

/** Semitones a voice moves its part by, to sing where it sounds best. */
const SHIFTS: Partial<Record<PartId, Partial<Record<VoiceId, number>>>> = {
  cascade: { musicbox: 12, bells: 24, chip: 12 },
  counter: { flute: 12, musicbox: 12 }
};
export const shiftOf = (part: PartId, voice: VoiceId): number => SHIFTS[part]?.[voice] ?? 0;

/** Lowest home each voice sings a melody from. The others start at middle C. */
const HOMES: Partial<Record<VoiceId, number>> = { viola: 55, bassoon: 43, trombone: 46, musicbox: 72, horn: 52, cello: 48 };
export const homeOf = (voice: VoiceId): number => HOMES[voice] ?? 60;

/** Seconds after which some players let go of a note, however long it is written: they are there for the silence as much as for the sound. */
const BRIEF: Partial<Record<VoiceId, number>> = { muted: 0.11, funkbass: 0.24 };
export const longestOf = (voice: VoiceId): number => BRIEF[voice] ?? Infinity;
