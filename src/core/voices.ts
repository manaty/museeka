import { flightsOf } from "./path";
import type { InstrumentId, Path3D, SoundObject, SoundObjectVisual } from "./types";

/** How to recognise a firefly that flies with others: what it plays, in which colour, and the shape of its objects. */
export type Voice = { instrument: InstrumentId; color: string; model: SoundObjectVisual["model"] };

/** The fireflies of a song, in the order of its flights; none where a single one makes everything sing. */
export function voicesOf(path: Path3D, objects: SoundObject[]): Voice[] {
  return flightsOf(path).flatMap(({ instrument }): Voice[] => {
    const looks = objects.filter(({ singsFor }) => singsFor === instrument).map(({ visual }) => visual);
    if (!instrument || looks.length === 0) return [];
    return [{ instrument, color: average(looks.map(({ color }) => color)), model: mostCommon(looks.map(({ model }) => model)) }];
  });
}

/** The average of colours. One written another way than #rrggbb, by its name for instance, can only stand for itself. */
function average(colors: string[]): string {
  const known = colors.filter((color) => /^#[\da-f]{6}$/i.test(color));
  if (known.length === 0) return colors[0];
  const channels = [1, 3, 5].map((start) => known.reduce((sum, color) => sum + Number.parseInt(color.slice(start, start + 2), 16), 0) / known.length);
  return `#${channels.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}

function mostCommon<Item>(items: Item[]): Item {
  const counts = new Map<Item, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}
