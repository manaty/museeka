import { GENRES } from "../../compose/genres";
import { mod } from "../../compose/theory";
import { foundGenres } from "../../studio/learn/progress";
import { riverIn, waterOf } from "../../studio/genres/river";
import { wash, type Picture } from "./sheet";

/** The map of the genres lies on its side: as long as the pane is tall. */
const [LONG, WIDE] = [980, 610];
/** Points kept of each stream, to follow its water. */
const BUOYS = 30;

/** The river of the genres, from its springs down to the sea. Each drum wakes the next stops. */
export function river(): Picture {
  const found = foundGenres();
  const { streams, stops, radius } = riverIn(LONG, WIDE);
  const order = [...GENRES].sort((a, b) => stops[a].x - stops[b].x);
  const waters = streams.map(({ from, to, path, ends }, index) => {
    const bed = document.createElementNS("http://www.w3.org/2000/svg", "path");
    bed.setAttribute("d", path);
    const length = bed.getTotalLength();
    return { from, to, ends, bed: new Path2D(path), length, phase: index * 0.381, buoys: Array.from({ length: BUOYS + 1 }, (_, at) => bed.getPointAtLength((length * at) / BUOYS)) };
  });
  return (sheet, _music, { now, clock, glow }) => {
    const { ctx, tall } = sheet;
    wash(sheet, [0, "#0e3a52"], [0.55, "#11304f"], [1, "#0a1a3c"]);
    ctx.save();
    ctx.translate(101, tall * 0.045);
    ctx.rotate(Math.PI / 2);
    ctx.scale(tall / LONG, 102 / WIDE);
    ctx.lineCap = "round";
    for (const { from, to, ends: [start, end], bed } of waters) {
      const water = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
      const clear = (id: typeof from) => waterOf(id!).replace(")", " / 0)");
      water.addColorStop(0, from ? waterOf(from) : clear(to));
      water.addColorStop(1, to ? waterOf(to) : clear(from));
      ctx.strokeStyle = water;
      for (const [width, alpha] of [[1.15, 0.22], [0.56, 0.85]]) {
        ctx.lineWidth = radius * width;
        ctx.globalAlpha = alpha;
        ctx.stroke(bed);
      }
    }
    // What the current carries.
    ctx.fillStyle = "#fff";
    for (const { length, phase, buoys } of waters) {
      for (let drop = 0; drop < Math.ceil(length / 260); drop++) {
        const share = mod(clock * (70 / length) + phase + drop * 0.47, 1);
        const { x, y } = buoys[Math.round(share * BUOYS)];
        ctx.globalAlpha = 0.75 * Math.sin(share * Math.PI);
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.13, 0, 7);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    const beat = now === null ? clock : now / 2;
    order.forEach((id, index) => {
      const { x, y } = stops[id];
      const away = Math.abs(mod(beat - index + order.length / 2, order.length) - order.length / 2);
      const lit = Math.max(0, 1 - away / 1.5) * (now === null ? 0.35 : 0.3 + glow.drums * 0.7);
      ctx.beginPath();
      ctx.arc(x, y, radius * (0.46 + lit * 0.42), 0, 7);
      ctx.fillStyle = found.has(id) || lit > 0.05 ? waterOf(id, 0.86 + lit * 0.1, 0.12) : "#0c2746";
      ctx.fill();
      ctx.lineWidth = radius * 0.17;
      ctx.strokeStyle = waterOf(id, 0.88, 0.1);
      ctx.stroke();
    });
    ctx.restore();
  };
}
