import { hex } from "../../studio/world/color";
import type { Moment, Music } from "../music";

/** The pane of a door: 100 wide, and as tall as the door makes it. */
export type Sheet = { ctx: CanvasRenderingContext2D; tall: number };

/** Paints what a door shows at one instant. */
export type Picture = (sheet: Sheet, music: Music, moment: Moment) => void;

export const EMBER = hex("#ffd98a");

/** Fills the pane with colours, from its top to its bottom. */
export function wash({ ctx, tall }: Sheet, ...colors: Array<[at: number, color: string]>) {
  const air = ctx.createLinearGradient(0, 0, 0, tall);
  for (const [at, color] of colors) air.addColorStop(at, color);
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, 100, tall);
}

/** Does once for each music what would be too slow to do at each picture. */
export function onceFor<T>(make: (music: Music) => T): (music: Music) => T {
  let known: { music: Music; made: T } | null = null;
  return (music) => {
    if (known?.music !== music) known = { music, made: make(music) };
    return known.made;
  };
}
