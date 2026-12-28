import type { Piece, WorldId } from "./piece";
import { STARTS, type SceneId } from "./scenes";

/** The scene each world is at home in: it lends the world its band, and its music to those who enter. */
export const HOMES: Record<WorldId, SceneId> = {
  ocean: "ocean",
  forest: "forest",
  village: "village",
  peaks: "peaks",
  deep: "cave",
  stars: "stars",
  arcade: "arcade"
};

export const worldOf = (piece: Piece): WorldId => piece.world ?? "ocean";

/** The same notes in another landscape, played by the people who live there. Whoever was louder or softer than usual stays so. */
export function moveTo(piece: Piece, world: WorldId): Piece {
  if (world === worldOf(piece)) return piece;
  const [here, there] = [worldOf(piece), world].map((each) => STARTS[HOMES[each]].parts);
  return {
    ...piece,
    world,
    parts: piece.parts.map((part) => {
      const [before, after] = [here, there].map((band) => band.find(({ id }) => id === part.id)!);
      return { ...part, voice: after.voice, volume: Math.min(2, Math.round((part.volume / before.volume) * after.volume * 1000) / 1000) };
    })
  };
}
