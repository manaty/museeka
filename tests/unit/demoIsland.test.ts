import { readFileSync } from "node:fs";
import { Midi } from "@tonejs/midi";
import { describe, expect, it, vi } from "vitest";
import { samplePathAtTime } from "../../src/core/path";
import { terrainGroundY } from "../../src/core/terrain";
import { parseIslandScene } from "../../src/data/schema";
import { FLIGHT_LIMITS } from "../../src/generation/flight";
import { simulateParcours } from "../../src/generation/scoreSimulator";
import { MuseekaRuntime } from "../../src/runtime/MuseekaRuntime";

// The real audio engine decides which stones sing; only the sound itself is faked.
vi.mock("tone", () => {
  class Node {
    volume = { value: 0 };
    loaded = true;
    connect = () => this;
    chain = () => this;
    toDestination = () => this;
    disconnect() {}
    dispose() {}
    triggerAttack() {}
    triggerRelease() {}
    triggerAttackRelease() {}
    releaseAll() {}
  }
  class Sampler extends Node {
    constructor(options?: { onload?: () => void }) {
      super();
      queueMicrotask(() => options?.onload?.());
    }
  }
  return {
    Gain: Node,
    Analyser: Node,
    PolySynth: Node,
    Synth: Node,
    Limiter: Node,
    Reverb: Node,
    Sampler,
    Recorder: class {
      static supported = false;
    },
    start: async () => {},
    loaded: async () => {},
    now: () => 0,
    gainToDb: (gain: number) => gain,
    Destination: { volume: { value: 0 } },
    getContext: () => ({ lookAhead: 0 }),
    Frequency: (note: string) => ({ transpose: () => ({ toNote: () => note }) })
  };
});

/** The island that ships, checked against the MIDI files rather than our own reading of them. */
const scene = parseIslandScene(JSON.parse(readFileSync("public/data/museeka_demo_scene.json", "utf8")));
const SONGS: Array<{ path: string; file: string; until?: number }> = [
  { path: "path-ode-to-joy", file: "01-ode-to-joy.mid" },
  { path: "path-pachelbel-canon", file: "02-pachelbel-canon.mid", until: 90 },
  { path: "path-frere-jacques", file: "03-frere-jacques.mid" },
  { path: "path-bach-prelude-c", file: "04-bach-prelude-c.mid" },
  { path: "path-greensleeves", file: "05-greensleeves.mid" }
];
const ON_TIME = 0.03;

const pathOf = (id: string) => scene.paths.find((path) => path.id === id)!;
const simulated = (id: string) => simulateParcours(pathOf(id), scene.soundObjects, scene.terrain).produced;

describe("the demo island", () => {
  it.each(SONGS)("plays $file note for note, on time, and nothing else", ({ path, file, until = Infinity }) => {
    const { tracks } = new Midi(readFileSync(`public/data/midi/${file}`));
    const written = tracks.flatMap(({ notes }) => notes).filter(({ time, duration }) => time + duration <= until);
    const heard = simulated(path);

    const unheard = written.filter(({ midi, time }) => {
      const index = heard.findIndex((note) => note.midi === midi && Math.abs(note.time - time) <= ON_TIME);
      if (index >= 0) heard.splice(index, 1);
      return index < 0;
    });
    expect(unheard.map(({ name, time }) => `${name} at ${time.toFixed(2)} s`)).toEqual([]);
    expect(heard.map(({ noteName, time }) => `${noteName} at ${time.toFixed(2)} s`)).toEqual([]);
  });

  it.each(SONGS)("sounds live exactly as simulated: $path", async ({ path }) => {
    const runtime = new MuseekaRuntime(scene);
    await runtime.unlockAudio();
    runtime.setPath(path);
    runtime.setPlaying(true);
    const frame = 1 / 60;
    const sung = new Map<string, number>();
    for (let time = 0; time < pathOf(path).duration + 0.5; time += frame) {
      for (const { objectId, notes } of runtime.update(frame).notes) sung.set(objectId, (sung.get(objectId) ?? 0) + notes.length);
    }
    const expected = new Map<string, number>();
    for (const { sourceObjectId } of simulated(path)) expected.set(sourceObjectId, (expected.get(sourceObjectId) ?? 0) + 1);
    expect(Object.fromEntries([...sung].sort())).toEqual(Object.fromEntries([...expected].sort()));
  });

  it("is flown gently: no rush, and never into a hill", () => {
    const step = 0.02;
    for (const path of scene.paths) {
      for (let time = step; time <= path.duration; time += step) {
        const [x, y, z] = samplePathAtTime(path, time);
        const before = samplePathAtTime(path, time - step);
        expect(Math.hypot(x - before[0], y - before[1], z - before[2]) / step, `speed on ${path.id} at ${time.toFixed(2)} s`).toBeLessThanOrEqual(FLIGHT_LIMITS.maxSpeed);
        expect(y - terrainGroundY(x, z, scene.terrain), `height on ${path.id} at ${time.toFixed(2)} s`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("has no stone that no flight plays", () => {
    const played = new Set(scene.paths.flatMap(({ id }) => simulated(id).map(({ sourceObjectId }) => sourceObjectId)));
    expect(scene.soundObjects.filter(({ id }) => !played.has(id)).map(({ id }) => id)).toEqual([]);
  });
});
