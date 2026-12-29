import { mix } from "../../compose/drawing";
import { blend, css, hex, type Rgb } from "../color";
import { body, carved, HALF, halo, once, pour, stand, trace, type Easel } from "../easel";
import { lit } from "../lights";
import { clouds } from "./air";
import { bump, detail, dice, glitter, glowUnder, hop, horizonOf, ridges, shaded, slopeOf } from "./nature";
import { water } from "./ocean";
import type { Skin } from "./skin";

const STONE = hex("#cbb394");
const TILE = hex("#cf6a48");
const GARDEN = hex("#7d9a58");
const WALLS = ["#fff3dc", "#f6d9a8", "#f2bfa0", "#dfe3d6", "#e9cfe0"].map(hex);
const LAMP = hex("#ffcf70");
const WHITE: Rgb = [1, 1, 1];
const DARK: Rgb = [0.09, 0.07, 0.16];
const TERRACES = 6;

/** A country of soft hills, with a cypress here and there. */
const country = (x: number, layer: number) => {
  const seed = layer * 4 + 1;
  const row = x * 7;
  const tree = Math.floor(row);
  const cypress = dice(tree + layer * 60) > 0.72 ? 9 * Math.max(0, 1 - Math.abs((row - tree) * 2 - 1) * 1.6) ** 0.6 : 0;
  return 13 + layer * 4 + Math.sin(x * 1.1 + seed) * 12 + Math.sin(x * 2.3 + seed * 3) * 4 + cypress;
};

type House = { wide: number; tall: number; flat: boolean; wall: Rgb; roof: string; lamps: number };

/** A house, whose windows light up one after the other as the day goes. */
function house({ ctx, light }: Easel, { wide, tall, flat, wall, roof, lamps }: House) {
  const night = 1 - light.day;
  ctx.fillStyle = css(lit(wall, light, 0.92));
  ctx.fillRect(-wide / 2, -tall, wide, tall + 1.2);
  ctx.fillStyle = css(DARK, 0.2);
  ctx.fillRect(wide * 0.2, -tall, wide * 0.3, tall + 1.2);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(-wide / 2 - 0.8, -tall + 0.3);
  if (flat) {
    ctx.lineTo(-wide * 0.3, -tall - 2.3);
    ctx.lineTo(wide * 0.3, -tall - 2.3);
  } else ctx.lineTo(0, -tall - wide * 0.42);
  ctx.lineTo(wide / 2 + 0.8, -tall + 0.3);
  ctx.fill();
  const [columns, rows] = [Math.max(2, Math.round(wide / 3.2)), Math.floor((tall - 1.6) / 3)];
  for (const shining of [false, true]) {
    ctx.fillStyle = shining ? css(blend(hex("#6d7f97"), LAMP, Math.min(1, night * 1.8))) : css(blend(hex("#54667f"), DARK, night * 0.6));
    ctx.beginPath();
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        if (dice(lamps + row * 7 + column) > 0.35 !== shining) continue;
        ctx.rect(-wide / 2 + (wide * (column + 0.5)) / columns - 0.55, -tall + 1 + row * 3, 1.1, 1.6);
      }
    }
    ctx.fill();
  }
}

/** The church of those who come home. */
function church(easel: Easel, roof: Rgb) {
  const { ctx, light } = easel;
  const [wall, tiles] = [lit(WALLS[0], light, 0.98), css(lit(roof, light, 0.95))];
  const lamp = css(blend(hex("#6d7f97"), LAMP, Math.min(1, (1 - light.day) * 1.6)));
  ctx.fillStyle = css(wall);
  ctx.fillRect(-7.5, -7.5, 10, 8.6);
  ctx.fillRect(2.2, -18, 5, 19);
  ctx.fillStyle = css(DARK, 0.18);
  ctx.fillRect(5.4, -18, 1.8, 19);
  ctx.fillStyle = tiles;
  ctx.beginPath();
  ctx.moveTo(-8.6, -7.2);
  ctx.lineTo(-6, -11.6);
  ctx.lineTo(2.2, -11.6);
  ctx.lineTo(2.2, -7.2);
  ctx.moveTo(1.4, -17.8);
  ctx.lineTo(4.7, -26.5);
  ctx.lineTo(8, -17.8);
  ctx.fill();
  ctx.fillStyle = css(LAMP);
  ctx.fillRect(4.45, -29.4, 0.5, 3.2);
  ctx.fillRect(3.7, -28.5, 2, 0.5);
  ctx.fillStyle = lamp;
  ctx.beginPath();
  ctx.arc(4.7, -14.8, 1.25, 0, 7);
  for (const x of [-5.6, -2.6, 0.4]) {
    ctx.moveTo(x + 0.75, -4.4);
    ctx.arc(x, -4.4, 0.75, 0, Math.PI, true);
    ctx.lineTo(x - 0.75, -1.8);
    ctx.lineTo(x + 0.75, -1.8);
  }
  ctx.fill();
}

