import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateField, fieldReach } from "../../src/core/fields";
import type { Encounter, IslandScene, SoundObject } from "../../src/core/types";
import { MuseekaRuntime } from "../../src/runtime/MuseekaRuntime";

const heard: string[] = [];

// The real engine needs a Web Audio context; what matters here is what it is told.
vi.mock("../../src/audio/AudioEngine", () => ({
  AudioEngine: class {
    setMasterVolume() {}
    setPermissivePeakGuard() {}
    reset() {}
    takeNotes() {
      return [];
    }
    update(_objects: SoundObject[], encounters: Encounter[], time: number) {
      for (const { objectId, field } of encounters) {
        if (field.intensity > 0) heard.push(`${time.toFixed(2)} ${objectId} ${field.intensity.toFixed(6)}`);
      }
    }
  }
}));

const scene = JSON.parse(readFileSync("public/data/museeka_demo_scene.json", "utf8")) as IslandScene;

function play(framesPerSecond: number, seconds: number): string[] {
  heard.length = 0;
  const runtime = new MuseekaRuntime(scene);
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
