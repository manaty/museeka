import type { InstrumentId } from "../core/types";
import { drawGuide } from "./guide";
import type { Island } from "./landscape";
import type { Line } from "./stops";
import { AFTERWARDS, timesOf, weaveSong, type Weave, type WeaveOptions } from "./weaver";

/** One firefly of a song, and the instrument it plays. */
export type Flight = Weave & { instrument: InstrumentId };

/**
 * Weaves a song with one firefly for each instrument. The way of the whole group
 * comes first, then each finds its own stones along it: the busiest before the
 * others, since it has the least time between two stones.
 */
export function weaveFlock(lines: Line[], island: Island, options: Omit<WeaveOptions, "instrument" | "company">): Flight[] {
  if (lines.length === 1) return lines.map(({ instrument, stops }) => ({ ...weaveSong(stops, island, { ...options, instrument }), instrument }));
  const inOrder = [...lines].sort((a, b) => b.stops.length - a.stops.length);
  const duration = Math.max(options.duration, ...inOrder.map(({ stops }) => timesOf(stops)[stops.length - 1] + AFTERWARDS));
  const guide = drawGuide(lines, island, { ...options, duration });
  const work = inOrder.reduce((sum, { stops }) => sum + stops.length, 0);
  let done = 0;
  return inOrder.map(({ instrument, stops }, index) => {
    const weave = weaveSong(stops, island, {
      ...options,
      seed: options.seed + index * 32452843,
      duration,
      instrument,
      company: { guide, seat: (index * Math.PI * 2) / inOrder.length },
      onProgress: (share) => options.onProgress?.((done + share * stops.length) / work)
    });
    done += stops.length;
    return { ...weave, instrument };
  });
}
