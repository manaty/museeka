import { describe, expect, it } from "vitest";
import { GESTURES, remarksOn, wishesOf } from "../../src/compose/advice";
import { layered, withEnd } from "../../src/compose/game";
import { grow } from "../../src/compose/inspire";
import { perform, rehearse, type Sound } from "../../src/compose/perform";
import { fit, layersOf, readPiece, setMode, WORLDS, type Piece } from "../../src/compose/piece";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { climb, mod, MODES, scaleOf } from "../../src/compose/theory";
import { bringBack, during } from "../../src/compose/tide";
import { CHOICES } from "../../src/compose/voices";
import { HOMES, moveTo, worldOf } from "../../src/compose/worlds";
import { createSeededRandom } from "../../src/generation/random";

const pieces = SCENES.map((id) => startPiece(id, id));
/** The first section twice: in the light of the piece, then in another. */
const twice = (mode: Piece["mode"]): Piece => ({ ...startPiece("blank", "Test"), tide: [{ section: 0, level: 6 }, { section: 0, level: 6, mode }] });

describe("The light of a passage", () => {
  it("colours that passage alone", () => {
    const piece = twice("minor");
    const { sounds, length } = perform(piece);
    const heard = (from: number) => new Set(sounds.filter(({ part, at }) => part === "pad" && at >= from && at < from + length / 2).map(({ midi }) => mod(midi - piece.tonic, 12)));
    expect(heard(0)).toEqual(new Set([0, 4, 7]));
    expect(heard(length / 2)).toEqual(new Set([0, 3, 7]));
  });

  it("sounds the same alone and within the piece", () => {
    const piece = startPiece("ocean", "Ocean");
    const passage = piece.tide.findIndex(({ mode }) => mode);
    const chords = (sounds: Sound[]) => sounds.filter(({ part }) => part === "pad").map(({ midi }) => midi);
    const alone = chords(rehearse(during(piece, passage), piece.tide[passage].section).sounds);
    expect(chords(perform({ ...piece, tide: [{ ...piece.tide[passage], level: 6 }] }).sounds)).toEqual(alone);
    expect(chords(rehearse(piece, piece.tide[passage].section).sounds)).not.toEqual(alone);
  });

  it("takes a change home without touching the others", () => {
    const piece = twice("dorian");
    const lit = during(piece, 1);
    expect(lit.mode).toBe("dorian");
    // Another light for this passage: the piece keeps its own, and its chords as they were written.
    const far = { degree: 3, borrowed: { root: 5, major: true } };
    const written = { ...piece, sections: [{ ...piece.sections[0], chords: [{ degree: 0 }, far, far, { degree: 0 }] }] };
    const moved = bringBack(written, 1, { ...setMode(during(written, 1), "phrygian"), tempo: 72 });
    expect(moved).toMatchObject({ mode: "major", tempo: 72, tide: [{ section: 0 }, { section: 0, mode: "phrygian" }] });
    expect(moved.sections).toEqual(written.sections);
    // Anything else changes the piece, but not its light.
    expect(bringBack(piece, 1, { ...lit, tonic: 5 })).toEqual({ ...piece, tonic: 5 });
    expect(bringBack(piece, 0, setMode(piece, "minor"))).toEqual(setMode(piece, "minor"));
  });

  it("stays in the layers of a game, and to the very end", () => {
    const piece = twice("minor");
    expect(layered(piece).tide.map(({ mode }) => mode)).toEqual([undefined, "minor"]);
    const last = withEnd(piece).sounds.filter(({ part, at }) => part === "pad" && at >= perform(piece).length);
    expect(new Set(last.map(({ midi }) => mod(midi - piece.tonic, 12)))).toEqual(new Set([0, 3, 7]));
  });

  it("survives being saved, and a light nobody knows is refused", () => {
    const piece = twice("lydian");
    expect(readPiece(JSON.parse(JSON.stringify(piece)))).toEqual(piece);
    expect(readPiece({ ...piece, tide: [{ section: 0, level: 6, mode: "neon" }] })).toBeNull();
  });
});

describe("Worlds", () => {
  it("each have a band, and welcome any piece without changing its notes", () => {
    for (const world of WORLDS) {
      expect(startPiece(HOMES[world], "").world).toBe(world);
      for (const piece of pieces) {
        const moved = moveTo(piece, world);
        expect(readPiece(moved)).toEqual(moved);
        expect(worldOf(moved)).toBe(world);
        for (const { id, voice } of moved.parts) expect(CHOICES[id]).toContain(voice);
        expect({ ...moved, world: piece.world, parts: piece.parts }).toEqual(piece);
        expect(layersOf(moved).map(({ id }) => id)).toEqual(layersOf(piece).map(({ id }) => id));
      }
    }
  });

  it("do not all sound alike", () => {
    const bands = WORLDS.map((world) => moveTo(pieces[0], world).parts.map(({ voice }) => voice).join());
    expect(new Set(bands).size).toBe(WORLDS.length);
  });

  it("let a piece from a world of tomorrow open", () => {
    const opened = readPiece({ ...pieces[0], world: "volcano" })!;
    expect(opened.sections).toEqual(pieces[0].sections);
    expect(worldOf(opened)).toBe("ocean");
  });
});

describe("Growing the rest of a piece", () => {
  /** Nothing but a theme. */
  const bare = (piece: Piece): Piece => {
    const [first] = piece.sections;
    const { wheel } = startPiece("blank", "");
    return fit({ ...piece, wheel, tide: [{ section: 0, level: 6 }], sections: [{ ...first, chords: first.chords.map(() => ({ degree: 0 })), path: first.path.map(() => ({ shift: 0 })) }] });
  };

  it("gives the ear all it wants around a theme, which stays as it was drawn", () => {
    for (const piece of pieces) {
      for (let seed = 0; seed < 4; seed++) {
        const start = bare(piece);
        const grown = grow(start, createSeededRandom(seed));
        expect(readPiece(grown), piece.name).toEqual(grown);
        if (piece.name !== "blank") expect(grown.sections[0].theme).toEqual(start.sections[0].theme);
        for (const gesture of GESTURES) {
          if (gesture === "theme") continue;
          grown.sections.forEach((_, section) => expect(remarksOn(gesture, grown, section).filter(({ ok }) => !ok), `${piece.name} ${seed} ${gesture}`).toEqual([]));
        }
      }
    }
  });

  it("draws a theme where there was only a flat line", () => {
    const grown = grow(startPiece("blank", ""), createSeededRandom(3));
    expect(new Set(grown.sections[0].theme.map(({ step }) => step)).size).toBeGreaterThan(2);
    expect(wishesOf(grown)).toEqual([]);
  });

  it("leaves alone a piece that lacks nothing", () => {
    for (const piece of pieces) {
      if (wishesOf(piece).every((gesture) => gesture === "theme")) expect(grow(piece, createSeededRandom(1))).toEqual(piece);
    }
  });

  it("only borrows a light that is one note away, and never the way home", () => {
    for (let seed = 0; seed < 30; seed++) {
      const grown = grow(bare(pieces[seed % pieces.length]), createSeededRandom(seed));
      for (const { mode } of grown.tide) {
        if (!mode) continue;
        const moved = [0, 1, 2, 3, 4, 5, 6].filter((step) => climb(scaleOf(mode), step) !== climb(scaleOf(grown.mode), step));
        expect(moved).toHaveLength(1);
        expect(MODES).toContain(mode);
      }
    }
  });
});
