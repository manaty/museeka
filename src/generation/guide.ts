import { ENCOUNTER_STEP } from "../core/encounter";
import type { Vec3 } from "../core/types";
import type { Drift, Leg } from "./flight";
import type { Island, Sector } from "./landscape";
import { createSeededRandom, type Random } from "./random";
import type { Line } from "./stops";

/** Fireflies that play a song together are never further apart than this, in metres on the map. */
export const LEASH = 14;
/** So none of them goes further than this from the middle of the group. */
const HALF_LEASH = LEASH / 2;

/** Somewhere at some moment. */
export type Mark = { x: number; y: number; z: number; time: number };

// How a firefly spends the time between two notes.
/** Seconds to leave a stone behind, or to make for the next. */
const DRAWN = 2;
/** It circles this far from the middle of the others, in metres, and this fast, in radians a second. */
const CIRCLE = 3.5;
const TURNING = 0.5;
/** It flies this high above the ground, out of the reach of every stone, and first this much higher than the one it leaves. */
const ALOFT = 4.5;
const OFF_STONE = 3;
/** Hills and buildings are flown over by going up well before them, no faster than this, in m/s. */
const CLIMB = 6;

/** The way a group of fireflies takes over the island: where its middle is at every moment. */
export class Guide {
  /** `way` holds x, y and z at every listening step; y is how high those at rest fly. */
  constructor(private readonly way: Float32Array) {}

  at(time: number): Vec3 {
    const last = this.way.length / 3 - 1;
    const step = Math.min(last, Math.max(0, time / ENCOUNTER_STEP));
    const from = Math.min(last - 1, Math.floor(step));
    return [0, 1, 2].map((axis) => this.way[from * 3 + axis] + (this.way[from * 3 + 3 + axis] - this.way[from * 3 + axis]) * (step - from)) as Vec3;
  }

  /** Does this leg ever take a firefly too far from the others? */
  loses({ start, duration, samples }: Leg): boolean {
    const steps = samples.length / 3 - 1;
    for (let i = 0; i <= steps; i += 1) {
      const [x, , z] = this.at(start + (duration * i) / steps);
      if ((x - samples[i * 3]) ** 2 + (z - samples[i * 3 + 2]) ** 2 > HALF_LEASH ** 2) return true;
    }
    return false;
  }

  /**
   * Where a resting firefly is: it leaves one stone, circles with the others and
   * makes for the next. Either stone may be missing. `seat` is where its circles
   * begin, in radians.
   */
  aloft(time: number, before: Mark | null, after: Mark | null, seat: number): Vec3 {
    const middle = this.at(time);
    const offset = (mark: Mark): Vec3 => {
      const [x, y, z] = this.at(mark.time);
      return [mark.x - x, mark.y + OFF_STONE - y, mark.z - z];
    };
    const [from, to] = [before && offset(before), after && offset(after)];
    const share = before && after ? smooth((time - before.time) / (after.time - before.time)) : before ? 0 : 1;
    const settled = smooth(Math.min(1, Math.min(before ? time - before.time : Infinity, after ? after.time - time : Infinity) / DRAWN));
    const angle = seat + time * TURNING;
    const circle = [Math.sin(angle) * CIRCLE, 0, Math.cos(angle) * CIRCLE];
    return middle.map((value, axis) => {
      const along = (from?.[axis] ?? 0) * (1 - share) + (to?.[axis] ?? 0) * share;
      return value + along + (circle[axis] - along) * settled;
    }) as Vec3;
  }
}

const smooth = (u: number) => u * u * (3 - 2 * u);

/** Out of the reach of anything that stands here. */
export function highOver({ ground, landmarks }: Island, x: number, z: number): number {
  const roofs = landmarks.filter((building) => Math.hypot(building.x - x, building.z - z) < building.radius + 1).map((building) => ground.at(building.x, building.z) + building.height + 1);
  return Math.max(ground.at(x, z) + ALOFT, ...roofs);
}

// ─── Drawing the way ───────────────────────────────────────────────────────

/** Seconds between two decisions. */
const STRIDE = 0.8;
const BEAM = 64;
/** Ways that come this close to one another, in metres and in radians, are one and the same. */
const SAME_PLACE = 3;
const SAME_COURSE = Math.PI / 4;
/** Radians a second. */
const TURNS = [0, 0.25, -0.25, 0.55, -0.55, 0.9, -0.9];
/** The most a group hurries, in m/s, to be back in time. */
const HURRY = 11;
/** Music that comes back sooner than this would only make the group fly in circles, in seconds. */
const MIN_LAG = 12;
/** Share of the sounds that must come back for a passage to be the same, over these seconds before and ahead. */
const ALIKE = 0.5;
const ECHO_BEFORE = 1;
const ECHO_AHEAD = 5;
/** How long before a passage comes back the group turns for home, in seconds. */
const NOTICE = 12;
/** Land under the group belongs to it for this long, in seconds. */
const FRESH = 5;
/** Stones on ground steeper than this, in metres up for each one along, are hard to reach one after the other. */
const STEEP = 0.6;
/** Where the ground around the group is looked at, in metres from its middle. */
const AROUND = [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]];

