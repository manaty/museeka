import { readFileSync } from "node:fs";
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { canSing, flightsOf, samplePathAtTime } from "../../src/core/path";
import { terrainGroundY } from "../../src/core/terrain";
import type { InstrumentId, MusicEvent, Path3D } from "../../src/core/types";
import { voicesOf } from "../../src/core/voices";
import { parseIslandScene } from "../../src/data/schema";
import { FLIGHT_LIMITS } from "../../src/generation/flight";
import { LEASH } from "../../src/generation/guide";
import { simulateParcours } from "../../src/generation/scoreSimulator";
import { usualLook } from "../../src/generation/stones";
import { joined, linesOf, stopsIn, stopsOf, type Line } from "../../src/generation/stops";
import { buildCameraRail, sampleCameraRail } from "../../src/graphics/cameraRail";
import { lightOf } from "../../src/graphics/palette";
import { parseMidiArrayBuffer } from "../../src/music/midi";
import { midiToNoteName } from "../../src/music/notes";
import { checkIsland, placeOf, transcribe } from "../../src/studio/island/check";
import { moveStone, removeStone, standAt } from "../../src/studio/island/edits";
import { readIsland, writeIsland } from "../../src/studio/island/files";
import { firefliesFor, growIsland, type Creation } from "../../src/studio/island/grow";
import { sculpt, terrainOf, USUAL_LAND, type Brush } from "../../src/studio/land/land";
import { instrumentIds } from "../../src/ui/names";

function songFrom(file: string, id: string) {
  const bytes = readFileSync(`public/data/midi/${file}`);
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return { ...parseMidiArrayBuffer(buffer, id), id };
}

const note = (instrument: InstrumentId, time: number, name = "C4"): MusicEvent => ({
  id: `${instrument}_${time}`, time, duration: 0.3, kind: "note", notes: [name], velocity: 0.8, channel: 0, instrument
});

/** A tune for the piano that hardly ever comes back to notes it has already played. */
const wandering = (times: number[]) => times.map((time, index) => note("piano", time, midiToNoteName(36 + (Math.floor(index * index * 0.618) % 60))));
const steadily = (count: number, aSecond: number, from = 0) => Array.from({ length: count }, (_, index) => from + index / aSecond);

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

/** How a group flies over its island: metres between those furthest apart, metres above the sea and the ground, and metres a second. */
function measure({ scene }: Creation) {
  const seen = { widest: 0, highest: 0, lowest: Infinity, fastest: 0 };
  for (const path of scene.paths) {
    const flights = flightsOf(path);
    let before = flights.map((flight) => samplePathAtTime(flight, 0));
    for (let time = 0; time <= path.duration; time += 0.02) {
      const places = flights.map((flight) => samplePathAtTime(flight, time));
      places.forEach(([x, y, z], index) => {
        for (const other of places) seen.widest = Math.max(seen.widest, Math.hypot(x - other[0], z - other[2]));
        const [x0, y0, z0] = before[index];
        seen.fastest = Math.max(seen.fastest, Math.hypot(x - x0, y - y0, z - z0) / 0.02);
        seen.highest = Math.max(seen.highest, y);
        seen.lowest = Math.min(seen.lowest, y - terrainGroundY(x, z, scene.terrain));
      });
      before = places;
    }
  }
  return seen;
}