/** The watchtower that sees the farthest, with its flag and its fire. */
function watchtower(easel: Easel, color: Rgb) {
  const { ctx, light, time } = easel;
  ctx.fillStyle = css(lit(blend(STONE, color, 0.15), light, 0.95));
  ctx.beginPath();
  ctx.moveTo(-3.6, 1);
  ctx.lineTo(-2.7, -20);
  ctx.lineTo(2.7, -20);
  ctx.lineTo(3.6, 1);
  ctx.fill();
  ctx.fillRect(-3.8, -23, 7.6, 3.2);
  for (const x of [-3.8, -1.5, 0.8, 2.6]) ctx.fillRect(x, -24.6, 1.2, 1.8);
  ctx.fillStyle = css(DARK, 0.2);
  ctx.beginPath();
  ctx.moveTo(0.9, -23);
  ctx.lineTo(3.8, -23);
  ctx.lineTo(3.6, 1);
  ctx.lineTo(1.2, 1);
  ctx.fill();
  ctx.strokeStyle = css(lit(STONE, light, 0.6));
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(0, -23);
  ctx.lineTo(0, -33);
  ctx.stroke();
  ctx.fillStyle = css(lit(blend(color, TILE, 0.4), light, 1));
  ctx.beginPath();
  ctx.moveTo(0, -33);
  ctx.quadraticCurveTo(3, -34 + Math.sin(time * 3) * 0.8, 7, -31.4 + Math.sin(time * 3 + 1) * 0.8);
  ctx.quadraticCurveTo(3, -31 + Math.sin(time * 3) * 0.6, 0, -29.4);
  ctx.fill();
  halo(easel, { x: 0, y: -16 }, 8 + 1.5 * Math.sin(time * 7), LAMP, 0.45 + 0.45 * (1 - light.day));
  ctx.fillStyle = css(LAMP);
  ctx.beginPath();
  ctx.ellipse(0, -15.8, 0.9, 1.9, 0, 0, 7);
  ctx.fill();
}