type Step = { parent: Step | null; x: number; z: number; heading: number; cost: number; index: number };

/**
 * Draws the way of a whole song: at the pace of the music, over land that is
 * still free, and back over the same land when a passage comes back.
 */
export function drawGuide(lines: Line[], island: Island, { seed, duration, sector }: { seed: number; duration: number; sector: Sector }): Guide {
  const random = createSeededRandom(seed);
  const count = Math.ceil(duration / STRIDE) + 1;
  const paces = pacesOf(lines, count);
  const echoes = echoesOf(lines, count);
  let beam = beginnings(island, sector, random);
  for (let index = 1; index <= count; index += 1) {
    const next = beam.flatMap((step) => {
      const trail = trailOf(step);
      return movesFrom(step, trail, paces[index], echoes).map((move) => ({ ...move, cost: move.cost + step.cost + landCost(move, trail, island, sector) + homeCost(move, trail, echoes) }));
    });
    beam = distinct(next.sort((a, b) => a.cost - b.cost)).slice(0, BEAM);
  }
  return new Guide(smoothWay(trailOf(beam[0]), duration, island));
}

function beginnings({ radius }: Island, { bearing, halfWidth }: Sector, random: Random): Step[] {
  return Array.from({ length: BEAM }, () => {
    const angle = bearing + (random() - 0.5) * Math.min(1.5, halfWidth);
    const away = radius * (0.35 + random() * 0.3);
    return { parent: null, x: Math.sin(angle) * away, z: Math.cos(angle) * away, heading: angle + (random() < 0.5 ? 1 : -1) * (Math.PI / 2), cost: 0, index: 0 };
  });
}

/** Only the first of the ways that lead to the same place, so that the search looks at the land all around. */
function distinct(steps: Step[]): Step[] {
  const seen = new Set<string>();
  return steps.filter(({ x, z, heading }) => {
    const course = Math.atan2(Math.sin(heading), Math.cos(heading));
    const place = [x / SAME_PLACE, z / SAME_PLACE, course / SAME_COURSE].map(Math.round).join();
    return !seen.has(place) && seen.add(place);
  });
}

function trailOf(step: Step): Step[] {
  const trail: Step[] = [];
  for (let at: Step | null = step; at; at = at.parent) trail.push(at);
  return trail.reverse();
}

/** Where the group was the last time the music was as it is at decision `index`. */
function homeAt(trail: Step[], echoes: Array<number | null>, index: number): Pick<Step, "x" | "z" | "heading"> | null {
  const lag = echoes[index];
  if (lag === null) return null;
  const then = Math.max(0, index - lag / STRIDE);
  const [a, b] = [trail[Math.floor(then)], trail[Math.ceil(then)]];
  if (!a || !b) return null;
  const share = then - Math.floor(then);
  return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share, heading: a.heading };
}

function movesFrom(step: Step, trail: Step[], pace: number, echoes: Array<number | null>): Step[] {
  const index = step.index + 1;
  const moves = TURNS.map((turn): Step => {
    const heading = step.heading + turn * STRIDE;
    const toward = (step.heading + heading) / 2;
    return { parent: step, x: step.x + Math.sin(toward) * pace * STRIDE, z: step.z + Math.cos(toward) * pace * STRIDE, heading, cost: 0.12 * (turn / 0.5) ** 2, index };
  });
  // On known ground, exactly the same way as the first time.
  const home = homeAt(trail, echoes, index);
  if (home && Math.hypot(home.x - step.x, home.z - step.z) <= HURRY * STRIDE) moves.push({ parent: step, ...home, cost: 0, index });
  return moves;
}

/** What the land under the group costs: the shore, steep ground, the summit, buildings, other songs and its own trail. */
function landCost({ x, z, index }: Step, trail: Step[], island: Island, sector: Sector): number {
  const { landmarks, songs, ground, shore } = island;
  let cost = island.placeCost(x, z, sector, HALF_LEASH) * 2;
  // No stone can stand out at sea.
  cost += Math.max(0, Math.hypot(x, z) - (shore - 3)) * 10;
  for (const [dx, dz] of AROUND) cost += Math.max(0, Math.hypot(...ground.slope(x + dx, z + dz)) - STEEP) * 1.5;
  for (const landmark of landmarks) cost += Math.max(0, landmark.radius + 5 - Math.hypot(landmark.x - x, landmark.z - z)) * 0.5;
  cost += songs.stonesWithin({ x0: x - HALF_LEASH, x1: x + HALF_LEASH, z0: z - HALF_LEASH, z1: z + HALF_LEASH }).length * 0.05;
  let nearest = HALF_LEASH * 2;
  for (let past = index - Math.ceil(FRESH / STRIDE); past >= 0; past -= 1) nearest = Math.min(nearest, Math.hypot(trail[past].x - x, trail[past].z - z));
  return cost + (1 - nearest / (HALF_LEASH * 2)) * 1.2;
}

