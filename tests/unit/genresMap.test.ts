import { afterEach, describe, expect, it, vi } from "vitest";
import { exerciseOf } from "../../src/compose/exercises";
import { childrenOf, dress, FACETS, GENRES, openingOf, outfitOf, PARENTS, sameWord, type GenreId } from "../../src/compose/genres";
import { passages, perform } from "../../src/compose/perform";
import { fit } from "../../src/compose/piece";
import type { Point } from "../../src/studio/compose/drawing";
import { areKin, quizOf } from "../../src/studio/genres/quiz";
import { canal, firefly, riverIn } from "../../src/studio/genres/river";

/** Points all along a path made of cubic curves. */
function trace(path: string): Point[] {
  const numbers = path.match(/-?[\d.]+/g)!.map(Number);
  const knots = Array.from({ length: numbers.length / 2 }, (_, index) => ({ x: numbers[index * 2], y: numbers[index * 2 + 1] }));
  return Array.from({ length: (knots.length - 1) / 3 }, (_, curve) => {
    const [a, b, c, d] = knots.slice(curve * 3, curve * 3 + 4);
    return Array.from({ length: 41 }, (_, step) => {
      const [t, u] = [step / 40, 1 - step / 40];
      const along = (axis: "x" | "y") => u ** 3 * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t ** 3 * d[axis];
      return { x: along("x"), y: along("y") };
    });
  }).flat();
}
const between = (one: Point, other: Point) => Math.hypot(one.x - other.x, one.y - other.y);

describe("The map of the river", () => {
  /** From the lowest map there may be to that of a large screen. */
  const MAPS = [[1160, 450], [1920, 450], [1160, 540], [1440, 640], [1920, 860], [1160, 1000]];

  it.each(MAPS)("keeps every stop in sight and clear of its neighbours (%i × %i)", (width, height) => {
    const { stops, start, radius } = riverIn(width, height);
    const all = [start, ...GENRES.map((id) => stops[id])];
    for (const [index, spot] of all.entries()) {
      expect(spot.x - radius).toBeGreaterThan(0);
      expect(spot.x + radius).toBeLessThan(width);
      expect(spot.y - radius).toBeGreaterThan(0);
      expect(spot.y + radius).toBeLessThan(height);
      for (const other of all.slice(index + 1)) expect(between(spot, other)).toBeGreaterThan(radius * 2 + 8);
    }
  });

  it.each(MAPS)("lets the water run from each genre to those it feeds, always east, and never under another stop (%i × %i)", (width, height) => {
    const { stops, streams, radius } = riverIn(width, height);
    expect(streams.filter(({ from, to }) => from && to).map(({ from, to }) => `${from}-${to}`).sort()).toEqual(GENRES.flatMap((to) => PARENTS[to].map((from) => `${from}-${to}`)).sort());
    for (const { from, to, path } of streams) {
      const points = trace(path);
      for (const [id, end] of [[from, points[0]], [to, points[points.length - 1]]] as const) if (id) expect(between(stops[id], end), `${from}-${to}`).toBeLessThan(radius);
      for (const [index, point] of points.entries()) {
        if (index > 0) expect(point.x, `${from}-${to}`).toBeGreaterThanOrEqual(points[index - 1].x - 1e-6);
        for (const id of GENRES) if (id !== from && id !== to) expect(between(stops[id], point), `${from}-${to} under ${id}`).toBeGreaterThan(radius);
      }
    }
  });

  it("carries the firefly once around a stop, then to the top of the next one, without a jump", () => {
    const [here, there] = [{ x: 100, y: 400 }, { x: 420, y: 120 }];
    const flight = Array.from({ length: 1001 }, (_, step) => firefly(here, there, 40, step / 1000));
    expect(between(flight[0], { x: 100, y: 360 })).toBeLessThan(1e-6);
    expect(between(flight[1000], { x: 420, y: 80 })).toBeLessThan(1e-6);
    for (const spot of flight.slice(0, 930)) expect(between(spot, here)).toBeCloseTo(40, 6);
    for (const [index, spot] of flight.slice(1).entries()) expect(between(spot, flight[index])).toBeLessThan(15);
    expect(between(firefly(here, null, 40, 0.98), here)).toBeCloseTo(40, 6); // the last stop leads nowhere
  });

  it("digs canals that stay level where they meet the table", () => {
    expect(canal({ x: 10, y: 50 }, { x: 50, y: 50 })).toBe("M10 50H30a0 0 0 0 0 0 0V50a0 0 0 0 0 0 0H50");
    expect(canal({ x: 10, y: 50 }, { x: 50, y: 150 })).toBe("M10 50H10a20 20 0 0 1 20 20V130a20 20 0 0 0 20 20H50");
    expect(canal({ x: 10, y: 150 }, { x: 50, y: 140 })).toBe("M10 150H25a5 5 0 0 0 5 -5V145a5 5 0 0 1 5 -5H50");
  });
});

