import type { AudioGenerator, InstrumentId, IslandScene, SoundObject, Vec3 } from "../../core/types";
import { landHeight, terrainGroundY } from "../../core/terrain";
import { landmarksOf } from "../../generation/landscape";
import { rerouteFlights } from "../../generation/reroute";

export function changeStone(scene: IslandScene, id: string, change: (stone: SoundObject) => SoundObject): IslandScene {
  return { ...scene, soundObjects: scene.soundObjects.map((stone) => (stone.id === id ? change(stone) : stone)) };
}

/** Whether two stones are meant to look the same: those of one firefly, or else the notes of one instrument. */
export function lookAlike(one: SoundObject, other: SoundObject): boolean {
  if (one.singsFor) return one.singsFor === other.singsFor;
  return [one, other].every(({ audio }) => audio.generator === "note" && audio.instrument === one.audio.instrument);
}

export function removeStone(scene: IslandScene, id: string): IslandScene {
  return { ...scene, soundObjects: scene.soundObjects.filter((stone) => stone.id !== id) };
}

/** Any closer, and no flight could touch one stone without brushing the other. */
const ELBOW_ROOM = 3;
/** Stones that sing for two different fireflies only have to stand side by side. */
const SIDE_BY_SIDE = 1.8;

/**
 * Where a stone ends up when put down at (x, z): as far off the ground as before.
 * Null where it cannot stand: in the sea, in a building or on top of another stone.
 */
export function standAt({ terrain, soundObjects, visualObjects }: IslandScene, stone: SoundObject, x: number, z: number): Vec3 | null {
  if (landHeight(x, z, terrain) < 0.25) return null;
  if (landmarksOf(visualObjects).some((building) => Math.hypot(building.x - x, building.z - z) < building.radius)) return null;
  const crowded = soundObjects.some(({ id, singsFor, transform: { position } }) => id !== stone.id && Math.hypot(position[0] - x, position[2] - z) < (singsFor === stone.singsFor ? ELBOW_ROOM : SIDE_BY_SIDE));
  if (crowded) return null;
  const [oldX, oldY, oldZ] = stone.transform.position;
  const y = terrainGroundY(x, z, terrain) + oldY - terrainGroundY(oldX, oldZ, terrain);
  return [x, y, z].map((value) => Math.round(value * 1000) / 1000) as Vec3;
}

/** Moves a stone, and redraws every flight that touches it so that it still does. */
export function moveStone(scene: IslandScene, id: string, to: Vec3): IslandScene {
  return {
    ...changeStone(scene, id, (stone) => ({ ...stone, transform: { ...stone.transform, position: to } })),
    paths: rerouteFlights(scene, id, to)
  };
}

/** The same music in another voice. */
export function voiced(audio: AudioGenerator, instrument: InstrumentId): AudioGenerator {
  if (audio.generator !== "phrase") return { ...audio, instrument };
  return { ...audio, instrument, notes: audio.notes.map(({ instrument: _own, ...note }) => note) };
}
