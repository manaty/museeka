import { describe, expect, it } from "vitest";
import type { MusicEvent, MusicScore } from "../../src/core/types";
import { demoScores } from "../../src/generation/demoScores";
import { createSeededRandom } from "../../src/generation/random";
import { generateSceneFromScores, type IslandOptions } from "../../src/generation/sceneGenerator";
import { groupMidiNotes } from "../../src/music/midi";
import { midiToNoteName } from "../../src/music/notes";

function song(id: string, notes: Array<[time: number, midi: number]>): MusicScore {
  const events = notes.map(([time, midi], index): MusicEvent => ({ id: `n${index}`, time, duration: 0.3, kind: "note", notes: [midiToNoteName(midi)], velocity: 0.8, channel: 0, instrument: "piano" }));
  return { id, name: id, tempo: 120, duration: Math.max(...notes.map(([time]) => time)) + 0.5, events: groupMidiNotes(events) };
}

function melody(count: number, gap: () => number, pitch: (index: number) => number): Array<[number, number]> {
  let time = 0;
  return Array.from({ length: count }, (_, index) => {
    const note: [number, number] = [time, pitch(index)];
    time += gap();
    return note;
  });
}

const problems = (scores: MusicScore[], options?: IslandOptions) =>
  generateSceneFromScores(scores, options).plans.map(({ scoreId, analysis: { counts } }) => ({ scoreId, lost: counts.expected - counts.matched, extra: counts.extra }));
const none = (scores: MusicScore[]) => scores.map(({ id }) => ({ scoreId: id, lost: 0, extra: 0 }));

describe("music on the island", () => {
  it("plays every hand-written piece exactly, all on one island", () => {
    expect(problems(demoScores)).toEqual(none(demoScores));
  });

  it.each([
    ["a single note", [[0, 60]]],
    ["a late start", [[5, 60], [6, 62], [7, 64]]],
    ["the same key again and again", melody(40, () => 0.2, () => 60)],
    ["a trill", melody(60, () => 0.19, (index) => 60 + (index % 2) * 2)],
    ["long silences", melody(8, () => 9, (index) => 60 + index)]
  ] as Array<[string, Array<[number, number]>]>)("plays %s exactly", (name, notes) => {
    const score = song(name, notes);
    expect(problems([score])).toEqual(none([score]));
  });

  it("finds room for random music all over the keyboard", () => {
    const random = createSeededRandom(7);
    const score = song("random", melody(150, () => 0.2 + random() * 0.4, () => 21 + Math.floor(random() * 88)));
    expect(problems([score])).toEqual(none([score]));
  });

  it("adapts to small, flat and sculpted land", () => {
    const size = 16;
    const lagoon = { size, heights: Array.from({ length: size * size }, (_, index) => (Math.hypot((index % size) - 7.5, Math.floor(index / size) - 7.5) < 3 ? -20 : 0)) };
    const [score] = demoScores;
    for (const terrain of [{ radius: 40 }, { heightScale: 1 }, { relief: lagoon }]) expect(problems([score], { terrain })).toEqual(none([score]));
  });

  it("says so when there is nothing to play", () => {
    expect(() => generateSceneFromScores([{ ...demoScores[0], events: [] }])).toThrow(/no notes/);
  });
});

describe("options", () => {
  const [score] = demoScores;

  it("makes another island from another seed", () => {
    const places = (seed: number) => generateSceneFromScores([score], { seed }).scene.soundObjects.map(({ transform }) => transform.position);
    expect(places(1)).not.toEqual(places(2));
  });

  it("reports its progress, always forwards", () => {
    const shares: number[] = [];
    generateSceneFromScores(demoScores.slice(0, 2), { onProgress: (share) => shares.push(share) });
    expect(shares.length).toBeGreaterThan(10);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(shares[0]).toBeGreaterThan(0);
    expect(shares[shares.length - 1]).toBeLessThanOrEqual(1);
  });

  it("dresses the stones of an instrument as asked", () => {
    const { scene } = generateSceneFromScores([score], { looks: { glass_bell: { model: "bird", color: "#ff0000" } } });
    const bells = scene.soundObjects.filter(({ audio }) => audio.generator === "note" && audio.instrument === "glass_bell");
    expect(bells.length).toBeGreaterThan(0);
    for (const { visual } of bells) expect(visual.model).toBe("bird");
  });
});
