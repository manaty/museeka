import { describe, expect, it } from "vitest";
import { exerciseOf } from "../../src/compose/exercises";
import { childrenOf, dress, FACETS, GENRES, outfitOf, PARENTS, type FacetId, type GenreId, type Outfit } from "../../src/compose/genres";
import { melodyOf } from "../../src/compose/melody";
import { perform } from "../../src/compose/perform";
import { layersOf, readPiece, type Piece } from "../../src/compose/piece";
import { mod, natural, scaleOf } from "../../src/compose/theory";
import { nameOf, spotsIn } from "../../src/studio/compose/chart";

const PLAIN = outfitOf("chant", []);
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

  it("dresses the tune in any mix of facets, and it always plays", () => {
    const choices: Array<GenreId | null> = [null, ...GENRES];
    for (const beat of choices) {
      for (const chords of choices) {
        for (const [phrase, band] of [[beat, chords], [chords, beat], [null, "house"], ["bossa", null]] as const) {
          const piece = dress({ beat, chords, phrase, band }, "test");
          expect(readPiece(JSON.parse(JSON.stringify(piece))), JSON.stringify({ beat, chords, phrase, band })).toEqual(piece);
          expect(melodyOf(piece, piece.sections[0]).length, JSON.stringify({ beat, chords, phrase, band })).toBeGreaterThanOrEqual(4);
        }
      }
    }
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

  it("never loses the tune: the same seven syllables open every genre that speaks its first line", () => {
    const scale = scaleOf("major");
    for (const genre of GENRES.filter((id) => id !== "blues" && id !== "chant")) {
      const { theme } = dress(outfitOf(genre), "test").sections[0];
      const line = theme.map(({ step }) => step).filter((step, index, all) => step !== all[index - 1]);
      // Do, then Sol above it, in one order or the other, are the first two heights everyone knows.
      expect(line[0], genre).toBe(0);
      expect(line.map((step) => mod(step, scale.length)), genre).toContain(4);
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
});
