import type { Gesture } from "./advice";
import { currentTo, tensionOf } from "./journeys";
import { far, FIVE, on, parts, readTheme, readWheel, section, tide } from "./notation";
import { fit, type Piece } from "./piece";
import { barOf, beatOf } from "./rhythm";
import { STARTS, type Start } from "./scenes";
import { sameChord, type Chord } from "./theory";
import type { ThemeNote } from "./theme";

/** One idea each, in the order a piece is made. */
export const LESSONS = ["light", "journey", "rhythm", "line", "return", "question", "wheel", "tide"] as const;
export type LessonId = (typeof LESSONS)[number];

export type Lesson = {
  /** The drawing it takes place in. */
  gesture: Gesture;
  /** The same music told in several ways, to be compared by ear. The last one has what the lesson is about. */
  versions: Piece[];
  /** The version to be changed: it lacks what the lesson is about. */
  start: Piece;
  /** What has to be true of the piece once it is changed. */
  goals: Record<string, (piece: Piece) => boolean>;
  /** A tune everyone knows that does the same. */
  famous: Piece;
};

/** The pieces of a lesson share their name, so that the music goes on from one to the other. */
const pieceOf = (id: LessonId, start: Start): Piece => fit({ version: 1, id: `lesson_${id}`, name: "", updatedAt: 0, ...start });
/** A figure of its own. */
const apart = (notes: string) => ({ own: readTheme(notes) });

// ─── Tunes everyone knows ────────────────────────────────────────────────

const SILENT = "................";
const still = { cascade: SILENT, chords: SILENT, bass: SILENT, low: SILENT, bright: SILENT, grain: SILENT, wood: SILENT };
/** Tunes keep every note as it was written. */
const plain = { counter: "thread", magnet: false } as const;

const SWAN_LAKE: Start = {
  ...plain,
  tonic: 11,
  mode: "minor",
  tempo: 76,
  meter: "4/4",
  sections: [
    section(
      [on(0), on(0), on(5), on(3), on(0), on(0), on(5), on(0)],
      "8:4 2:0 2:1 2:2 2:3 6:4 2:2 6:4 2:2",
      {},
      apart("6:4 2:0 2:2 2:0 2:-2 2:2 10:0 2:3 2:2 2:1"),
      {},
      apart("6:4 2:0 2:2 2:0 2:-2 2:2 16:0")
    )
  ],
  tide: tide([0, 4]),
  parts: parts(["pad", "strings"], ["melody", "flute"], ["bass", "cello", 0.8], ["cascade", "harp", 0.6]),
  wheel: readWheel({ ...still, cascade: "2.3.4.5.6.5.4.3.", bass: "0..............." })
};

const CANON: Start = {
  ...plain,
  tonic: 2,
  mode: "major",
  tempo: 116,
  meter: "4/4",
  sections: [
    section(
      [on(0), on(4), on(5), on(2), on(3), on(0), on(3), on(4)],
      "16:9",
      {},
      ...[-1, -2, -3, -4, -5, -4, -3].map((shift) => ({ shift }))
    )
  ],
  tide: tide([0, 4]),
  parts: parts(["pad", "strings", 0.8], ["bass", "cello"], ["melody", "violin"], ["cascade", "harp", 0.7]),
  wheel: readWheel({ ...still, cascade: "0...2...4...3...", bass: "0..............." })
};

/** The whole tune, one bar to a figure: everything is said twice. */
const FRERE_JACQUES: Start = {
  ...plain,
  tonic: 5,
  mode: "major",
  tempo: 112,
  meter: "4/4",
  sections: [
    section(
      Array.from({ length: 8 }, () => on(0)),
      "4:0 4:1 4:2 4:0",
      {},
      {},
      ...["4:2 4:3 8:4", "2:4 2:5 2:4 2:3 4:2 4:0", "4:0 4:-3 8:0"].flatMap((figure) => [apart(figure), apart(figure)])
    )
  ],
  tide: tide([0, 4]),
  parts: parts(["melody", "piano"], ["bass", "bass", 0.8], ["pad", "guitar", 0.7], ["cascade", "musicbox", 0.4]),
  wheel: readWheel({ ...still, cascade: "2...4...3...4...", chords: "x.......x.......", bass: "0.......1......." })
};
/** Its last two ideas alone: notes that run, then notes that land. */
const MATINES: Start = {
  ...FRERE_JACQUES,
  sections: [section([on(0), on(0)], "2:4 2:5 2:4 2:3 4:2 4:0 4:0 4:-3 8:0", {})]
};

