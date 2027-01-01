import { readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { terrainGroundY } from "../../src/core/terrain";
import type { IslandScene, PlayerState, Vec3 } from "../../src/core/types";
import { buildCameraRail, sampleCameraRail } from "../../src/graphics/cameraRail";
import type { ParticleSystem } from "../../src/graphics/effects";
import { Firefly } from "../../src/graphics/firefly";
import { InstancedField } from "../../src/graphics/InstancedField";
import { modelGeometry, type ModelId } from "../../src/graphics/models";
import { pitchClassHue, pitchClassOf } from "../../src/graphics/hues";
import { createMood, duskMood, lightOf } from "../../src/graphics/palette";
import { SCULPTURES } from "../../src/graphics/sculptures";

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

  it.each(["#000000", "#1a237e", "#5a0b0b", "#0b3d0b"])("finds a light for what is as dark as %s", (color) => {
    const { r, g, b } = lightOf(color);
    expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeGreaterThan(0.17);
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

describe("a firefly among others", () => {
  it("draws its whole ribbon in the colour it wears, even one chosen in the middle of the song", () => {
    const [path] = scene.paths;
    const firefly = new Firefly(path, { glow: new THREE.Texture(), among: true });
    const flyTo = (time: number) => firefly.fly({ position: [0, 9, 0], time } as PlayerState, time, 0.1, { emit() {} } as unknown as ParticleSystem);
    const inked = () => firefly.ribbon.mesh.geometry.getAttribute("aColor");
    const [red, blue] = [new THREE.Color("#ff0000"), new THREE.Color("#0000ff")];
    firefly.wear(red);
    flyTo(5);
    expect(new THREE.Color().fromBufferAttribute(inked(), 0)).toEqual(red);
    firefly.wear(blue);
    flyTo(5.1);
    for (const point of [0, 50, 200]) expect(new THREE.Color().fromBufferAttribute(inked(), point)).toEqual(blue);
  });
});

describe("sculptures", () => {
  const measure = (model: ModelId, fine: boolean) => {
    const { position, aBase, aWeights } = modelGeometry(model, fine).attributes;
    const size = new THREE.Box3().setFromArray(Array.from(position.array)).getSize(new THREE.Vector3());
    return { size, triangles: position.count / 3, values: [position, aBase, aWeights].flatMap(({ array }) => Array.from(array)) };
  };

  it.each(Object.keys(SCULPTURES) as ModelId[])("carves %s twice at about the same size, once in detail", (model) => {
    const [light, fine] = [measure(model, false), measure(model, true)];
    for (const { values } of [light, fine]) expect(values.every(Number.isFinite)).toBe(true);
    for (const axis of ["x", "y", "z"] as const) {
      expect(light.size[axis] / fine.size[axis]).toBeGreaterThan(axis === "y" ? 0.9 : 0.8); // small parts are left out
      expect(light.size[axis] / fine.size[axis]).toBeLessThan(1.1);
    }
    expect(fine.triangles).toBeGreaterThan(light.triangles * 2);
    // Hundreds of light ones and dozens of fine ones are on screen at once.
    expect(light.triangles).toBeLessThan(620);
    expect(fine.triangles).toBeLessThan(4500);
  });
});

describe("fine models near the camera", () => {
  const standing = (x: number, z: number) => ({ position: [x, 0, z] as Vec3, rotation: [0, 0, 0] as Vec3, scale: [1, 1, 1] as Vec3 });
  const plant = (...spots: Array<[number, number]>) => {
    const uniforms = { uTime: { value: 0 }, uGlowGain: { value: 1 }, uRise: { value: Infinity } };
    const field = new InstancedField(modelGeometry("statue"), spots.map(([x, z]) => ({ transform: standing(x, z), tint: new THREE.Color("#fff") })), uniforms);
    field.refine(modelGeometry("statue", true));
    const closeUp = field.mesh.children[0] as THREE.InstancedMesh;
    const camera = new THREE.PerspectiveCamera(55, 1.6, 0.5, 2000); // at the origin, looking down -z
    const view = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
    const places = () => Array.from({ length: closeUp.count }, (_, slot) => [closeUp.instanceMatrix.array[slot * 16 + 12], closeUp.instanceMatrix.array[slot * 16 + 14]]);
    const look = (seconds = 1, detail = 1) => field.lookFrom(camera.position, view, detail, seconds);
    /** How far the fine model has taken over from the light one, for each copy. */
    const shares = () => spots.map((_, index) => field.mesh.geometry.getAttribute("iState").getZ(index));
    return { field, closeUp, places, look, shares };
  };

  it("draws only those near and in view", () => {
    const { look, places } = plant([0, -10], [0, 10], [2, -14], [0, -200]);
    look();
    expect(places()).toEqual([[0, -10], [2, -14]]);
    look(1, 0);
    expect(places()).toEqual([]);
  });

  it("take over little by little, but at once at first sight and out of sight", () => {
    const { look, places, shares } = plant([0, -10], [0, 10], [0, -200]);
    look(0.05);
    expect(shares()).toEqual([1, 1, 0]);
    look(0.05, 0);
    expect(shares()).toEqual([expect.closeTo(0.8), 0, 0]);
    expect(places()).toEqual([[0, -10]]);
    for (let frame = 0; frame < 5; frame += 1) look(0.05, 0);
    expect(shares()).toEqual([0, 0, 0]);
    look(0.05);
    expect(shares()).toEqual([expect.closeTo(0.2), 1, 0]);
  });

  it("keeps up with stones that sing or move", () => {
    const { field, closeUp, look, places } = plant([0, 10], [0, -10]);
    look();
    field.setState(1, 0.5, 1);
    field.commitState();
    look();
    expect(Array.from(closeUp.geometry.getAttribute("iState").array.slice(0, 3))).toEqual([0.5, 1, 1]);
    field.place(1, standing(3, -12));
    look();
    expect(places()).toEqual([[3, -12]]);
  });
});
