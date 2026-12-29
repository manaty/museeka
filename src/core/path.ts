import type { IslandScene, Path3D, PathPoint, PlayerState, SoundObject, Vec3 } from "./types";
import { terrainGroundY } from "./terrain";
import { clamp, distance, lerp, scale, sub } from "./vec3";

/** The firefly is tiny, but it never tunnels through a hill. */
export const MIN_GROUND_CLEARANCE = 1;

function catmullRom(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    0.5 * (2 * p1[2] + (-p0[2] + p2[2]) * t + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3)
  ];
}

/**
 * Cubic Hermite curve along one axis: from `a` at speed `va` to `b` at speed `vb` in `span` seconds,
 * `u` running 0..1 across it. The search for flights calls it by the million, hence plain numbers.
 */
export function hermite(a: number, va: number, b: number, vb: number, span: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * span * va + (3 * u2 - 2 * u3) * b + (u3 - u2) * span * vb;
}

function hermiteBetween(a: PathPoint, b: PathPoint, u: number): Vec3 {
  const along = (axis: 0 | 1 | 2) => hermite(a.p[axis], a.v?.[axis] ?? 0, b.p[axis], b.v?.[axis] ?? 0, b.t - a.t, u);
  return [along(0), along(1), along(2)];
}

function sortedPoints(path: Path3D): PathPoint[] {
  // Sampled several times per frame, and points are nearly always in order.
  const { points } = path;
  for (let index = 1; index < points.length; index += 1) {
    if (points[index].t < points[index - 1].t) return [...points].sort((a, b) => a.t - b.t);
  }
  return points;
}

export function samplePathAtTime(path: Path3D, time: number): Vec3 {
  const points = sortedPoints(path);

  if (points.length === 0) {
    return [0, 8, 0];
  }

  if (points.length === 1 || time <= points[0].t) {
    return points[0].p;
  }

  const last = points[points.length - 1];
  if (time >= last.t) {
    return last.p;
  }

  // First point at or after `time`; the segment ends there.
  let low = 1;
  let high = points.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (points[middle].t >= time) high = middle;
    else low = middle + 1;
  }
  const i = low - 1;
  const a = points[i];
  const b = points[low];
  const localT = clamp((time - a.t) / Math.max(0.0001, b.t - a.t), 0, 1);

  if (path.interpolation === "hermite") return hermiteBetween(a, b, localT);
  if (points.length < 4) return lerp(a.p, b.p, localT);

  const p0 = points[Math.max(0, i - 1)].p;
  const p3 = points[Math.min(points.length - 1, i + 2)].p;
  return catmullRom(p0, a.p, b.p, p3, localT);
}

/** Every firefly of a song, each as a path of its own. */
export function flightsOf(path: Path3D): Path3D[] {
  const { companions = [], ...lead } = path;
  return [lead, ...companions.map((companion) => ({ ...lead, ...companion }))];
}

/** Does this firefly make that object sing? */
export function canSing({ instrument }: Pick<Path3D, "instrument">, { singsFor }: Pick<SoundObject, "singsFor">): boolean {
  return !instrument || !singsFor || instrument === singsFor;
}

export function samplePathState(path: Path3D, time: number, previousTime: number): PlayerState {
  const wrappedTime = clamp(time, 0, path.duration);
  const previous = samplePathAtTime(path, clamp(previousTime, 0, path.duration));
  const position = samplePathAtTime(path, wrappedTime);
  const dt = Math.max(0.016, Math.abs(wrappedTime - previousTime));
  const velocity = scale(sub(position, previous), 1 / dt);

  return {
    time: wrappedTime,
    pathId: path.id,
    position,
    previousPosition: previous,
    velocity,
    speed: distance(position, previous) / dt
  };
}

/** Lifts the firefly out of the terrain when the curve dips below it. */
export function aboveGround(player: PlayerState, terrain: IslandScene["terrain"]): PlayerState {
  const [x, y, z] = player.position;
  const lowest = terrainGroundY(x, z, terrain) + MIN_GROUND_CLEARANCE;
  return y < lowest ? { ...player, position: [x, lowest, z] } : player;
}
