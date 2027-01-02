import { expect, it } from "vitest";
import { perform } from "../../src/compose/perform";
import { readPiece } from "../../src/compose/piece";
import { setText } from "../../src/compose/singing/score";
import { vocalSamples } from "../../src/compose/singing/synth";
import { phrases, someNotes, VOCAL_RATE, vocalColour, vocalNotes } from "../../src/hearing/vocal";
import { vocalEvents, vocalScore } from "../../src/hearing/vocalScore";
import { writeHeard } from "../../src/hearing/write";
import { parseMidiArrayBuffer } from "../../src/music/midi";

const pulse = { beats: [0, 0.5, 1, 1.5, 2], bar: 4 as const, first: 0, steady: true };
const note = (start: number, end: number, midi: number) => ({ start, end, midi, strength: 0.75 });
const signal = Float32Array.from({ length: VOCAL_RATE * 3 }, (_, i) => {
  const t = i / VOCAL_RATE;
  return t < 0.2 || (t > 1 && t < 1.5) ? 0 : 0.25 * Math.sin(2 * Math.PI * (t < 1 ? 220 : 330) * t);
});

it("follows a monophonic voice and its rests without a model download", () => {
  const line = vocalNotes(signal);
  expect(line.map((n) => n.midi)).toEqual([57, 64]);
  expect(line[0].start).toBeCloseTo(0.2, 1);
  expect(line[1].start).toBeCloseTo(1.5, 1);
  expect(vocalNotes(new Float32Array(VOCAL_RATE))).toEqual([]);
  expect(vocalColour(signal)).toBeGreaterThan(0);
});

it("preserves offset and duration through SOME rests and joins adjacent analysis windows", () => {
  const line = someNotes(signal, 7, [57.2, 0, 63.9], [0, 1, 0], [1, 0.5, 1.5]);
  expect(line.map((n) => [n.start, n.end, n.midi])).toEqual([
    [7, 8, 57],
    [8.5, 10, 64]
  ]);
  const windows = phrases(new Float32Array(VOCAL_RATE * 35));
  expect(windows[0][0]).toBe(0);
  expect(windows.at(-1)?.[1]).toBe(VOCAL_RATE * 35);
  expect(windows.every(([a, b], i) => b - a <= 15 * VOCAL_RATE && (!i || a === windows[i - 1][1]))).toBe(true);
});

it("creates a valid multi-passage solo with no generated backing and no overlapping notes", () => {
  const score = vocalScore("Solo", [note(0.5, 1.04, 64), note(1, 1.6, 65), note(15.5, 17, 62)], pulse, "fr", 0.43);
  expect(readPiece(score)).not.toBeNull();
  expect(score.tide).toHaveLength(2);
  expect(perform(score).sounds).toEqual([]);
  expect(vocalEvents(score, 3).map((n) => [n.start, n.end])).toEqual([
    [3.5, 4],
    [4, 4.625],
    [18.5, 19],
    [19, 20]
  ]);
  expect(
    readPiece(vocalScore("Long", [note(0, 120, 54)], { ...pulse, bar: 3, beats: [0, 0.31] }, "en", 0.5))
  ).not.toBeNull();
});

it("writes editable lyrics and pitch with the accompaniment on a common clock", () => {
  const score = vocalScore("Song", [note(0, 0.45, 64)], pulse, "fr", 0.5);
  score.tide[0].choir = setText(score.tide[0].choir!, "moi", "fr");
  const melody = vocalEvents(score, 1);
  const bytes = writeHeard(
    "Song",
    [{ start: 1, end: 1.45, midi: 40, sure: 1, velocity: 0.8 }],
    ["bass"],
    pulse,
    [{ name: "Bass", program: 33, voices: ["bass"] }],
    undefined,
    melody
  );
  const tracks = parseMidiArrayBuffer(bytes.buffer).tracks!;
  expect(tracks.map((t) => t.notes[0].midi)).toEqual([40, 64]);
  expect(tracks[0].notes[0].time).toEqual(tracks[1].notes[0].time);
  expect(new TextDecoder().decode(bytes)).toContain("moi");
  const singer = perform(score).vocals![0];
  const dark = vocalSamples({ ...singer, colour: 0 }, 0.25);
  const bright = vocalSamples({ ...singer, colour: 1 }, 0.25);
  expect(bright.some((x, i) => Math.abs(x - dark[i]) > 0.01)).toBe(true);
});
