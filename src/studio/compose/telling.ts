import type { Cell } from "../../compose/piece";
import { words } from "./words";

/** How much a chord wants to move on, in words. */
export const pullOf = (tension: number): string => words.journey.pulls[tension < 0.12 ? 0 : tension < 0.35 ? 1 : tension < 0.55 ? 2 : 3];

/** What a star does to the theme, in words. */
export function describe({ shift, mirror, backward, ending, rest, own }: Cell): string {
  const texts = words.stars;
  if (rest) return texts.turns.rest;
  const parts = [
    own && texts.apart,
    mirror && texts.turns.mirror,
    backward && texts.turns.backward,
    shift && texts.raised(shift),
    ending && texts.turns[ending]
  ].filter(Boolean);
  return parts.length ? parts.join(", ").toLowerCase() : texts.plain;
}
