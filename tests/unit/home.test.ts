import { describe, expect, it } from "vitest";
import { layersOf, readPiece } from "../../src/compose/piece";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { recordingOf } from "../../src/compose/sound/instruments";
import { mod } from "../../src/compose/theory";
import { readTheme } from "../../src/compose/notation";
import { HIGHEST, LOWEST } from "../../src/compose/theme";
import { placeIn, type Band } from "../../src/home/garland";
import { glowOf, read, sketch, verseAt } from "../../src/home/music";
import { dream, FIRST, grow } from "../../src/home/tune";

/** The music of the sky, then pieces of every kind, as a visitor may have kept them. */
const PIECES = [FIRST, ...SCENES.map((scene) => startPiece(scene, scene))];

describe("the music of the home page", () => {
  it("answers at once: nothing its band plays has to be downloaded", () => {
    expect(layersOf(FIRST).flatMap(({ voice }) => recordingOf(voice) ?? [])).toEqual([]);
  });

  it("goes somewhere: its chords change under the line", () => {
    for (const { chords } of FIRST.sections) expect(new Set(chords.map(({ degree }) => degree)).size).toBeGreaterThan(1);
  });

  it.each(PIECES.map((piece) => [piece.name || "first", piece] as const))("grows from any line, and can be opened again (%s)", (_name, piece) => {
    const before = structuredClone(piece);
    const line = dream(piece);
    const grown = grow(piece, line);
    expect(readPiece(grown)).toEqual(grown);
    expect(grown.sections[piece.tide[0].section].theme).toEqual(line);
    // The one it comes from stays as it was, and cannot be overwritten.
    expect(piece).toEqual(before);
    expect(grown.id).not.toBe(piece.id);
  });

  it("keeps its rhythm, and leads its chords elsewhere", () => {
    const line = readTheme("4:4 2:3 2:1 4:-1 4:-3 4:-1 2:0 2:1 8:3");
    const grown = grow(FIRST, line);
    const rhythm = ({ sections }: typeof FIRST) => sections.map(({ theme }) => theme.map(({ at, length }) => [at, length]));
    expect(rhythm(grown)).toEqual(rhythm(FIRST));
    expect(grown.sections[0].chords).not.toEqual(FIRST.sections[0].chords);
    expect(grown.sections[1].theme).not.toEqual(FIRST.sections[1].theme);
  });
});

describe("the stars of the line", () => {
  it.each(PIECES.map((piece) => [piece.name || "first", piece] as const))("follow the whole piece, and are the notes one hears (%s)", (_name, piece) => {
    const { performance, verses } = read(piece);
    let end = 0;
    for (const { at, size, stars, sung } of verses) {
      expect(at).toBe(end);
      end += size;
      const heard = performance.sounds.filter((sound) => sound.part === "melody" && sound.at >= at - 0.5 && sound.at < end - 0.5);
      expect(sung || heard.length === 0).toBe(true);
      if (sung) expect(stars.map(({ pitch }) => pitch)).toEqual(heard.map(({ midi }) => mod(midi, 12)));
    }
    expect(end).toBe(performance.length);
  });

  it("are found by the step that is heard, and by the hand that points at them", () => {
    const music = read(FIRST);
    expect(verseAt(music, 0)).toBe(music.verses[0]);
    expect(verseAt(music, 33)).toBe(music.verses[1]);

    const band: Band = { scale: 1, left: 100, right: 900, top: 50, bottom: 250, from: 0, to: 1000, middle: 150, floor: 500 };
    expect(placeIn(band, 32, { x: 100, y: 250 })).toEqual({ at: 0, step: LOWEST });
    expect(placeIn(band, 32, { x: 500, y: 50 })).toEqual({ at: 16, step: HIGHEST });
    // A hand may go beyond the last step.
    expect(placeIn(band, 32, { x: 2000, y: 50 }).at).toBeLessThan(32);
  });

  it("have the colours of their notes as soon as they are drawn", () => {
    const music = read(FIRST);
    const line = readTheme("8:0 8:2 16:4");
    expect(sketch(FIRST, line, music.verses[0]).stars.map(({ pitch }) => pitch)).toEqual([2, 6, 9]);
  });
});

describe("the light of the doors", () => {
  it("rises with the part that sounds, then fades", () => {
    const music = read(FIRST);
    const dark = Object.fromEntries(FIRST.parts.map(({ id }) => [id, 0]));
    expect(glowOf(music, null)).toEqual(dark);
    const first = music.performance.sounds.find(({ part }) => part === "melody")!;
    const fresh = glowOf(music, first.at).melody;
    expect(fresh).toBeGreaterThan(0.5);
    expect(glowOf(music, first.at + 3).melody).toBeLessThan(fresh);
  });
});
