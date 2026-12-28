import { currentTo, tensionOf } from "./journeys";
import { melodyOf } from "./melody";
import { secondsOf } from "./perform";
import { DRUM_RINGS, layersOf, RINGS, type Piece } from "./piece";
import { barOf } from "./rhythm";
import { natural, sameChord, type Chord, type Mode } from "./theory";
import { hopsOf } from "./theme";
import { during, firstOf, litFor } from "./tide";

/** The seven gestures that make a piece, in order. */
export const GESTURES = ["light", "journey", "theme", "stars", "wheel", "tide", "loop"] as const;
export type Gesture = (typeof GESTURES)[number];

/** Something the ear notices, true or not yet. */
export type Remark = { id: string; ok: boolean };

/** Whether two chords are one and the same in a light, wherever they come from. */
const alike = (mode: Mode, a: Chord, b: Chord) => sameChord(natural(mode, a), natural(mode, b));

/** Whether a chord can be followed by the first of the piece and sound like a way home. */
const returns = ({ mode, sections, tide }: Piece, chord: Chord) => {
  const home = sections[tide[0].section].chords[0];
  return alike(mode, chord, home) || currentTo(mode, chord, home) >= 0.6;
};

/** What makes each gesture work, read from the piece itself. `section` is the one being written. */
const READINGS: Record<Gesture, (piece: Piece, section: number) => Record<string, boolean>> = {
  light: () => ({}),

  journey(piece, section) {
    const { mode, sections } = piece;
    const { chords } = sections[section];
    const home = sections[0].chords[0];
    return {
      ...(section === 0 ? { home: alike(mode, chords[0], { degree: 0 }) } : { elsewhere: !alike(mode, chords[0], home) }),
      away: chords.some((chord) => tensionOf(mode, chord) >= 0.5),
      back: returns(piece, chords[chords.length - 1])
    };
  },

  theme(piece, section) {
    const { theme, chords } = piece.sections[section];
    const bar = barOf(piece.meter);
    const steps = theme.map(({ step }) => step);
    const [low, top] = [Math.min(...steps), Math.max(...steps)];
    const once = (height: number) => steps.filter((step) => step === height).length === 1;
    const valley = steps[0] === top && steps[steps.length - 1] === top;
    const sung = hopsOf(melodyOf(piece, piece.sections[section]), chords.length * bar);
    return {
      summit: once(valley ? low : top),
      reach: steps.length > 0 && top - low <= 7,
      breath: sung.some(({ length, step }) => step === null || length >= bar / 2)
    };
  },

  stars(piece, section) {
    const { path } = piece.sections[section];
    const kept = path.filter(({ mirror, backward, own, rest }) => !mirror && !backward && !own && !rest);
    const changed = path.filter(({ shift, mirror, backward, own, ending }) => shift || mirror || backward || own || ending);
    return { known: kept.length >= path.length / 2, change: changed.length > 0, ending: Boolean(path[path.length - 1].ending) };
  },

  wheel(piece) {
    const rings = RINGS.map((id) => piece.wheel[id].filter((lane) => lane !== null).length).filter(Boolean);
    const struck = piece.wheel.low.map((_, step) => ["bass" as const, ...DRUM_RINGS].filter((id) => piece.wheel[id][step] !== null).length);
    return {
      ground: piece.wheel.bass[0] !== null || piece.wheel.low[0] !== null,
      shapes: new Set(rings).size >= 3,
      air: struck.filter((hits) => hits < 2).length >= struck.length / 3
    };
  },

  tide({ tide, sections }) {
    const levels = tide.map(({ level }) => level);
    return {
      swell: new Set(levels).size >= 3,
      patience: levels[0] < Math.max(...levels),
      contrast: sections.length > 1 && new Set(tide.map(({ section }) => section)).size > 1
    };
  },

  loop(piece) {
    const { tide, sections } = piece;
    return {
      length: secondsOf(piece) >= 25,
      layers: layersOf(piece).length >= 4,
      seam: returns(during(piece, tide.length - 1), sections[tide[tide.length - 1].section].chords.at(-1)!)
    };
  }
};

export const remarksOn = (gesture: Gesture, piece: Piece, section: number): Remark[] =>
  Object.entries(READINGS[gesture](piece, section)).map(([id, ok]) => ({ id, ok }));

/** The gestures each section is written with. The others are made once for the whole piece. */
const BY_SECTION = new Set<Gesture>(["journey", "theme", "stars"]);
/** What the ear looks for, and the first passage where it does, or -1 for a section nobody hears. */
export type Wish = { gesture: Gesture; section: number; passage: number; id: string };
/** All that is looked for in a piece, granted or not, in the order of the gestures. Each section is judged in the light where it is first heard. */
export const hopesOf = (piece: Piece): Array<Wish & Remark> =>
  GESTURES.flatMap((gesture) => {
    const hopes = (lit: Piece, section: number, passage: number) => remarksOn(gesture, lit, section).map((remark) => ({ gesture, section, passage, ...remark }));
    if (!BY_SECTION.has(gesture)) return hopes(piece, 0, 0);
    return piece.sections.flatMap((_, section) => hopes(litFor(piece, section), section, firstOf(piece, section)));
  });
/** What the ear still wants of a piece. */
export const wishesOf = (piece: Piece): Wish[] => hopesOf(piece).flatMap(({ ok, ...wish }) => (ok ? [] : [wish]));
