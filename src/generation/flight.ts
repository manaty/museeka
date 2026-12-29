import { ENCOUNTER_STEP } from "../core/encounter";
import { hermite } from "../core/path";
import type { Vec3 } from "../core/types";
import type { Box, Ground, Landmark, Spot } from "./landscape";

export const FLIGHT_LIMITS = {
  maxSpeed: 26,
  maxAcceleration: 260,
  minGroundClearance: 1.15,
  maxGroundClearance: 30
};

/** How far out to sea a flight may swing, in metres from the summit. */
const HORIZON = 125;
const MAX_CLIMB = 150;

/** Ground velocity: x and z. */
export type Drift = [number, number];

export type Course = {
  from: Spot;
  to: Spot;
  start: number;
  duration: number;
  leaving: Drift;
  arriving: Drift;
};

export type Leg = {
  from: Spot;
  to: Spot;
  start: number;
  duration: number;
  velocityFrom: Vec3;
  velocityTo: Vec3;
  middle: { p: Vec3; v: Vec3 };
  /** x, y, z at every listening step. */
  samples: Float32Array;
  box: Box;
  /** What flying it costs: hard turns, high speed, big detours. */
  strain: number;
};

export type Airspace = {
  ground: Ground;
  landmarks: Landmark[];
  /** Widest reach of any stone, so none is missed when looking around. */
  reach: number;
  stonesWithin: (box: Box) => Spot[];
};

const smooth = (u: number) => u * u * (3 - 2 * u);
/** How much of a hop has been climbed at step `i`: none at the ends, all in the middle. */
const hopShare = (i: number, steps: number) => smooth(1 - Math.abs((2 * i) / steps - 1));

/**
 * The flight between two stones: a smooth curve on the map, lifted just enough
 * to clear hills and every other stone. Null when it cannot be flown; `force`
 * flies it anyway, as well as it can, leaping up to `wildHop` metres to miss the
 * stones on its way however little time there is.
 */