/** What it costs to be elsewhere when a passage comes back, or too far to be there in time. */
function homeCost({ x, z, index }: Step, trail: Step[], echoes: Array<number | null>): number {
  for (let ahead = index; ahead < Math.min(echoes.length, index + NOTICE / STRIDE); ahead += 1) {
    const home = homeAt(trail, echoes, ahead);
    if (!home) continue;
    const away = Math.hypot(home.x - x, home.z - z);
    // Being home also pays back what flying over used land costs.
    return ahead === index ? Math.min(3, away * 0.15) - 1.2 : 0.08 * Math.max(0, away - 0.6 * HURRY * (ahead - index) * STRIDE);
  }
  return 0;
}

/** How fast the group goes, in m/s: the more there is to play, the more land it needs. */
function pacesOf(lines: Line[], count: number): number[] {
  const times = lines.flatMap(({ stops }) => stops.map(({ time }) => time));
  return Array.from({ length: count + 1 }, (_, index) => {
    const now = index * STRIDE;
    const around = times.filter((time) => Math.abs(time - now) < 2).length / 4;
    return Math.min(9, 4 + 0.45 * around);
  });
}

/**
 * For each decision, how long ago the same music was played, in seconds; null
 * where it is new. Every pair of equal sounds speaks for the time between them,
 * and rare sounds speak louder: a melody says more than a drum.
 */
export function echoesOf(lines: Line[], count: number): Array<number | null> {
  const shares = new Map<number, Float32Array>();
  const heard = new Float32Array(count + 1);
  const speak = (votes: Float32Array, time: number, weight: number) => {
    const last = Math.min(count, Math.floor((time + ECHO_BEFORE) / STRIDE));
    for (let index = Math.max(0, Math.ceil((time - ECHO_AHEAD) / STRIDE)); index <= last; index += 1) votes[index] += weight;
  };
  for (const { stops } of lines) {
    const byKey = new Map<string, number[]>();
    for (const { time, sound } of stops) byKey.set(sound.key, [...(byKey.get(sound.key) ?? []), time]);
    for (const times of byKey.values()) {
      const weight = 1 / times.length;
      times.forEach((time, k) => {
        speak(heard, time, weight);
        for (let j = 0; j < k && time - times[j] >= MIN_LAG; j += 1) {
          const lag = Math.round((time - times[j]) * 10);
          if (!shares.has(lag)) shares.set(lag, new Float32Array(count + 1));
          speak(shares.get(lag)!, time, weight);
        }
      });
    }
  }
  let lag: number | null = null;
  return Array.from({ length: count + 1 }, (_, index) => {
    const share = (of: number) => (shares.get(of)![index] ?? 0) / Math.max(0.001, heard[index]);
    let best = lag !== null && share(lag) >= ALIKE ? lag : null;
    for (const candidate of shares.keys()) if (share(candidate) >= (best === null ? ALIKE : share(best) + 0.2)) best = candidate;
    lag = best;
    return lag === null ? null : lag / 10;
  });
}

/** Joins the steps into one smooth way, at every listening step, high enough for those at rest. */
function smoothWay(trail: Step[], duration: number, island: Island): Float32Array {
  const spread = 0.6 / STRIDE;
  const way = new Float32Array((Math.ceil(duration / ENCOUNTER_STEP) + 2) * 3);
  for (let i = 0; i < way.length; i += 3) {
    const at = ((i / 3) * ENCOUNTER_STEP) / STRIDE;
    let total = 0;
    for (let index = Math.floor(at) - 3; index <= Math.floor(at) + 4; index += 1) {
      const { x, z } = trail[Math.min(trail.length - 1, Math.max(0, index))];
      const weight = Math.exp(-(((index - at) / spread) ** 2) / 2);
      way[i] += x * weight;
      way[i + 2] += z * weight;
      total += weight;
    }
    way[i] /= total;
    way[i + 2] /= total;
    way[i + 1] = Math.max(...AROUND.map(([dx, dz]) => highOver(island, way[i] + dx, way[i + 2] + dz)));
  }
  for (let i = 4; i < way.length; i += 3) way[i] = Math.max(way[i], way[i - 3] - CLIMB * ENCOUNTER_STEP);
  for (let i = way.length - 5; i > 0; i -= 3) way[i] = Math.max(way[i], way[i + 3] - CLIMB * ENCOUNTER_STEP);
  return way;
}
