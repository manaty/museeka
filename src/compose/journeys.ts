import {
  chordTones, isShady, isSlash, lightOf, mod, natural, sameChord, scaleOf, STEPS,
  type Chord, type ChordColor, type Mode
} from "./theory";

const RUB: Record<ChordColor, number> = { seventh: 0.08, ninth: 0.04, sus2: 0.03, sus4: 0.1 };

/** How much a chord wants to move on: 0 at home, close to 1 when it cannot stay. */
export function tensionOf(mode: Mode, chord: Chord): number {
  const notes = chordTones(mode, { ...chord, color: undefined }).map((semitones) => mod(semitones, 12));
  const home = chordTones(mode, { degree: 0 }).map((semitones) => mod(semitones, 12));
  const away = notes.filter((note) => !home.includes(note)).length / 3;
  // The notes a semitone from home pull the hardest, then the fourth; a note from another key surprises.
  const pull = (notes.includes(11) ? 0.3 : 0) + (notes.includes(1) ? 0.15 : 0) + (notes.includes(5) ? 0.08 : 0);
  const strange = notes.filter((note) => !scaleOf(mode).includes(note)).length * 0.07;
  const leaning = isSlash(mode, chord) ? 0.1 : 0;
  return Math.min(1, away * 0.5 + pull + strange + leaning + (chord.color ? RUB[chord.color] : 0));
}

export type Island = { chord: Chord; light: number; tension: number; far: boolean };

const major = (degree: number, root: number): Chord => ({ degree, borrowed: { root, major: true } });
const minor = (degree: number, root: number): Chord => ({ degree, borrowed: { root, major: false } });

const FLAT_SEVEN = major(6, 10);
const FLAT_SIX = major(5, 8);
const FOUR = major(3, 5);
const FOUR_MINOR = minor(3, 5);
const FIVE = major(4, 7);

/** Chords of other keys that sound like far-off lands rather than wrong notes. */
const FAR = {
  bright: [FLAT_SEVEN, FLAT_SIX, FOUR_MINOR, FOUR, major(1, 2), major(2, 4)],
  shady: [FIVE, FOUR, FLAT_SIX, major(1, 1), major(0, 0)]
};

/** Every chord within reach: seven from the scale, a few from further away, and those a journey already goes through. */
export function islandsOf(mode: Mode, visited: Chord[] = []): Island[] {
  const near = Array.from({ length: STEPS }, (_, degree): Chord => ({ degree }));
  const far = [...FAR[isShady(mode) ? "shady" : "bright"], ...visited.map(({ color: _color, ...chord }) => chord)].filter(
    (chord, index, all) => natural(mode, chord).borrowed && all.findIndex((each) => sameChord(each, chord)) === index
  );
  return [...near, ...far].map((chord) => ({
    chord,
    light: lightOf(mode, chord),
    tension: tensionOf(mode, chord),
    far: Boolean(chord.borrowed)
  }));
}

/** The chord the music comes back to: the first of its scale, or its brighter twin when the music prefers it, as the blues does. */
export function homeAmong(mode: Mode, visited: Chord[]): Chord {
  const homes = visited.map((chord) => natural(mode, chord)).filter(({ degree }) => degree === 0);
  const strangers = homes.filter(({ borrowed }) => borrowed);
  return strangers.length > homes.length / 2 ? strangers[0] : { degree: 0 };
}

/** Pull of each move of the bass, by steps of the scale: a falling fifth carries the furthest. */
const MOVES = [0.3, 0.6, 0.25, 1, 0.45, 0.6, 0.4];

/** How naturally one chord flows into another. */
export function currentTo(mode: Mode, before: Chord, after: Chord): number {
  const [from, to] = [natural(mode, before), natural(mode, after)];
  if (sameChord(from, to)) return 0;
  const move = MOVES[mod(to.degree - from.degree, STEPS)];
  const goesHome = to.degree === 0 && !to.borrowed;
  const notes = chordTones(mode, from).map((semitones) => mod(semitones, 12));
  // The note just below home always falls into it.
  const release = !goesHome ? 0 : notes.includes(11) ? 0.8 : from.degree === 6 || from.degree === 3 ? 0.35 : 0;
  const builds = to.degree === 4 ? 0.2 : 0;
  const strange = to.borrowed && !from.borrowed ? 0.3 : 0;
  return Math.max(0.05, move + release + builds - strange - (isSlash(mode, to) ? 0.3 : 0) - (to.degree === 2 ? 0.1 : 0));
}

export const JOURNEYS = [
  "friends", "canon", "ballad", "dawn", "memory", "victory", "wonder", "tale",
  "epic", "andalusian", "night", "legend", "quest", "lament", "secret"
] as const;
export type JourneyId = (typeof JOURNEYS)[number];

const path = (...degrees: number[]): Chord[] => degrees.map((degree) => ({ degree }));

const ROUTES: Record<JourneyId, { shady: boolean; chords: Chord[] }> = {
  friends: { shady: false, chords: path(0, 4, 5, 3) },
  canon: { shady: false, chords: path(0, 4, 5, 2, 3, 0, 3, 4) },
  ballad: { shady: false, chords: path(0, 5, 3, 4) },
  dawn: { shady: false, chords: path(0, 2, 5, 3) },
  memory: { shady: false, chords: [...path(0, 2), FOUR, FOUR_MINOR] },
  victory: { shady: false, chords: [{ degree: 0 }, FLAT_SIX, FLAT_SEVEN, { degree: 0 }] },
  wonder: { shady: false, chords: [{ degree: 0 }, major(1, 2), FOUR, { degree: 0 }] },
  tale: { shady: false, chords: [{ degree: 0 }, FLAT_SEVEN, FOUR, { degree: 0 }] },
  epic: { shady: true, chords: path(0, 5, 2, 6) },
  andalusian: { shady: true, chords: [...path(0, 6, 5), FIVE] },
  night: { shady: true, chords: [...path(0, 3, 5), FIVE] },
  legend: { shady: true, chords: [{ degree: 0 }, FOUR, { degree: 6 }, { degree: 0 }] },
  quest: { shady: true, chords: path(5, 6, 0, 0) },
  lament: { shady: true, chords: path(0, 4, 5, 3) },
  secret: { shady: true, chords: [{ degree: 0 }, major(1, 1), { degree: 0 }, FIVE] }
};

/** Well-trodden routes that suit a light. */
export const journeysIn = (mode: Mode): Array<{ id: JourneyId; chords: Chord[] }> =>
  JOURNEYS.filter((id) => ROUTES[id].shady === isShady(mode)).map((id) => ({
    id,
    chords: ROUTES[id].chords.map((chord) => natural(mode, chord))
  }));
