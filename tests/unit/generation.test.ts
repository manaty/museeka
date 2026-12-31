import { Midi } from "@tonejs/midi";
import { describe, expect, it } from "vitest";
import { parseIslandScene } from "../../src/data/schema";
import { computeEncounters, ENCOUNTER_STEP } from "../../src/core/encounter";
import { samplePathAtTime, samplePathState } from "../../src/core/path";
import { terrainGroundY } from "../../src/core/terrain";
import type { Path3D, Terrain, Vec3 } from "../../src/core/types";
import { demoScores } from "../../src/generation/demoScores";
import { fly, FLIGHT_LIMITS, type Course, type Drift, type Leg } from "../../src/generation/flight";
import { Ground, STONE_HEIGHT, type Landmark, type Spot, type Stone } from "../../src/generation/landscape";
import { createSeededRandom } from "../../src/generation/random";
import { generateSceneFromScores } from "../../src/generation/sceneGenerator";
import { simulateParcours } from "../../src/generation/scoreSimulator";
import { buildStone, shapeOf } from "../../src/generation/stones";
import { stopsOf } from "../../src/generation/stops";
import { clusterSpatialEvents, toSpatialScore } from "../../src/generation/clustering";
import { parseMidiArrayBuffer } from "../../src/music/midi";
import { velocityToGain } from "../../src/music/velocity";

describe("generation pipeline", () => {
  it("generates deterministic valid scenes", () => {
    const first = generateSceneFromScores(demoScores);
    const second = generateSceneFromScores(demoScores);

    expect(first.scene).toEqual(second.scene);
    expect(parseIslandScene(first.scene).paths).toHaveLength(5);
    expect(first.scene.soundObjects.length).toBeGreaterThan(12);
  });

  it("does not start the public melody path with foreign continuous drones active", () => {
    const { scene } = generateSceneFromScores(demoScores);
    const path = scene.paths[0];
    const player = samplePathState(path, 0, 0);
    const activeContinuous = computeEncounters(player, scene.soundObjects)
      .filter((encounter) => encounter.field.intensity >= 0.34)
      .map((encounter) => scene.soundObjects.find((object) => object.id === encounter.objectId))
      .filter((object) => object?.trigger.mode === "continuous");

    expect(activeContinuous).toHaveLength(0);
  });

  it("clusters reusable spatial events", () => {
    const spatial = toSpatialScore(demoScores[0]);
    const clusters = clusterSpatialEvents(spatial, 123);
    expect(clusters.some((cluster) => cluster.events.length > 1)).toBe(true);
  });

  it("parses browser MIDI data into a MusicScore", () => {
    const midi = new Midi();
    const track = midi.addTrack();
    track.addNote({ midi: 60, time: 0, duration: 0.4, velocity: 0.8 });
    track.addNote({ midi: 64, time: 0.5, duration: 0.4, velocity: 0.7 });
    const bytes = midi.toArray();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const score = parseMidiArrayBuffer(copy.buffer, "unit");
    expect(score.events.length).toBeGreaterThanOrEqual(1);
    expect(score.tracks?.[0]?.notes).toHaveLength(2);
    expect(score.tracks?.[0]?.notes[0]).toMatchObject({ note: "C4", midi: 60, time: 0, ticks: 0 });
    expect(score.ppq).toBeGreaterThan(0);
    expect(score.tempo).toBeGreaterThan(0);
  });

  it("maps MIDI velocity to audible playback gain", () => {
    expect(velocityToGain(0)).toBe(0);
    expect(velocityToGain(0.1)).toBeGreaterThan(0.3);
    expect(velocityToGain(0.5)).toBeGreaterThan(0.65);
    expect(velocityToGain(1)).toBe(1);
  });
});

describe("the land as the search sees it", () => {
  it("misses nothing of what someone sculpted", () => {
    const size = 64;
    const heights = Array.from({ length: size * size }, (_, i) => ((i * 7) % 5) * 4 - 6); // rough, and under the sea here and there
    const terrain: Terrain = { type: "simple_island", radius: 40, heightScale: 10, seed: 7, relief: { size, heights } };
    const ground = new Ground(terrain);
    let furthest = 0;
    for (let x = -36; x <= 36; x += 0.37) for (let z = -36; z <= 36; z += 0.37) furthest = Math.max(furthest, Math.abs(ground.at(x, z) - terrainGroundY(x, z, terrain)));
    expect(furthest).toBeLessThan(0.6);
  });
});

