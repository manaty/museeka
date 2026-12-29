import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { canSing, flightsOf, samplePathAtTime } from "../../src/core/path";
import type { InstrumentId, MusicEvent, Path3D } from "../../src/core/types";
import { parseIslandScene } from "../../src/data/schema";
import { LEASH } from "../../src/generation/guide";
import { simulateParcours } from "../../src/generation/scoreSimulator";
import { linesOf, stopsIn } from "../../src/generation/stops";
import { parseMidiArrayBuffer } from "../../src/music/midi";
import { checkIsland, transcribe } from "../../src/studio/island/check";
import { moveStone, standAt } from "../../src/studio/island/edits";
import { readIsland, writeIsland } from "../../src/studio/island/files";
import { growIsland, type Creation } from "../../src/studio/island/grow";

function songFrom(file: string, id: string) {
  const bytes = readFileSync(`public/data/midi/${file}`);
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return { ...parseMidiArrayBuffer(buffer, id), id };
}

const note = (instrument: InstrumentId, time: number, name = "C4"): MusicEvent => ({
  id: `${instrument}_${time}`, time, duration: 0.3, kind: "note", notes: [name], velocity: 0.8, channel: 0, instrument
});

/** Violin, piano and cello. */
const canon = songFrom("02-pachelbel-canon.mid", "canon");
const TRIO: InstrumentId[] = ["cello", "piano", "violin"];

let grown: Creation;
let song: Path3D;
beforeAll(() => {
  grown = growIsland({ songs: [canon], recipe: { songs: ["canon"], length: 45, sound: "original", seed: 5 } });
  [song] = grown.scene.paths;
}, 60_000);

const stone = (id: string) => grown.scene.soundObjects.find((candidate) => candidate.id === id)!;

describe("a song for several instruments", () => {
  it("has a firefly for each", () => {
    expect(flightsOf(song).map(({ instrument }) => instrument).sort()).toEqual(TRIO);
  });

  it("plays every note", () => {
    const { expected, inPlace, problems } = checkIsland(grown).canon;
    expect(expected).toBeGreaterThan(150);
    expect({ inPlace, problems }).toEqual({ inPlace: expected, problems: [] });
  });

  it("keeps its fireflies together from the first second to the last", () => {
    const flights = flightsOf(song);
    let widest = 0;
    for (let time = 0; time <= song.duration; time += 0.02) {
      const places = flights.map((flight) => samplePathAtTime(flight, time));
      for (const a of places) for (const b of places) widest = Math.max(widest, Math.hypot(a[0] - b[0], a[2] - b[2]));
    }
    expect(widest).toBeLessThanOrEqual(LEASH);
    expect(widest).toBeGreaterThan(3); // they do not fly on top of each other either
  });

  it("has objects for each firefly, that no other makes sing", () => {
    for (const flight of flightsOf(song)) {
      const { produced } = simulateParcours(flight, grown.scene.soundObjects, grown.scene.terrain);
      expect(produced.length).toBeGreaterThan(20);
      expect(new Set(produced.map(({ instrument }) => instrument))).toEqual(new Set([flight.instrument]));
      expect(new Set(produced.map(({ sourceObjectId }) => stone(sourceObjectId).singsFor))).toEqual(new Set([flight.instrument]));
    }
  });

  it("comes back to the same objects when the music does", () => {
    const part = (start: number, steps: number[]) =>
      steps.flatMap((step, index) => [
        note("flute", start + index / 2, `${"CDEFGAB"[step % 7]}5`),
        ...(index % 2 ? [] : [note("piano", start + index / 2, `${"CDEFGAB"[(step + 2) % 7]}4`)]),
        ...(index % 4 ? [] : [note("cello", start + index / 2, `${"CDEFGAB"[(step + 4) % 7]}2`)])
      ]);
    const verse = [0, 2, 4, 6, 5, 3, 1, 4, 2, 0, 6, 3, 5, 1, 2, 0, 4, 1, 3, 6, 0, 5, 2, 4];
    const refrain = [6, 1, 5, 0, 3, 2, 4, 6, 1, 3, 0, 5, 2, 6, 4, 1, 0, 2, 5, 3, 6, 4, 0, 1];
    const events = [part(0, verse), part(12, refrain), part(24, verse)].flat().sort((a, b) => a.time - b.time);
    const round = { id: "round", name: "Round", duration: 37, tempo: 120, events };
    const { scene } = growIsland({ songs: [round], recipe: { songs: ["round"], length: null, sound: "original", seed: 4 } });
    const { produced } = simulateParcours(scene.paths[0], scene.soundObjects, scene.terrain);
    const touched = (from: number) => new Set(produced.filter(({ time }) => time > from - 0.3 && time < from + 11.7).map(({ sourceObjectId }) => sourceObjectId));
    const [first, again, between] = [touched(0), touched(24), touched(12)];
    expect([...again].filter((id) => first.has(id)).length / again.size).toBeGreaterThan(0.8);
    expect([...between].filter((id) => first.has(id)).length / between.size).toBeLessThan(0.3);
  });

  it("still holds when an object of any instrument is moved", () => {
    const { visits } = checkIsland(grown).canon;
    for (const instrument of TRIO) {
      const [id] = Object.keys(visits).filter((name) => stone(name).singsFor === instrument).sort((a, b) => visits[b] - visits[a]);
      const [x, , z] = stone(id).transform.position;
      const to = Array.from({ length: 24 }, (_, turn) => standAt(grown.scene, stone(id), x + Math.cos(turn) * 4, z + Math.sin(turn) * 4)).find((spot) => spot !== null)!;
      const scene = moveStone(grown.scene, id, to);
      expect(checkIsland({ ...grown, scene }).canon.problems).toEqual([]);
    }
  });

  it("is kept whole in an island file", () => {
    const back = readIsland(JSON.parse(writeIsland(grown)));
    expect(flightsOf(back.scene.paths[0])).toHaveLength(3);
    expect(checkIsland(back).canon.problems).toEqual([]);
    const withoutScore = readIsland(parseIslandScene(JSON.parse(writeIsland(grown))));
    expect(withoutScore.scores.canon.events.length).toBe(transcribe(grown.scene).canon.events.length);
    expect(checkIsland(withoutScore).canon.problems).toEqual([]);
  });

  it("shares an island with a song for one instrument", () => {
    const solo = { id: "solo", name: "Solo", duration: 12, tempo: 120, events: Array.from({ length: 24 }, (_, index) => note("flute", index / 2, ["C4", "E4", "G4"][index % 3])) };
    const both = growIsland({ songs: [canon, solo], recipe: { songs: ["canon", "solo"], length: 15, sound: "original", seed: 2 } });
    for (const { problems, expected, inPlace } of Object.values(checkIsland(both))) expect({ problems, inPlace }).toEqual({ problems: [], inPlace: expected });
    expect(both.scene.paths.map((path) => flightsOf(path).length)).toEqual([3, 1]);
    expect(both.scene.soundObjects.every(({ singsFor }) => singsFor !== undefined)).toBe(true);
  });
});

