import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { samplePathAtTime } from "../../src/core/path";
import { terrainGroundY } from "../../src/core/terrain";
import type { InstrumentId, MusicEvent, SoundObject, Vec3 } from "../../src/core/types";
import { parseIslandScene } from "../../src/data/schema";
import { parseMidiArrayBuffer } from "../../src/music/midi";
import { checkIsland } from "../../src/studio/island/check";
import { changeStone, lookAlike, moveStone, removeStone, standAt, voiced } from "../../src/studio/island/edits";
import { readIsland, writeIsland } from "../../src/studio/island/files";
import { growIsland, type Creation } from "../../src/studio/island/grow";

const SONG = "path-frere-jacques";

function songFrom(file: string, id: string) {
  const bytes = readFileSync(`public/data/midi/${file}`);
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return { ...parseMidiArrayBuffer(buffer, id), id };
}

let grown: Creation;
beforeAll(() => {
  grown = growIsland({ songs: [songFrom("03-frere-jacques.mid", SONG)], recipe: { songs: [SONG], length: 30, sound: "flute", seed: 5 } });
}, 60_000);

const check = (scene = grown.scene) => checkIsland({ scene, scores: grown.scores })[SONG];
const busiest = () => Object.entries(check().visits).sort((a, b) => b[1] - a[1])[0][0];
const stoneCalled = (id: string) => grown.scene.soundObjects.find((stone) => stone.id === id)!;
/** The free spot nearest to `metres` away from a stone. */
function beside(id: string, metres: number): Vec3 {
  const stone = stoneCalled(id);
  const [x, , z] = stone.transform.position;
  for (let turn = 0; turn < 24; turn += 1) {
    const spot = standAt(grown.scene, stone, x + Math.cos(turn) * metres, z + Math.sin(turn) * metres);
    if (spot) return spot;
  }
  throw new Error(`No room within ${metres} m of ${id}`);
}

describe("growing an island in the Studio", () => {
  it("plays the opening asked for, on the instrument asked for", () => {
    const { expected, inPlace, problems, visits } = check();
    expect(inPlace).toBe(expected);
    expect(problems).toEqual([]);
    expect(Object.keys(visits)).toHaveLength(grown.scene.soundObjects.length);
    expect(new Set(grown.scene.soundObjects.map(({ audio }) => audio.instrument))).toEqual(new Set(["flute"]));
    expect(grown.scores[SONG].duration).toBeLessThanOrEqual(30);
  });

  it("lets a song of drums alone keep its drums", () => {
    const beat = Array.from({ length: 12 }, (_, index): MusicEvent => ({
      id: `hit_${index}`, time: index / 2, duration: 0.1, kind: "percussion", notes: ["C2"], velocity: 0.8, channel: 9, instrument: "woodblock"
    }));
    const drums = { id: "drums", name: "Drums", duration: 6, tempo: 120, events: beat };
    const made = growIsland({ songs: [drums], recipe: { songs: ["drums"], length: 30, sound: "piano", seed: 5 } });
    expect(checkIsland(made).drums).toMatchObject({ expected: 12, inPlace: 12, problems: [] });
  });

  it("builds on the land it is given", () => {
    const songs = [songFrom("03-frere-jacques.mid", SONG)];
    const { scene } = growIsland({ songs, recipe: { songs: [SONG], length: 10, sound: "piano", seed: 5 }, terrain: { radius: 60, heightScale: 4 } });
    expect(scene.terrain).toMatchObject({ radius: 60, heightScale: 4, seed: 5 });
  });
});

