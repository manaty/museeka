import { describe, expect, it } from "vitest";
import { exerciseOf } from "../../src/compose/exercises";
import { childrenOf, dress, FACETS, GENRES, openingOf, outfitOf, PARENTS, readChords, type FacetId, type GenreId, type Outfit } from "../../src/compose/genres";
import { melodyOf } from "../../src/compose/melody";
import { readRing } from "../../src/compose/notation";
import { DRUMS, perform, type Sound } from "../../src/compose/perform";
import { editSection, layersOf, readPiece, type Piece, type RingId } from "../../src/compose/piece";
import { barOf } from "../../src/compose/rhythm";
import { mod, natural, sameChord, STEPS } from "../../src/compose/theory";
import { CHOICES } from "../../src/compose/voices";
import { nameOf, spotsIn } from "../../src/studio/compose/chart";

/** What is heard, by whom, and how fast. */
const heard = (piece: Piece) => ({
  tempo: piece.tempo,
  meter: piece.meter,
  sounds: perform(piece).sounds.map((sound) => ({ ...sound, voice: piece.parts.find(({ id }) => id === sound.part)!.voice }))
});

describe("The river of genres", () => {
  it("runs from the oldest to the youngest, out of two springs", () => {
    for (const genre of GENRES) for (const parent of PARENTS[genre]) expect(GENRES.indexOf(parent)).toBeLessThan(GENRES.indexOf(genre));
    expect(GENRES.filter((genre) => PARENTS[genre].length === 0)).toEqual(["chant", "ewe"]);
    expect(GENRES.flatMap((genre) => childrenOf(genre)).sort()).toEqual(GENRES.flatMap((genre) => PARENTS[genre].map(() => genre)).sort());
  });

  /** The plain tune, then each genre. */
  const all: Array<GenreId | null> = [null, ...GENRES];
  /** Twice a number, in a world of sixteen where adding is `^`: whatever two facets one looks at, every choice of one meets every choice of the other. */
  const twice = (index: number) => ((index << 1) ^ (index & 8 ? 19 : 0)) & 15;
  const mixes = all.flatMap((beat, a) => all.map((chords, b): Outfit => ({ beat, chords, phrase: all[a ^ b], band: all[a ^ twice(b)] })));

  it("dresses the tune in any mix of facets, and it always plays from the first bar to the last", () => {
    for (const [one, other] of [["beat", "phrase"], ["beat", "band"], ["chords", "phrase"], ["chords", "band"], ["phrase", "band"]] as const) {
      expect(new Set(mixes.map((outfit) => `${outfit[one]} ${outfit[other]}`)).size, `${one} and ${other}`).toBe(256);
    }
    for (const outfit of mixes) {
      const [piece, name] = [dress(outfit, "test"), JSON.stringify(outfit)];
      expect(readPiece(JSON.parse(JSON.stringify(piece))), name).toEqual(piece);
      expect(melodyOf(piece, piece.sections[0]).length, name).toBeGreaterThanOrEqual(4);
      const [{ sounds, length }, bar] = [perform(piece), barOf(piece.meter)];
      for (const { at, length: lasts, midi } of sounds) expect(at >= 0 && at < length && lasts > 0 && midi >= 21 && midi <= 108, name).toBe(true);
      for (let start = 0; start < length; start += bar) expect(sounds.some(({ at, length: lasts }) => at < start + bar && at + lasts > start), `${name}, bar ${start / bar + 1}`).toBe(true);
    }
  });

  it("only calls instruments that the composer can show", () => {
    for (const outfit of mixes) for (const { id, voice } of dress(outfit, "test").parts) expect(CHOICES[id], `${outfit.band}, ${id}`).toContain(voice);
  });

  /** What a facet is known by, whatever the other three are. */
  const MARKS: Record<FacetId, (piece: Piece) => unknown> = {
    beat: ({ meter, tempo, wheel, swing }) => ({ meter, tempo, wheel, swing }),
    chords: ({ mode, sections, tide }) => ({ mode, chords: sections.map(({ chords }) => chords), order: tide.map(({ section }) => section) }),
    // The chords say in which order the lines come: only the first one is the same everywhere.
    phrase: ({ sections: [{ theme }], counter, blue }) => ({ theme, counter, blue }),
    band: ({ parts }) => parts.map(({ id, voice, volume }) => ({ id, voice, volume }))
  };

  it.each(GENRES)("%s: each facet can be heard, and leaves the three others alone", (genre) => {
    const wearing = (...facets: FacetId[]) => dress(outfitOf(genre, facets), "test");
    for (const facet of FACETS) {
      const others = FACETS.filter((each) => each !== facet);
      expect(heard(wearing(...others)), `${facet} off`).not.toEqual(heard(wearing(...FACETS)));
      expect(heard(wearing(facet)), `${facet} alone`).not.toEqual(heard(wearing()));
      // The beat says how many bars a line lasts: the others are only compared over the same one.
      for (const beat of facet === "beat" ? [[]] : [[], ["beat"] as const]) {
        expect(MARKS[facet](wearing(facet, ...others.filter((each) => each !== "beat"), ...beat)), facet).toEqual(MARKS[facet](wearing(facet, ...beat)));
        expect(MARKS[facet](wearing(...others.filter((each) => each !== "beat"), ...beat)), facet).toEqual(MARKS[facet](wearing(...beat)));
      }
    }
  });

  it.each(GENRES)("%s: never loses the tune, whose seven syllables come in their order", (genre) => {
    const piece = dress(outfitOf(genre), "test");
    const sung = melodyOf(piece, piece.sections[0]).map(({ step }) => mod(step, STEPS));
    let from = 0;
    for (const syllable of [0, 0, 4, 4, 5, 5, 4]) {
      const at = sung.indexOf(syllable, from);
      expect(at, `${syllable} in ${sung.join(" ")}`).toBeGreaterThanOrEqual(0);
      from = at + 1;
    }
  });
});

