import { mod } from "../../compose/theory";
import { mix } from "../../studio/compose/drawing";
import { hue } from "../../studio/world/color";
import { halo } from "../../studio/world/easel";
import { onceFor, EMBER, wash, type Picture } from "./sheet";

/** The demo island by night, from the side of its crystals. As wide as the pane, it is this tall. */
const VIEW = `${import.meta.env.BASE_URL}images/island.jpg`;
const TALL = 173;

/** The crystals of that view, from the nearest to the farthest: where each one stands, how high it rises, and the note it sings. */
const CRYSTALS = [
  [87.5, 160, 20, 9], [29.3, 143, 16, 2], [64.1, 140, 17, 0], [3.8, 125, 14, 2], [53.7, 123, 15, 11],
  [22.5, 113, 13, 7], [13, 109, 12, 6], [51.8, 108, 13, 7], [42.1, 103, 12, 2], [32.5, 100, 11, 3],
  [65.7, 98, 12, 11], [90.4, 95, 11, 2], [59.8, 92, 11, 8], [79.8, 86, 10, 2]
].map(([x, foot, high, pitch]) => ({ x, foot, high, pitch }));

/** How far two notes are on the circle of fifths, which is also how far their colours are. */
const apart = (one: number, other: number) => Math.min(mod((one - other) * 7, 12), mod((other - one) * 7, 12));

/** The crystal of a note: one of its colour, the lower the nearer. */
function crystalOf(midi: number) {
  const nearest = Math.min(...CRYSTALS.map(({ pitch }) => apart(pitch, midi)));
  const alike = CRYSTALS.filter(({ pitch }) => apart(pitch, midi) === nearest);
  return alike[mod(Math.floor(midi / 12), alike.length)];
}

/** The island in 3D: each note wakes the crystal of its colour, and a firefly follows the tune from one to the next. */
export function stones(): Picture {
  const view = new Image();
  view.src = VIEW;
  const songs = onceFor(({ performance: { sounds } }) => {
    const sung = sounds.filter(({ part }) => part !== "drums" && part !== "pad").map(({ part, at, midi }) => ({ part, at, crystal: crystalOf(midi) }));
    return { sung, flight: sung.filter(({ part }) => part === "melody") };
  });
  return (sheet, music, { now, clock, still }) => {
    const { ctx, tall } = sheet;
    wash(sheet, [0, "#0a1650"], [0.45, "#3a2a68"], [0.5, "#06122f"], [1, "#04230f"]);
    // The view fills the pane: what is too much goes, rather at its foot than at its top.
    const scale = Math.max(1, tall / TALL);
    ctx.save();
    ctx.translate(50 - 50 * scale, Math.min(0, tall - TALL) * 0.4);
    ctx.scale(scale, scale);
    if (view.complete && view.naturalWidth) ctx.drawImage(view, 0, 0, 100, TALL);

    const { sung, flight } = songs(music);
    // In silence the island hums, slowly.
    const time = now ?? mod(clock * 1.5, music.performance.length);
    const lights = new Map(CRYSTALS.map((crystal) => [crystal, 0]));
    for (const { at, crystal } of sung) {
      if (at > time) break;
      lights.set(crystal, Math.max(lights.get(crystal)!, Math.exp((at - time) / 3)));
    }
    ctx.globalCompositeOperation = "lighter";
    for (const [{ x, foot, high, pitch }, fresh] of lights) {
      const light = fresh * (now === null ? 0.45 : 1);
      if (light < 0.02) continue;
      const color = hue(pitch, 0.78, 0.17);
      halo({ ctx }, { x, y: foot - high * 0.45 }, high * (0.9 + light * 0.7), color, light * 0.85);
      // Its beam, a halo drawn out towards the sky.
      ctx.save();
      ctx.translate(x, foot - high);
      ctx.scale(0.1, 1);
      halo({ ctx }, { x: 0, y: 0 }, high * (1.5 + light * 2.5), color, light);
      ctx.restore();
    }
    const next = flight.findIndex(({ at }) => at > time);
    const to = flight[Math.max(0, next)];
    const from = flight[next < 0 ? flight.length - 1 : Math.max(0, next - 1)];
    if (from && to) {
      const share = still || next <= 0 ? 0 : (time - from.at) / (to.at - from.at);
      const eased = share * share * (3 - 2 * share);
      const [start, end] = [from.crystal, to.crystal];
      const place = { x: mix(start.x, end.x, eased), y: mix(start.foot - start.high * 1.2, end.foot - end.high * 1.2, eased) - 7 * Math.sin(share * Math.PI) };
      halo({ ctx }, place, 9, EMBER, 1);
      halo({ ctx }, place, 2.4, [1, 1, 1], 1);
    }
    ctx.restore();
    ctx.globalCompositeOperation = "source-over";
  };
}