describe("editing an island", () => {
  it.each([2, 5, 9])("takes the flight along when a stone moves %i m, so the song still holds", (metres) => {
    const id = busiest();
    const moved = moveStone(grown.scene, id, beside(id, metres));
    const { inPlace, expected, problems } = check(moved);
    expect({ inPlace, problems }).toEqual({ inPlace: expected, problems: [] });
  });

  it("still reaches every other stone exactly when it did", () => {
    const id = busiest();
    const moved = moveStone(grown.scene, id, beside(id, 5));
    const others = new Set(grown.scene.soundObjects.filter((stone) => stone.id !== id).map(({ transform }) => transform.position.join()));
    const touches = grown.scene.paths[0].points.filter(({ p }) => others.has(p.join()));
    expect(touches.length).toBeGreaterThan(10);
    for (const { t, p } of touches) expect(samplePathAtTime(moved.paths[0], t)).toEqual(p);
  });

  it("leaves the original untouched, so a change can be undone", () => {
    const before = JSON.stringify(grown.scene);
    moveStone(grown.scene, busiest(), beside(busiest(), 2));
    removeStone(grown.scene, busiest());
    expect(JSON.stringify(grown.scene)).toBe(before);
  });

  it("keeps a stone as high above the ground as it was", () => {
    const { id, transform } = grown.scene.soundObjects[0];
    const height = ([x, y, z]: Vec3) => y - terrainGroundY(x, z, grown.scene.terrain);
    expect(height(beside(id, 6))).toBeCloseTo(height(transform.position), 2);
  });

  it("refuses the sea, the temple and the spot another stone stands on", () => {
    const [stone, other] = grown.scene.soundObjects;
    const [x, , z] = other.transform.position;
    expect(standAt(grown.scene, stone, grown.scene.terrain.radius * 2, 0)).toBeNull();
    expect(standAt(grown.scene, stone, 0, 0)).toBeNull();
    expect(standAt(grown.scene, stone, x + 1, z)).toBeNull();
  });

  it("says which notes go missing with a stone, and when", () => {
    const id = busiest();
    const visits = check().visits[id];
    const { inPlace, expected, problems } = check(removeStone(grown.scene, id));
    expect(inPlace).toBeLessThan(expected);
    expect(problems).toHaveLength(visits);
    expect(problems.every(({ kind }) => kind === "missing")).toBe(true);
    expect(problems[0].time).toBeGreaterThanOrEqual(0);
  });

  it("accepts a new voice as part of the song", () => {
    const { problems } = check(changeStone(grown.scene, busiest(), (stone) => ({ ...stone, audio: voiced(stone.audio, "cello") })));
    expect(problems).toEqual([]);
  });

  it("dresses alike the notes of one instrument, or everything one firefly plays", () => {
    const note = grown.scene.soundObjects.find(({ audio }) => audio.generator === "note")!;
    const chord: SoundObject = { ...note, audio: { generator: "chord", instrument: "flute", notes: ["C4", "E4"], duration: 1, velocity: 1 } };
    const cello: SoundObject = { ...note, audio: voiced(note.audio, "cello") };
    expect([note, chord, cello].map((other) => lookAlike(note, other))).toEqual([true, false, false]);
    const playedBy = (singsFor: InstrumentId, stone: SoundObject): SoundObject => ({ ...stone, singsFor });
    expect([playedBy("flute", chord), playedBy("cello", note)].map((other) => lookAlike(playedBy("flute", cello), other))).toEqual([true, false]);
  });

  it("hears an extra note when a stone stands in the way", () => {
    const [first] = grown.scene.soundObjects;
    const { p } = grown.scene.paths[0].points[9];
    const intruder = { ...first, id: "intruder", transform: { ...first.transform, position: p } };
    const { problems } = check({ ...grown.scene, soundObjects: [...grown.scene.soundObjects, intruder] });
    expect(problems.some(({ kind, stone }) => kind === "extra" && stone === "intruder")).toBe(true);
  });
});

describe("island files", () => {
  it("from before each instrument had its firefly leave the sound to the song, unless one was chosen", () => {
    const { studio, ...scene } = JSON.parse(writeIsland(grown));
    const soundOf = (sound: string) => readIsland({ ...scene, studio: { scores: studio.scores, recipe: { ...studio.recipe, sound } } }).recipe.sound;
    expect(["piano", "flute"].map(soundOf)).toEqual(["original", "flute"]);
  });

  it("come back as they were, still playing the song", () => {
    const back = readIsland(JSON.parse(writeIsland(grown)));
    expect(back.recipe).toEqual(grown.recipe);
    expect(back.scene.soundObjects).toHaveLength(grown.scene.soundObjects.length);
    expect(checkIsland(back)[SONG].problems).toEqual([]);
  });

  it("can be opened as plain scenes", () => {
    expect(parseIslandScene(JSON.parse(writeIsland(grown))).paths).toHaveLength(1);
  });

  it("hold an island made elsewhere to what it plays now", () => {
    const opened = readIsland(JSON.parse(readFileSync("public/data/museeka_demo_scene.json", "utf8")));
    const results = Object.values(checkIsland(opened));
    expect(results).toHaveLength(5);
    expect(results.every(({ expected, problems }) => expected > 80 && problems.length === 0)).toBe(true);
  });

  it("are refused when they hold something else", () => {
    expect(() => readIsland({ hello: "world" })).toThrow();
    expect(() => readIsland(null)).toThrow();
  });
});