/** What the texts of a genre say, checked in what is heard. */
describe("A genre keeps its word", () => {
  /** Its opening, which no drum has to announce. */
  const played = (genre: GenreId) => {
    const piece = openingOf(dress(outfitOf(genre), "test"));
    const { sounds, length } = perform(piece);
    return { piece, sounds, bars: Array.from({ length: length / barOf(piece.meter) }, (_, index) => index * barOf(piece.meter)) };
  };
  /** Whether something sounds between two moments. */
  const during = (sounds: Sound[], from: number, to: number) => sounds.some(({ at, length }) => at < to - 0.01 && at + length > from + 0.01);
  const of = (sounds: Sound[], ...parts: string[]) => sounds.filter(({ part }) => parts.includes(part));
  const struck = (sounds: Sound[], midi: number) => sounds.filter((sound) => sound.part === "drums" && sound.midi === midi).map(({ at }) => at);

  it("reggae leaves the first beat empty, strikes once on the third, with the guitar in between", () => {
    const { sounds, bars } = played("reggae");
    for (const bar of bars) expect(during([...of(sounds, "bass", "pad", "melody"), ...sounds.filter(({ midi, part }) => part === "drums" && midi !== DRUMS.grain)], bar, bar + 4), `bar ${bar / 16 + 1}`).toBe(false);
    for (const drum of [DRUMS.low, DRUMS.bright]) expect(struck(sounds, drum)).toEqual(bars.map((bar) => bar + 8));
    expect([...new Set(of(sounds, "pad").map(({ at }) => at % 16))]).toEqual([4, 12]);
    // A stroke, not a chord that is held.
    for (const { length } of of(sounds, "pad")) expect(length).toBeLessThan(2);
  });

  it("funk meets on the one, then leaves the second beat to the drums", () => {
    const { sounds, bars } = played("funk");
    for (const bar of bars) {
      for (const part of ["bass", "pad", "melody", "drums"]) expect(of(sounds, part).some(({ at }) => at === bar), `${part}, bar ${bar / 16 + 1}`).toBe(true);
      expect(during(of(sounds, "bass"), bar + 4, bar + 8)).toBe(false);
    }
  });

  it("bossa nova sings between the beats, never on them", () => {
    const { sounds } = played("bossa");
    for (const { at } of of(sounds, "melody")) expect(at % 4).not.toBe(0);
  });

  it("a console only has two square waves, a triangle and its noise", () => {
    const { piece } = played("chiptune");
    expect(layersOf(piece).map(({ voice }) => voice).sort()).toEqual(["chip", "chip", "chipbass", "retro"]);
    for (const { at } of of(perform(piece).sounds, "cascade")) expect(Number.isInteger(at)).toBe(true);
  });

  it("the blues says its three lines in twelve bars, in Kingston too", () => {
    for (const outfit of [outfitOf("blues"), { beat: "reggae", chords: "blues", phrase: "blues", band: "reggae" } satisfies Outfit]) {
      expect(dress(outfit, "test").sections.map(({ chords }) => chords.length)).toEqual([4, 4, 4]);
    }
  });
});

