import { far, readRing, readTheme } from "./notation";
import { passages } from "./perform";
import { cellSize, DRUM_RINGS, fit, RINGS, setMeter, type CounterRole, type Piece, type RingId, type Section, type Wheel } from "./piece";
import { barOf, type Meter, type Swing } from "./rhythm";
import { climb, natural, scaleOf, STEPS, type Chord, type ChordColor, type Mode } from "./theory";
import type { ThemeNote } from "./theme";
import { PARTS, type PartId, type VoiceId } from "./voices";

/**
 * One tune, "Ah ! vous dirai-je, maman", goes down the river of history and changes clothes at each stop.
 * A genre is made of four things. Each can be put on or taken off alone, so that it is heard for what it
 * does, and lent to another genre.
 */
export const FACETS = ["beat", "chords", "phrase", "band"] as const;
export type FacetId = (typeof FACETS)[number];

/** From the oldest to the youngest. */
export const GENRES = [
  "chant", "ewe", "baroque", "classical", "waltz", "ragtime", "blues", "swing",
  "rock", "bossa", "funk", "reggae", "hiphop", "house", "chiptune"
] as const;
export type GenreId = (typeof GENRES)[number];

/** How long a figure lasts: half a line of the tune, four syllables. */
type Time = { meter: Meter; bars: 1 | 2 };

type Traits = {
  beat: Time & {
    tempo: number;
    swing?: Swing;
    rings: Partial<Record<RingId, string>>;
    /** Parts this rhythm leaves out. */
    without?: PartId[];
  };
  chords: {
    mode: Mode;
    /** Sections: their chords, one for each bar of this genre, then the figures sung over them. */
    form: Array<[chords: string, figures: number[]]>;
    without?: PartId[];
  };
  phrase: Time & { figures: string[]; counter?: CounterRole; blue?: true };
  /** Who plays each part, and how loud when it is not as usual. Men sing an octave below everyone else. */
  band: Record<PartId, VoiceId | [VoiceId, number]> & { men?: true };
};

/** The tune says its two lines, then twice the line in the middle, then the two lines again. */
const LINES = [0, 1, 2, 3];
const MIDDLE = [4, 5, 4, 5];

/** The tune as everyone knows it, at the piano. */
const PLAIN: Traits = {
  beat: { meter: "4/4", bars: 2, tempo: 160, rings: { bass: "0..............." } },
  chords: { mode: "major", form: [["I I IV I IV I V I", LINES], ["I IV I V I IV I V", MIDDLE]] },
  phrase: {
    meter: "4/4", bars: 2,
    figures: ["8:0 8:0 8:4 8:4", "8:5 8:5 16:4", "8:3 8:3 8:2 8:2", "8:1 8:1 16:0", "8:4 8:4 8:3 8:3", "8:2 8:2 16:1"]
  },
  band: { melody: ["piano", 1.2], pad: ["piano", 1.05], bass: ["piano", 1.1], cascade: ["piano", 0.8], counter: ["piano", 0.9], drums: ["kit", 0.9] }
};