/** From 0 for the same colour to 1.7 from black to white. */
function apart(one: string, other: string): number {
  const [a, b] = [one, other].map((color) => new THREE.Color(color).convertLinearToSRGB());
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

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
    const { widest } = measure(grown);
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

  it("shows by its objects who plays: one shape and one colour for each instrument", () => {
    const { soundObjects } = grown.scene;
    expect(new Set(soundObjects.map(({ singsFor, visual }) => `${singsFor} ${visual.model}`))).toEqual(new Set(TRIO.map((instrument) => `${instrument} ${usualLook(instrument).model}`)));
    const voices = voicesOf(song, soundObjects);
    expect(voices.map(({ instrument }) => instrument)).toEqual(flightsOf(song).map(({ instrument }) => instrument));
    for (const { instrument, model, color } of voices) {
      expect(model).toBe(usualLook(instrument).model);
      expect(apart(color, usualLook(instrument).color)).toBeLessThan(0.25);
    }
  });

  it("keeps a colour that is given by its name", () => {
    const painted = grown.scene.soundObjects.map((object) => (object.singsFor === "piano" ? { ...object, visual: { ...object.visual, color: "tomato" } } : object));
    const colors = Object.fromEntries(voicesOf(song, painted).map(({ instrument, color }) => [instrument, color]));
    expect(colors.piano).toBe("tomato");
    expect(colors.cello).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("stays in the picture, even on a narrow phone", () => {
    const rail = buildCameraRail(song, (x, z) => terrainGroundY(x, z, grown.scene.terrain));
    const camera = new THREE.PerspectiveCamera(66, 390 / 844);
    const pose = new Float32Array(6);
    let furthest = 0;
    for (let time = 0; time <= song.duration; time += 0.1) {
      sampleCameraRail(rail, time, pose);
      camera.position.set(pose[0], pose[1], pose[2]);
      camera.lookAt(pose[3], pose[4], pose[5]);
      camera.updateMatrixWorld();
      for (const flight of flightsOf(song)) {
        const { x, y } = new THREE.Vector3(...samplePathAtTime(flight, time)).project(camera);
        furthest = Math.max(furthest, Math.abs(x), Math.abs(y));
      }
    }
    expect(furthest).toBeLessThan(0.95);
  });

  it("finds room for everyone on a small island", () => {
    const small = growIsland({ songs: [canon], recipe: { songs: ["canon"], length: 80, sound: "original", seed: 1 }, terrain: { radius: 46 } });
    expect(checkIsland(small).canon.problems).toEqual([]);
  });

  it("keeps its objects when short songs come along on a small island", () => {
    const solos = [0, 1, 2, 3].map((index) => ({ id: `solo${index}`, name: "Solo", duration: 5, tempo: 120, events: ["C4", "E4", "G4", "C5"].map((name, step) => note("flute", 0.5 + step, name)) }));
    const [alone, among] = [[canon], [canon, ...solos]].map((songs) => {
      const { scene } = growIsland({ songs, recipe: { songs: songs.map(({ id }) => id), length: 45, sound: "original", seed: 1 }, terrain: { radius: 46 } });
      return scene.soundObjects.filter(({ singsFor }) => singsFor !== "flute").length;
    });
    expect(among).toBeGreaterThan(alone * 0.9);
  });

  it("starts without a rush, even when the music starts at once", () => {
    const events = (["cello", "piano", "violin", "flute", "pluck"] as const).flatMap((instrument, part) => Array.from({ length: 8 }, (_, i) => note(instrument, 0.1 + i / 2, `${"CDEFGAB"[(i * 3 + part * 2) % 7]}4`)));
    const quick = { id: "quick", name: "Quick", duration: 4.6, tempo: 120, events };
    const island = growIsland({ songs: [quick], recipe: { songs: ["quick"], length: null, sound: "original", seed: 1 } });
    expect(checkIsland(island).quick.problems).toEqual([]);
    expect(measure(island).fastest).toBeLessThan(FLIGHT_LIMITS.maxSpeed);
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

  it.each(TRIO)("lets the firefly of the %s go with the last of its objects", (instrument) => {
    const scene = grown.scene.soundObjects.filter(({ singsFor }) => singsFor === instrument).reduce((left, { id }) => removeStone(left, id), grown.scene);
    const others = TRIO.filter((other) => other !== instrument);
    expect(flightsOf(scene.paths[0]).map((flight) => flight.instrument).sort()).toEqual(others);
    expect(voicesOf(scene.paths[0], scene.soundObjects).map((voice) => voice.instrument).sort()).toEqual(others);
    const { problems } = checkIsland({ ...grown, scene }).canon;
    expect(new Set(problems.map(({ kind, instrument: who }) => `${kind} ${who}`))).toEqual(new Set([`missing ${instrument}`]));
  });

  it("shows where a note is missing, whoever was to play it", () => {
    for (const instrument of TRIO) {
      for (const { id, transform } of grown.scene.soundObjects.filter(({ singsFor }) => singsFor === instrument).slice(0, 5)) {
        const scene = removeStone(grown.scene, id);
        for (const problem of checkIsland({ ...grown, scene }).canon.problems) {
          const [x, , z] = placeOf(problem, scene.paths[0], scene.soundObjects);
          expect(Math.hypot(x - transform.position[0], z - transform.position[2])).toBeLessThan(3);
        }
      }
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

describe("a group on land someone sculpted", () => {
  /** The smallest island, with a mountain raised at each of these places. */
  const raised = (places: Array<[number, number]>, brush: Pick<Brush, "reach" | "strength">) =>
    terrainOf(places.reduce((land, place) => sculpt(land, { tool: "raise", ...brush }, place, 0, 4), { ...USUAL_LAND, radius: 40 }));

  it("goes around the mountains rather than over them", () => {
    const terrain = raised([[0, 22], [19, -11], [-19, -11]], { reach: 12, strength: 5 });
    const island = growIsland({ songs: [canon], recipe: { songs: ["canon"], length: 30, sound: "original", seed: 1 }, terrain });
    expect(checkIsland(island).canon.problems).toEqual([]);
    expect(measure(island).highest).toBeLessThan(38);
  });

  // Nothing is flat there. Fireflies got stuck, dived into the ground or left everything to one object.
  it.each([
    [14, 3, 12, 25],
    [12, 4, 10, 3],
    [12, 4, 10, 43]
  ])("finds its way among %i mountains, at %i notes a second", (mountains, pace, seconds, seed) => {
    const terrain = raised(Array.from({ length: mountains }, (_, i) => [Math.sin(i * 2.4) * (8 + (i % 4) * 6), Math.cos(i * 2.4) * (8 + (i % 4) * 6)]), { reach: 9, strength: 8 });
    const part = (instrument: InstrumentId, count: number, timeOf: (i: number) => number, step: number, octave: number) =>
      Array.from({ length: count }, (_, i) => note(instrument, timeOf(i), `${"CDEFGAB"[(i * step) % 7]}${octave}`)).filter(({ time }) => time <= seconds + 0.6);
    const events = [...part("flute", 60, (i) => 0.5 + i / pace, 3, 5), ...part("cello", 3, (i) => 1 + i * 5.5, 2, 2), ...part("piano", 2, (i) => 2 + i * 9, 1, 4)];
    const peaks = { id: "peaks", name: "Peaks", duration: Math.max(...events.map(({ time }) => time)) + 1, tempo: 120, events };
    const island = growIsland({ songs: [peaks], recipe: { songs: ["peaks"], length: null, sound: "original", seed }, terrain });
    expect(checkIsland(island).peaks.problems).toEqual([]);
    const { widest, lowest } = measure(island);
    expect(widest).toBeLessThanOrEqual(LEASH);
    expect(lowest).toBeGreaterThan(1);
    const spans = island.scene.soundObjects.map(({ audio }) => (audio.generator === "phrase" ? Math.max(...audio.notes.map(({ dt }) => dt)) : 0));
    expect(Math.max(...spans)).toBeLessThan(3);
  });
});

describe("how many fireflies a choice of songs needs", () => {
  const solo = { id: "solo", name: "Solo", duration: 40, tempo: 120, events: [note("flute", 0), note("flute", 1), note("cello", 35)] };

  it("is one for each instrument of the song that has the most", () => {
    expect(firefliesFor([canon, solo], { sound: "original", length: 45 })).toBe(3);
    expect(firefliesFor([], { sound: "original", length: 45 })).toBe(0);
  });

  it("leaves out whoever comes in after the part that is kept", () => {
    expect([null, 30].map((length) => firefliesFor([solo], { sound: "original", length }))).toEqual([2, 1]);
  });

  it("is one when a single instrument plays everything", () => {
    expect(firefliesFor([canon, solo], { sound: "flute", length: 45 })).toBe(1);
  });
});

describe("the ten instruments", () => {
  const looks = instrumentIds.map(usualLook);

  it("each have an object that is found nowhere else on the island", () => {
    expect(new Set(looks.map(({ model }) => model)).size).toBe(10);
    expect(looks.filter(({ model }) => ["tree", "flower", "rock"].includes(model))).toEqual([]);
  });

  it.each([
    ["objects", (color: string) => color],
    ["fireflies", (color: string) => `#${lightOf(color).getHexString()}`]
  ])("have %s of colours that cannot be mistaken for one another", (_, paint) => {
    const colors = looks.map(({ color }) => paint(color));
    const gaps = colors.flatMap((one, index) => colors.slice(index + 1).map((other) => apart(one, other)));
    expect(Math.min(...gaps)).toBeGreaterThan(0.2);
  });
});

describe("a song for one instrument", () => {
  it("has a single firefly, that makes everything sing", () => {
    const { scene } = growIsland({ songs: [canon], recipe: { songs: ["canon"], length: 15, sound: "piano", seed: 5 } });
    expect(flightsOf(scene.paths[0])).toEqual([scene.paths[0]]);
    expect(scene.paths[0].instrument).toBeUndefined();
    expect(scene.soundObjects.every((object) => object.singsFor === undefined && canSing(scene.paths[0], object))).toBe(true);
    expect(voicesOf(scene.paths[0], scene.soundObjects)).toEqual([]);
  });

  it("tells its chords from its notes by their shape", () => {
    const events = [note("piano", 0), { ...note("piano", 1), kind: "chord" as const, notes: ["C4", "E4", "G4"] }];
    const { scene } = growIsland({ songs: [{ id: "two", name: "Two", duration: 3, tempo: 120, events }], recipe: { songs: ["two"], length: null, sound: "original", seed: 1 } });
    expect(scene.soundObjects.map(({ audio, visual }) => [audio.generator, visual.model]).sort()).toEqual([["chord", "arch"], ["note", "statue"]]);
  });

  // With so little room, stones used to sing twice, or for a firefly that was only passing.
  it.each([
    ["on the smallest island there is", steadily(200, 5), 40, [1]],
    ["when it starts in the middle of a rush", steadily(40, 5, 0.24), 24, [32, 33]],
    ["when the firefly has to hurry", steadily(60, 2), 18, [8]],
    ["when an object has to play two moments", steadily(60, 4), 20, [59]],
    ["when the only free places are close by", [...steadily(40, 5), ...steadily(10, 1 / 9, 17)], 14, [9, 47]],
    ["when an object has to stand in the way", [...steadily(40, 5), ...steadily(10, 1 / 9, 17)], 14, [105]]
  ])("has each note once %s", (_, times, radius, seeds) => {
    const song = { id: "song", name: "Song", duration: times[times.length - 1] + 1, tempo: 120, events: wandering(times) };
    for (const seed of seeds) {
      const island = growIsland({ songs: [song], recipe: { songs: ["song"], length: null, sound: "original", seed }, terrain: { radius } });
      expect(checkIsland(island).song.problems, `island ${seed}`).toEqual([]);
    }
  });
});

describe("taking a song apart", () => {
  const notesIn = (lines: Line[]) => lines.flatMap(({ stops }) => stops.map(({ sound: { audio } }) => (audio.generator === "phrase" ? audio.notes.length : 1))).reduce((sum, count) => sum + count);

  it("gives every instrument the moments it plays", () => {
    const lines = linesOf({ events: [note("piano", 0), note("violin", 0), note("piano", 1), note("cello", 1.5)] });
    expect(lines.map(({ instrument, stops }) => [instrument, stops.map(({ time }) => time)])).toEqual([["piano", [0, 1]], ["violin", [0]], ["cello", [1.5]]]);
  });

  it("lets each object play more where many instruments hurry at once", () => {
    const hurried = (["piano", "violin", "cello", "flute", "pluck"] as const).flatMap((instrument) => Array.from({ length: 120 }, (_, index) => note(instrument, index / 4)));
    const lines = linesOf({ events: hurried });
    expect(stopsIn(lines) / 30).toBeLessThanOrEqual(10.5);
    expect(notesIn(lines)).toBe(hurried.length);
  });

  it("lets each object play more where one instrument has more to play than the island can hold", () => {
    // Alone, it needs half the room it would in a group.
    const lines = linesOf({ events: wandering(steadily(200, 5)) }, 50);
    expect(stopsIn(lines)).toBeLessThanOrEqual(100);
    expect(notesIn(lines)).toBe(200);
    // And playing the same few notes over and over takes no more room.
    const tune = steadily(200, 5).map((time, index) => note("piano", time, ["C4", "E4", "G4", "B4"][index % 4]));
    expect(stopsIn(linesOf({ events: tune }, 50))).toBe(200);
  });

  it("can leave two moments in a row to one object, that plays them in rhythm", () => {
    const [first, second] = stopsOf({ events: [note("piano", 1, "C4"), note("piano", 1.1, "E4"), note("piano", 2.5, "G4")] });
    const both = joined(first, second);
    expect(both.time).toBe(1);
    expect(both.events.map(({ time }) => time)).toEqual([1, 1.1, 2.5]);
    expect(both.sound.audio).toMatchObject({ generator: "phrase", instrument: "piano", notes: [{ note: "C4", dt: 0 }, { note: "E4", dt: expect.closeTo(0.1) }, { note: "G4", dt: 1.5 }] });
  });

  it("leaves each instrument at least one object, however little room there is", () => {
    const lines = linesOf({ events: TRIO.flatMap((instrument) => [note(instrument, 0), note(instrument, 40)]) }, 1);
    expect(lines.map(({ stops }) => stops.length)).toEqual([1, 1, 1]);
  });

  it("keeps drum hits that come too close in rhythm, on one object", () => {
    const hits = [0, 0.1, 0.18].map((time, index): MusicEvent => ({ ...note("woodblock", time), kind: "percussion", velocity: [1, 0.4, 0.7][index] }));
    const [drums] = linesOf({ events: [...hits, note("piano", 0)] });
    expect(drums.stops).toHaveLength(1);
    expect(drums.stops[0].sound.audio).toEqual({ generator: "percussion", instrument: "woodblock", pattern: [0, 0.1, 0.18].map((dt, index) => ({ dt, velocity: [1, 0.4, 0.7][index] })) });
  });
});
