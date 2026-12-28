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

/** The same notes in another landscape, played by the people who live there. */
export function moveTo(piece: Piece, world: WorldId): Piece {
  const band = STARTS[HOMES[world]].parts;
  return {
    ...piece,
    world,
    parts: piece.parts.map((part) => {
      const { voice, volume } = band.find(({ id }) => id === part.id)!;
      return { ...part, voice, volume };
    })
  };
}
