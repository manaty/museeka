import { barOf, beatOf, stepSeconds, type Meter } from "../rhythm";

/** Where taps fall on the grid of a theme, and how long a step lasts under that hand. */
export type Pulse = { starts: number[]; span: 1 | 2; step: number };

/** How far from the tempo of the piece a hand may play, in octaves of speed, and how fine the search is. */
const REACH = 0.8;
const FINENESS = 0.02;
/** What it costs to leave a tap out, compared with the usual unevenness of a hand. */
const LOST = 5;

/** Hands keep long times less exactly than short ones. */
const strayOf = (seconds: number) => Math.hypot(0.016, seconds * 0.06);

/** Simple rhythms are more likely than others: notes that fall on beats, or halfway, and last a plain time. */
function oddness(meter: Meter, at: number, length: number): number {
  const place = at % beatOf(meter) === 0 ? 0 : at % 2 === 0 ? 0.3 : 1.2;
  const plain = [2, 4, 6, 8, 12, 16].includes(length);
  return place + (plain ? 0 : length === 1 || length === 3 ? 0.8 : 2);
}

/**
 * Reads free taps as a rhythm of one or two bars, `most` at most. Nobody has to follow a metronome: the tempo that
 * explains the taps best is found first, starting from the one of the piece. The first tap opens the bar.
 */
export function catchPulse(taps: number[], { meter, tempo }: { meter: Meter; tempo: number }, most: 1 | 2 = 2): Pulse {
  const bar = barOf(meter);
  const size = bar * most;
  const gaps = taps.slice(1).map((time, index) => time - taps[index]);
  let best: Pulse & { cost: number } = { starts: [0], span: 1, step: stepSeconds(meter, tempo), cost: Infinity };

  for (let speed = -REACH; speed <= REACH + 1e-9; speed += FINENESS) {
    const step = stepSeconds(meter, tempo) * 2 ** speed;
    type Trail = { starts: number[]; cost: number };
    let trails: Trail[] = [{ starts: [0], cost: (speed / 0.3) ** 2 / 2 }];
    const consider = ({ starts, cost }: Trail, lost: number) => {
      const total = cost + lost * LOST;
      if (total < best.cost) best = { starts, step, cost: total, span: starts[starts.length - 1] < bar ? 1 : 2 };
    };
    if (gaps.length === 0) consider(trails[0], 0);
    for (const [index, gap] of gaps.entries()) {
      // For each place a tap can fall, only the likeliest way there matters.
      const reached = new Map<number, Trail>();
      for (const { starts, cost } of trails) {
        const from = starts[starts.length - 1];
        for (let at = from + 1; at < size; at++) {
          const next = cost + ((gap - (at - from) * step) / strayOf(gap)) ** 2 / 2 + oddness(meter, at, at - from);
          if (next < (reached.get(at)?.cost ?? Infinity)) reached.set(at, { starts: [...starts, at], cost: next });
        }
      }
      trails = [...reached.values()];
      for (const trail of trails) consider(trail, gaps.length - 1 - index);
    }
  }
  const { starts, span, step } = best;
  return { starts, span, step };
}
