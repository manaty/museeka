import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateField, fieldReach } from "../../src/core/fields";
import { samplePathAtTime } from "../../src/core/path";
import type { Encounter, InstrumentId, IslandScene, MusicEvent, SoundObject } from "../../src/core/types";
import { generateSceneFromScores } from "../../src/generation/sceneGenerator";
import { MuseekaRuntime } from "../../src/runtime/MuseekaRuntime";

const heard: string[] = [];
/** What each firefly was told about: its number and the object. */
let told = new Set<string>();

// The real engine needs a Web Audio context; what matters here is what it is told.
vi.mock("../../src/audio/AudioEngine", () => ({
  AudioEngine: class {
    setMasterVolume() {}
    setPermissivePeakGuard() {}
    reset() {}
    takeNotes() {
      return [];
    }
    update(objects: SoundObject[], encounters: Encounter[], time: number, _lateBy: number, firefly: number) {
      for (const { objectId, field } of encounters) {
        if (field.intensity > 0) heard.push(`${time.toFixed(2)} ${objectId} ${field.intensity.toFixed(6)}`);
      }
      for (const { id } of objects) told.add(`${firefly} ${id}`);
    }
  }
}));

const scene = JSON.parse(readFileSync("public/data/museeka_demo_scene.json", "utf8")) as IslandScene;

function play(framesPerSecond: number, seconds: number, island = scene): string[] {
  heard.length = 0;
  const runtime = new MuseekaRuntime(island);
  runtime.setPlaying(true);
  for (let frame = 0; frame < framesPerSecond * seconds; frame += 1) runtime.update(1 / framesPerSecond);
  return [...heard];
}

describe("MuseekaRuntime", () => {
  beforeEach(() => void (heard.length = 0));

  it("plays the same encounters at any frame rate", () => {
    const reference = play(50, 10);
    expect(reference.length).toBeGreaterThan(100);
    for (const rate of [12, 60, 144]) expect(play(rate, 10)).toEqual(reference);
  });

  it("keeps tempo when frames are slow", () => {
    const runtime = new MuseekaRuntime(scene);
    runtime.setPlaying(true);
    for (let frame = 0; frame < 50; frame += 1) runtime.update(0.1);
    expect(runtime.update(0).time).toBeCloseTo(5, 5);
  });

  it("does not fast-forward after the tab was asleep", () => {
    const runtime = new MuseekaRuntime(scene);
    runtime.setPlaying(true);
    expect(runtime.update(60).time).toBeLessThan(0.5);
  });

  it("applies a look movement once, however many steps the frame takes", () => {
    const turn = (dt: number) => {
      const runtime = new MuseekaRuntime(scene);
      runtime.setMode("freefly", { position: [0, 60, 0], yaw: 0, pitch: 0 });
      runtime.setFreeFlyInput({ forward: 0, right: 0, up: 0, lookDx: 0.3, lookDy: 0, targetPoint: null, sprint: false });
      return runtime.update(dt).freeFlyYaw;
    };
    expect(turn(0.2)).toBeCloseTo(0.3, 6);
    expect(turn(0.01)).toBeCloseTo(0.3, 6);
  });
});

describe("several fireflies", () => {
  const instruments: InstrumentId[] = ["flute", "piano", "cello"];
  const events = instruments.flatMap((instrument, part) =>
    Array.from({ length: 16 }, (_, index): MusicEvent => ({
      id: `${instrument}_${index}`, time: index / 2 + part / 10, duration: 0.3, kind: "note", notes: [`${"CDEFGAB"[(index * 3 + part) % 7]}${5 - part}`], velocity: 0.8, channel: part, instrument
    }))
  );
  const { scene: island } = generateSceneFromScores([{ id: "trio", name: "Trio", duration: 9, tempo: 120, events }], { seed: 3, meta: { name: "", author: "", description: "" } });

  it("each listen to their own objects, the same at any frame rate", () => {
    const [{ instrument, companions = [] }] = island.paths;
    const reference = play(50, 9, island);
    for (const rate of [12, 144]) expect(play(rate, 9, island)).toEqual(reference);
    told = new Set();
    play(50, 9, island);
    const flock = [instrument, ...companions.map((companion) => companion.instrument)];
    expect(new Set(flock)).toEqual(new Set(instruments));
    const touched = [...told].map((line) => line.split(" ") as [string, string]);
    for (const [firefly, id] of touched) expect(island.soundObjects.find((stone) => stone.id === id)!.singsFor).toBe(flock[Number(firefly)]);
    expect(new Set(touched.map(([, id]) => id)).size).toBe(island.soundObjects.length);
  });

  it("are all shown where they are, and wait while the visitor flies alone", () => {
    const runtime = new MuseekaRuntime(island);
    runtime.setPlaying(true);
    for (let frame = 0; frame < 60; frame += 1) runtime.update(1 / 60);
    const { time, player, companions } = runtime.update(0);
    expect(player.position).toEqual(samplePathAtTime(island.paths[0], time));
    island.paths[0].companions!.forEach((companion, index) => expect(companions[index].position).toEqual(samplePathAtTime({ ...island.paths[0], ...companion }, time)));

    for (const { id, transform } of island.soundObjects) {
      heard.length = 0;
      runtime.setMode("path");
      runtime.setMode("freefly", { position: transform.position, yaw: 0, pitch: 0 });
      expect(runtime.update(0.02).companions).toEqual([]);
      expect(heard.some((line) => line.includes(` ${id} `))).toBe(true);
    }
  });
});

describe("fieldReach", () => {
  it("never excludes a point where the field is audible", () => {
    const transform = { position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] };
    const fields = [
      { shape: "sphere", params: { radius: 3 } },
      { shape: "ellipsoid", params: { radius: [2.4, 1.6, 5] } },
      { shape: "cone", params: { range: 8, angleDegrees: 60, direction: [0, 0, 1] } },
      { shape: "ring", params: { centerRadius: 4, thickness: 1.5, heightRange: [-1, 3] } }
    ] as const;
    for (const field of fields as unknown as SoundObject["field"][]) {
      const reach = fieldReach(field);
      const audible: number[][] = [];
      for (let x = -10; x <= 10; x += 0.8) {
        for (let y = -10; y <= 10; y += 0.8) {
          for (let z = -10; z <= 10; z += 0.8) {
            if (Math.hypot(x, y, z) > reach && evaluateField(field, transform, [x, y, z]).intensity !== 0) audible.push([x, y, z]);
          }
        }
      }
      expect(audible, field.shape).toEqual([]);
    }
  });
});