const ODE_TO_JOY: Start = {
  ...plain,
  tonic: 2,
  mode: "major",
  tempo: 108,
  meter: "4/4",
  sections: [
    section(
      [on(0), on(4), on(0), on(4), on(0), on(4), on(0), on(0)],
      "4:2 4:2 4:3 4:4 4:4 4:3 4:2 4:1",
      {},
      { ...apart("4:0 4:0 4:1 4:2 6:2 2:1 8:1"), ending: "question" },
      {},
      { ...apart("4:0 4:0 4:1 4:2 6:1 2:0 8:0"), ending: "answer" }
    )
  ],
  tide: tide([0, 4]),
  parts: parts(["melody", "cello"], ["pad", "strings", 0.8], ["bass", "cello", 0.8], ["cascade", "piano", 0.5]),
  wheel: readWheel({ ...still, cascade: "2...4...3...4...", bass: "0.......1......." })
};

const BLUE_DANUBE: Start = {
  ...plain,
  tonic: 2,
  mode: "major",
  tempo: 160,
  meter: "3/4",
  sections: [
    section(
      [on(0), on(0), on(0), on(0), on(0), on(0), on(4, "seventh"), on(4, "seventh")],
      "4:0 4:2 4:4",
      {},
      ...["8:4 4:11", "8:11 4:9", "8:9 4:0", "4:0 4:2 4:4", "8:4 4:11", "8:11 4:10", "8:10 4:-1"].map(apart)
    )
  ],
  tide: tide([0, 4]),
  parts: parts(["melody", "violin", 1.6], ["pad", "strings", 0.8], ["bass", "cello"], ["drums", "soft"]),
  wheel: readWheel({ ...still, chords: "....x...x...", bass: "0...........", low: "X...........", bright: "....x...x...", grain: "x.x.x.x.x.x." })
};

/** One tune over and over, each time with one more part. */
const MOUNTAIN_KING: Start = {
  ...plain,
  tonic: 11,
  mode: "minor",
  tempo: 164,
  meter: "4/4",
  sections: [
    section(
      [on(0), on(0), far(1, 2, true), far(1, 1, true), on(0), on(0), on(2), on(2)],
      "4:0 4:1 4:2 4:3 4:4 4:2 8:4",
      {},
      apart("4:3 4:1 8:3 4:3 4:1 8:3"),
      apart("4:0 4:1 4:2 4:3 4:4 4:2 4:4 4:7"),
      apart("4:6 4:4 4:2 4:4 12:6")
    )
  ],
  tide: tide([0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6]),
  parts: parts(["melody", "cello"], ["bass", "bass"], ["pad", "strings"], ["drums", "taiko"], ["cascade", "bows"], ["counter", "horn"]),
  wheel: readWheel({ ...still, cascade: "2.2.4.2.3.2.4.2.", chords: "....x.......x...", bass: "0.......1.......", low: "X.......X.......", bright: "....X.......X...", grain: "x.x.x.x.x.x.x.x." })
};

// ─── Lessons ─────────────────────────────────────────────────────────────

const { village, stars, battle } = STARTS;

/** The same village, a feast at noon then an evening of rain. */
const FEAST: Start = { ...village, tempo: 120, sections: village.sections.slice(0, 1), tide: tide([0, 6]) };
const DUSK: Start = { ...FEAST, mode: "minor", tempo: 72 };

const journey = (chords: Chord[]): Start => ({
  ...stars,
  tonic: 7,
  tempo: 88,
  sections: [section(chords, "6:2 2:3 8:4 4:3 4:2 8:1", {}, { shift: -1, ending: "question" })],
  tide: tide([0, 4])
});

const rhythm = (theme: string): Start => ({
  ...village,
  tonic: 0,
  tempo: 100,
  sections: [section([on(0), on(5), on(3), on(4)], theme, {}, {})],
  tide: tide([0, 6])
});