describe("a song for one instrument", () => {
  it("has a single firefly, that makes everything sing", () => {
    const { scene } = growIsland({ songs: [canon], recipe: { songs: ["canon"], length: 15, sound: "piano", seed: 5 } });
    expect(flightsOf(scene.paths[0])).toEqual([scene.paths[0]]);
    expect(scene.paths[0].instrument).toBeUndefined();
    expect(scene.soundObjects.every((object) => object.singsFor === undefined && canSing(scene.paths[0], object))).toBe(true);
  });
});

describe("taking a song apart", () => {
  it("gives every instrument the moments it plays", () => {
    const lines = linesOf({ events: [note("piano", 0), note("violin", 0), note("piano", 1), note("cello", 1.5)] });
    expect(lines.map(({ instrument, stops }) => [instrument, stops.map(({ time }) => time)])).toEqual([["piano", [0, 1]], ["violin", [0]], ["cello", [1.5]]]);
  });

  it("lets each object play more where many instruments hurry at once", () => {
    const hurried = (["piano", "violin", "cello", "flute", "pluck"] as const).flatMap((instrument) => Array.from({ length: 120 }, (_, index) => note(instrument, index / 4)));
    const lines = linesOf({ events: hurried });
    expect(stopsIn(lines) / 30).toBeLessThanOrEqual(10.5);
    const heard = lines.flatMap(({ stops }) => stops.map(({ sound: { audio } }) => (audio.generator === "phrase" ? audio.notes.length : 1)));
    expect(heard.reduce((sum, count) => sum + count)).toBe(hurried.length);
  });

  it("keeps drum hits that come too close in rhythm, on one object", () => {
    const hits = [0, 0.1, 0.18].map((time, index): MusicEvent => ({ ...note("woodblock", time), kind: "percussion", velocity: [1, 0.4, 0.7][index] }));
    const [drums] = linesOf({ events: [...hits, note("piano", 0)] });
    expect(drums.stops).toHaveLength(1);
    expect(drums.stops[0].sound.audio).toEqual({ generator: "percussion", instrument: "woodblock", pattern: [0, 0.1, 0.18].map((dt, index) => ({ dt, velocity: [1, 0.4, 0.7][index] })) });
  });
});
