import { LESSONS, PHRASE } from "../../compose/lessons";
import { mod, STEPS } from "../../compose/theory";
import { mix, rays, smooth } from "../../studio/compose/drawing";
import { colorOf, litLessons } from "../../studio/learn/progress";
import { halo } from "../../studio/world/easel";
import { verseAt } from "../music";
import { EMBER, wash, type Picture } from "./sheet";

/** Hills from the farthest to the nearest: where each one starts, its colour, and where its waves begin. */
const HILLS = [[0.47, "#7d4a80", 0.6], [0.62, "#55306e", 2.4], [0.79, "#2e1c50", 4.4]] as const;

/** Eight lights on the way up to a star: the phrase of the lessons, seen from its first note. Those already lit shine. */
export function lights(): Picture {
  const lit = litLessons();
  const next = LESSONS.find((id) => !lit.has(id));
  const top = Math.max(...Object.values(PHRASE));
  return (sheet, music, { now, clock }) => {
    const { ctx, tall } = sheet;
    wash(sheet, [0, "#1a1d52"], [0.4, "#553079"], [0.66, "#c0627d"], [1, "#ffc27a"]);
    for (const [height, color, phase] of HILLS) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, tall);
      for (let x = 0; x <= 100; x += 4) ctx.lineTo(x, tall * height + 6 * Math.sin(x / 17 + phase) + 2.5 * Math.sin(x / 7 + phase * 2));
      ctx.lineTo(100, tall);
      ctx.fill();
    }
    const star = { x: 52, y: tall * 0.15 };
    const spots = LESSONS.map((id, index) => {
      const share = index / (LESSONS.length - 1);
      return { id, x: 50 + (PHRASE[id] / top - 0.45) * mix(52, 24, share), y: mix(tall * 0.89, tall * 0.28, share ** 0.85), size: mix(6.4, 2.7, share) };
    });
    const way = new Path2D(smooth([{ x: 44, y: tall * 1.05 }, ...spots, star]));
    ctx.lineCap = "round";
    for (const [width, color] of [[9, "rgba(255,217,138,.14)"], [1.3, "rgba(255,238,206,.85)"]] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke(way);
    }
    halo({ ctx }, star, 30 + 2 * Math.sin(clock * 1.3), EMBER, 0.8);
    ctx.save();
    ctx.translate(star.x, star.y);
    ctx.fillStyle = "#fff6dc";
    ctx.fill(new Path2D(rays(11)));
    ctx.restore();

    // What is sung wakes the light of its step.
    const verse = now === null ? null : verseAt(music, now);
    const sung = verse?.sung ? verse.stars.filter(({ at }) => verse.at + at <= now!).at(-1) : undefined;
    const fresh = sung ? Math.exp((verse!.at + sung.at - now!) / 3) : 0;
    for (const { id, x, y, size } of spots) {
      const sings = sung && mod(sung.step, STEPS) === PHRASE[id] % STEPS ? fresh : 0;
      const calls = id === next ? 0.3 + 0.2 * Math.sin(clock * 2.4) : 0;
      const shines = Math.max(lit.has(id) ? 0.55 : 0, sings);
      halo({ ctx }, { x, y }, size * (3.2 + sings * 3), EMBER, 0.3 + calls + shines * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, size * (1 + sings * 0.3), 0, 7);
      ctx.fillStyle = "#34205e";
      ctx.fill();
      ctx.globalAlpha = Math.max(0.45, Math.min(1, shines * 2));
      ctx.fillStyle = ctx.strokeStyle = colorOf(id);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      if (!lit.has(id)) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = "#fffaf0";
      ctx.fill(new Path2D(rays(size * 0.9)));
      ctx.restore();
    }
  };
}
