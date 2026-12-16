import { applyCurve } from "./curves";
import type { SoundField, Trigger } from "./types";

/**
 * When a touched object sings. The live audio engine and the score simulator
 * both run this, so what the generator verified is what visitors hear.
 */
export type TriggerState = {
  intensity: number;
  peak: number;
  rising: boolean;
  firedAt: number;
};

/** On a path, only a pass this much above the threshold counts: brushes stay silent. */
export const PATH_GUARD = 1.5;
/** Flying by hand is harder to aim, so reaching the threshold is enough. */
export const FREE_GUARD = 1;

const RISE = 0.001;
const FALL = 0.005;
const REARM = 0.3;

export function restingTrigger(): TriggerState {
  return { intensity: 0, peak: 0, rising: false, firedAt: -Infinity };
}

/** Feeds one look at the field; true when the object should sound now. */
export function stepTrigger(state: TriggerState, trigger: Trigger, intensity: number, time: number, guard = PATH_GUARD): boolean {
  const { threshold, cooldown } = trigger;
  const cooledDown = time - state.firedAt >= cooldown;
  let fires = false;

  if (trigger.mode === "peak") {
    const closeEnough = state.rising && cooledDown && state.peak >= threshold * guard;
    if (intensity >= threshold) {
      if (intensity > state.peak + RISE) {
        state.peak = intensity;
        state.rising = true;
      } else if (closeEnough && intensity < state.peak - FALL) {
        fires = true;
        state.peak = intensity;
      }
    } else {
      // A fast pass can leave the field between two looks.
      fires = closeEnough;
      if (intensity < threshold * REARM) {
        state.peak = 0;
        state.rising = false;
      }
    }
  } else {
    fires = cooledDown && intensity >= threshold && state.intensity < threshold;
  }

  if (fires) {
    state.firedAt = time;
    state.rising = false;
  }
  state.intensity = intensity;
  return fires;
}

/** Share of a field's radius at which its intensity still reaches `level`. */
function radiusAt(field: SoundField, level: number): number {
  const curve = field.falloff?.distance ?? { type: "smoothstep" as const };
  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    if (applyCurve(1 - middle, curve) >= level) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * Shares of a field's radius that matter to a flight plan: pass inside `sings`
 * and the object sounds; go beyond `rearmed` before it can sound again.
 */
export function triggerRadii(field: SoundField, trigger: Trigger): { sings: number; rearmed: number } {
  return {
    sings: radiusAt(field, trigger.threshold * (trigger.mode === "peak" ? PATH_GUARD : 1)),
    rearmed: radiusAt(field, trigger.threshold * REARM)
  };
}
