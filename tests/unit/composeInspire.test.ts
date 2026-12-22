import { describe, expect, it } from "vitest";
import {
  contrast, dreamJourney, dreamLight, dreamPath, dreamTheme, dreamTide, dreamWheel, follow, gradeTheme, GROOVES, grooveIn, STORIES, tell
} from "../../src/compose/inspire";
import { currentTo } from "../../src/compose/journeys";
import { editSection, fit, readPiece, RINGS, LANES } from "../../src/compose/piece";
import { barOf, METERS } from "../../src/compose/rhythm";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { MODES } from "../../src/compose/theory";
import { readTheme } from "../../src/compose/notation";
import { createSeededRandom } from "../../src/generation/random";

const seeds = Array.from({ length: 12 }, (_, seed) => seed);

describe("Surprises", () => {
  it("are pieces the Studio can read, whatever the start", () => {
    for (const scene of SCENES) {
      for (const seed of seeds.slice(0, 4)) {
        const random = createSeededRandom(seed);
        let piece = startPiece(scene, scene);
        piece = { ...piece, ...dreamLight(piece, random) };
        piece = editSection(piece, 0, ({ chords }) => ({ chords: dreamJourney(piece.mode, chords.length, random) }));
        piece = editSection(piece, 0, (section) => ({ theme: dreamTheme(piece, section, random) }));
        piece = editSection(piece, 0, ({ path }) => ({ path: dreamPath(path.length, random) }));
        piece = fit({ ...piece, sections: [piece.sections[0], contrast(piece, piece.sections[0], random)] });
        piece = { ...piece, wheel: dreamWheel(piece.meter, random), tide: dreamTide(piece, random) };
        expect(readPiece(piece), `${scene} ${seed}`).toEqual(piece);
      }
    }
  });

  it("draw themes one can sing: a single summit, no wild leap, about an octave", () => {
    for (const seed of seeds) {
      const random = createSeededRandom(seed);
      const piece = startPiece(SCENES[seed % SCENES.length], "Test");
      const steps = dreamTheme(piece, piece.sections[0], random).map(({ step }) => step);
      const top = Math.max(...steps);
      expect(top - Math.min(...steps)).toBeLessThanOrEqual(9);
      expect(steps.filter((step) => step === top).length).toBeLessThanOrEqual(2);
      expect(steps.slice(1).filter((step, index) => Math.abs(step - steps[index]) > 5)).toEqual([]);
    }
  });

  it("find journeys that start at home and lead back to it", () => {
    for (const mode of MODES) {
      for (const seed of seeds) {
        const chords = dreamJourney(mode, seed % 2 ? 4 : 8, createSeededRandom(seed));
        expect(chords[0]).toEqual({ degree: 0 });
        expect(chords).toHaveLength(seed % 2 ? 4 : 8);
        expect(currentTo(mode, chords.at(-1)!, chords[0]) + (chords.at(-1)!.degree === 0 ? 1 : 0), `${mode} ${seed}`).toBeGreaterThan(0.3);
      }
    }
  });

  it("prefer a line with one summit to a flat one", () => {
    const piece = startPiece("blank", "Test");
    const grade = (theme: string) => gradeTheme(readTheme(theme), piece, piece.sections[0]);
    expect(grade("4:0 4:4 4:3 4:2")).toBeGreaterThan(grade("4:0 4:0 4:0 4:0"));
    expect(grade("4:0 4:4 4:3 4:2")).toBeGreaterThan(grade("4:-5 4:9 4:-5 4:9"));
  });
});

describe("Following a melody", () => {
  it("finds the chords a melody already spells", () => {
    const piece = startPiece("blank", "Test");
    const own = ["4:0 4:2 8:4", "4:3 4:5 8:7", "4:4 4:6 8:8", "4:0 4:2 8:0"].map((theme) => ({ shift: 0, own: readTheme(theme) }));
    const { sections } = editSection(piece, 0, () => ({ path: own }));
    expect(follow(piece, sections[0]).map(({ degree }) => degree)).toEqual([0, 3, 4, 0]);
  });
});

describe("Stories and grooves", () => {
  it("tell a theme over any number of cells, and come home at the end", () => {
    for (const story of STORIES) {
      for (const cells of [1, 2, 4, 8]) {
        const path = tell(story, cells);
        expect(path).toHaveLength(cells);
        if (cells > 1) expect(path.at(-1)!.ending, `${story} ${cells}`).toBe("answer");
      }
    }
  });

  it("only put pebbles on heights that exist", () => {
    for (const meter of METERS) {
      for (const groove of GROOVES) {
        const wheel = grooveIn(meter, groove);
        for (const ring of RINGS) {
          expect(wheel[ring], `${meter} ${groove} ${ring}`).toHaveLength(barOf(meter));
          for (const lane of wheel[ring]) if (lane !== null) expect(lane).toBeLessThan(LANES[ring]);
        }
      }
    }
  });
});
