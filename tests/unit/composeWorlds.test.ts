import { describe, expect, it } from "vitest";
import { GESTURES, remarksOn, wishesOf } from "../../src/compose/advice";
import { layered, withEnd } from "../../src/compose/game";
import { grow, scatter } from "../../src/compose/inspire";
import { perform, rehearse, secondsOf, type Sound } from "../../src/compose/perform";
import { editSection, fit, layersOf, readPiece, RINGS, setMeter, WORLDS, type Piece } from "../../src/compose/piece";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { climb, mod, MODES, scaleOf } from "../../src/compose/theory";
import { bringBack, during, removePassage } from "../../src/compose/tide";
import { CHOICES } from "../../src/compose/voices";
import { HOMES, moveTo, worldOf } from "../../src/compose/worlds";
import { createSeededRandom } from "../../src/generation/random";

const pieces = SCENES.map((id) => startPiece(id, id));
/** The first section twice: in the light of the piece, then in another. */
const twice = (mode: Piece["mode"]): Piece => ({ ...startPiece("blank", "Test"), tide: [{ section: 0, level: 6 }, { section: 0, level: 6, mode }] });

describe("What the ear still wants", () => {
  const lights = pieces.flatMap((piece) => MODES.map((mode): Piece => ({ ...piece, tide: piece.tide.map((block) => (block.section === 1 ? { ...block, mode } : block)) })));

  it("is judged in the light where each section is first heard, as whoever goes there sees it", () => {
    for (const piece of lights) {
      const wishes = wishesOf(piece);
      for (const gesture of ["journey", "theme", "stars"] as const) {
        piece.tide.forEach(({ section }, passage) => {
          if (piece.tide.findIndex((block) => block.section === section) !== passage) return;
          const missing = remarksOn(gesture, during(piece, passage), section).filter(({ ok }) => !ok).map(({ id }) => ({ gesture, section, passage, id }));
          expect(wishes.filter((wish) => wish.gesture === gesture && wish.section === section), `${piece.name} ${gesture}`).toEqual(missing);
        });
      }
    }
  });

  it("can all be granted, whatever the light of the second section", () => {
    lights.forEach((piece, seed) => {
      const start = editSection(piece, 1, ({ chords }) => ({ chords: chords.map(() => ({ degree: 0 })) }));
      const wishes = wishesOf(grow(start, createSeededRandom(seed)));
      expect(wishes.filter(({ gesture }) => gesture !== "theme"), `${piece.name} ${seed}`).toEqual([]);
    });
  });

  it("can all be granted, whatever the light a piece begins in, and whichever part it begins with", () => {
    const starts = pieces.flatMap((piece) =>
      MODES.flatMap((mode) =>
        piece.sections.flatMap((_, section): Piece[] => {
          const [first, ...rest] = piece.tide;
          return [{ ...piece, mode, tide: [{ ...first, section }, ...rest] }, { ...piece, tide: [{ ...first, section, mode }, ...rest] }];
        })
      )
    );
    starts.forEach((piece, seed) => {
      const wishes = wishesOf(grow(fit(piece), createSeededRandom(seed)));
      expect(wishes.filter(({ gesture }) => gesture !== "theme"), `${piece.name} ${piece.mode} ${JSON.stringify(piece.tide[0])}`).toEqual([]);
    });
  });

  it("leads nowhere when nobody hears the section", () => {
    const piece = startPiece("village", "");
    const unheard: Piece = { ...piece, sections: [...piece.sections, { ...piece.sections[1], path: piece.sections[1].path.map(() => ({ shift: 0 })) }] };
    const missing = wishesOf(unheard).filter(({ section }) => section === 2);
    expect(missing.length).toBeGreaterThan(0);
    expect(new Set(missing.map(({ passage }) => passage))).toEqual(new Set([-1]));
    for (const { gesture, passage } of wishesOf(unheard)) expect(GESTURES.includes(gesture) && passage < unheard.tide.length).toBe(true);
  });
});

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
    const moved = bringBack(written, 1, { ...during(written, 1), mode: "phrygian", tempo: 72 });
    expect(moved).toMatchObject({ mode: "major", tempo: 72, tide: [{ section: 0 }, { section: 0, mode: "phrygian" }] });
    expect(moved.sections).toEqual(written.sections);
    // Anything else changes the piece, but not its light.
    expect(bringBack(piece, 1, { ...lit, tonic: 5 })).toEqual({ ...piece, tonic: 5 });
    const chords = [{ degree: 0 }, { degree: 3 }, { degree: 5 }, { degree: 4 }];
    const travelled = editSection(piece, 0, () => ({ chords }));
    expect(bringBack(piece, 1, editSection(lit, 0, () => ({ chords })))).toEqual(travelled);
    expect(bringBack(piece, 0, { ...piece, mode: "minor" })).toEqual({ ...piece, mode: "minor" });
  });

  it("tells whether the way home is open under its own light", () => {
    const seam = (mode?: Piece["mode"]) => {
      const { sections } = startPiece("blank", "Test");
      const chords = [6, 0, 3, 5].map((degree) => ({ degree }));
      const piece: Piece = { ...twice("minor"), mode: "minor", sections: [{ ...sections[0], chords }], tide: [{ section: 0, level: 6 }, { section: 0, level: 6, mode }] };
      return remarksOn("loop", piece, 0).find(({ id }) => id === "seam")!.ok;
    };
    // The chord it starts from is a firm one, except in the major light.
    expect([seam(), seam("dorian"), seam("major")]).toEqual([true, true, false]);
  });

  it("stays in the layers of a game, and to the very end", () => {
    const piece = twice("minor");
    expect(layered(piece).tide.map(({ mode }) => mode)).toEqual([undefined, "minor"]);
    // The light of the piece, given again to one of its passages, makes no other music.
    expect(layered(twice("major")).tide).toHaveLength(1);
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

  it("bring their own loudness, and keep what a hand has made louder, softer or silent", () => {
    const start = startPiece("village", "");
    const volumes = ({ parts }: Piece) => Object.fromEntries(parts.map(({ id, volume }) => [id, volume]));
    for (const world of WORLDS) expect(volumes(moveTo(start, world)), world).toEqual(volumes(startPiece(HOMES[world], "")));
    const mixed: Piece = { ...start, parts: start.parts.map((part) => (part.id === "pad" ? { ...part, volume: 0 } : part.id === "melody" ? { ...part, voice: "violin", volume: 1.4 } : part)) };
    expect(moveTo(mixed, "village")).toBe(mixed);
    for (const world of WORLDS) {
      const moved = moveTo(mixed, world);
      expect(volumes(moved).pad, world).toBe(0);
      expect(volumes(moveTo(moved, "village")).melody, world).toBeCloseTo(1.4, 2);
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
        expect(wishesOf(grown).filter(({ gesture }) => gesture !== "theme"), `${piece.name} ${seed}`).toEqual([]);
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
      if (wishesOf(piece).every(({ gesture }) => gesture === "theme")) expect(grow(piece, createSeededRandom(1))).toEqual(piece);
    }
  });

  it("only borrows a light that is one note away, and never the way home", () => {
    let borrowed = 0;
    for (let seed = 0; seed < 30; seed++) {
      const grown = grow(bare(pieces[seed % pieces.length]), createSeededRandom(seed));
      for (const { mode, section } of grown.tide) {
        if (!mode) continue;
        borrowed++;
        expect(section).toBe(1);
        const moved = [0, 1, 2, 3, 4, 5, 6].filter((step) => climb(scaleOf(mode), step) !== climb(scaleOf(grown.mode), step));
        expect(moved).toHaveLength(1);
        expect(MODES).toContain(mode);
      }
      expect(remarksOn("loop", grown, 0).filter(({ ok }) => !ok), `${seed}`).toEqual([]);
    }
    expect(borrowed).toBeGreaterThan(5);
  });

  it("lasts long enough to be worth coming back to, however fast it goes", () => {
    for (const id of ["arcade", "blank", "battle"] as const) {
      const start = setMeter({ ...startPiece(id, ""), tempo: 160 }, "6/8");
      for (const piece of [start, removePassage(start, 1)]) {
        for (let seed = 0; seed < 4; seed++) expect(secondsOf(grow(piece, createSeededRandom(seed))), `${id} ${seed}`).toBeGreaterThanOrEqual(25);
      }
    }
  });

  /** How many things differ between two lists of them. */
  const changed = <T,>(before: T[], after: T[]) => before.filter((each, index) => JSON.stringify(each) !== JSON.stringify(after[index])).length + Math.abs(before.length - after.length);

  it("only completes what a hand has already made: one chord, one star, one ring, one passage", () => {
    const random = createSeededRandom(1);
    const village = startPiece("village", "");
    const missing = (piece: Piece) => wishesOf(piece).map(({ gesture, id }) => `${gesture} ${id}`);

    const lost = editSection(village, 0, ({ chords }) => ({ chords: [...chords.slice(0, -1), { degree: 5 }] }));
    expect(missing(lost)).toEqual(["journey back", "loop seam"]);
    const found = grow(lost, random);
    expect(changed(lost.sections[0].chords, found.sections[0].chords)).toBe(1);
    expect({ ...found, sections: lost.sections }).toEqual(lost);

    const own = [{ at: 0, length: 4, step: 5 }, { at: 4, length: 4, step: 3 }, { at: 8, length: 24, step: 1 }];
    const open = editSection(village, 0, ({ path }) => ({ path: [path[0], { shift: 0, own }, path[2], { shift: 1 }] }));
    expect(missing(open)).toEqual(["stars ending"]);
    expect(grow(open, random).sections[0].path).toEqual([...open.sections[0].path.slice(0, 3), { shift: 1, ending: "answer" }]);

    const busy: Piece = { ...village, wheel: { ...village.wheel, grain: village.wheel.grain.map(() => 0), wood: village.wheel.wood.map(() => 0) } };
    expect(missing(busy)).toEqual(["wheel air"]);
    expect(changed(Object.values(busy.wheel), Object.values(grow(busy, random).wheel))).toBe(1);

    const third = fit({ ...village, sections: [...village.sections, village.sections[1]], tide: [{ section: 0, level: 3, mode: "dorian" }, { section: 1, level: 4 }, { section: 2, level: 4, mode: "lydian" }, { section: 0, level: 3 }] });
    expect(missing(third)).toEqual(["tide swell"]);
    const { tide } = grow(third, random);
    expect(changed(third.tide, tide)).toBe(1);
    expect(tide.map(({ section, mode }) => [section, mode])).toEqual(third.tide.map(({ section, mode }) => [section, mode]));
  });

  it("leaves nothing for a second time, even where one gesture depends on another", () => {
    // The second section comes first: its first chord is the home all the others lead back to.
    const village = startPiece("village", "");
    const upside = fit({
      ...editSection(village, 1, ({ chords }) => ({ chords: chords.map(() => ({ degree: 0 })) })),
      tide: [{ section: 1, level: 2 }, { section: 0, level: 4 }, { section: 1, level: 5 }, { section: 0, level: 3 }]
    });
    for (let seed = 0; seed < 12; seed++) expect(wishesOf(grow(upside, createSeededRandom(seed))), `${seed}`).toEqual([]);
  });

  const wanted = (piece: Piece) => wishesOf(piece).filter(({ gesture }) => gesture !== "theme").map(({ gesture, section, id }) => `${gesture} ${section} ${id}`);

  it("finds the way home again, wherever the first and the last hill have been taken", () => {
    pieces.forEach((piece, index) => {
      for (let first = 1; first < 7; first++) {
        const last = (first * 3 + index) % 7;
        const lost = piece.sections.reduce((piece, _, section) => editSection(piece, section, ({ chords }) => ({ chords: [{ degree: first }, ...chords.slice(1, -1), { degree: last }] })), piece);
        expect(wanted(grow(lost, createSeededRandom(first))), `${piece.name} from ${first} to ${last}`).toEqual([]);
      }
    });
  });

  it("turns the other rings around the one a hand has laid", () => {
    const blank = startPiece("blank", "");
    for (const ring of RINGS) {
      for (let count = 1; count <= 16; count += 3) {
        const laid = scatter(ring, count, blank.meter);
        const grown = grow({ ...blank, wheel: { ...blank.wheel, [ring]: laid } }, createSeededRandom(count));
        expect(wanted(grown), `${ring} ${count}`).toEqual([]);
        if (count < 8) expect(grown.wheel[ring], `${ring} ${count}`).toEqual(laid);
      }
    }
  });

  it("changes as many stars or rings as it takes, and no more", () => {
    const village = startPiece("village", "");
    const own = village.sections[0].theme.map((note) => ({ ...note, step: note.step + 1 }));
    const strange = editSection(village, 0, () => ({ path: [{ shift: 0, own }, { shift: 1, mirror: true }, { shift: 0, own }, { shift: 0, backward: true, ending: "answer" }] }));
    expect(wanted(strange)).toEqual(["stars 0 known"]);
    expect(grow(strange, createSeededRandom(1)).sections[0].path).toEqual([{ shift: 0, own }, { shift: 0 }, { shift: 0, own }, { shift: 0, ending: "answer" }]);

    const full = village.wheel.low.map(() => 0);
    const crowded: Piece = { ...village, wheel: { ...village.wheel, bass: full, low: full, bright: full, wood: full, grain: full } };
    expect(wanted(crowded)).toContain("wheel 0 air");
    const airy = grow(crowded, createSeededRandom(1));
    expect(wanted(airy)).toEqual([]);
    expect(airy.wheel.bass).toEqual(full);
  });

  it("keeps the light of the only passage that is left", () => {
    const [first] = startPiece("blank", "").tide;
    const night = removePassage({ ...startPiece("blank", ""), mode: "major", tide: [first, { ...first, mode: "phrygian" }] }, 0);
    expect(night).toMatchObject({ mode: "phrygian", tide: [{ mode: undefined }] });
    const grown = grow({ ...night, mode: "major", tide: [{ ...first, mode: "phrygian" }] }, createSeededRandom(1));
    expect(grown.mode).toBe("phrygian");
    expect(during(grown, 0).mode).toBe("phrygian");
    expect(wanted(grown)).toEqual([]);
  });
});
