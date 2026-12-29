import type { IslandScene, Terrain } from "../core/types";
import type { RuntimeSnapshot } from "../runtime/MuseekaRuntime";
import { terrainOf, USUAL_LAND } from "./land/land";

/** An island with nothing on it yet. */
export function bareIsland(terrain: Terrain = terrainOf(USUAL_LAND)): IslandScene {
  return {
    version: "0.1",
    meta: { name: "", author: "", description: "" },
    terrain,
    paths: [],
    soundObjects: [],
    visualObjects: [],
    settings: { defaultPathId: "", audio: { masterVolume: 0.78, maxActiveVoices: 32 } }
  };
}

/** What the renderer shows while no music plays. */
export const AT_REST: RuntimeSnapshot = {
  time: 0,
  duration: 0,
  playing: false,
  mode: "path",
  player: { time: 0, pathId: "", position: [0, 8, 0], previousPosition: [0, 8, 0], velocity: [0, 0, 0], speed: 0 },
  companions: [],
  activeObjects: [],
  recentTriggers: [],
  encounters: [],
  notes: []
};

/** A point of the stage the way the renderer counts: from -1 to 1, upwards. */
export function onStage({ clientX, clientY }: MouseEvent, stage: HTMLElement): [number, number] {
  const { left, top, width, height } = stage.getBoundingClientRect();
  return [((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2];
}
