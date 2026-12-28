import { pick, type Random } from "../generation/random";
import { remarksOn, type Gesture } from "./advice";
import { currentTo, islandsOf, tensionOf } from "./journeys";
import { turned } from "./melody";
import { readWheel } from "./notation";
import { cellSize, editSection, fit, layersOf, setMode, type Block, type Cell, type Piece, type Ring, type RingId, type Section, type Wheel } from "./piece";
import { barOf, RHYTHMS, spread, weightOf, type Meter } from "./rhythm";
import { inChord, MODES, type Chord, type Mode } from "./theory";
import { dance, within, type ThemeNote } from "./theme";
import { LONGEST, repeatPassage, togglePart } from "./tide";

/** Tries a few ideas and keeps the best. */
function best<T>(count: number, idea: () => T, grade: (idea: T) => number): T {
  let chosen = idea();
  let top = grade(chosen);
  for (let index = 1; index < count; index++) {
    const next = idea();
    const score = grade(next);
    if (score > top) [chosen, top] = [next, score];
  }
  return chosen;
}

// ─── Light ───────────────────────────────────────────────────────────────

export function dreamLight(piece: Piece, random: Random): Piece {
  const next = pick(MODES.filter((each) => each !== piece.mode), random);
  return { ...setMode(piece, next), tempo: 60 + Math.round(random() * 22) * 4, tonic: Math.floor(random() * 12) };
}

// ─── Journey ─────────────────────────────────────────────────────────────

type Way = { from?: "home" | "away"; to?: "tension" };

/** Follows the currents from island to island, so that the end leads back to the start. */
export function dreamJourney(mode: Mode, bars: number, random: Random, { from = "home", to }: Way = {}): Chord[] {
  const islands = islandsOf(mode);
  const half = bars === 8 ? 4 : bars;
  const walk = () => {
    const away = islands.filter(({ chord, tension, far }) => !far && chord.degree !== 0 && tension < 0.6);
    const chords: Chord[] = [from === "home" ? { degree: 0 } : pick(away, random).chord];
    while (chords.length < half) {
      const pulls = islands.map(({ chord }) => currentTo(mode, chords[chords.length - 1], chord) ** 2);
      let left = random() * pulls.reduce((sum, pull) => sum + pull, 0);
      chords.push(islands[Math.max(0, pulls.findIndex((pull) => (left -= pull) <= 0))].chord);
    }
    return chords;
  };
  const grade = (chords: Chord[]) => {
    const flow = chords.reduce((sum, chord, index) => sum + currentTo(mode, chord, chords[(index + 1) % chords.length]), 0) / chords.length;
    const variety = new Set(chords.map((chord) => JSON.stringify(chord))).size / chords.length;
    const strangers = chords.filter(({ borrowed }) => borrowed).length;
    const last = tensionOf(mode, chords[chords.length - 1]);
    return flow + variety + (to || from === "home" ? last : 0) - Math.max(0, strangers - 1) * 0.6 + random() * 0.5;
  };
  const chords = best(30, walk, grade);
  if (half === bars) return chords;
  // Eight bars say the same thing twice, and end the second time elsewhere.
  const turn = best(20, walk, (next) => grade(next) + currentTo(mode, chords[1], next[2]));
  return [...chords, ...chords.slice(0, 2), ...turn.slice(2)];
}

