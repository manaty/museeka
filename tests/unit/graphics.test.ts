import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { terrainGroundY } from "../../src/core/terrain";
import type { IslandScene } from "../../src/core/types";
import { buildCameraRail, sampleCameraRail } from "../../src/graphics/cameraRail";
import { createMood, duskMood, pitchClassHue, pitchClassOf } from "../../src/graphics/palette";

const scene = JSON.parse(readFileSync("public/data/museeka_demo_scene.json", "utf8")) as IslandScene;
const groundAt = (x: number, z: number) => terrainGroundY(x, z, scene.terrain);

describe("camera rail", () => {
  it.each(scene.paths.map((path) => [path.name, path] as const))("films %s smoothly and above ground", (_, path) => {
    const rail = buildCameraRail(path, groundAt);
    const pose = new Float32Array(6);
    let previous: { position: number[]; bearing: number } | null = null;
    for (let time = 0; time <= path.duration; time += 0.1) {
      sampleCameraRail(rail, time, pose);
      const [x, y, z, fx, , fz] = pose;
      expect(y).toBeGreaterThan(groundAt(x, z) + 3);
      const bearing = Math.atan2(fx - x, fz - z);
      if (previous) {
        const moved = Math.hypot(x - previous.position[0], y - previous.position[1], z - previous.position[2]);
        const turned = Math.abs(Math.atan2(Math.sin(bearing - previous.bearing), Math.cos(bearing - previous.bearing)));
        expect(moved).toBeLessThan(4); // under 40 m/s
        expect(turned).toBeLessThan(0.07); // under 40° per second: no whip
      }
      previous = { position: [x, y, z], bearing };
    }
  });
});

describe("palette", () => {
  it("reads pitch classes from note names", () => {
    expect(["C4", "F#3", "Bb5", "Cb2", "B#-1"].map(pitchClassOf)).toEqual([0, 6, 10, 11, 0]);
    expect(pitchClassOf("kick")).toBeNull();
  });

  it("gives twelve distinct hues and keeps fifths adjacent", () => {
    const hues = Array.from({ length: 12 }, (_, pitchClass) => pitchClassHue(pitchClass));
    expect(new Set(hues).size).toBe(12);
    for (let pitchClass = 0; pitchClass < 12; pitchClass += 1) {
      const gap = Math.abs(hues[pitchClass] - hues[(pitchClass + 7) % 12]);
      expect(Math.min(gap, 360 - gap)).toBe(30);
    }
  });

  it("moves from day to night without jumps", () => {
    let previous = duskMood(0, createMood()).lightIntensity;
    for (let progress = 0.01; progress <= 1; progress += 0.01) {
      const { lightIntensity } = duskMood(progress, createMood());
      expect(Math.abs(lightIntensity - previous)).toBeLessThan(0.25);
      previous = lightIntensity;
    }
    expect(duskMood(0.5, createMood()).disc).toBe(0); // the sun and moon swap places unseen
  });
});
