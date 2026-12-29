import { ENCOUNTER_STEP } from "../core/encounter";
import { canSing, flightsOf, samplePathAtTime } from "../core/path";
import type { IslandScene, Path3D, PathPoint, SoundObject, Terrain, Vec3 } from "../core/types";
import { distance } from "../core/vec3";
import { fly, FLIGHT_LIMITS, type Airspace, type Course, type Drift, type Leg } from "./flight";
import { BODY, Ground, landmarksOf, type Spot } from "./landscape";
import { touchRadii } from "./stones";

const SAME_SPOT = 0.05;
const TURNS = [0, 20, -20, 45, -45, 75, -75, 110, -110, 150, -150, 180];
const PACES = [1, 0.75, 1.3];
const WILDLY = { force: true, wildHop: 6 };

const grounds = new WeakMap<Terrain, Ground>();

function groundOf(terrain: Terrain): Ground {
  let ground = grounds.get(terrain);
  if (!ground) grounds.set(terrain, (ground = new Ground(terrain)));
  return ground;
}

const spotAt = ([x, y, z]: Vec3, across = 0.01, up = 0.01): Spot => ({ x, y, z, across, up });

function spotOf({ field, trigger, transform }: SoundObject): Spot {
  const [across, up] = touchRadii({ field, trigger });
  return spotAt(transform.position, across, up);
}

/**
 * Redraws the flights for a stone moved to another place, by the rules they were
 * first drawn with. Those that touch it follow it, those it now stands in the way
 * of hop over it, and every other stone is reached exactly as before.
 */
export function rerouteFlights(scene: IslandScene, id: string, to: Vec3): Path3D[] {
  const moved = scene.soundObjects.find((stone) => stone.id === id);
  if (!moved) return scene.paths;
  return scene.paths.map((path) => {
    const [points, ...others] = flightsOf(path).map((flight) => rerouteFlight(scene, flight, moved, to));
    return { ...path, points, ...(path.companions && { companions: path.companions.map((companion, index) => ({ ...companion, points: others[index] })) }) };
  });
}

function rerouteFlight(scene: IslandScene, path: Path3D, moved: SoundObject, to: Vec3): PathPoint[] {
  // Flights drawn another way have no velocities to join on to.
  if (path.interpolation !== "hermite") return path.points;
  const from = moved.transform.position;
  // A firefly passes the stones of another in silence, but still goes around the one that moves.
  const target = { ...spotOf(moved), ...(!canSing(path, moved) && BODY), x: to[0], y: to[1], z: to[2] };
  const spots = [target, ...scene.soundObjects.filter((stone) => stone !== moved && canSing(path, stone)).map(spotOf)];
  const airspace: Airspace = {
    ground: groundOf(scene.terrain),
    landmarks: landmarksOf(scene.visualObjects),
    reach: Math.max(...spots.map(({ across }) => across)),
    stonesWithin: ({ x0, x1, z0, z1 }) => spots.filter(({ x, z }) => x >= x0 && x <= x1 && z >= z0 && z <= z1)
  };
  // In a group, points away from any stone are where a firefly rests.
  const standingAt = ({ p, v }: PathPoint) => spots.find(({ x, y, z }) => distance([x, y, z], p) < SAME_SPOT) ?? { ...spotAt(p), ...(path.instrument && { climb: v?.[1] }) };

  const touched = path.points.flatMap(({ p }, index) => (distance(p, from) < SAME_SPOT ? index : []));
  const points = path.points.map((point, index) => (touched.includes(index) ? { ...point, p: to } : point));
  for (const index of touched) redrawAround(points, index, target, standingAt, airspace);

  // Points alternate between stones and the middles of legs, after a run-up if there is one.
  for (let index = 1 - (points.length % 2); index + 2 < points.length; index += 2) {
    const [start, middle, end] = points.slice(index, index + 3);
    if (touched.includes(index) || touched.includes(index + 2)) continue;
    const roam = (FLIGHT_LIMITS.maxSpeed * (end.t - start.t)) / 4 + target.across;
    const farOff = [start, middle, end].every(({ p }) => Math.hypot(p[0] - target.x, p[2] - target.z) > roam);
    if (farOff || !brushes({ ...path, points }, start.t, end.t, target)) continue;
    const course = { from: standingAt(start), to: standingAt(end), start: start.t, duration: end.t - start.t, leaving: drift(start), arriving: drift(end) };
    const over = fly(course, airspace) ?? fly(course, airspace, WILDLY);
    if (over) points[index + 1] = { ...middle, ...over.middle };
  }
  return points;
}