/** Finds the chords that hold a melody best, bar after bar, while the currents still carry them. */
export function follow(piece: Piece, section: Section): Chord[] {
  const { mode, meter } = piece;
  const bar = barOf(meter);
  const size = cellSize(piece, section);
  const sung = section.path.flatMap((cell, index) => turned(section, cell, size).map((note) => ({ ...note, at: note.at + index * size })));
  const chords = islandsOf(mode).filter(({ far, tension }) => !far || tension > 0.6).map(({ chord }) => chord);
  const holds = (chord: Chord, index: number) =>
    sung
      .filter(({ at }) => Math.floor(at / bar) === index)
      .reduce((sum, { at, length, step }) => sum + (inChord(mode, chord, step) ? 1 : -0.6) * length * (0.4 + weightOf(meter, at)), 0) / bar;
  type Trail = { chords: Chord[]; score: number };
  let trails: Trail[] = chords.map((chord) => ({ chords: [chord], score: holds(chord, 0) * 3 + (chord.degree === 0 ? 0.8 : 0) }));
  for (let index = 1; index < section.chords.length; index++) {
    trails = chords.map((chord) => {
      const options = trails.map((trail) => ({
        chords: [...trail.chords, chord],
        score: trail.score + currentTo(mode, trail.chords[trail.chords.length - 1], chord)
      }));
      const top = options.reduce((a, b) => (b.score > a.score ? b : a));
      return { ...top, score: top.score + holds(chord, index) * 3 - (chord.borrowed ? 0.4 : 0) };
    });
  }
  return trails.reduce((a, b) => (b.score > a.score ? b : a)).chords;
}

// ─── Theme ───────────────────────────────────────────────────────────────

/** What makes a line easy to sing and remember, as a number to compare two of them. */
export function gradeTheme(theme: ThemeNote[], { mode, meter }: Piece, { chords }: Section): number {
  const steps = theme.map(({ step }) => step);
  const top = Math.max(...steps);
  const range = top - Math.min(...steps);
  const summits = steps.filter((step) => step === top).length;
  const summit = theme[steps.indexOf(top)];
  const total = theme[theme.length - 1].at + theme[theme.length - 1].length;
  const moves = steps.slice(1).map((step, index) => step - steps[index]);
  const leaps = moves.filter((move) => Math.abs(move) > 2).length;
  const stuck = moves.filter((move) => move === 0).length;
  // After a leap, the ear wants to come back a little.
  const wild = moves.filter((move, index) => Math.abs(moves[index - 1] ?? 0) > 2 && Math.sign(move) === Math.sign(moves[index - 1])).length;
  const clashes = theme.filter(
    ({ at, length, step }) => weightOf(meter, at) >= 0.5 && length >= 4 && !inChord(mode, chords[Math.floor(at / barOf(meter))], step)
  ).length;
  return (
    (summits === 1 ? 2 : 0) +
    (summit.at > total * 0.2 && summit.at < total * 0.85 ? 1 : 0) +
    (leaps === 0 ? -0.5 : leaps < 3 ? 1 : 2 - leaps) -
    Math.abs(range - 5.5) * 0.4 -
    stuck * 0.8 -
    wild * 1.5 -
    clashes * 2
  );
}

export function dreamTheme(piece: Piece, section: Section, random: Random): ThemeNote[] {
  const rhythm = pick(RHYTHMS[piece.meter][section.span], random);
  const blank = dance([], rhythm);
  const wander = () => {
    let step = pick([0, 2, 4, 4, 7], random);
    let move = 0;
    return blank.map((note, index) => {
      if (index) {
        const back = Math.abs(move) > 2 ? -Math.sign(move) : 0;
        const side = back || (random() < 0.5 + (3.5 - step) * 0.07 ? 1 : -1);
        move = side * (back || random() < 0.68 ? 1 : random() < 0.6 ? 2 : pick([3, 4, 5], random));
        step = within(step + move);
      }
      return { ...note, step };
    });
  };
  return best(80, wander, (theme) => gradeTheme(theme, piece, section) + random());
}

// ─── Path ────────────────────────────────────────────────────────────────

export const STORIES = ["dialogue", "stairs", "return", "mirror", "breath", "spiral"] as const;
export type StoryId = (typeof STORIES)[number];

