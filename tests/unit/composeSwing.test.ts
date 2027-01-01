import { describe, expect, it } from "vitest";
import { writeMidi } from "../../src/compose/files/midi";
import { dress, outfitOf } from "../../src/compose/genres";
import { answersOf, melodyOf } from "../../src/compose/melody";
import { on, readTheme } from "../../src/compose/notation";
import { DRUMS, perform, rehearse } from "../../src/compose/perform";
import { editSection, readPiece, type Piece } from "../../src/compose/piece";
import { barOf, beatOf, METERS, stepSeconds, swung, unswung, type Swing } from "../../src/compose/rhythm";
import { parseMidiArrayBuffer } from "../../src/music/midi";

const SWINGS: Swing[] = [{ size: 2, late: 1 }, { size: 2, late: 0.3 }, { size: 1, late: 0.6 }];
/** A piece without any clothes, whose first line can be written at will. */
const singing = (theme: string, change: Partial<Piece> = {}) =>
  editSection({ ...dress(outfitOf("chant", []), "test"), ...change }, 0, ({ path }) => ({ theme: readTheme(theme), path: path.map(() => ({ shift: 0 })) }));

describe("Swing", () => {
  it("leaves every beat where it is, delays what falls between, and can be undone", () => {
    for (const meter of METERS) {
      for (const swing of SWINGS) {
        for (let step = 0; step <= barOf(meter); step++) {
          const heard = swung(meter, swing, step);
          if (step % beatOf(meter) === 0) expect(heard).toBeCloseTo(step, 9);
          expect(heard).toBeGreaterThanOrEqual(step - 1e-9);
          expect(swung(meter, swing, step + 1)).toBeGreaterThan(heard);
          expect(unswung(meter, swing, heard)).toBeCloseTo(step, 9);
        }
      }
    }
    expect(swung("4/4", { size: 2, late: 1 }, 2)).toBeCloseTo(8 / 3, 9); // the last third of the beat
    expect(swung("4/4", undefined, 2)).toBe(2);
  });

  it("moves every part alike, and changes nothing else", () => {
    const piece = dress(outfitOf("swing"), "test");
    const [straight, heard] = [{ ...piece, swing: undefined }, piece].map((each) => rehearse(each, 0).sounds);
    expect(heard.map(({ part, midi, velocity }) => [part, midi, velocity])).toEqual(straight.map(({ part, midi, velocity }) => [part, midi, velocity]));
    for (const [index, { at }] of heard.entries()) expect(at).toBeCloseTo(swung(piece.meter, piece.swing, straight[index].at), 9);
    expect(heard.some(({ at }, index) => at !== straight[index].at)).toBe(true);
  });

  it("is kept with the piece, like the blue notes", () => {
    const piece = dress(outfitOf("blues"), "test");
    expect(piece).toMatchObject({ swing: { size: 2 }, blue: true });
    expect(readPiece(JSON.parse(JSON.stringify(piece)))).toEqual(piece);
  });

  it("is written in a MIDI file as it is heard, with the drums the kit strikes", () => {
    const piece = dress(outfitOf("swing"), "test", "Test");
    const { tracks = [] } = parseMidiArrayBuffer(writeMidi(piece).buffer, "Test");
    const drums = tracks.find(({ name }) => name === "drums")!.notes;
    const step = stepSeconds(piece.meter, piece.tempo);
    const heard = perform(piece).sounds.filter(({ part }) => part === "drums");
    expect(drums).toHaveLength(heard.length);
    for (const [index, { time }] of drums.entries()) expect(time / step).toBeCloseTo(heard[index].at, 2);
    // A ride cymbal and a foot on the hi-hat, where a rock band has a closed hi-hat and a wood block.
    expect(new Set(drums.map(({ midi }) => midi))).toEqual(new Set([DRUMS.low, DRUMS.bright, 51, 44]));
  });
});

describe("Blue notes", () => {
  it("lower the third and the seventh of the melody, and leave everyone else alone", () => {
    const piece = singing("2:0 2:1 2:2 2:3 2:4 2:5 2:6 18:7");
    const line = (blue?: true) => melodyOf({ ...piece, blue }, piece.sections[0]).slice(0, 8).map(({ semitones }) => semitones);
    expect(line()).toEqual([0, 2, 4, 5, 7, 9, 11, 12]);
    expect(line(true)).toEqual([0, 2, 3, 5, 7, 9, 10, 12]);
    const others = (blue?: true) => perform({ ...piece, blue }).sounds.filter(({ part }) => part !== "melody");
    expect(others(true)).toEqual(others());
  });
});

describe("Someone who answers", () => {
  const steps = (notes: Array<{ step: number }>) => notes.map(({ step }) => step);

  it("says again, in each silence and nowhere else, what the melody has just said", () => {
    const piece = dress(outfitOf("ewe"), "test");
    const [melody, answers] = [melodyOf(piece, piece.sections[0]), answersOf(piece, piece.sections[0])];
    expect(steps(answers)).toEqual(steps(melody));
    for (const answer of answers) expect(melody.every((note) => note.at >= answer.at + answer.length || note.at + note.length <= answer.at)).toBe(true);
  });

  it("adjusts what it says to a chord that has changed", () => {
    const piece = singing("4:4 4:4 8:4 16:-");
    const over = (...degrees: number[]) => answersOf(piece, { ...piece.sections[0], chords: degrees.map((degree) => on(degree)) }).slice(0, 3);
    expect(steps(over(0, 0, 0, 0, 0, 0, 0, 0))).toEqual([4, 4, 4]);
    expect(steps(over(0, 3, 0, 3, 0, 3, 0, 3)).every((step) => [3, 5, 7].includes(step))).toBe(true);
  });

  it("has nothing to say to a melody that never stops", () => {
    const piece = singing("16:0 16:4");
    expect(answersOf(piece, piece.sections[0])).toEqual([]);
  });

  it("sings in its own octave: women above the men they answer", () => {
    const { sounds } = rehearse(dress(outfitOf("ewe"), "test"), 0);
    const pitches = (part: string) => sounds.filter((sound) => sound.part === part).map(({ midi }) => midi);
    expect(pitches("counter")).toEqual(pitches("melody").map((midi) => midi + 12));
  });
});