const TRAITS: Record<GenreId, Traits> = {
  // One line, sung by all, that never leaps and never counts.
  chant: {
    beat: { meter: "4/4", bars: 2, tempo: 112, rings: {} },
    chords: { mode: "dorian", form: [["i i i i i i i i", LINES], ["i i i i i i i i", MIDDLE]], without: ["pad", "bass", "cascade"] },
    phrase: {
      meter: "4/4", bars: 2,
      figures: [
        "4:0 4:0 4:1 4:2 4:3 4:4 4:5 4:4", "4:5 4:6 4:5 4:4 12:4 4:-", "4:3 4:4 4:3 4:2 4:3 4:2 4:1 4:2",
        "4:1 4:2 4:1 4:0 12:0 4:-", "4:4 4:5 4:4 4:3 4:4 4:3 4:2 4:3", "4:2 4:3 4:2 4:1 12:1 4:-"
      ]
    },
    band: { men: true, melody: ["choir", 1.7], pad: ["choir", 0.8], bass: "cello", cascade: "harp", counter: ["choir", 1.2], drums: "soft" }
  },

  // The seven syllables of a line fall on the seven strokes of the bell.
  ewe: {
    beat: {
      meter: "6/8", bars: 2, tempo: 64,
      rings: { wood: "X.x.xx.x.x.x", low: "X.....X.....", bright: "x...x...x...", grain: "x..x..x..x.." }
    },
    chords: { mode: "major", form: [["I I I I I I I I", LINES], ["I I I I I I I I", MIDDLE]], without: ["pad", "bass", "cascade"] },
    phrase: {
      meter: "6/8", bars: 2, counter: "answer",
      figures: [
        "2:0 2:0 1:4 2:4 2:5 2:5 1:4 12:-", "2:0 2:0 1:4 2:4 2:5 2:5 1:4 12:-", "2:3 2:3 1:2 2:2 2:1 2:1 1:0 12:-",
        "2:3 2:3 1:2 2:2 2:1 2:1 1:0 12:-", "2:4 2:4 1:3 2:3 2:2 2:2 1:1 12:-", "2:4 2:4 1:3 2:3 2:2 2:2 1:1 12:-"
      ]
    },
    band: { men: true, melody: ["choir", 1.5], pad: ["choir", 0.8], bass: "upright", cascade: "guitar", counter: ["choir", 1.5], drums: ["bell", 1.2] }
  },

  baroque: {
    beat: {
      meter: "4/4", bars: 2, tempo: 156,
      rings: { bass: "0...2...1...3...", chords: "X...............", cascade: "2.3.4.5.4.5.4.3." }
    },
    chords: { mode: "major", form: [["I V vi iii IV I V7 I", LINES], ["I IV vi V iii ii I V", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 2, counter: "echo",
      figures: [
        "8:0 2:0 2:1 2:2 2:3 8:4 8:4", "6:5 2:6 4:7 4:5 12:4 4:4", "4:3 2:5 2:4 4:3 4:3 4:2 2:4 2:3 4:2 4:2",
        "4:1 2:3 2:2 4:1 2:0 2:-1 16:0", "4:4 2:6 2:5 4:4 4:4 4:3 2:5 2:4 4:3 4:3", "4:2 2:4 2:3 4:2 4:2 12:1 4:1"
      ]
    },
    band: { melody: ["violin", 0.9], pad: ["harpsichord", 0.85], bass: "cello", cascade: ["harpsichord", 0.75], counter: ["flute", 1.6], drums: ["soft", 1.4] }
  },

  classical: {
    beat: { meter: "4/4", bars: 2, tempo: 152, rings: { bass: "0...............", cascade: "2.4.3.4.2.4.3.4." } },
    chords: { mode: "major", form: [["I I IV I V7 I V7 I", LINES], ["I V7 I V I V7 I V", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 2,
      figures: [
        "8:0 6:0 2:2 8:4 4:4 2:5 2:4", "2:6 6:5 2:6 6:5 8:4 8:-", "2:4 6:3 2:4 6:3 2:3 6:2 2:3 6:2",
        "4:1 2:2 2:1 2:0 2:-1 4:1 12:0 4:-", "2:5 6:4 2:5 6:4 2:4 6:3 2:4 6:3", "2:3 6:2 2:3 6:2 8:1 8:-"
      ]
    },
    band: { melody: ["piano", 0.95], pad: ["strings", 0.7], bass: ["cello", 0.7], cascade: "piano", counter: "horn", drums: ["soft", 1.4] }
  },

  waltz: {
    beat: {
      meter: "3/4", bars: 2, tempo: 162,
      rings: { bass: "0...........", chords: "....x...x...", low: "X...........", grain: "....x...x..." }
    },
    chords: { mode: "major", form: [["I I ii V7 V7 I V7 I", LINES], ["V7 V7 I V7 V7 V7 I V7", MIDDLE]] },
    phrase: {
      meter: "3/4", bars: 2, counter: "shadow",
      figures: [
        "8:0 2:0 2:2 8:4 2:4 2:6", "8:5 2:6 2:5 10:4 2:-", "8:3 2:4 2:3 8:2 2:3 2:2",
        "8:1 2:2 2:1 10:0 2:-", "8:4 2:5 2:4 8:3 2:4 2:3", "8:2 2:3 2:2 10:1 2:-"
      ]
    },
    band: { melody: "violin", pad: ["horn", 1.65], bass: ["cello", 0.9], cascade: "harp", counter: ["violin", 0.8], drums: ["soft", 0.9] }
  },

  ragtime: {
    beat: { meter: "4/4", bars: 2, tempo: 160, rings: { bass: "0.......1.......", chords: "....x.......x..." } },
    chords: { mode: "major", form: [["I VI7 II7 V7 IV I V7 I", LINES], ["I IV VI7 II7 V7 IV I V7", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 2,
      figures: [
        "2:0 4:0 2:2 4:0 2:2 6:4 4:5 2:4 6:4", "2:5 4:5 2:7 4:6 2:5 14:4 4:-", "2:3 4:3 2:5 4:3 2:5 6:2 4:4 2:2 6:2",
        "2:1 4:1 2:3 4:2 2:1 14:0 4:-", "2:4 4:4 2:6 4:4 2:6 6:3 4:5 2:3 6:3", "2:2 4:2 2:4 4:3 2:2 14:1 4:-"
      ]
    },
    band: { melody: ["saloon", 0.85], pad: ["saloon", 1.5], bass: "saloon", cascade: "saloon", counter: "trumpet", drums: ["kit", 0.9] }
  },

  // A line sung in two bars, then two bars for the guitar to answer it.
  blues: {
    beat: {
      meter: "4/4", bars: 2, tempo: 98, swing: { size: 2, late: 1 },
      rings: { bass: "0.0.1.1.2.2.1.1.", chords: "X.....x.........", low: "X.......X.......", bright: "....X.......X...", grain: "x.x.x.x.x.x.x.x." }
    },
    chords: { mode: "dorian", form: [["I7 I7 I7 I7", [0, 1]], ["IV7 IV7 I7 I7", [0, 1]], ["V7 IV7 I7 V7", [2, 3]]] },
    phrase: {
      meter: "4/4", bars: 2, counter: "answer", blue: true,
      figures: [
        "2:- 2:0 4:0 2:4 6:4 2:5 4:5 2:4 2:2 6:0", "", "2:- 2:3 4:3 2:2 6:2 2:1 4:1 2:0 2:-1 6:0",
        "", "2:- 2:4 4:4 2:3 6:3 2:2 4:2 2:1 2:0 6:1", ""
      ]
    },
    band: { melody: ["reeds", 0.95], pad: ["guitar", 0.9], bass: ["upright", 0.9], cascade: "electric", counter: "electric", drums: ["kit", 1.1] }
  },

  swing: {
    beat: {
      meter: "4/4", bars: 2, tempo: 158, swing: { size: 2, late: 0.9 },
      rings: { bass: "0...1...2...3...", chords: "X.....x.........", low: "x.......x.......", grain: "x...X.x.x...X.x.", wood: "....x.......x..." }
    },
    chords: { mode: "major", form: [["I7 vi7 ii7 V7 ii7 iii7 V7 I7", LINES], ["iii7 ii7 I7 V7 iii7 ii7 I7 V7", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 2, counter: "answer",
      figures: [
        "4:0 2:- 2:0 2:2 10:4 2:5 2:4 8:-", "4:5 2:- 2:5 4:6 2:5 6:4 12:-", "4:3 2:- 2:3 2:5 10:2 2:3 2:2 8:-",
        "4:1 2:- 2:1 4:2 2:1 6:0 12:-", "4:4 2:- 2:4 2:6 10:3 2:4 2:3 8:-", "4:2 2:- 2:2 4:3 2:2 6:1 12:-"
      ]
    },
    band: { melody: "sax", pad: "piano", bass: ["upright", 0.9], cascade: "piano", counter: ["brass", 1.6], drums: ["jazz", 1.8] }
  },

  rock: {
    beat: {
      meter: "4/4", bars: 2, tempo: 150,
      rings: { bass: "0.0.0.0.0.0.0.0.", chords: "X.......X.....x.", low: "X.......X.X.....", bright: "....X.......X...", grain: "X.x.X.x.X.x.X.x." }
    },
    chords: { mode: "mixolydian", form: [["I I IV I bVII I V I", LINES], ["I bVII I V I bVII I V", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 2, blue: true,
      figures: [
        "4:0 4:0 4:0 2:0 6:4 4:4 4:4 4:4", "4:5 4:5 4:5 2:5 14:4 4:-", "4:3 4:3 4:3 2:3 6:2 4:2 4:2 4:2",
        "4:1 4:1 4:1 2:1 14:0 4:-", "4:4 4:4 4:4 2:4 6:3 4:3 4:3 4:3", "4:2 4:2 4:2 2:2 14:1 4:-"
      ]
    },
    band: { melody: ["electric", 0.7], pad: ["drive", 1.2], bass: ["bass", 0.85], cascade: "electric", counter: "electric", drums: ["kit", 0.95] }
  },

  bossa: {
    beat: {
      meter: "4/4", bars: 1, tempo: 68,
      rings: { bass: "0..11..00..11..0", chords: "x..x..x...x..x..", low: "x..xx..xx..xx..x", grain: "xxxxxxxxxxxxxxxx", wood: "X..X..X...X..X.." }
    },
    chords: { mode: "major", form: [["I9 vi7 ii7 I9", LINES], ["V7 II7 ii7 V7", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 1,
      figures: ["3:0 3:0 4:4 3:4 3:-", "3:5 3:5 7:4 3:-", "3:3 3:3 4:2 3:2 3:-", "3:1 3:1 7:0 3:-", "3:4 3:4 4:3 3:3 3:-", "3:2 3:2 7:1 3:-"]
    },
    band: { melody: "flute", pad: ["guitar", 1.3], bass: ["upright", 0.9], cascade: "guitar", counter: "sax", drums: ["soft", 2] }
  },

  funk: {
    beat: {
      meter: "4/4", bars: 1, tempo: 104, swing: { size: 1, late: 0.2 },
      rings: { bass: "0..0......2.0.3.", chords: "..x...x..x....x.", low: "X.x.......x..x..", bright: "....X..x.x..X..x", grain: "XxxxXxxxXxxxXxxx" }
    },
    chords: { mode: "mixolydian", form: [["I7 I7 I7 I7", LINES], ["IV9 IV9 IV9 IV9", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 1, counter: "answer", blue: true,
      figures: [
        "2:0 1:- 1:0 2:4 1:- 1:4 8:-", "2:5 1:- 1:5 2:4 1:- 1:4 8:-", "2:3 1:- 1:3 2:2 1:- 1:2 8:-",
        "2:1 1:- 1:1 2:0 1:- 1:0 8:-", "2:4 1:- 1:4 2:3 1:- 1:3 8:-", "2:2 1:- 1:2 2:1 1:- 1:1 8:-"
      ]
    },
    band: { melody: "sax", pad: ["electric", 1.3], bass: ["bass", 1.45], cascade: "epiano", counter: ["brass", 1.3], drums: ["kit", 1.75] }
  },

  reggae: {
    beat: {
      meter: "4/4", bars: 1, tempo: 72,
      rings: { bass: "0..0..1.....2.1.", chords: "..X...X...X...X.", low: "........X.......", bright: "........X.......", grain: "x.x.x.x.x.x.x.x." }
    },
    chords: { mode: "major", form: [["I IV I IV", LINES], ["ii V ii V", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 1, counter: "echo",
      figures: ["2:- 2:0 2:0 2:- 2:4 2:4 4:-", "2:- 2:5 2:5 6:4 4:-", "2:- 2:3 2:3 2:- 2:2 2:2 4:-", "2:- 2:1 2:1 6:0 4:-", "2:- 2:4 2:4 2:- 2:3 2:3 4:-", "2:- 2:2 2:2 6:1 4:-"]
    },
    band: { melody: ["reeds", 0.9], pad: ["electric", 1.3], bass: ["sub", 1.55], cascade: "organ", counter: ["reeds", 1.35], drums: ["kit", 1.1] }
  },

  hiphop: {
    beat: {
      meter: "4/4", bars: 1, tempo: 88, swing: { size: 1, late: 0.6 },
      rings: { bass: "0......0..1.....", chords: "X.......x.....x.", low: "X......x..X.....", bright: "....X.......X...", grain: "x.x.x.x.x.x.x.xx" }
    },
    chords: { mode: "minor", form: [["i7 bVI7 i7 bVI7", LINES], ["i7 bVI7 i7 bVI7", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 1,
      figures: [
        "2:0 1:0 1:0 2:0 1:- 1:4 2:4 1:4 1:4 2:4 2:-", "2:5 1:5 1:5 2:5 1:- 1:4 2:4 1:4 1:4 2:4 2:-", "2:3 1:3 1:3 2:3 1:- 1:2 2:2 1:2 1:2 2:2 2:-",
        "2:1 1:1 1:1 2:1 1:- 1:0 2:0 1:0 1:0 2:0 2:-", "2:4 1:4 1:4 2:4 1:- 1:3 2:3 1:3 1:3 2:3 2:-", "2:2 1:2 1:2 2:2 1:- 1:1 2:1 1:1 1:1 2:1 2:-"
      ]
    },
    band: { melody: ["trumpet", 0.85], pad: ["epiano", 1.15], bass: ["sub", 1.45], cascade: ["bells", 0.8], counter: "sax", drums: ["kit", 1.75] }
  },

  house: {
    beat: {
      meter: "4/4", bars: 2, tempo: 122,
      rings: { bass: "..0...0...0...0.", chords: "X..X..X...X..X..", low: "X...X...X...X...", bright: "....X.......X...", grain: "xxxxxxxxxxxxxxxx", wood: "..X...X...X...X." }
    },
    chords: { mode: "minor", form: [["iv7 bIII7 bVII7 i7 iv7 bIII7 bVII7 i7", LINES], ["i7 bVII7 bVI7 v7 i7 bVII7 bVI7 v7", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 2,
      figures: [
        "3:0 3:0 4:0 3:0 3:- 3:4 3:4 4:4 3:4 3:-", "3:5 3:5 4:5 3:5 3:- 3:4 3:4 4:4 3:4 3:-", "3:3 3:3 4:3 3:3 3:- 3:2 3:2 4:2 3:2 3:-",
        "3:1 3:1 4:1 3:1 3:- 3:0 3:0 4:0 3:0 3:-", "3:4 3:4 4:4 3:4 3:- 3:3 3:3 4:3 3:3 3:-", "3:2 3:2 4:2 3:2 3:- 3:1 3:1 4:1 3:1 3:-"
      ]
    },
    band: { melody: ["organ", 0.85], pad: "piano", bass: ["sub", 1.4], cascade: "epiano", counter: "choir", drums: ["club", 1.2] }
  },

  chiptune: {
    beat: {
      meter: "4/4", bars: 2, tempo: 150, without: ["pad"],
      rings: { bass: "0.2.0.2.0.2.0.2.", cascade: "2345234523452345", low: "X.....X.X.......", bright: "....X.......X...", grain: "x.xxx.xxx.xxx.xx" }
    },
    chords: { mode: "major", form: [["I V IV I bVII I V I", LINES], ["I bVII I V I bVII I V", MIDDLE]] },
    phrase: {
      meter: "4/4", bars: 2, counter: "echo",
      figures: [
        "6:0 2:7 4:0 4:7 6:4 2:11 4:4 4:11", "6:5 2:12 4:5 4:12 8:4 2:2 2:3 4:4", "6:3 2:10 4:3 4:10 6:2 2:9 4:2 4:9",
        "6:1 2:8 4:1 4:8 8:0 4:0 4:-", "6:4 2:11 4:4 4:11 6:3 2:10 4:3 4:10", "6:2 2:9 4:2 4:9 8:1 4:1 4:-"
      ]
    },
    band: { melody: ["chip", 0.7], pad: ["chip", 0.6], bass: ["chipbass", 0.85], cascade: ["chip", 0.75], counter: ["chip", 0.6], drums: ["retro", 0.85] }
  }
};

/** What flows into each genre. The river has two springs here, and all of them are older than what they feed. */
export const PARENTS: Record<GenreId, GenreId[]> = {
  chant: [],
  ewe: [],
  baroque: ["chant"],
  classical: ["baroque"],
  waltz: ["classical"],
  ragtime: ["classical", "ewe"],
  blues: ["ewe", "classical"],
  swing: ["ragtime", "blues"],
  rock: ["blues"],
  bossa: ["ewe", "swing"],
  funk: ["blues", "swing"],
  reggae: ["blues", "ewe"],
  hiphop: ["funk", "reggae"],
  house: ["funk"],
  chiptune: ["classical", "rock"]
};
export const childrenOf = (genre: GenreId): GenreId[] => GENRES.filter((id) => PARENTS[id].includes(genre));

/** The genre each facet of the tune is taken from. Without one, it stays plain. */
export type Outfit = Record<FacetId, GenreId | null>;
/** A genre from head to toe, or only some of its facets. */
export const outfitOf = (genre: GenreId, facets: readonly FacetId[] = FACETS): Outfit =>
  Object.fromEntries(FACETS.map((facet) => [facet, facets.includes(facet) ? genre : null])) as Outfit;

/** The tune as it is, before any genre. */
export const PLAINLY: Outfit = { beat: null, chords: null, phrase: null, band: null };

const NUMERALS = ["i", "ii", "iii", "iv", "v", "vi", "vii"];
const COLORS: Record<string, ChordColor | undefined> = { 7: "seventh", 9: "ninth" };

/** Chords in the figures of musicians: capitals for major ones, b for a lowered root, 7 or 9 for a note on top. */
export const readChords = (mode: Mode, text: string): Chord[] =>
  text.split(" ").map((figure) => {
    const [, flat, numeral, color] = /^(b?)([iv]+)([79]?)$/i.exec(figure)!;
    const degree = NUMERALS.indexOf(numeral.toLowerCase());
    return natural(mode, far(degree, climb(scaleOf("major"), degree) - (flat ? 1 : 0), numeral === numeral.toUpperCase(), COLORS[color]));
  });

/** One chord for each bar. Where two of them have to share one, the second gives way, unless it brings the tune home. */
function paced(chords: Chord[], bars: number): Chord[] {
  if (chords.length < bars) return chords.flatMap((chord) => [chord, chord]);
  if (chords.length === bars) return chords;
  return Array.from({ length: bars }, (_, bar) => {
    const [first, second] = chords.slice(bar * 2, bar * 2 + 2);
    return bar === bars - 1 && second.degree === 0 ? second : first;
  });
}

/** A figure in bars twice as long, or half as long. */
function hurried(notes: ThemeNote[], by: number): ThemeNote[] {
  if (by === 1) return notes;
  const moved = notes.map((note) => ({ ...note, at: Math.round(note.at * by), end: Math.round((note.at + note.length) * by) }));
  return moved
    .filter(({ at }, index) => at !== moved[index - 1]?.at)
    .map(({ at, end, step }) => ({ at, length: Math.max(1, end - at), step }));
}

/** Everyone plays in G: the tune is then sung above the chords, and no voice has to strain. */
const HOME = 7;
/** From the first part the tide covers to the last. */
const ORDER: PartId[] = ["melody", "pad", "bass", "drums", "cascade", "counter"];
const EMPTY = Object.fromEntries(RINGS.map((id) => [id, []])) as unknown as Wheel;

/** The tune in some clothes, which may come from several genres. */
export function dress(outfit: Outfit, id: string, name = ""): Piece {
  const from = <Facet extends FacetId>(facet: Facet): Traits[Facet] => (outfit[facet] ? TRAITS[outfit[facet]] : PLAIN)[facet];
  const [beat, { mode, form, ...harmony }, phrase, band] = [from("beat"), from("chords"), from("phrase"), from("band")];
  const absent = [...(beat.without ?? []), ...(harmony.without ?? [])];
  const plays: Record<PartId, boolean> = {
    melody: true,
    pad: true,
    bass: beat.rings.bass !== undefined,
    cascade: beat.rings.cascade !== undefined,
    counter: phrase.counter !== undefined,
    drums: DRUM_RINGS.some((ring) => beat.rings[ring] !== undefined)
  };
  const shift = band.men ? -STEPS : 0;
  const sections = form.map(([chords, figures]): Section => {
    const told = figures.map((figure) => hurried(phrase.figures[figure] ? readTheme(phrase.figures[figure]) : [], beat.bars / phrase.bars));
    return {
      chords: paced(readChords(mode, chords), figures.length * beat.bars),
      span: beat.bars,
      theme: told[0],
      path: told.map((own, index) => (figures[index] === figures[0] ? { shift } : own.length ? { shift, own } : { shift, rest: true }))
    };
  });
  const sung = setMeter(
    {
      version: 1, id, name, updatedAt: 0,
      tonic: HOME, mode, tempo: beat.tempo, meter: phrase.meter,
      sections,
      tide: (form.length > 2 ? [0, 1, 2] : [0, 1, 0]).map((section) => ({ section, level: PARTS.length })),
      parts: ORDER.map((part) => {
        const [voice, volume = 1] = [band[part]].flat() as [VoiceId, number?];
        return { id: part, voice, volume, on: plays[part] && !absent.includes(part) };
      }),
      wheel: EMPTY,
      counter: phrase.counter ?? "thread",
      magnet: false,
      swing: beat.swing,
      blue: phrase.blue
    },
    beat.meter
  );
  return fit({ ...sung, wheel: Object.fromEntries(RINGS.map((ring) => [ring, readRing(beat.rings[ring] ?? "")])) as Wheel });
}

/** Where a step of the tune falls once it has changed clothes: on the same word, whatever the time it takes. */
export function sameWord(from: Piece, to: Piece): (step: number) => number {
  const [before, after] = [from, to].map((piece) => cellSize(piece, piece.sections[0]));
  const figures = passages(to).at(-1)! / after;
  return (step) => ((step / before) % figures) * after;
}

/** The tune until it has said everything once: its first two lines, or the twelve bars of a blues. */
export const openingOf = (piece: Piece): Piece =>
  piece.sections.length > 2 ? piece : fit({ ...piece, sections: piece.sections.slice(0, 1), tide: piece.tide.slice(0, 1) });