/** Ways to tell a theme in four times. */
const TALES: Record<StoryId, Array<Partial<Cell>>> = {
  dialogue: [{}, { ending: "question" }, {}, { ending: "answer" }],
  stairs: [{}, { shift: 1 }, { shift: 2 }, { ending: "answer" }],
  return: [{}, {}, { shift: 3 }, { ending: "answer" }],
  mirror: [{}, { mirror: true }, {}, { mirror: true, ending: "answer" }],
  breath: [{}, { rest: true }, { shift: 1 }, { ending: "answer" }],
  spiral: [{}, { backward: true }, { shift: 2 }, { backward: true, ending: "answer" }]
};

/** The same tale over any number of cells: twice over eight, told short over two. */
export function tell(story: StoryId, cells: number): Cell[] {
  const tale = TALES[story].map((cell): Cell => ({ shift: 0, ...cell }));
  if (cells < 4) return cells === 1 ? [tale[0]] : [...tale.slice(1, cells), tale[3]];
  const pause: Cell = { ...tale[3], ending: "question" };
  return Array.from({ length: cells }, (_, index) => (index % 4 === 3 && index < cells - 1 ? pause : tale[index % 4]));
}

export const dreamPath = (cells: number, random: Random): Cell[] => tell(pick([...STORIES], random), cells);

// ─── Wheel ───────────────────────────────────────────────────────────────

export const GROOVES = ["lullaby", "stroll", "dance", "gallop", "rain"] as const;
export type GrooveId = (typeof GROOVES)[number];

const STILL = { "4/4": "................", "3/4": "............", "6/8": "............" };
const groove = (meter: Meter, cascade: string, chords: string, bass: string, low: string, bright: string, grain: string, wood: string) =>
  readWheel(
    Object.fromEntries(
      Object.entries({ cascade, chords, bass, low, bright, grain, wood }).map(([id, text]) => [id, text || STILL[meter]])
    ) as Record<keyof Wheel, string>
  );

const TURNS: Record<Meter, Record<GrooveId, Wheel>> = {
  "4/4": {
    lullaby: groove("4/4", "0.2.3.4.5.4.3.2.", "", "0.......1.......", "X...............", "........x.......", "....x.......x...", ""),
    stroll: groove("4/4", "2...4...3...4...", "X.......X...x...", "0.......1.....3.", "X.......X.......", "....X.......X...", "x.x.x.x.x.x.x.x.", "......x........."),
    dance: groove("4/4", "2..4..3.2..4..3.", "X..x..X...x.x...", "0..0..1.0..0..3.", "X..x..X.X..x..x.", "....X.......X...", "X.x.x.x.X.x.x.xx", "x..x..x...x.x..."),
    gallop: groove("4/4", "2.342.342.342.34", "X.......X.......", "0.000.000.001.33", "X...X...X...X...", "....X.......X.xx", "x.xxx.xxx.xxx.xx", ""),
    rain: groove("4/4", "2345643234564323", "", "0.........1.....", "X.........x.....", "........x.......", "x...x...x...x...", "...x......x.....")
  },
  "3/4": {
    lullaby: groove("3/4", "0.2.3.4.3.2.", "", "0...........", "X...........", "", "....x...x...", ""),
    stroll: groove("3/4", "2...4...3...", "X...x...x...", "0.......1...", "X...........", "....x...x...", "x...x...x...", ""),
    dance: groove("3/4", "2.4.3.4.3.4.", "X...x.x.x...", "0.....0.1.3.", "X.....x.....", "....X...X...", "x.x.x.x.x.x.", "..x...x...x."),
    gallop: groove("3/4", "2.342.342.34", "X.....X.....", "0.0.0.0.1.3.", "X.....X.....", "....X...X.xx", "x.xxx.xxx.xx", ""),
    rain: groove("3/4", "234564543432", "", "0...........", "X...........", "........x...", "x...x...x...", "......x..x..")
  },
  "6/8": {
    lullaby: groove("6/8", "0.2.4.5.4.2.", "", "0.....1.....", "X...........", "......x.....", "x.....x.....", ""),
    stroll: groove("6/8", "2...4.3...4.", "X.....X.....", "0.....1...3.", "X.....x.....", "......X.....", "x...x.x...x.", ""),
    dance: groove("6/8", "2.4.5.4.5.6.", "X...x.X...x.", "0...0.1...3.", "X.....X...x.", "....x.....X.", "X.x.x.X.x.x.", "..x.....x..."),
    gallop: groove("6/8", "2.34.32.34.3", "X.x.x.X.x.x.", "0.0.0.1.1.3.", "X..x..X..x..", "......X...xx", "x.xx.xx.xx.x", ""),
    rain: groove("6/8", "234565432345", "", "0...........", "X.....x.....", "", "x.....x.....", "....x....x..")
  }
};

