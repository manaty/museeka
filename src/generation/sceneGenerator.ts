import type { FoldingPlan, GenerationReport, IslandScene, MusicScore, Path3D, Terrain, Vec3 } from "../core/types";
import { terrainGroundY } from "../core/terrain";
import { noteNameToMidi } from "../music/notes";
import { FLIGHT_LIMITS } from "./flight";
import { Island, landmarksOf } from "./landscape";
import { compareProduced } from "./scoreCompare";
import { simulateParcours } from "./scoreSimulator";
import { buildStone, shapeOf, stoneIds, type NoteLooks } from "./stones";
import { stopsOf, type Stop } from "./stops";
import { weaveSong } from "./weaver";

export type IslandOptions = {
  /** Same songs and same seed: same island. */
  seed?: number;
  meta?: Partial<IslandScene["meta"]>;
  /** The lie of the land; the demo island's where not given. */
  terrain?: Partial<Omit<Terrain, "type" | "seed">>;
  looks?: NoteLooks;
  /** Compass bearing of the first song's slice of the island. */
  facing?: number;
  /** Called with the share of the work done, from 0 to 1. */
  onProgress?: (share: number) => void;
};

export type SceneGenerationResult = {
  scene: IslandScene;
  reports: GenerationReport[];
  plans: FoldingPlan[];
};

const TERRAIN = { type: "simple_island", radius: 96, heightScale: 10 } as const;
const TEMPLE: [number, number] = [0, 0];
const SPRING: [number, number] = [6, -34];

/** Land one stone needs, in square metres. */
const LAND_PER_STONE = 46;

/**
 * Builds one island on which every score can be played by its own flight. Songs
 * are woven one after the other: each reuses the stones it finds and avoids the
 * rest, and no new stone is raised in the way of an earlier song.
 */
export function generateSceneFromScores(scores: MusicScore[], { seed = 12345, meta, terrain: shape, looks, facing, onProgress }: IslandOptions = {}): SceneGenerationResult {
  const terrain: Terrain = { ...TERRAIN, ...shape, seed };
  const songs = scores.map((score) => ({ score, stops: stopsOf(score) })).filter(({ stops }) => stops.length > 0);
  if (songs.length === 0) throw new Error("There are no notes to place on the island.");

  const visualObjects = buildings(terrain);
  const island = new Island(terrain, landmarksOf(visualObjects));
  const sectors = shareIsland(songs.map(({ stops }) => stops), island, facing);
  const work = songs.reduce((sum, { stops }) => sum + stops.length, 0);
  let done = 0;
  const flights = songs.map(({ score, stops }, song) => {
    const flight = weaveSong(stops, island, {
      seed: seed * 7919 + song * 104729,
      duration: score.duration,
      shapeOf: ({ sound }) => shapeOf(sound),
      sector: sectors[song],
      onProgress: (share) => onProgress?.((done + share * stops.length) / work)
    });
    done += stops.length;
    return flight;
  });

  const octaves = new Set(songs.flatMap(({ score }) => score.events.flatMap((event) => event.notes.map((note) => Math.floor(noteNameToMidi(note) / 12)))));
  const [lowest, highest] = [Math.min(...octaves), Math.max(...octaves)];
  const register = (midi: number) => ((Math.floor(midi / 12) - lowest) / Math.max(1, highest - lowest)) * 2 - 1;
  const idFor = stoneIds();
  const soundObjects = island.songs.stones.map((stone) => buildStone(stone, idFor(stone.stop.sound), register, looks));

  const paths: Path3D[] = songs.map(({ score }, song) => ({
    id: score.id.replace(/_/g, "-"),
    name: score.name,
    duration: flights[song].duration,
    mode: "flying",
    speedScale: 1,
    constraints: { ...FLIGHT_LIMITS, maxCurvature: 4 },
    points: flights[song].points,
    interpolation: "hermite"
  }));

  const plans = songs.map(({ score, stops }, song): FoldingPlan => ({
    scoreId: score.id,
    pathId: paths[song].id,
    reuseRate: 1 - flights[song].stones.length / stops.length,
    analysis: compareProduced(score, simulateParcours(paths[song], soundObjects, terrain).produced)
  }));

  const scene: IslandScene = {
    version: "0.1",
    meta: {
      name: "Museeka Demo Island",
      author: "Museeka",
      description: "Une île, plusieurs musiques : chaque parcours fait chanter les pierres qu'il traverse, et elles seules.",
      generatedAt: new Date(0).toISOString(),
      ...meta
    },
    terrain,
    paths,
    soundObjects,
    visualObjects,
    settings: { defaultPathId: paths[0].id, audio: { masterVolume: 0.78, maxActiveVoices: 32 } }
  };

  return { scene, reports: plans.map(({ scoreId, pathId }) => ({ scoreId, pathId, clusters: [] })), plans };
}

function buildings(terrain: Terrain): IslandScene["visualObjects"] {
  const place = ([x, z]: [number, number], lift: number): Vec3 => [x, terrainGroundY(x, z, terrain) + lift, z];
  return [
    {
      id: "central_temple",
      kind: "temple",
      transform: { position: place(TEMPLE, 0.15), rotation: [0, 20, 0], scale: [1.4, 1.4, 1.4] },
      visual: { model: "temple", color: "#d7d0a1", activeGlow: false }
    },
    {
      id: "north_waterfall",
      kind: "waterfall",
      transform: { position: place(SPRING, 1.8), rotation: [0, 0, 0], scale: [1.2, 1.2, 1.2] },
      visual: { model: "waterfall", color: "#7dc7ff", activeGlow: false }
    }
  ];
}

/**
 * Gives each song a slice of the island wide enough for the stones it needs, so
 * a finished song can be seen in one look. Songs with sounds in common sit side
 * by side, where one can borrow the other's stones.
 */
function shareIsland(songs: Stop[][], { shore }: Island, facing?: number): Array<{ bearing: number; halfWidth: number }> {
  const sounds = songs.map((stops) => new Set(stops.map(({ sound }) => sound.key)));
  const landPerRadian = 0.4 * shore ** 2;
  const widths = songs.map((stops, song) => Math.max(0.9, (Math.min(stops.length, sounds[song].size * 1.5 + 6) * LAND_PER_STONE) / landPerRadian));
  const total = widths.reduce((sum, width) => sum + width, 0);
  const squeeze = Math.min(1, (Math.PI * 2) / total);
  const gap = Math.max(0, Math.PI * 2 - total) / songs.length;

  const sectors: Array<{ bearing: number; halfWidth: number }> = [];
  let edge = facing === undefined ? 0 : facing - (widths[0] * squeeze) / 2;
  for (const song of seating(sounds)) {
    const width = widths[song];
    sectors[song] = { bearing: edge + (width * squeeze) / 2, halfWidth: Math.min(Math.PI, width / 2) };
    edge += width * squeeze + gap;
  }
  return sectors;
}

/** Orders songs around the island, each next to the one it has most in common with. */
function seating(sounds: Array<Set<string>>): number[] {
  const inCommon = (a: number, b: number) => [...sounds[a]].filter((key) => sounds[b].has(key)).length;
  const order = [0];
  const waiting = sounds.map((_, song) => song).slice(1);
  while (waiting.length > 0) {
    const last = order[order.length - 1];
    const next = waiting.reduce((best, song) => (inCommon(last, song) > inCommon(last, best) ? song : best));
    order.push(next);
    waiting.splice(waiting.indexOf(next), 1);
  }
  return order;
}