export const village: Skin = {
  air: (light) => ({ ...light, low: blend(light.low, hex("#ffb98a"), 0.22), sea: blend(light.sea, hex("#2f8a8a"), 0.3) }),

  relief(random) {
    const [middle, left, right] = [(random() - 0.5) * 0.28, -0.46 - random() * 0.1, 0.46 + random() * 0.1];
    const [low, lower] = [0.34 + random() * 0.3, 0.32 + random() * 0.3];
    const width = 0.3 + random() * 0.07;
    return carved((x) => {
      const soft = (bump(x, middle, width) + low * bump(x, left, 0.22) + lower * bump(x, right, 0.22)) * Math.min(1, (1 - x * x) * 2.4) * TERRACES;
      // One terrace above the other.
      return Math.floor(soft) + Math.min(1, (soft % 1) * 2.6);
    });
  },

  backdrop(easel) {
    const { ctx, width, height, light, unit, round } = easel;
    const horizon = horizonOf(easel);
    clouds(easel, 8, height * mix(0.16, 0.1, round), mix(horizon - unit * 34, height * 0.9, round));
    if (round >= 1) return;
    ridges(easel, horizon, GARDEN, country, { grain: 3 });
    ctx.globalAlpha = 1 - round;
    const canal = ctx.createLinearGradient(0, horizon, 0, height);
    canal.addColorStop(0, css(blend(light.sea, light.low, 0.6)));
    canal.addColorStop(0.2, css(blend(light.sea, light.middle, 0.3)));
    canal.addColorStop(1, css(blend(light.sea, light.top, 0.55)));
    ctx.fillStyle = canal;
    ctx.fillRect(0, horizon, width, height - horizon);
    ctx.globalAlpha = 1;
  },

  hill(easel, mound) {
    const { light, bar, tide } = easel;
    const { name, step, height, relief, color, home, tension } = mound;
    const heightAt = slopeOf(mound, bar);
    const water = tide(step);
    const [from, to, count] = [step - HALF * bar, step + HALF * bar, detail(easel) * 2];
    body(easel, from, to, count, heightAt, water - 0.12);
    pour(easel, step, [
      [Math.max(height, water + 0.1), css(lit(blend(color, STONE, 0.45), light, 0.9))],
      [mix(water, height, 0.4), css(lit(blend(blend(color, GARDEN, 0.55), STONE, 0.2), light, 0.7))],
      [water, css(lit(blend(STONE, color, 0.25), light, 0.45))],
      [water - 0.12, css(light.sea, 0)]
    ]);
    shaded(easel, step, heightAt, water - 0.01, 0.3);
    // The quay, at the foot of the houses.
    body(easel, from, to, count, (at) => Math.min(heightAt(at), water + 0.05), water - 0.1);
    pour(easel, step, [[water + 0.05, css(lit(STONE, light, 0.95))], [water + 0.02, css(lit(STONE, light, 0.6))], [water - 0.1, css(light.sea, 0)]]);

    // One street on each terrace, the highest first.
    const houses = once(name, (random) => {
      const streets = [];
      for (let level = TERRACES; level > 0; level--) {
        for (let place = -0.8 + random() * 0.1; place < 0.8; place += 0.12 + random() * 0.05) {
          if (random() < 0.24) continue;
          streets.push({
            place, level, wide: 6.5 + random() * 4.5, tall: 5.5 + random() * 5.5, flat: random() < 0.4,
            wall: WALLS[Math.floor(random() * WALLS.length)], tone: random(), lamps: random() * 100
          });
        }
      }
      return streets;
    });
    for (const { place, level, tone, wall, ...shape } of houses) {
      const stands = (height * level) / TERRACES;
      if (relief(place) < level / TERRACES - 0.03 || stands < water + 0.045 || (home > 0.5 && level === TERRACES)) continue;
      const roof = css(lit(blend(blend(color, TILE, 0.35 + tone * 0.3), DARK, tone * 0.12), light, 0.6 + (0.4 * level) / TERRACES));
      stand(easel, step + place * HALF * bar, stands - 0.015, 1, () => house(easel, { ...shape, wall: blend(wall, color, 0.12), roof }));
    }
    if (home > 0.02) stand(easel, step, Math.max(heightAt(step), water + 0.02) - 0.01, home, () => church(easel, blend(color, TILE, 0.4)));
    else if (tension > 0.62) stand(easel, step, heightAt(step) - 0.02, 1, () => watchtower(easel, color));
  },

  /** Paper lanterns on their poles. */
  bloom(easel, { step, pitch, color, glow, awake }) {
    const { ctx, light, land, tide } = easel;
    const tall = 6 + pitch * 10;
    stand(easel, step, Math.max(land(step), tide(step)) - 0.004, 1, () => {
      ctx.strokeStyle = css(lit(hex("#4b3b46"), light, 0.7), mix(0.5, 1, awake));
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -tall);
      ctx.quadraticCurveTo(0, -tall - 2, 1.8, -tall - 1.8);
      ctx.stroke();
      ctx.translate(1.8, -tall);
      ctx.rotate(Math.sin(easel.time * 1.4 + step) * 0.12 * (1 + glow));
      if (awake > 0) halo(easel, { x: 0, y: 0 }, 6 + glow * 14, color, awake * (0.35 + glow * 0.65));
      const wide = mix(1.1, 1.6, awake) * (1 + glow * 0.3);
      ctx.fillStyle = css(blend(color, WHITE, 0.15 + glow * 0.6), mix(0.5, 1, awake));
      ctx.beginPath();
      ctx.ellipse(0, 0, wide, wide * 1.25, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = css(DARK, 0.5);
      ctx.fillRect(-wide * 0.45, -wide * 1.35, wide * 0.9, 0.4);
      ctx.fillRect(-wide * 0.45, wide * 1.1, wide * 0.9, 0.4);
    });
  },

  tide(easel) {
    const { ctx, light, lens, unit, round, tide, from, to, time } = easel;
    water(easel, light.sea);
    if (round < 1) glitter(easel, lens.y - tide(lens.step) * lens.rise + unit * 2, lens.y + unit * 48, (1 - round) * 0.4);
    // The lamps of the quay tremble in the canal.
    const night = Math.min(1, (1 - light.day) * 1.3 + 0.15);
    ctx.fillStyle = css(LAMP, 0.16 * night);
    ctx.beginPath();
    for (let lamp = Math.floor(from / 2.2); lamp < to / 2.2; lamp++) {
      const at = (lamp + dice(lamp) * 0.7) * 2.2;
      const long = 0.1 + dice(lamp + 0.3) * 0.2;
      for (let piece = 0; piece < 5; piece++) {
        const down = tide(at) - 0.015 - (long * piece) / 5;
        const wide = (0.9 + piece * 0.35 + Math.sin(time * 2 + piece * 1.7 + lamp) * 0.4) * (unit / lens.scale);
        trace(easel, at - wide, at + wide, 1, () => down);
        trace(easel, at + wide, at - wide, 1, () => down - long / 8, true);
        ctx.closePath();
      }
    }
    ctx.fill();
  },

  deep(easel, spark) {
    glowUnder(easel, spark, easel.tide(spark.step) - mix(0.36, 0.14, spark.pitch));
  },

  /** Paper boats, with a candle on board. */
  drop(easel, spark) {
    const { ctx, light, time } = easel;
    const { step, pitch, color, glow, awake } = spark;
    const size = mix(2.3, 1.1, pitch);
    hop(easel, spark, size, 2.5, () => {
      ctx.translate(0, Math.sin(time * 1.4 + step) * 0.3);
      ctx.rotate(Math.sin(time * 1.1 + step * 2) * 0.1);
      const paper = blend(lit(blend(WHITE, color, 0.3), light, 0.95), WHITE, glow * 0.7);
      ctx.fillStyle = css(paper, mix(0.35, 1, awake));
      ctx.beginPath();
      ctx.moveTo(-size * 0.8, 0);
      ctx.lineTo(0, -size * 1.7);
      ctx.lineTo(size * 0.8, 0);
      ctx.fill();
      ctx.fillStyle = css(blend(paper, DARK, 0.16), mix(0.35, 1, awake));
      ctx.beginPath();
      ctx.moveTo(-size * 1.7, -size * 0.35);
      ctx.lineTo(size * 1.7, -size * 0.35);
      ctx.lineTo(size, size * 0.6);
      ctx.lineTo(-size, size * 0.6);
      ctx.fill();
    });
  },

  /** Kites. */
  flyer({ ctx, time }, color, span, flap) {
    ctx.save();
    ctx.scale(span * 0.72, span * 0.72);
    ctx.rotate(0.32 + (flap - 0.5) * 0.34);
    ctx.strokeStyle = css(blend(color, WHITE, 0.3), 0.8);
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.moveTo(0, 0.95);
    const sway = Math.sin(time * 3) * 0.12;
    ctx.bezierCurveTo(-0.35 + sway, 1.3, 0.3 - sway, 1.7, -0.1 + sway, 2.2);
    ctx.stroke();
    ctx.fillStyle = css(blend(color, WHITE, 0.45));
    ctx.beginPath();
    for (const [x, y] of [[-0.1, 1.3], [0.08, 1.68], [-0.06, 2.1]]) {
      ctx.moveTo(x, y);
      ctx.lineTo(x - 0.2, y - 0.11);
      ctx.lineTo(x - 0.2, y + 0.11);
      ctx.lineTo(x + 0.2, y - 0.11);
      ctx.lineTo(x + 0.2, y + 0.11);
      ctx.closePath();
    }
    ctx.fill();
    ctx.fillStyle = css(color);
    ctx.beginPath();
    ctx.moveTo(0, -0.95);
    ctx.lineTo(0.68, -0.12);
    ctx.lineTo(0, 0.95);
    ctx.lineTo(-0.68, -0.12);
    ctx.fill();
    ctx.fillStyle = css(WHITE, 0.3);
    ctx.beginPath();
    ctx.moveTo(0, -0.95);
    ctx.lineTo(0.68, -0.12);
    ctx.lineTo(0, -0.12);
    ctx.moveTo(0, 0.95);
    ctx.lineTo(-0.68, -0.12);
    ctx.lineTo(0, -0.12);
    ctx.fill();
    ctx.restore();
  },

  /** What holds the big wheel, and the booth where one waits for a turn. */
  carrier(easel) {
    const { ctx, light, time } = easel;
    const paint = (code: string, sunny: number) => css(lit(hex(code), light, sunny));
    ctx.strokeStyle = paint("#d9524a", 0.85);
    ctx.lineCap = "round";
    ctx.lineWidth = 0.13;
    ctx.beginPath();
    ctx.moveTo(-1.25, 1.2);
    ctx.lineTo(0, 0);
    ctx.lineTo(1.25, 1.2);
    ctx.stroke();
    // Little flags, from the top of the wheel to the booth.
    ctx.strokeStyle = paint("#fff3dc", 0.6);
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    ctx.moveTo(-2.75, -0.32);
    ctx.quadraticCurveTo(-1.9, -0.35, -0.75, -1.3);
    ctx.stroke();
    for (let flag = 1; flag < 9; flag++) {
      const at = flag / 9;
      const [x, y] = [mix(mix(-2.75, -1.9, at), mix(-1.9, -0.75, at), at), mix(mix(-0.32, -0.35, at), mix(-0.35, -1.3, at), at)];
      ctx.fillStyle = paint(["#ffd27a", "#e2574a", "#4f9aa8"][flag % 3], 0.95);
      ctx.beginPath();
      ctx.moveTo(x - 0.07, y);
      ctx.lineTo(x + 0.07, y - 0.03);
      ctx.lineTo(x + Math.sin(time * 4 + flag) * 0.03, y + 0.18);
      ctx.fill();
    }
    ctx.fillStyle = paint("#fff3dc", 0.9);
    ctx.fillRect(-3.05, 0.12, 0.98, 1.1);
    ctx.fillStyle = css(blend(hex("#6d7f97"), LAMP, Math.min(1, (1 - light.day) * 1.6)));
    ctx.fillRect(-2.88, 0.32, 0.64, 0.42);
    for (let stripe = 0; stripe < 6; stripe++) {
      ctx.fillStyle = paint(stripe % 2 ? "#fff3dc" : "#e2574a", 0.95);
      ctx.beginPath();
      ctx.moveTo(mix(-2.95, -2.17, stripe / 6), -0.3);
      ctx.lineTo(mix(-2.95, -2.17, (stripe + 1) / 6), -0.3);
      ctx.lineTo(mix(-3.2, -1.92, (stripe + 1) / 6), 0.16);
      ctx.lineTo(mix(-3.2, -1.92, stripe / 6), 0.16);
      ctx.fill();
    }
  },

  wake(easel, { turn }) {
    const { ctx, light } = easel;
    const paint = (color: Rgb, sunny: number) => css(lit(color, light, sunny));
    // The cabins hang straight, wherever the wheel takes them.
    for (let cabin = 0; cabin < 6; cabin++) {
      const angle = (turn + cabin / 6) * 2 * Math.PI;
      const [x, y] = [Math.sin(angle) * 1.1, -Math.cos(angle) * 1.1];
      ctx.fillStyle = paint(hex(["#ffd27a", "#e2574a", "#4f9aa8"][cabin % 3]), 0.95);
      ctx.beginPath();
      ctx.arc(x, y + 0.12, 0.2, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = paint(WALLS[0], 0.9);
      ctx.fillRect(x - 0.17, y + 0.12, 0.34, 0.09);
      ctx.fillStyle = paint(hex(["#ffd27a", "#e2574a", "#4f9aa8"][cabin % 3]), 0.8);
      ctx.beginPath();
      ctx.arc(x, y + 0.21, 0.18, 0, Math.PI);
      ctx.fill();
    }
    // The square, and those who look at the wheel.
    ctx.fillStyle = paint(blend(STONE, DARK, 0.35), 0.7);
    ctx.beginPath();
    ctx.ellipse(0, 1.9, 4, 0.86, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = css(blend(light.top, DARK, 0.7));
    for (let person = 0; person < 11; person++) {
      const [x, tall] = [-2 + person * 0.42 + dice(person) * 0.2, 0.2 + dice(person + 0.5) * 0.09];
      const foot = 1.2 + 0.14 * dice(person + 0.7);
      ctx.beginPath();
      ctx.arc(x, foot - tall, 0.055, 0, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 0.075, foot);
      ctx.quadraticCurveTo(x, foot - tall * 1.1, x + 0.075, foot);
      ctx.fill();
    }
  }
};