export const grooveIn = (meter: Meter, id: GrooveId): Wheel => structuredClone(TURNS[meter][id]);

/** The same number of pebbles on any ring, as far from each other as they can be. */
export function scatter(ring: RingId, count: number, meter: Meter, turn = 0): Ring {
  const bar = barOf(meter);
  let index = -1;
  return spread(count, bar, turn).map((hit, step) => {
    if (!hit) return null;
    index++;
    // A cascade climbs then falls back, a bass walks from its root to its fifth and leads on.
    if (ring === "cascade") return 2 + Math.round((1 - Math.abs((2 * index) / Math.max(1, count) - 1)) * Math.min(5, count - 1));
    if (ring === "bass") return index > 1 && index === count - 1 ? 3 : index % 2;
    return weightOf(meter, step) >= 0.3 ? 1 : 0;
  });
}

/** A known groove whose drums start to turn. */
export function dreamWheel(meter: Meter, random: Random): Wheel {
  const wheel = grooveIn(meter, pick([...GROOVES], random));
  const bar = barOf(meter);
  const ring = pick<keyof Wheel>(["wood", "bright", "grain"], random);
  return { ...wheel, [ring]: scatter(ring, 2 + Math.floor(random() * 4), meter, 2 * Math.floor(random() * (bar / 2))) };
}

// ─── Tide ────────────────────────────────────────────────────────────────

/** Heights of the tide, between 0 and 1, that make a piece worth listening to until its end. */
const SWELLS = [
  [0.3, 0.6, 1, 0.45],
  [0.2, 0.5, 0.75, 1],
  [0.5, 0.85, 0.35, 1],
  [0.35, 0.65, 0.5, 1, 0.3]
];

export function dreamTide(piece: Piece, random: Random): Block[] {
  const layers = layersOf(piece).length;
  const swell = pick(SWELLS, random);
  return swell.map((height, index) => ({
    // A second section, when there is one, comes third as it does in most songs.
    section: index === 2 ? Math.min(1, piece.sections.length - 1) : 0,
    level: Math.max(1, Math.round(height * layers))
  }));
}

/** Another section that answers the first: it starts away from home, higher and calmer, and leads back. */
export function contrast(piece: Piece, section: Section, random: Random): Section {
  const bars = section.chords.length;
  const chords = dreamJourney(piece.mode, bars, random, { from: "away", to: "tension" });
  const calm = [...RHYTHMS[piece.meter][section.span]].sort((a, b) => a.length - b.length).slice(1, 4);
  const line = turned(section, { shift: 2, mirror: true }, cellSize(piece, section)).map((note) => ({ ...note, step: within(note.step) }));
  const cells = bars / section.span;
  const path = tell(pick<StoryId>(["stairs", "return", "dialogue"], random), cells);
  return {
    ...section,
    chords,
    theme: dance(line, pick(calm, random)),
    path: path.map((cell, index) => (index === cells - 1 ? { ...cell, ending: "question" } : cell))
  };
}

// ─── All of them ─────────────────────────────────────────────────────────

