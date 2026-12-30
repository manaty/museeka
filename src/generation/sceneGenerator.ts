import type { FoldingPlan, GenerationReport, InstrumentId, IslandScene, MusicEvent, MusicScore, Path3D, Terrain, Vec3 } from "../core/types";
import { terrainGroundY } from "../core/terrain";
import { noteNameToMidi } from "../music/notes";
import { FLIGHT_LIMITS } from "./flight";
import { Island, landmarksOf } from "./landscape";
import { compareProduced } from "./scoreCompare";
import { simulateParcours } from "./scoreSimulator";
import { weaveFlock, type Flight } from "./flock";
import { buildStone, shapeOf, stoneIds, type NoteLooks } from "./stones";
import { linesOf, roomFor, stopsIn, type Line, type Stop } from "./stops";
import { weaveSong, type Weave } from "./weaver";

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

/** Land one stone needs, in square metres; less in a group, whose fireflies pass each other's stones in silence. */
const LAND_PER_STONE = 46;
const LAND_IN_GROUP = 20;
/** However large the island, songs that take more room than this would have too many stones for a phone. */
const MOST_IN_GROUP = 900;

/**
 * Builds one island on which every score can be played by its own flight. Songs
 * are woven one after the other: each reuses the stones it finds and avoids the
 * rest, and no new stone is raised in the way of an earlier song.
 *
 * A song with several instruments has a firefly for each, and they fly together.
 * Every firefly then has stones of its own, and makes only those sing.
 */
export function generateSceneFromScores(scores: MusicScore[], { seed = 12345, meta, terrain: shape, looks, facing, onProgress }: IslandOptions = {}): SceneGenerationResult {
  const terrain: Terrain = { ...TERRAIN, ...shape, seed };
  const visualObjects = buildings(terrain);
  const island = new Island(terrain, landmarksOf(visualObjects));
  const rooms = shareRoom(scores.map((score) => roomFor(linesOf(score))), Math.min(MOST_IN_GROUP, (Math.PI * island.shore ** 2) / LAND_IN_GROUP));
  const songs = scores.map((score, song) => ({ score, lines: linesOf(score, rooms[song]) })).filter(({ lines }) => lines.length > 0);
  if (songs.length === 0) throw new Error("There are no notes to place on the island.");

  const together = songs.some(({ lines }) => lines.length > 1);
  const sectors = shareIsland(songs.map(({ lines }) => lines), island, facing);
  const work = songs.reduce((sum, { lines }) => sum + stopsIn(lines), 0);
  let done = 0;
  const flocks = songs.map(({ score, lines }, song): Array<Weave & Partial<Flight>> => {
    const options = {
      seed: seed * 7919 + song * 104729,
      duration: score.duration,
      shapeOf: ({ sound }: Stop) => shapeOf(sound),
      sector: sectors[song],
      onProgress: (share: number) => onProgress?.((done + share * stopsIn(lines)) / work)
    };
    const flock = together ? weaveFlock(lines, island, options) : [weaveSong(lines[0].stops, island, options)];
    done += stopsIn(lines);
    return flock;
  });

  const events = songs.flatMap(({ score }) => score.events);
  const registers = new Map<InstrumentId | undefined, (midi: number) => number>();
  for (const { singsFor } of island.songs.stones) {
    if (!registers.has(singsFor)) registers.set(singsFor, registerOf(singsFor ? events.filter(({ instrument }) => instrument === singsFor) : events));
  }
  const idFor = stoneIds();
  const soundObjects = island.songs.stones.map((stone) => buildStone(stone, idFor(stone.stop.sound), registers.get(stone.singsFor)!, looks));

  const paths = songs.map(({ score }, song): Path3D => {
    const [{ duration, points, instrument }, ...others] = flocks[song];
    return {
      id: score.id.replace(/_/g, "-"),
      name: score.name,
      duration,
      mode: "flying",
      speedScale: 1,
      constraints: { ...FLIGHT_LIMITS, maxCurvature: 4 },
      points,
      interpolation: "hermite",
      ...(instrument && { instrument }),
      ...(others.length > 0 && { companions: others.map((other) => ({ instrument: other.instrument!, points: other.points })) })
    };
  });

  const plans = songs.map(({ score, lines }, song): FoldingPlan => ({
    scoreId: score.id,
    pathId: paths[song].id,
    reuseRate: 1 - flocks[song].reduce((sum, { stones }) => sum + stones.length, 0) / stopsIn(lines),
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

/** Tells how high a note is among some music, from -1 for its lowest octave to +1 for its highest; 0 when there is only one. */
function registerOf(events: MusicEvent[]): (midi: number) => number {
  const octaves = events.flatMap(({ notes }) => notes.map((note) => Math.floor(noteNameToMidi(note) / 12)));
  const lowest = octaves.reduce((low, octave) => Math.min(low, octave), Infinity);
  const highest = octaves.reduce((high, octave) => Math.max(high, octave), -Infinity);
  return (midi) => (highest > lowest ? ((Math.floor(midi / 12) - lowest) / (highest - lowest)) * 2 - 1 : 0);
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

const soundsOf = (lines: Line[]) => new Set(lines.flatMap(({ stops }) => stops.map(({ sound }) => sound.key)));

/** About how many stones a song needs: one for each moment in a group, far fewer for a firefly that comes back over its own. */
const stonesFor = (lines: Line[]) => (lines.length > 1 ? stopsIn(lines) : Math.min(stopsIn(lines), soundsOf(lines).size * 1.5 + 6));

/** Shares out the island's room: the songs that need little get it, and those that need more share the rest. */
function shareRoom(needs: number[], room: number): number[] {
  const shares: number[] = [];
  let left = room;
  const smallestFirst = [...needs.keys()].sort((a, b) => needs[a] - needs[b]);
  smallestFirst.forEach((song, index) => {
    shares[song] = Math.min(needs[song], left / (needs.length - index));
    left -= shares[song];
  });
  return shares;
}

/**
 * Gives each song a slice of the island wide enough for the stones it needs, so
 * a finished song can be seen in one look. Songs with sounds in common sit side
 * by side, where one can borrow the other's stones.
 */
function shareIsland(songs: Line[][], { shore }: Island, facing?: number): Array<{ bearing: number; halfWidth: number }> {
  const sounds = songs.map(soundsOf);
  const landPerRadian = 0.4 * shore ** 2;
  const widths = songs.map((lines) => Math.max(0.9, (stonesFor(lines) * (lines.length > 1 ? LAND_IN_GROUP : LAND_PER_STONE)) / landPerRadian));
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
