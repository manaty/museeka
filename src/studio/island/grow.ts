import type { InstrumentId, IslandScene, MusicScore } from "../../core/types";
import { FRONT_BEARING } from "../../core/view";
import { generateSceneFromScores, type IslandOptions } from "../../generation/sceneGenerator";
import { keepOpening, mergeTracks } from "../../music/arrange";

/** What an island is grown from. */
export type Recipe = {
  /** Ids of songs in the Studio's library. */
  songs: string[];
  /** Seconds kept of each song; null keeps it whole. */
  length: number | null;
  /** One instrument for every part, or those written in the file, each with its firefly. */
  sound: InstrumentId | "original";
  seed: number;
};

export type Creation = {
  recipe: Recipe;
  scene: IslandScene;
  /** The music each flight has to play, by flight. */
  scores: Record<string, MusicScore>;
};

export type GrowOrder = { songs: MusicScore[]; recipe: Recipe } & Pick<IslandOptions, "terrain" | "looks">;

/** How many fireflies these songs need: as many as the one with the most instruments has. */
export function firefliesFor(songs: MusicScore[], { sound, length }: Pick<Recipe, "sound" | "length">): number {
  if (sound !== "original") return Math.min(1, songs.length);
  const instruments = songs.map((song) => new Set(keepOpening(song, length ?? Infinity).events.map(({ instrument }) => instrument)));
  return Math.max(0, ...instruments.map(({ size }) => size));
}

export function growIsland({ songs, recipe, terrain, looks }: GrowOrder, onProgress?: (share: number) => void): Creation {
  const { length, sound, seed } = recipe;
  const arranged = songs.map((song) => {
    const merged = sound === "original" ? song : mergeTracks(song, sound);
    return keepOpening(merged.events.length > 0 ? merged : song, length ?? Infinity); // a song of drums alone keeps its drums
  });
  const { scene, plans } = generateSceneFromScores(arranged, {
    seed,
    terrain,
    looks,
    facing: FRONT_BEARING,
    onProgress,
    meta: { name: songs.map(({ name }) => name).join(", "), author: "", description: "", generatedAt: new Date().toISOString() }
  });
  const scores = plans.map(({ pathId, scoreId }) => {
    const { tracks: _tracks, ...score } = arranged.find(({ id }) => id === scoreId)!;
    return [pathId, score] as const;
  });
  return { recipe, scene, scores: Object.fromEntries(scores) };
}