/** A fresh idea for one gesture, which leaves the rest of the piece as it was. */
const IDEAS: Partial<Record<Gesture, (piece: Piece, section: number, random: Random) => Piece>> = {
  light: (piece, _section, random) => dreamLight(piece, random),
  journey: (piece, section, random) =>
    editSection(piece, section, ({ chords }) => ({
      chords: dreamJourney(piece.mode, chords.length, random, section > 0 ? { from: "away", to: "tension" } : {})
    })),
  theme: (piece, section, random) => editSection(piece, section, (each) => ({ theme: dreamTheme(piece, each, random) })),
  stars: (piece, section, random) => editSection(piece, section, ({ path }) => ({ path: dreamPath(path.length, random) })),
  wheel: (piece, _section, random) => ({ ...piece, wheel: dreamWheel(piece.meter, random) }),
  tide: (piece, _section, random) => ({ ...piece, tide: dreamTide(piece, random) })
};

export const canSurprise = (gesture: Gesture) => gesture in IDEAS;
export const surprise = (gesture: Gesture, piece: Piece, section: number, random: Random): Piece =>
  IDEAS[gesture]?.(piece, section, random) ?? piece;

/** Lets the light change while the second section sounds: only one note does, and the way home stays open. */
function shade(piece: Piece): Piece {
  const at = MODES.indexOf(piece.mode);
  const mode = MODES[at < 3 ? at + 1 : at - 1];
  const last = piece.sections[1].chords.at(-1)!;
  if (currentTo(mode, last, piece.sections[0].chords[0]) < 0.6) return piece;
  return { ...piece, tide: piece.tide.map((block) => (block.section === 1 ? { ...block, mode } : block)) };
}

/** Tries ideas until the ear has nothing left to ask of a gesture, or keeps the one that leaves it wanting the least. */
function please(gesture: Gesture, piece: Piece, section: number, idea: (piece: Piece) => Piece): Piece {
  const wants = (tried: Piece) => remarksOn(gesture, tried, section).filter(({ ok }) => !ok).length;
  let kept = piece;
  let left = wants(piece);
  for (let tries = 0; left > 0 && tries < 60; tries++) {
    const tried = idea(piece);
    const wanted = wants(tried);
    if (wanted < left) [kept, left] = [tried, wanted];
  }
  return kept;
}

/** Grows all that a piece still lacks around its theme. What already pleases the ear stays, and so does the theme once it has a shape. */
export function grow(piece: Piece, random: Random): Piece {
  const dream = (gesture: Gesture, section: number) => (from: Piece) => surprise(gesture, from, section, random);
  const flat = new Set(piece.sections[0].theme.map(({ step }) => step)).size < 2;
  let grown = flat ? please("theme", dream("theme", 0)(piece), 0, dream("theme", 0)) : piece;
  grown = please("journey", grown, 0, (from) => editSection(from, 0, (part) => ({ chords: follow(from, part) })));
  grown = please("journey", grown, 0, dream("journey", 0));
  grown = please("stars", grown, 0, dream("stars", 0));
  grown = please("wheel", grown, 0, dream("wheel", 0));
  for (const { id, on } of piece.parts) {
    if (!on && layersOf(grown).length < 4) grown = togglePart(grown, id);
  }
  if (grown.sections.length < 2) {
    grown = fit({ ...grown, sections: [...grown.sections, contrast(grown, grown.sections[0], random)] });
    grown = please("theme", grown, 1, (from) => editSection(from, 1, () => contrast(from, from.sections[0], random)));
    grown = please("theme", grown, 1, dream("theme", 1));
  }
  for (let section = 1; section < grown.sections.length; section++) {
    grown = please("journey", grown, section, dream("journey", section));
    grown = please("stars", grown, section, dream("stars", section));
  }
  grown = please("tide", grown, 0, (from) => shade({ ...from, tide: dreamTide(from, random) }));
  const short = (tried: Piece) => remarksOn("loop", tried, 0).some(({ id, ok }) => id === "length" && !ok);
  for (let passage = 0; short(grown) && grown.tide.length < LONGEST; passage += 2) grown = repeatPassage(grown, passage);
  return grown;
}
