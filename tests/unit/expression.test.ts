// @vitest-environment node
import { expect, test } from "vitest";
import {
  applyProfile,
  available,
  dynamic,
  intentions,
  neutral,
  putPhrase,
  type Phrase
} from "../../src/compose/expression";
import { perform } from "../../src/compose/perform";
import { readPiece, type Part } from "../../src/compose/piece";
import { startPiece } from "../../src/compose/scenes";
import { VOICE_IDS } from "../../src/compose/voices";

const phrase: Phrase = { ...neutral, mood: "singing", from: 0, to: 12, marks: [] };
const violin: Part = { id: "melody", voice: "violin", volume: 1, on: true, profile: phrase };
const notes = [60, 62, 62, 66].map((midi, i) => ({
  midi,
  at: [0, 2, 4, 9][i],
  length: 1.96,
  part: "melody" as const,
  velocity: 0.66,
  nudge: 0
}));

test("neutral profiles leave existing pieces and timing alone", () => {
  const piece = startPiece("forest", "A");
  const next = putPhrase(piece, 0, "melody", "part", { ...phrase, ...neutral });
  expect(perform(next)).toEqual(perform(piece));
  expect(applyProfile({ ...violin, profile: { ...phrase, amount: 0 } }, notes, 12)).toEqual(notes);
});
test("legato only joins adjacent distinct notes, with explicit breaths and slides", () => {
  const played = applyProfile(violin, notes, 12);
  expect(played.map((n) => n.stroke?.linked)).toEqual([false, true, false, false]);
  expect(played[0].length).toBeGreaterThan(2);
  expect(played[0].stroke?.levels.at(-1)).toBeGreaterThan(1);
  expect(played[1].stroke?.vibrato).toBeGreaterThan(0);
  const marked = applyProfile(violin, notes, 12, [{ ...phrase, marks: [{ at: 2, finger: 0, technique: "slide" }] }]);
  expect(marked[1].stroke?.bend).toBeLessThan(0);
  expect(
    applyProfile(violin, notes, 12, [{ ...phrase, marks: [{ at: 0, finger: 0, technique: "breath" }] }])[1].stroke
      ?.linked
  ).toBe(false);
});
test("the same gesture respects instrument capabilities and chord note overrides", () => {
  expect(available("clarinet")).not.toContain("pizzicato");
  expect(available("kit")).toContain("roll");
  const chord = [notes[0], { ...notes[0], midi: 65 }];
  const piano = applyProfile({ ...violin, voice: "piano" }, chord, 12, [
    { ...phrase, marks: [{ at: 0, finger: 1, technique: "accent" }] }
  ]);
  expect(piano[0].stroke?.levels).toEqual([]);
  expect(piano[0].stroke?.vibrato).toBe(0);
  expect(piano[1].velocity).toBeGreaterThan(piano[0].velocity);
  expect(dynamic({ ...phrase, curve: [0, 1, 0, 0, 0, 0, 0, 0, 0] }, 0.0625)).toBe(0.5);
});
test("passage settings override repeats and a narrower edit preserves both sides", () => {
  let a = startPiece("forest", "Example");
  a = putPhrase(a, 0, "melody", "section", phrase);
  a = putPhrase(a, 0, "melody", "passage", { ...phrase, technique: "staccato" });
  a = putPhrase(a, 0, "melody", "passage", { ...phrase, from: 3, to: 6, technique: "accent" });
  expect(a.tide[0].expression?.melody?.map((v) => [v.from, v.to])).toEqual([
    [0, 3],
    [3, 6],
    [6, 12]
  ]);
  const b = readPiece(JSON.parse(JSON.stringify(a)))!;
  expect(perform(b)).toEqual(perform(a));
  const melody = perform(b).sounds.filter((n) => n.part === "melody");
  expect(melody[0].stroke?.technique).toBe("staccato");
  expect(melody.find((n) => n.at >= 96)?.stroke?.technique).toBe("legato");
  expect(readPiece({ ...a, parts: a.parts.map((p) => ({ ...p, profile: { ...neutral, curve: [2] } })) })).toBeNull();
});
test("every voice has playable modes with bounded, deterministic output", () => {
  expect(VOICE_IDS).toHaveLength(44);
  for (const voice of VOICE_IDS) {
    expect(available(voice).length).toBeGreaterThan(3);
    for (const mood of intentions) {
      const part = { ...violin, voice, profile: { ...neutral, mood } };
      const first = applyProfile(part, notes, 12);
      expect(first).toEqual(applyProfile(part, notes, 12));
      expect(first.every((n) => n.length > 0 && n.velocity > 0 && n.velocity <= 1)).toBe(true);
    }
  }
});