describe("The sea chart of a genre", () => {
  it.each(GENRES)("%s: every chord has one island, in sight and apart from the others", (genre) => {
    const { mode, sections } = dress(outfitOf(genre), "test");
    const chords = sections.flatMap(({ chords }) => chords);
    for (const { size, ...frame } of [{ size: 38, left: 40, right: 900, top: 60, bottom: 700 }, { size: 21, left: 16, right: 374, top: 20, bottom: 380 }]) {
      const spots = spotsIn(mode, size, frame, chords);
      const ids = spots.map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const chord of chords) expect(ids).toContain(nameOf(natural(mode, chord)));
      for (const [index, { x, y }] of spots.entries()) {
        expect(x - size).toBeGreaterThanOrEqual(frame.left - 0.01);
        expect(x + size).toBeLessThanOrEqual(frame.right + 0.01);
        expect(y - size).toBeGreaterThanOrEqual(frame.top - 0.01);
        expect(y + size).toBeLessThanOrEqual(frame.bottom + 0.01);
        for (const other of spots.slice(index + 1)) expect(Math.hypot(x - other.x, y - other.y), `${ids[index]} and ${other.id}`).toBeGreaterThan(size * 2);
      }
    }
  });

  it("puts the house where the music comes back to: on the bright chord of the blues, not on its shadow", () => {
    const frame = { left: 40, right: 900, top: 60, bottom: 700 };
    const homes = (piece: Piece) => spotsIn(piece.mode, 38, frame, piece.sections.flatMap(({ chords }) => chords)).flatMap(({ id, home }) => (home ? [id] : []));
    for (const genre of GENRES) expect(homes(dress(outfitOf(genre), "test")), genre).toEqual([genre === "blues" ? "0-0-true" : "0"]);
    expect(homes(exerciseOf("blues").start)).toEqual(["0-0-true"]);
    // A dark piece that ends in the light still lives in the dark.
    expect(homes({ ...dress(outfitOf("hiphop"), "test"), sections: [{ chords: [{ degree: 0 }, { degree: 0, borrowed: { root: 0, major: true } }], span: 1, theme: [], path: [{ shift: 0 }] }] })).toEqual(["0"]);
  });
});

describe("The exercise of each genre", () => {
  it.each(GENRES)("%s: something is missing at the start, and nothing once the genre is whole", (genre) => {
    const { model, start, goals } = exerciseOf(genre);
    expect(readPiece(JSON.parse(JSON.stringify(start)))).toEqual(start);
    expect(readPiece(JSON.parse(JSON.stringify(model)))).toEqual(model);
    expect(Object.values(goals).every((met) => met(model)), "the model").toBe(true);
    expect(Object.values(goals).every((met) => met(start)), "the start").toBe(false);
    expect(heard(start)).not.toEqual(heard(model));
    expect(layersOf(start)).toEqual(layersOf(model));
  });

  /** The stars of an exercise that are lit. */
  const lit = (genre: GenreId, piece: Piece) => Object.entries(exerciseOf(genre).goals).flatMap(([goal, met]) => (met(piece) ? [goal] : []));
  const lay = (piece: Piece, rings: Partial<Record<RingId, string>>): Piece => ({ ...piece, wheel: { ...piece.wheel, ...Object.fromEntries(Object.entries(rings).map(([ring, text]) => [ring, readRing(text)])) } });

  it("lights the stars of the reggae one by one, and waits for the snare to leave its old place", () => {
    const { start } = exerciseOf("reggae");
    expect(lit("reggae", start)).toEqual([]);
    const empty = lay(start, { low: "........X.......", chords: "....X...X...X..." });
    expect(lit("reggae", empty)).toEqual(["empty"]);
    const drop = lay(empty, { bright: "........X......." });
    expect(lit("reggae", drop)).toEqual(["empty", "drop"]);
    expect(lit("reggae", lay(drop, { chords: "....X.......X..." }))).toEqual(["empty", "drop", "skank"]);
  });

  it("only takes the chords that the blues names, not their shadows", () => {
    const { start, model } = exerciseOf("blues");
    const from = (piece: Piece, section: number, figure: string) =>
      editSection(piece, section, ({ chords }) => ({ chords: chords.map((chord, index) => (index ? chord : readChords(piece.mode, figure)[0])) }));
    expect(lit("blues", from(from(start, 1, "IV"), 2, "V"))).toEqual(["four", "five", "home"]);
    expect(lit("blues", from(from(start, 1, "IV"), 2, "v"))).toEqual(["four", "home"]);
    // Home is the chord it starts from, wherever the scale would put it.
    for (const { chords } of model.sections.slice(1)) expect(sameChord(chords[2], model.sections[0].chords[0])).toBe(true);
    expect(lit("blues", editSection(start, 1, ({ chords }) => ({ chords: chords.map((chord, index) => (index === 2 ? { degree: 0 } : chord)) })))).toEqual([]);
  });

  it("knows the figure of Alberti on either half of the wheel", () => {
    const { start } = exerciseOf("classical");
    for (const cascade of ["2.4.3.4.3.3.3.3.", "3.3.3.3.2.4.3.4."]) expect(lit("classical", lay(start, { cascade }))).toEqual(["figure"]);
    expect(lit("classical", lay(start, { cascade: "2.4.3.4.2.4.3.4." }))).toEqual(["figure", "again"]);
  });
});
