import { beforeEach, describe, expect, it } from "vitest";
import { landHeight } from "../../src/core/terrain";
import { FIRST_STOPS, gridStep, loadLand, saveLand, sculpt, terrainOf, TOOLS, USUAL_LAND, type Brush, type Land } from "../../src/studio/land/land";

const KEY = "museeka.studio.scenePreset.v2";
const PLACE: [number, number] = [20, -30];
const brush = (tool: Brush["tool"]): Brush => ({ tool, reach: 14, strength: 5 });
const heightAt = (land: Land, [x, z] = PLACE) => landHeight(x, z, terrainOf(land));
const hold = (land: Land, tool: Brush["tool"], seconds: number, start = heightAt(land)) => {
  let held = land;
  for (let second = 0; second < seconds; second += 0.1) held = sculpt(held, brush(tool), PLACE, start, 0.1);
  return held;
};
/** Differences in height between neighbouring points around the place. */
const roughness = (land: Land) => {
  const step = gridStep(land);
  const [x, z] = PLACE;
  return [-2, -1, 0, 1].reduce((sum, i) => sum + Math.abs(heightAt(land, [x + (i + 1) * step, z]) - heightAt(land, [x + i * step, z])), 0);
};

describe("sculpting the land", () => {
  it("raises and lowers the ground under the brush, and nowhere else", () => {
    const beyond: Array<[number, number]> = [
      [PLACE[0] + 14 + 2 * gridStep(USUAL_LAND), PLACE[1]],
      [PLACE[0] + 13, PLACE[1] + 13] // inside a square around the brush, outside its circle
    ];
    const raised = hold(USUAL_LAND, "raise", 0.5);
    const lowered = hold(USUAL_LAND, "lower", 0.5);
    expect(heightAt(raised)).toBeGreaterThan(heightAt(USUAL_LAND) + 2);
    expect(heightAt(lowered)).toBeLessThan(heightAt(USUAL_LAND) - 2);
    for (const place of beyond) expect(heightAt(raised, place)).toBe(heightAt(USUAL_LAND, place));
  });

  it("stops at a mountain's height and just under the waves, however long one presses", () => {
    expect(heightAt(hold(USUAL_LAND, "raise", 30))).toBeLessThanOrEqual(40.01);
    expect(heightAt(hold(USUAL_LAND, "raise", 30))).toBeGreaterThan(30);
    expect(heightAt(hold(USUAL_LAND, "lower", 30))).toBeGreaterThanOrEqual(-4.01);
  });

  it("smooths a bump and levels the ground to where the stroke began", () => {
    const bump = sculpt(USUAL_LAND, { ...brush("raise"), reach: 5, strength: 10 }, PLACE, 0, 0.4);
    expect(roughness(hold(bump, "smooth", 2))).toBeLessThan(roughness(bump) / 2);
    expect(heightAt(hold(USUAL_LAND, "level", 6, 9))).toBeCloseTo(9, 0);
  });

  it.each(TOOLS)("leaves the land it started from untouched, so %s can be undone", (tool) => {
    const before = [...USUAL_LAND.heightmap];
    hold(USUAL_LAND, tool, 0.3, 4);
    expect(USUAL_LAND.heightmap).toEqual(before);
  });
});

describe("keeping the land", () => {
  beforeEach(() => window.localStorage.clear());

  it("finds it again as it was", () => {
    const land = { ...hold(USUAL_LAND, "raise", 0.5), radius: 70, stops: [{ t: 0, color: "#112233" }, { t: 1, color: "#ddeeff" }] };
    saveLand(land);
    const found = loadLand()!;
    expect(found).toMatchObject({ radius: 70, stops: land.stops });
    expect(heightAt(found)).toBeCloseTo(heightAt(land), 2);
  });

  it("opens lands from the former Scene page, in natural colours unless they had their own", () => {
    const { stops: _none, ...shape } = USUAL_LAND;
    const own = FIRST_STOPS.map((stop, index) => (index === 1 ? { ...stop, color: "#ff00ff" } : stop));
    window.localStorage.setItem(KEY, JSON.stringify({ ...shape, stops: FIRST_STOPS }));
    expect(loadLand()?.stops).toBeNull();
    window.localStorage.setItem(KEY, JSON.stringify({ ...shape, stops: own }));
    expect(loadLand()?.stops).toEqual(own);
  });

  it("counts anything unreadable as no land", () => {
    for (const bad of ["{oops", "null", "{}", JSON.stringify({ ...USUAL_LAND, heightmap: [1, 2, 3] })]) {
      window.localStorage.setItem(KEY, bad);
      expect(loadLand()).toBeNull();
    }
  });
});