describe("a flight between two stones", () => {
  const terrain: Terrain = { type: "simple_island", radius: 96, heightScale: 14, seed: 7 };
  const ground = new Ground(terrain);
  const stoneAt = (x: number, z: number): Spot => ({ x, y: ground.at(x, z) + STONE_HEIGHT, z, across: 0.9, up: 1.1 });
  const [from, between, to] = [stoneAt(10, 40), stoneAt(16, 43), stoneAt(22, 46)];
  const course: Course = { from, to, start: 2, duration: 0.7, leaving: [17, 8], arriving: [17, 9] };
  const flight = ({ land = ground, stones = [], landmarks = [] }: { land?: Ground; stones?: Spot[]; landmarks?: Landmark[] } = {}) =>
    fly(course, { ground: land, landmarks, reach: 1, stonesWithin: () => [from, ...stones, to] })!;
  const momentsOf = ({ samples }: Leg) => Array.from({ length: samples.length / 3 }, (_, i) => samples.slice(i * 3, i * 3 + 3));
  /** What the player follows, straight on for a moment before and after the flight. */
  const pathAlong = ({ from, to, start, duration, velocityFrom, velocityTo, middle }: Leg): Path3D => {
    const near = ({ x, y, z }: Spot, [vx, vy, vz]: Vec3, time: number): Vec3 => [x + vx * time, y + vy * time, z + vz * time];
    const end = start + duration;
    return {
      id: "path",
      name: "Path",
      duration: end + 0.1,
      mode: "flying",
      speedScale: 1,
      constraints: { ...FLIGHT_LIMITS, maxCurvature: 1 },
      interpolation: "hermite",
      points: [
        { t: start - 0.1, p: near(from, velocityFrom, -0.1), v: velocityFrom },
        { t: start, p: near(from, velocityFrom, 0), v: velocityFrom },
        { t: start + duration / 2, ...middle },
        { t: end, p: near(to, velocityTo, 0), v: velocityTo },
        { t: end + 0.1, p: near(to, velocityTo, 0.1), v: velocityTo }
      ]
    };
  };

  it("is checked along the very curve the player follows", () => {
    const leg = flight({ stones: [between] });
    const { start, duration } = course;
    const path = pathAlong(leg);
    momentsOf(leg).forEach((checked, i, { length }) => {
      const followed = samplePathAtTime(path, start + (duration * i) / (length - 1));
      followed.forEach((value, axis) => expect(checked[axis], `axis ${axis} at moment ${i}`).toBeCloseTo(value, 3));
    });
  });

  it("makes each of the two sing once, however it turns or dives", () => {
    const steep: Terrain = { ...terrain, heightScale: 120 };
    const land = new Ground(steep);
    const [stop] = stopsOf({ events: [demoScores[0].events[0]] });
    const singingAt = (x: number, z: number): Stone => ({ key: stop.sound.key, x, y: land.at(x, z) + STONE_HEIGHT, z, ...shapeOf(stop.sound), length: stop.sound.length, heading: 0, stop });
    const random = createSeededRandom(3);
    const towards = (length: number): Drift => {
      const angle = random() * Math.PI * 2;
      return [Math.sin(angle) * length, Math.cos(angle) * length];
    };
    const sung: string[] = [];
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      const [x, z] = towards(3 + random() * 9);
      const [left, reached] = [singingAt(10, 40), singingAt(10 + x, 40 + z)];
      const duration = Math.round(7 + random() * 70) * ENCOUNTER_STEP;
      const leg = fly({ from: left, to: reached, start: 0.1, duration, leaving: towards(1 + random() * 14), arriving: towards(1 + random() * 14) }, { ground: land, landmarks: [], reach: 2, stonesWithin: () => [left, reached] });
      if (leg) sung.push(simulateParcours(pathAlong(leg), [buildStone(left, "left", () => 0), buildStone(reached, "reached", () => 0)], steep).produced.map(({ sourceObjectId }) => sourceObjectId).join(", "));
    }
    expect(sung.length).toBeGreaterThan(200);
    expect(new Set(sung)).toEqual(new Set(["left, reached"]));
  });

  it("hops over a stone, a building or a mound in its way", () => {
    const depth = ([x, y, z]: Float32Array) => Math.hypot((x - between.x) / between.across, (y - between.y) / between.up, (z - between.z) / between.across);
    const nearest = (leg: Leg) => Math.min(...momentsOf(leg).map(depth));
    expect(nearest(flight())).toBeLessThan(1);
    expect(nearest(flight({ stones: [between] }))).toBeGreaterThan(0.999);

    // The way crosses the edge of this one, not its middle.
    const tower: Landmark = { x: 16.8, z: 41.4, radius: 2.2, height: 2.4 };
    const top = ground.at(tower.x, tower.z) + tower.height;
    const lowest = (leg: Leg) => Math.min(...momentsOf(leg).flatMap(([x, y, z]) => (Math.hypot(x - tower.x, z - tower.z) < tower.radius ? y : [])));
    expect(lowest(flight())).toBeLessThan(top);
    expect(lowest(flight({ landmarks: [tower] }))).toBeGreaterThan(top - 0.001);

    const size = 97; // a point every 2 metres, the middle of the way at 56, 69.5
    const heights = Array.from({ length: size * size }, (_, i) => 2.5 * Math.exp(-(((i % size) - 56) ** 2 + (Math.floor(i / size) - 69.5) ** 2) / 4));
    const land = new Ground({ ...terrain, relief: { size, heights } });
    const clearance = (leg: Leg) => Math.min(...momentsOf(leg).map(([x, y, z]) => y - land.at(x, z)));
    expect(clearance(flight())).toBeLessThan(FLIGHT_LIMITS.minGroundClearance);
    expect(clearance(flight({ land }))).toBeGreaterThan(FLIGHT_LIMITS.minGroundClearance);
  });
});
