import { describe, expect, it } from "vitest";
import { FREE_GUARD, PATH_GUARD, restingTrigger, stepTrigger, triggerRadii } from "../../src/core/trigger";
import type { SoundField, Trigger } from "../../src/core/types";

const peak: Trigger = { mode: "peak", threshold: 0.4, cooldown: 0.3, retrigger: true };

/** Feeds one intensity every 20 ms and returns the looks at which the object sang. */
function listen(trigger: Trigger, intensities: number[], guard?: number): number[] {
  const state = restingTrigger();
  return intensities.flatMap((intensity, look) => (stepTrigger(state, trigger, intensity, look * 0.02, guard) ? [look] : []));
}

describe("peak trigger", () => {
  it("sings once, right after the closest point", () => {
    expect(listen(peak, [0, 0.3, 0.6, 0.9, 0.8, 0.5, 0.2, 0])).toEqual([4]);
  });

  it("ignores a brush, except when flying by hand", () => {
    const brush = [0, 0.3, 0.45, 0.55, 0.45, 0.3, 0];
    expect(Math.max(...brush)).toBeLessThan(peak.threshold * PATH_GUARD);
    expect(listen(peak, brush)).toEqual([]);
    expect(listen(peak, brush, FREE_GUARD)).toHaveLength(1);
  });

  it("still hears a pass so fast that the next look is already outside", () => {
    expect(listen(peak, [0, 0.9, 0, 0])).toEqual([2]);
  });

  it("sings again after leaving, but not while the firefly lingers", () => {
    const pass = [0, 0.5, 0.9, 0.5, 0];
    const away = new Array(20).fill(0);
    expect(listen(peak, [...pass, ...away, ...pass])).toHaveLength(2);
    expect(listen(peak, [0, 0.5, 0.9, 0.85, 0.8, 0.75, 0.8, 0.78, 0.7, 0.3, 0])).toHaveLength(1);
  });

  it("keeps quiet during its cooldown", () => {
    const pass = [0, 0.5, 0.9, 0.5, 0];
    expect(listen(peak, [...pass, ...pass])).toHaveLength(1);
  });
});

describe("triggerRadii", () => {
  it("says how close a flight must pass", () => {
    const field: SoundField = { shape: "sphere", params: { radius: 5 }, falloff: { distance: { type: "linear" } } };
    const { sings, rearmed } = triggerRadii(field, peak);
    expect(sings).toBeCloseTo(1 - 0.4 * PATH_GUARD, 3);
    expect(rearmed).toBeGreaterThan(sings);
  });
});