describe("The listening game", () => {
  it("asks for five different genres among four, and gets harder: strangers first, then relatives", () => {
    const asked = new Set<GenreId>();
    for (let seed = 1; seed <= 200; seed++) {
      const rounds = quizOf(seed);
      expect(new Set(rounds.map(({ answer }) => answer)).size).toBe(5);
      for (const [index, { answer, choices }] of rounds.entries()) {
        asked.add(answer);
        expect(choices).toHaveLength(4);
        expect(choices).toContain(answer);
        expect(choices).toEqual(GENRES.filter((id) => choices.includes(id))); // their order gives nothing away
        const relatives = choices.filter((id) => id !== answer && areKin(id, answer)).length;
        const known = GENRES.filter((id) => id !== answer && areKin(id, answer)).length;
        expect(relatives).toBe(index < 2 ? 0 : Math.min(3, known));
      }
    }
    expect(asked.size).toBe(GENRES.length);
  });
});

describe("The tune from one genre to the next", () => {
  it("opens with all it has to say, once", () => {
    for (const genre of GENRES) {
      const piece = dress(outfitOf(genre), genre);
      const opening = openingOf(piece);
      expect(fit(opening), genre).toEqual(opening);
      expect(opening.tide, genre).toHaveLength(opening.sections.length);
      expect(passages(opening).at(-1)!, genre).toBeLessThanOrEqual(passages(piece).at(-1)!);
      expect(perform(opening).sounds.length, genre).toBeGreaterThan(8);
    }
    expect(openingOf(dress(outfitOf("blues"), "blues")).sections).toHaveLength(3); // twelve bars do not come apart
  });

  it("goes on from the same word when it changes clothes", () => {
    const [waltz, bossa, blues] = (["waltz", "bossa", "blues"] as const).map((genre) => dress(outfitOf(genre), genre));
    expect([0, 12, 24 * 5].map(sameWord(waltz, bossa))).toEqual([0, 8, 16 * 5]); // figures of 24 steps, then of 16
    expect([0, 8, 16 * 5].map(sameWord(bossa, waltz))).toEqual([0, 12, 24 * 5]);
    const last = passages(waltz).at(-1)! - 1;
    expect(sameWord(waltz, blues)(last)).toBeLessThan(passages(blues).at(-1)!); // which has fewer of them
  });
});

describe("The words of the genres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it.each(["fr-FR", "en-US"])("say what each one is known by, where it comes from and what to do there (%s)", async (language) => {
    vi.resetModules();
    vi.spyOn(navigator, "language", "get").mockReturnValue(language);
    const { words } = await import("../../src/studio/genres/words");
    for (const id of GENRES) {
      const { goals, from, source, traits, tell, works, ...texts } = words.genres[id];
      expect(Object.keys(goals), id).toEqual(Object.keys(exerciseOf(id).goals));
      expect(Object.keys(from).sort(), id).toEqual([...PARENTS[id]].sort());
      expect(source === undefined, id).toBe(PARENTS[id].length > 0);
      expect(Object.keys(traits), id).toEqual([...FACETS]);
      expect(tell, id).not.toMatch(/[.!?]$/); // it ends another sentence
      expect(works.length, id).toBeGreaterThanOrEqual(2);
      for (const text of [...Object.values(texts), ...Object.values(goals), ...Object.values(from), ...Object.values(traits).flat()]) expect(text.trim(), id).toBe(text);
      for (const text of [texts.about, texts.task, texts.keep, texts.games, ...Object.values(from), ...Object.values(traits).map(([, meaning]) => meaning)]) expect(text, id).toMatch(/[.!?]$/);
    }
    for (const facet of FACETS) expect(new Set(GENRES.map((id) => words.genres[id].traits[facet][0])).size, facet).toBeGreaterThan(12);
    expect(childrenOf("funk").map((id) => words.genres[id].name)).toEqual(["Hip-hop", "House"]);
  });
});