export function fly({ from, to, start, duration, leaving, arriving }: Course, { ground, landmarks, reach, stonesWithin }: Airspace, force = false, wildHop = 0): Leg | null {
  const steps = Math.max(2, Math.round(duration / ENCOUNTER_STEP));
  const samples = new Float32Array((steps + 1) * 3);

  const box: Box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (let i = 0; i <= steps; i += 1) {
    const x = hermite(from.x, leaving[0], to.x, arriving[0], duration, i / steps);
    const z = hermite(from.z, leaving[1], to.z, arriving[1], duration, i / steps);
    samples[i * 3] = x;
    samples[i * 3 + 2] = z;
    box.x0 = Math.min(box.x0, x);
    box.x1 = Math.max(box.x1, x);
    box.z0 = Math.min(box.z0, z);
    box.z1 = Math.max(box.z1, z);
  }
  if (!force && Math.max(-box.x0, box.x1, -box.z0, box.z1) > HORIZON) return null;

  // Until the flight is lifted, y holds the lowest height allowed at each step.
  for (let i = 0; i <= steps; i += 1) {
    const x = samples[i * 3];
    const z = samples[i * 3 + 2];
    samples[i * 3 + 1] = ground.at(x, z) + FLIGHT_LIMITS.minGroundClearance + 0.05;
    for (const landmark of landmarks) {
      if ((landmark.x - x) ** 2 + (landmark.z - z) ** 2 < landmark.radius ** 2) samples[i * 3 + 1] = Math.max(samples[i * 3 + 1], ground.at(landmark.x, landmark.z) + landmark.height);
    }
  }
  for (const stone of stonesWithin({ x0: box.x0 - reach, x1: box.x1 + reach, z0: box.z0 - reach, z1: box.z1 + reach })) {
    const distance = (i: number) => ((samples[i * 3] - stone.x) ** 2 + (samples[i * 3 + 2] - stone.z) ** 2) / stone.across ** 2;
    // The two ends are meant to be touched, but only once: after leaving the
    // first, or before reaching the second, they are in the way like any other.
    let first = 0;
    let last = steps;
    if (stone === from) while (first <= steps && distance(first) < 1) first += 1;
    if (stone === to) while (last >= 0 && distance(last) < 1) last -= 1;
    for (let i = first; i <= last; i += 1) {
      const away = distance(i);
      if (away < 1) samples[i * 3 + 1] = Math.max(samples[i * 3 + 1], stone.y + stone.up * Math.sqrt(1 - away));
    }
  }

  // Cross each stone along the slope it stands on, and hop in between.
  const slopeFrom = ground.slope(from.x, from.z);
  const slopeTo = ground.slope(to.x, to.z);
  const rising = slopeFrom[0] * leaving[0] + slopeFrom[1] * leaving[1];
  const landing = slopeTo[0] * arriving[0] + slopeTo[1] * arriving[1];
  // Longer waits leap higher, as anything thrown would. At rest it just glides.
  const leap = from.aloft || to.aloft ? 0 : Math.min(5, 0.9 * duration * duration);
  let hop = leap;
  for (let i = 1; i < steps; i += 1) {
    const lack = samples[i * 3 + 1] - hermite(from.y, rising, to.y, landing, duration, i / steps);
    if (lack <= 0) continue;
    const share = hopShare(i, steps);
    if (share >= 0.02) hop = Math.max(hop, lack / share);
    else if (lack > 0.12 && !force) return null;
  }
  const highest = Math.max(leap, (MAX_CLIMB * duration * duration) / 24);
  if (hop > highest) {
    if (!force) return null;
    hop = Math.min(hop, Math.max(highest, wildHop));
  }
  for (let i = 0; i <= steps; i += 1) samples[i * 3 + 1] = hermite(from.y, rising, to.y, landing, duration, i / steps) + hop * hopShare(i, steps);

  // A stone sings at the first closest pass, so come straight in without overshooting.
  for (let i = steps - 1, nearer = 0; i > 0 && !force; i -= 1) {
    const away = ((samples[i * 3] - to.x) ** 2 + (samples[i * 3 + 2] - to.z) ** 2) / to.across ** 2 + ((samples[i * 3 + 1] - to.y) / to.up) ** 2;
    if (away > 1) break;
    if (away < nearer) return null;
    nearer = away;
  }

  let fastest = 0;
  for (let i = 3; i < samples.length; i += 3) {
    fastest = Math.max(fastest, (samples[i] - samples[i - 3]) ** 2 + (samples[i + 1] - samples[i - 2]) ** 2 + (samples[i + 2] - samples[i - 1]) ** 2);
  }
  fastest = Math.sqrt(fastest) / (duration / steps);
  // Acceleration is greatest at the ends of a cubic.
  const pull = (axis: "x" | "y" | "z", v0: number, v1: number) => {
    const stretch = (6 * (to[axis] - from[axis])) / duration;
    return [(stretch - 4 * v0 - 2 * v1) / duration, (2 * v0 + 4 * v1 - stretch) / duration];
  };
  const [ax0, ax1] = pull("x", leaving[0], arriving[0]);
  const [ay0, ay1] = pull("y", rising, landing);
  const [az0, az1] = pull("z", leaving[1], arriving[1]);
  const climb = (24 * hop) / (duration * duration);
  const hardest = Math.max(Math.hypot(ax0, ay0 + climb, az0), Math.hypot(ax1, ay1 + climb, az1));
  if (!force && (fastest > FLIGHT_LIMITS.maxSpeed - 0.5 || hardest > FLIGHT_LIMITS.maxAcceleration - 10)) return null;

  const speedHalfway = (axis: "x" | "y" | "z", v0: number, v1: number) => (1.5 * (to[axis] - from[axis])) / duration - 0.25 * (v0 + v1);
  return {
    from,
    to,
    start,
    duration,
    velocityFrom: [leaving[0], rising, leaving[1]],
    velocityTo: [arriving[0], landing, arriving[1]],
    middle: {
      p: [
        hermite(from.x, leaving[0], to.x, arriving[0], duration, 0.5),
        hermite(from.y, rising, to.y, landing, duration, 0.5) + hop,
        hermite(from.z, leaving[1], to.z, arriving[1], duration, 0.5)
      ],
      v: [speedHalfway("x", leaving[0], arriving[0]), speedHalfway("y", rising, landing), speedHalfway("z", leaving[1], arriving[1])]
    },
    samples,
    box,
    strain: 0.22 * (hardest / 100) ** 2 + 0.12 * Math.max(0, (fastest - 14) / 4) ** 2 + 0.06 * Math.max(0, hop - leap)
  };
}