const drift = ({ v = [0, 0, 0] }: PathPoint): Drift => [v[0], v[2]];

/** Does this stretch of the flight come close enough to make the stone sing? */
function brushes(path: Path3D, start: number, end: number, { x, y, z, across, up }: Spot): boolean {
  for (let time = start; time <= end; time += ENCOUNTER_STEP) {
    const p = samplePathAtTime(path, time);
    if (((p[0] - x) / across) ** 2 + ((p[1] - y) / up) ** 2 + ((p[2] - z) / across) ** 2 < 1) return true;
  }
  return false;
}

function redrawAround(points: PathPoint[], index: number, target: Spot, standingAt: (point: PathPoint) => Spot, airspace: Airspace) {
  const here = points[index];
  const [before, after] = [points[index - 2], points[index + 2]];
  const legs = (through: Drift, force = false): Leg[] | null => {
    const courses: Course[] = [];
    if (before) courses.push({ from: standingAt(before), to: target, start: before.t, duration: here.t - before.t, leaving: drift(before), arriving: through });
    if (after) courses.push({ from: target, to: standingAt(after), start: here.t, duration: after.t - here.t, leaving: through, arriving: drift(after) });
    const flown = courses.map((course) => fly(course, airspace) ?? (force ? fly(course, airspace, WILDLY) : null));
    return flown.every((leg) => leg !== null) ? flown : null;
  };

  const ways = PACES.flatMap((pace) => TURNS.map((turn) => turned(drift(here), turn, pace)));
  const gentlest = (force: boolean) => {
    const choices = ways.flatMap((way) => {
      const choice = legs(way, force);
      return choice ? { choice, cost: choice.reduce((sum, leg) => sum + leg.strain + (force ? flaws(leg, airspace) * 1000 : 0), 0) } : [];
    });
    return choices.sort((a, b) => a.cost - b.cost)[0]?.choice;
  };
  // Where no way follows every rule, a wild flight is better than a wrong note.
  const best = gentlest(false) ?? gentlest(true) ?? [];

  const arriving = before ? best[0] : undefined;
  const leaving = after ? best[best.length - 1] : undefined;
  const v = arriving?.velocityTo ?? leaving?.velocityFrom ?? here.v;
  points[index] = { ...here, v };
  if (arriving) points[index - 1] = { ...points[index - 1], ...arriving.middle };
  // A flight that starts right on its first note takes a short run-up instead.
  else if (points[index - 1] && v) points[index - 1] = { ...points[index - 1], p: here.p.map((value, axis) => value - (axis === 1 ? 0 : v[axis] * (here.t - points[index - 1].t))) as Vec3, v };
  if (leaving) points[index + 1] = { ...points[index + 1], ...leaving.middle };
}

/** Wrong notes a leg would cause: stones it brushes, or reaching its own too soon. */
function flaws({ samples, box, from, to }: Leg, { reach, stonesWithin }: Airspace): number {
  const depth = ({ x, y, z, across, up }: Spot, i: number) => ((samples[i] - x) / across) ** 2 + ((samples[i + 1] - y) / up) ** 2 + ((samples[i + 2] - z) / across) ** 2;
  let touches = 0;
  for (const stone of stonesWithin({ x0: box.x0 - reach, x1: box.x1 + reach, z0: box.z0 - reach, z1: box.z1 + reach })) {
    let inside = stone === from;
    for (let i = 0; i < samples.length; i += 3) {
      const near = depth(stone, i) < 1;
      if (near && !inside) touches += 1;
      inside = near;
    }
    if (stone === to) touches -= 1;
  }
  for (let i = samples.length - 6, nearer = 0; i >= 0 && depth(to, i) < 1; i -= 3) {
    if (depth(to, i) < nearer) return touches + 1;
    nearer = depth(to, i);
  }
  return touches;
}

function turned([x, z]: Drift, degrees: number, pace: number): Drift {
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return [(x * cos - z * sin) * pace, (x * sin + z * cos) * pace];
}
