import { z } from "zod";
import { landHeight } from "../../core/terrain";
import type { AltitudeColor, Terrain } from "../../core/types";

const KEY = "museeka.studio.scenePreset.v2";
/** Points across the sculpted relief. */
const GRID = 64;

/** A piece of land while someone is making it. */
export type Land = {
  radius: number;
  heightScale: number;
  seed: number;
  /** Metres sculpted on top of the usual hills, row by row. */
  heightmap: number[];
  /** Ground colours by altitude; null leaves the usual meadows and rocks. */
  stops: AltitudeColor[] | null;
};

export const RADIUS = { min: 40, max: 160 };
export const HEIGHT = { min: 1, max: 20 };

/** The colours someone starts from when choosing their own. */
export const FIRST_STOPS: AltitudeColor[] = [
  { t: 0, color: "#0f5961" },
  { t: 0.1, color: "#d7c27d" },
  { t: 0.3, color: "#4f9b65" },
  { t: 0.55, color: "#2f7251" },
  { t: 0.8, color: "#7f887d" },
  { t: 1, color: "#5e6861" }
];

export const USUAL_LAND: Land = { radius: 96, heightScale: 10, seed: 12345, heightmap: new Array(GRID * GRID).fill(0), stops: null };

export function terrainOf({ radius, heightScale, seed, heightmap, stops }: Land): Terrain {
  return { type: "simple_island", radius, heightScale, seed, relief: { size: GRID, heights: heightmap }, ...(stops ? { colors: stops } : {}) };
}

// ─── Keeping it ──────────────────────────────────────────────────────────

const within = ({ min, max }: { min: number; max: number }) => z.number().transform((value) => Math.min(max, Math.max(min, value)));

const landSchema = z.object({
  radius: within(RADIUS),
  heightScale: within(HEIGHT),
  seed: z.number(),
  heightmap: z.array(z.number()).length(GRID * GRID),
  stops: z.array(z.object({ t: z.number().min(0).max(1), color: z.string() })).min(2).nullable()
}) satisfies z.ZodType<Land>;

/** The land sculpted in this browser, if there is any. */
export function loadLand(): Land | null {
  try {
    const land = landSchema.parse(JSON.parse(window.localStorage.getItem(KEY) ?? "null"));
    // Lands from before natural colours existed always carry stops, even untouched.
    const untouched = JSON.stringify(land.stops) === JSON.stringify(FIRST_STOPS);
    return untouched ? { ...land, stops: null } : land;
  } catch {
    return null;
  }
}

export function saveLand(land: Land): void {
  try {
    const heightmap = land.heightmap.map((height) => Math.round(height * 1000) / 1000);
    window.localStorage.setItem(KEY, JSON.stringify({ ...land, heightmap }));
  } catch {
    // Private windows and full storage: the land lives until the page closes.
  }
}

// ─── Sculpting ───────────────────────────────────────────────────────────

export const TOOLS = ["raise", "lower", "smooth", "level"] as const;

/** `reach` in metres, `strength` from 1 to 10. */
export type Brush = { tool: (typeof TOOLS)[number]; reach: number; strength: number };

/** How far down and up a brush can take the ground: just under the waves, and a proper mountain. */
const FLOOR = -4;
const CEILING = 40;

/** Metres between two points of the relief. */
export const gridStep = ({ radius }: Pick<Land, "radius">) => (2 * radius) / (GRID - 1);

/** Holds the brush on a place for some seconds. `start` is the height the stroke began at, which "level" spreads. */
export function sculpt(land: Land, { tool, reach, strength }: Brush, [x, z]: [number, number], start: number, seconds: number): Land {
  const { radius } = land;
  const terrain = terrainOf(land);
  const step = gridStep(land);
  const heightmap = [...land.heightmap];
  const first = (metres: number) => Math.max(0, Math.ceil((metres - reach + radius) / step));
  const last = (metres: number) => Math.min(GRID - 1, Math.floor((metres + reach + radius) / step));

  for (let row = first(z); row <= last(z); row += 1) {
    for (let column = first(x); column <= last(x); column += 1) {
      const px = column * step - radius;
      const pz = row * step - radius;
      const near = 1 - ((px - x) ** 2 + (pz - z) ** 2) / reach ** 2;
      if (near <= 0 || Math.hypot(px, pz) >= radius) continue;
      const push = strength * near * near * seconds;
      const ground = landHeight(px, pz, terrain);
      const around = () => [-step, step].reduce((sum, d) => sum + landHeight(px + d, pz, terrain) + landHeight(px, pz + d, terrain), 0) / 4;
      const change = {
        raise: () => Math.max(0, Math.min(push * 2, CEILING - ground)),
        lower: () => -Math.max(0, Math.min(push * 2, ground - FLOOR)),
        smooth: () => (around() - ground) * Math.min(1, push * 2),
        level: () => (start - ground) * Math.min(1, push)
      }[tool]();
      heightmap[row * GRID + column] = Math.min(CEILING, Math.max(-CEILING, heightmap[row * GRID + column] + change));
    }
  }
  return { ...land, heightmap };
}
