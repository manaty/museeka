import type { Path3D } from "../core/types";
import { flightsOf, samplePathAtTime } from "../core/path";

/**
 * A pre-computed camera move for one song.
 *
 * The firefly darts between notes, so a camera that chases it has to choose
 * between lagging and whipping. The whole path is known in advance, which
 * allows smoothing with a window centred on "now": the camera starts easing
 * into a turn before it happens and never has to catch up. When several fly
 * together it follows the middle of the group and keeps all of them in view.
 */
export type CameraRail = {
  step: number;
  count: number;
  /** camera x,y,z then focus x,y,z for each step. */
  data: Float32Array;
};

const STEP = 0.1;
const FOCUS_SIGMA = 1.1;
const HEADING_SIGMA = 2.2;
const MAX_TURN_PER_SECOND = 0.6; // rad
const MIN_CLEARANCE = 6.5; // an arch is 3.3 m tall
const SIGHT_CLEARANCE = 3;

function gaussian(values: Float64Array, sigmaSeconds: number): Float64Array {
  const sigma = sigmaSeconds / STEP;
  const reach = Math.ceil(sigma * 3);
  const kernel = Array.from({ length: reach + 1 }, (_, offset) => Math.exp(-(offset * offset) / (2 * sigma * sigma)));
  const last = values.length - 1;
  return values.map((_, index) => {
    let sum = 0;
    let weight = 0;
    for (let offset = -reach; offset <= reach; offset += 1) {
      const k = kernel[Math.abs(offset)];
      sum += values[Math.min(last, Math.max(0, index + offset))] * k;
      weight += k;
    }
    return sum / weight;
  });
}

export function buildCameraRail(path: Path3D, groundAt: (x: number, z: number) => number): CameraRail {
  const count = Math.max(2, Math.ceil(path.duration / STEP) + 1);
  const flights = flightsOf(path).map((flight) => Array.from({ length: count }, (_, index) => samplePathAtTime(flight, Math.min(path.duration, index * STEP))));
  const middle = [0, 1, 2].map((axis) => Float64Array.from({ length: count }, (_, index) => flights.reduce((sum, flight) => sum + flight[index][axis], 0) / flights.length));
  const focus = middle.map((axis) => gaussian(axis, FOCUS_SIGMA));

  // How far the fireflies stray from the focus, so busy passages are framed wider.
  const stray = gaussian(
    middle[0].map((_, i) => Math.max(...flights.map((flight) => Math.hypot(flight[i][0] - focus[0][i], flight[i][1] - focus[1][i], flight[i][2] - focus[2][i])))),
    1.6
  );

  const lead = Math.round(1.6 / STEP);
  const last = count - 1;
  const headingX = gaussian(focus[0].map((_, i) => focus[0][Math.min(last, i + lead)] - focus[0][Math.max(0, i - lead)]), HEADING_SIGMA);
  const headingZ = gaussian(focus[2].map((_, i) => focus[2][Math.min(last, i + lead)] - focus[2][Math.max(0, i - lead)]), HEADING_SIGMA);
  const angles = new Float64Array(count);
  angles[0] = Math.atan2(headingX[0], headingZ[0]);
  const maxTurn = MAX_TURN_PER_SECOND * STEP;
  for (let index = 1; index < count; index += 1) {
    const target = Math.atan2(headingX[index], headingZ[index]);
    const delta = Math.atan2(Math.sin(target - angles[index - 1]), Math.cos(target - angles[index - 1]));
    angles[index] = angles[index - 1] + Math.max(-maxTurn, Math.min(maxTurn, delta));
  }
  const angle = gaussian(angles, 1.2);

  const cameraX = new Float64Array(count);
  const cameraZ = new Float64Array(count);
  const height = new Float64Array(count);
  const floor = new Float64Array(count);
  for (let index = 0; index < count; index += 1) {
    const distance = Math.min(34, 16 + stray[index] * 1.7);
    cameraX[index] = focus[0][index] - Math.sin(angle[index]) * distance;
    cameraZ[index] = focus[2][index] - Math.cos(angle[index]) * distance;
    floor[index] = groundAt(cameraX[index], cameraZ[index]) + MIN_CLEARANCE;
    let y = Math.max(focus[1][index] + 3 + distance * 0.27, floor[index]);
    // Rise until no hill stands between the lens and the focus.
    for (const f of [0.2, 0.4, 0.6, 0.8]) {
      const x = cameraX[index] + (focus[0][index] - cameraX[index]) * f;
      const z = cameraZ[index] + (focus[2][index] - cameraZ[index]) * f;
      y = Math.max(y, (groundAt(x, z) + SIGHT_CLEARANCE - focus[1][index] * f) / (1 - f));
    }
    height[index] = Math.min(y, focus[1][index] + 34);
  }
  const smoothHeight = gaussian(height, 0.9);

  const data = new Float32Array(count * 6);
  for (let index = 0; index < count; index += 1) {
    data.set(
      [cameraX[index], Math.max(smoothHeight[index], floor[index]), cameraZ[index], focus[0][index], focus[1][index], focus[2][index]],
      index * 6
    );
  }
  return { step: STEP, count, data };
}

/** Interpolated camera position and focus at `time`, written into `out`. */
export function sampleCameraRail(rail: CameraRail, time: number, out: Float32Array | number[]) {
  const cursor = Math.min(rail.count - 1, Math.max(0, time / rail.step));
  const index = Math.min(rail.count - 2, Math.floor(cursor));
  const k = cursor - index;
  for (let component = 0; component < 6; component += 1) {
    const a = rail.data[index * 6 + component];
    const b = rail.data[(index + 1) * 6 + component];
    out[component] = a + (b - a) * k;
  }
}