const line = (theme: string): Start => ({
  ...stars,
  tonic: 5,
  tempo: 84,
  sections: [section([on(0, "ninth"), on(3, "seventh")], theme, {})],
  tide: tide([0, 4]),
  magnet: false
});

const figures = (...path: Parameters<typeof section>[2][]): Start => ({
  ...stars,
  tonic: 10,
  tempo: 92,
  sections: [section([on(0), on(5), on(3), on(4)], "4:0 2:2 2:4 8:3", ...path)],
  tide: tide([0, 4])
});

const phrase = (question: object, answer: object): Start => ({
  ...stars,
  tonic: 3,
  tempo: 96,
  sections: [section([on(0), on(4), on(4), on(0)], "4:4 2:3 2:2 4:4 4:3", {}, { shift: -1, ...question }, { shift: -1 }, { shift: -2, ...answer })],
  tide: tide([0, 4])
});

const groove = (wheel: Partial<Record<keyof typeof still, string>>): Start => ({
  ...village,
  tonic: 9,
  mode: "minor",
  tempo: 104,
  sections: [section([on(0), on(5), on(2), on(6)], "6:4 2:5 8:4 4:2 4:3 8:2", {}, { ending: "question" })],
  tide: tide([0, 5]),
  parts: parts(["pad", "piano", 0.8], ["bass", "bass"], ["drums", "kit"], ["melody", "flute"], ["cascade", "guitar", 0.6]),
  wheel: readWheel({ ...still, ...wheel })
});

const swell = (...levels: number[]): Start => ({
  ...battle,
  tempo: 138,
  sections: [section([on(0), on(5), on(2), on(6)], "6:0 2:2 8:4 6:5 2:4 8:2", {}, { shift: 2, ending: "question" })],
  tide: tide(...levels.map((level): [number, number] => [0, level]))
});

/** Heights a line goes through, a note held or repeated counting once. */
const heights = (theme: ThemeNote[]) => theme.map(({ step }) => step).filter((step, index, all) => step !== all[index - 1]);
const pebbles = (ring: Piece["wheel"]["low"]) => ring.flatMap((lane, step) => (lane === null ? [] : [step]));

type Draft = Omit<Lesson, "versions" | "start" | "famous"> & { versions: Start[]; famous: Start };

const DRAFTS: Record<LessonId, Draft> = {
  light: {
    gesture: "light",
    versions: [FEAST, DUSK],
    goals: {
      dusk: ({ mode }) => mode === "minor",
      slow: ({ tempo }) => tempo <= 84
    },
    famous: SWAN_LAKE
  },

  journey: {
    gesture: "journey",
    versions: [journey([on(0), on(0), on(0), on(0)]), journey([on(0), on(5), on(3), on(4)])],
    goals: {
      islands: ({ sections: [{ chords }] }) => chords.filter((chord, index) => chords.findIndex((each) => sameChord(each, chord)) === index).length >= 3,
      storm: ({ mode, sections: [{ chords }] }) => chords.some((chord) => tensionOf(mode, chord) >= 0.5),
      current: ({ mode, sections: [{ chords }] }) => currentTo(mode, chords[chords.length - 1], chords[0]) >= 0.6
    },
    famous: CANON
  },

  rhythm: {
    gesture: "theme",
    versions: [rhythm("4:4 4:5 4:4 4:4 4:2 4:3 4:1 4:1"), rhythm("6:4 2:5 8:4 2:2 2:3 4:2 8:1")],
    goals: {
      short: ({ meter, sections: [{ theme }] }) => theme.some(({ length }) => length < beatOf(meter)),
      long({ meter, sections: [{ theme, span }] }) {
        const last = theme.at(-1);
        const rest = last ? span * barOf(meter) - last.at : 0;
        return rest >= barOf(meter) / 2;
      }
    },
    famous: MATINES
  },

  line: {
    gesture: "theme",
    versions: [line("4:0 2:7 2:-2 4:8 4:1 6:8 2:-1 8:6"), line("4:0 2:1 2:2 4:4 4:3 6:5 2:4 8:2")],
    goals: {
      summit({ sections: [{ theme }] }) {
        const line = heights(theme);
        return line.length >= 3 && line.filter((step) => step === Math.max(...line)).length === 1 && line[0] < Math.max(...line);
      },
      walk({ sections: [{ theme }] }) {
        const line = heights(theme);
        return line.length >= 3 && line.filter((step, index) => index > 0 && Math.abs(step - line[index - 1]) > 2).length <= 1;
      }
    },
    famous: ODE_TO_JOY
  },

  return: {
    gesture: "stars",
    versions: [
      figures({}, apart("2:7 2:6 2:7 2:3 4:1 4:-"), apart("12:-3 4:6"), apart("4:- 2:5 2:5 2:0 2:0 4:8")),
      figures({}, {}, {}, {}),
      figures({}, { shift: 1 }, { shift: 2 }, { shift: 1, mirror: true })
    ],
    goals: {
      known: ({ sections: [{ path }] }) => path.filter(({ mirror, backward, own, rest }) => !mirror && !backward && !own && !rest).length >= 2,
      moved: ({ sections: [{ path }] }) => path.filter(({ shift, mirror, backward, own }) => shift || mirror || backward || own).length >= 2
    },
    famous: FRERE_JACQUES
  },

  question: {
    gesture: "stars",
    versions: [phrase({}, {}), phrase({ ending: "question" }, { ending: "answer" })],
    goals: {
      question: ({ sections: [{ path }] }) => path.slice(0, -1).some(({ ending }) => ending === "question"),
      answer: ({ sections: [{ path }] }) => path.at(-1)!.ending === "answer"
    },
    famous: ODE_TO_JOY
  },

  wheel: {
    gesture: "wheel",
    versions: [
      groove({ chords: "x...x...x...x...", bass: "0...0...0...0...", low: "X...X...X...X...", bright: "X...X...X...X...", grain: "X...X...X...X..." }),
      groove({ cascade: "..3.4...3...4.5.", chords: "x.....x.....x...", bass: "0.....0.1.....3.", low: "X.....X...X.....", bright: "....X.......X...", grain: "x.x.x.x.x.x.x.x." })
    ],
    goals: {
      ground: ({ wheel }) => wheel.low[0] !== null,
      reply: ({ wheel }) => pebbles(wheel.bright).length >= 2 && pebbles(wheel.bright).every((step) => wheel.low[step] === null),
      link: ({ wheel }) => pebbles(wheel.grain).length >= 6
    },
    famous: BLUE_DANUBE
  },

  tide: {
    gesture: "tide",
    versions: [swell(6, 6, 6, 6), swell(2, 3, 5, 6)],
    goals: {
      calm: ({ tide }) => tide[0].level <= 2,
      wave: ({ tide }) => new Set(tide.map(({ level }) => level)).size >= 3,
      peak({ tide }) {
        const levels = tide.map(({ level }) => level);
        const top = Math.max(...levels);
        return levels.filter((level) => level === top).length === 1 && levels.indexOf(top) >= levels.length / 2;
      }
    },
    famous: MOUNTAIN_KING
  }
};

export function lessonOf(id: LessonId): Lesson {
  const { gesture, goals, famous, ...draft } = DRAFTS[id];
  const versions = draft.versions.map((version) => pieceOf(id, version));
  return { gesture, goals, versions, start: versions[versions.length - 2], famous: pieceOf(id, famous) };
}

// ─── The phrase the lessons light, note by note ──────────────────────────

/** The step of the scale each lesson lights. */
export const PHRASE: Record<LessonId, number> = { light: 0, journey: 2, rhythm: 1, line: 4, return: 3, question: 5, wheel: 4, tide: 7 };

/** The phrase with the notes lit so far. Once whole, it is the start of a piece. */
export const phraseOf = (lit: ReadonlySet<LessonId>, id: string, name: string): Piece =>
  fit({
    ...stars,
    version: 1,
    id,
    name,
    updatedAt: Date.now(),
    tonic: 2,
    tempo: 84,
    magnet: false,
    sections: [
      {
        ...section([on(0), on(3, "seventh"), on(5, "seventh"), on(3, "seventh")], "4:0", {}, {}),
        theme: LESSONS.flatMap((lesson, index) => (lit.has(lesson) ? [{ at: index * 4, length: 4, step: PHRASE[lesson] }] : []))
      }
    ],
    tide: tide([0, 3], [0, 5], [0, 6])
  });
