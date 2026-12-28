import { mix } from "../../compose/drawing";
import { blend, css, hex, type Rgb } from "../color";
import { body, carved, chance, HALF, halo, pour, stand, trace, type Easel } from "../easel";
import { seen } from "../lens";
import { lit } from "../lights";
import { clouds } from "./air";
import type { Skin } from "./skin";

const GRASS = hex("#7fae6b");
const SAND = hex("#f0d9a8");
const WALL = hex("#fff8ea");
const PINE = hex("#2f5d4a");
const WOOD = hex("#7a4a35");

const hill = (x: number, middle: number, width: number) => Math.exp(-(((x - middle) / width) ** 2));

/** Islands seen from afar: some rise out of the sea, the others stay under it. */
const farAway = (x: number, seed: number) =>
  Math.max(0, Math.sin(x * 1.7 + seed) * 0.5 + Math.sin(x * 0.73 + seed * 2.3) * 0.6 + Math.sin(x * 4.1 + seed) * 0.12 + Math.sin(x * 9.7) * 0.03 + 0.05);

/** The path the sun lays on the water, between two heights of the screen. */
function glitter({ ctx, light, sun, time, unit }: Easel, top: number, bottom: number, strength: number) {
  ctx.fillStyle = css(blend(light.sun, [1, 1, 1], 0.35));
  const rows = Math.max(1, Math.round((bottom - top) / (unit * 2.6)));
  for (let row = 0; row < rows; row++) {
    const down = row / rows;
    const y = top + down ** 1.25 * (bottom - top);
    const wide = unit * (6 + down * 26);
    ctx.globalAlpha = strength * (1 - down) ** 1.3 * (0.3 + light.day * 0.7);
    for (let dash = 0; dash < 3; dash++) {
      const drift = Math.sin(row * 12.9 + dash * 4.1 + time * (0.5 + dash * 0.23));
      const long = wide * (0.2 + 0.5 * Math.abs(Math.sin(row * 7.7 + dash * 2.9 + time * 0.8)));
      ctx.fillRect(sun.x + drift * wide * 0.6 - long / 2, y, long, Math.max(1, unit * (0.25 + down * 0.6)));
    }
  }
  ctx.globalAlpha = 1;
}

function backdrop(easel: Easel) {
  const { ctx, width, height, lens, light, unit, round, time } = easel;
  const near = 1 - round;
  const horizon = lens.y - unit * 10;
  clouds(easel, 9, height * mix(0.16, 0.1, round), mix(horizon - unit * 30, height * 0.9, round));
  if (near <= 0) return;
  ctx.globalAlpha = near;
  for (const [depth, away] of [[0.05, 0.86], [0.11, 0.7], [0.2, 0.5]].entries()) {
    const [parallax, haze] = away;
    const shift = lens.step * lens.scale * parallax;
    const length = unit * (130 - depth * 20);
    ctx.beginPath();
    ctx.moveTo(0, horizon + 2);
    for (let x = 0; x <= width + 12; x += 12) ctx.lineTo(x, horizon - farAway((x + shift) / length, depth * 5 + 1) * unit * (24 + depth * 9));
    ctx.lineTo(width + 12, horizon + 2);
    ctx.fillStyle = css(blend(lit(PINE, light, 0.9), light.low, haze));
    ctx.fill();
  }
  const water = ctx.createLinearGradient(0, horizon, 0, height);
  water.addColorStop(0, css(blend(light.sea, light.low, 0.55)));
  water.addColorStop(0.16, css(blend(light.sea, light.middle, 0.25)));
  water.addColorStop(1, css(blend(light.sea, light.top, 0.5)));
  ctx.fillStyle = water;
  ctx.fillRect(0, horizon, width, height - horizon);
  // Sails that cross the open sea.
  ctx.fillStyle = css(blend(lit(WALL, light, 0.9), light.low, 0.35));
  for (const [index, pace] of [2.2, 1.4, 3].entries()) {
    const span = width + unit * 40;
    const x = ((((index * 0.37 + 0.12) * span + time * pace - lens.step * lens.scale * 0.14) % span) + span) % span - unit * 20;
    const size = unit * (3.4 + index);
    ctx.beginPath();
    ctx.moveTo(x, horizon + size * 0.1);
    ctx.lineTo(x, horizon - size * 1.9);
    ctx.quadraticCurveTo(x + size * 0.95, horizon - size * 0.8, x + size * 1.05, horizon + size * 0.1);
    ctx.moveTo(x - size * 0.15, horizon + size * 0.1);
    ctx.lineTo(x - size * 0.15, horizon - size * 1.5);
    ctx.lineTo(x - size * 0.75, horizon + size * 0.1);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  glitter(easel, horizon + 2, horizon + unit * 40, near * 0.5);
}

/** A parasol pine, a cypress or a bush. */
function plant({ ctx }: Easel, kind: number, color: string, trunk: string, sway: number) {
  ctx.rotate(sway);
  if (kind < 0.42) {
    ctx.fillStyle = trunk;
    ctx.fillRect(-0.45, -12, 0.9, 12.5);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, -13, 7.6, 3.2, 0, 0, 7);
    ctx.ellipse(-3, -14.4, 4.4, 2.5, 0, 0, 7);
    ctx.ellipse(3.2, -14.8, 4, 2.4, 0, 0, 7);
    ctx.fill();
  } else if (kind < 0.72) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.quadraticCurveTo(3.1, -6, 1.5, 0.5);
    ctx.lineTo(-1.5, 0.5);
    ctx.quadraticCurveTo(-3.1, -6, 0, -17);
    ctx.fill();
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(-2, -1.6, 3.4, 2.7, 0, 0, 7);
    ctx.ellipse(1.8, -2.2, 3.6, 3.3, 0, 0, 7);
    ctx.fill();
  }
}

/** A few white houses around a chapel, for those who come home. */
function village(easel: Easel, step: number, height: (place: number) => number, roof: Rgb, shown: number) {
  const { ctx, light, bar } = easel;
  const night = 1 - light.day;
  const [wall, shade, dome] = [css(lit(WALL, light, 0.95)), css(lit(WALL, light, 0.25)), css(lit(roof, light, 0.9))];
  for (const [place, down, size, chapel] of [[0.2, 0.84, 0.8, 0], [-0.21, 0.86, 0.75, 0], [0.09, 0.95, 0.95, 0], [-0.1, 0.94, 0.9, 0], [0, 1, 1.05, 1], [0.15, 0.68, 1, 0], [-0.06, 0.74, 1.1, 0]]) {
    stand(easel, step + place * bar, height(place / HALF) * down, size * shown, () => {
      ctx.fillStyle = wall;
      ctx.fillRect(-4.5, -7, 6, 7.6);
      ctx.fillStyle = shade;
      ctx.fillRect(1.5, -7, 3.2, 7.6);
      if (chapel) {
        ctx.fillStyle = wall;
        ctx.fillRect(-3.2, -10, 5, 4);
        ctx.fillStyle = dome;
        ctx.beginPath();
        ctx.arc(-0.7, -9.8, 3.1, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(-1, -14.6, 0.6, 2.4);
        ctx.fillRect(-1.9, -13.9, 2.4, 0.6);
      } else {
        ctx.fillStyle = dome;
        ctx.fillRect(-4.9, -7.8, 9.9, 1.1);
      }
      ctx.fillStyle = css(blend(hex("#4d6b86"), hex("#ffd98a"), night));
      ctx.fillRect(-3.3, -4.9, 1.2, 1.7);
      ctx.fillRect(-0.9, -4.9, 1.2, 1.7);
    });
  }
}

export const ocean: Skin = {
  relief(random) {
    const middle = (random() - 0.5) * 0.3;
    const [left, right] = [middle - 0.36 - random() * 0.1, middle + 0.36 + random() * 0.1];
    const [low, lower] = [0.35 + random() * 0.4, 0.3 + random() * 0.35];
    const width = 0.27 + random() * 0.08;
    return carved((x) => (hill(x, middle, width) + low * hill(x, left, 0.2) + lower * hill(x, right, 0.22)) * Math.min(1, (1 - x * x) * 2.4));
  },

  backdrop,

  hill(easel, { name, step, height, relief, color, home, tension }) {
    const { ctx, light, bar, lens, unit, tide, sun, time } = easel;
    const [from, to] = [step - HALF * bar, step + HALF * bar];
    const heightAt = (at: number) => height * relief((at - step) / (HALF * bar));
    const water = tide(step);
    const count = Math.max(10, Math.min(44, Math.round((lens.scale * bar) / 9)));
    const land = blend(color, GRASS, 0.5);
    const shore = (at: number) => Math.min(heightAt(at), water + 0.045 + 0.014 * Math.sin(at * 1.3 + step) + 0.008 * Math.sin(at * 3.1));
    body(easel, from, to, count, heightAt, water - 0.12);
    pour(easel, step, [
      [Math.max(height, water + 0.1), css(lit(color, light, 0.95))],
      [mix(water, height, 0.5), css(lit(blend(color, GRASS, 0.3), light, 0.75))],
      [water, css(lit(land, light, 0.45))],
      [water - 0.12, css(light.sea, 0)]
    ]);
    // One side looks at the sun, the other is in the shade.
    const center = seen(lens, step, 0);
    const away = Math.sign(center.x - sun.x) || 1;
    const shade = ctx.createLinearGradient(center.x - away * lens.scale * bar * 0.35, 0, center.x + away * lens.scale * bar * 0.7, 0);
    const dark = blend(light.top, [0, 0, 0.1], 0.5);
    shade.addColorStop(0, css(light.sun, 0.12 * light.day));
    shade.addColorStop(0.35, css(dark, 0));
    shade.addColorStop(1, css(dark, 0.42));
    body(easel, from, to, count, heightAt, water - 0.01);
    ctx.fillStyle = shade;
    ctx.fill();
    body(easel, from, to, count, shore, water - 0.1);
    pour(easel, step, [[water + 0.06, css(lit(SAND, light, 0.95))], [water, css(lit(SAND, light, 0.55))], [water - 0.1, css(light.sea, 0)]]);

    const random = chance(name);
    // Paths around the hill, one below the other.
    ctx.lineWidth = Math.max(1, unit * 0.5);
    ctx.strokeStyle = css(lit(blend(color, [1, 1, 1], 0.5), light, 1), 0.28);
    for (const down of [0.86, 0.7, 0.52]) {
      if (height * down < water + 0.08) continue;
      ctx.beginPath();
      trace(easel, step - 0.42 * bar, step + 0.42 * bar, count, (at) => heightAt(at) * down - 0.01);
      ctx.stroke();
    }
    const trees = Array.from({ length: 15 }, () => ({ place: (random() - 0.5) * 1.5, down: 1 - random() ** 1.6 * 0.6, kind: random(), size: 0.75 + random() * 0.55, tone: random() }));
    const [leaf, trunk] = [blend(color, PINE, 0.62), css(lit(WOOD, light, 0.4))];
    for (const { place, down, kind, size, tone } of trees.sort((a, b) => b.down - a.down)) {
      const stands = height * relief(place) * down;
      if (stands < water + 0.05 || (home > 0.5 && Math.abs(place) < 0.4)) continue;
      const green = css(lit(blend(leaf, tone > 0.5 ? color : PINE, 0.25), light, 0.45 + 0.35 * down));
      stand(easel, step + place * HALF * bar, stands - 0.004, size, () => plant(easel, kind, green, trunk, Math.sin(time * 0.9 + place * 9) * 0.02));
    }
    if (home > 0.02) village(easel, step, (place) => height * relief(place), color, home);
    else if (tension > 0.62) lighthouse(easel, step, height, color);
  },

  bloom(easel, { step, pitch, color, glow, awake }) {
    const { ctx, light, land, tide, time } = easel;
    const stem = 5 + pitch * 11;
    stand(easel, step, Math.max(land(step), tide(step)) - 0.004, 1, () => {
      ctx.rotate(Math.sin(time * 1.1 + step) * 0.05);
      ctx.strokeStyle = css(lit(PINE, light, 0.9), mix(0.4, 0.95, awake));
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(0.7, -stem * 0.5, 0, -stem);
      ctx.moveTo(0.3, -stem * 0.3);
      ctx.quadraticCurveTo(2, -stem * 0.42, 2.3, -stem * 0.62);
      ctx.stroke();
      if (awake > 0) halo(easel, { x: 0, y: -stem }, 5 + glow * 13, color, awake * (0.3 + glow * 0.7));
      // An umbel, whose florets open when it sounds.
      const open = mix(1.2, 2.1, awake) + glow * 1.6;
      ctx.fillStyle = css(blend(color, [1, 1, 1], 0.3 + glow * 0.6), mix(0.45, 1, awake));
      ctx.beginPath();
      for (let floret = 0; floret < 5; floret++) {
        const turn = (floret / 4 - 0.5) * 2.5;
        const [x, y] = [Math.sin(turn) * open, -stem - Math.cos(turn) * open * 0.8];
        ctx.moveTo(x + 0.85, y);
        ctx.arc(x, y, 0.85 + glow * 0.25, 0, 7);
      }
      ctx.fill();
    });
  },

  tide(easel) {
    const { ctx, light, tide, land, time, from, to, lens, unit, round, height } = easel;
    const count = Math.max(24, Math.round(((to - from) * lens.scale) / 14));
    const wave = (at: number) => tide(at) + 0.006 * Math.sin(at * 0.9 + time * 1.3) + 0.004 * Math.sin(at * 2.1 - time * 1.9);
    const bottom = round > 0 ? -1 / lens.curve / lens.rise : (lens.y - height) / lens.rise - 0.1;
    body(easel, from, to, count, wave, bottom);
    if (round > 0) {
      // Around a planet, the sea gets darker towards the heart.
      const radius = 1 / lens.curve;
      const deep = ctx.createRadialGradient(lens.x, lens.y + radius, radius * 0.2, lens.x, lens.y + radius, radius * 1.1);
      deep.addColorStop(0, css(blend(light.top, [0.02, 0.04, 0.12], 0.6)));
      deep.addColorStop(0.75, css(blend(light.sea, light.top, 0.4), 0.97));
      deep.addColorStop(1, css(blend(light.sea, light.middle, 0.25), 0.8));
      ctx.fillStyle = deep;
      ctx.fill();
    } else {
      pour(easel, lens.step, [
        [0.34, css(blend(light.sea, light.middle, 0.35), 0.66)],
        [0, css(light.sea, 0.84)],
        [-0.25, css(blend(light.sea, light.top, 0.45), 0.97)],
        [-0.75, css(blend(light.top, [0.02, 0.04, 0.12], 0.45))]
      ]);
    }
    // The hills look at themselves in the water.
    ctx.beginPath();
    trace(easel, from, to, count, (at) => wave(at) - 0.006);
    trace(easel, to, from, count, (at) => wave(at) - Math.max(0, land(at) - tide(at)) * 0.5 + 0.012 * Math.sin(at * 2.3 + time * 1.7), true);
    ctx.closePath();
    pour(easel, lens.step, [[0.3, css(blend(light.top, light.sea, 0.3), 0.42)], [-0.3, css(blend(light.top, light.sea, 0.3), 0)]]);
    if (round < 1) glitter(easel, lens.y - tide(lens.step) * lens.rise + unit * 2, lens.y + unit * 48, (1 - round) * 0.55);
    // Foam, then slower waves further down.
    for (const [row, [down, alpha]] of [[0, 0.75], [0.05, 0.2], [0.12, 0.14], [0.21, 0.1], [0.33, 0.07]].entries()) {
      ctx.beginPath();
      trace(easel, from, to, count, (at) => (row === 0 ? wave(at) : tide(at) * (1 - down) - down + 0.007 * Math.sin(at * (0.5 - row * 0.06) + row * 2 - time * (1 - row * 0.2))));
      ctx.strokeStyle = css(blend(light.low, [1, 1, 1], 0.5), alpha * (0.45 + 0.55 * light.day));
      ctx.lineWidth = Math.max(1, unit * (row === 0 ? 0.6 : 0.4));
      ctx.stroke();
    }
  },

  deep(easel, { step, length, pitch, color, glow, awake }) {
    const { ctx, tide, lens, unit } = easel;
    const middle = seen(lens, step + length / 2, tide(step) - mix(0.36, 0.14, pitch));
    ctx.save();
    ctx.translate(middle.x, middle.y);
    ctx.scale(Math.max(1, (length * lens.scale) / (unit * 14)), 1);
    halo(easel, { x: 0, y: 0 }, unit * (9 + glow * 5), color, awake * (0.4 + glow * 0.6));
    ctx.restore();
  },

  drop(easel, { step, pitch, color, glow, awake }) {
    const { ctx, tide, light, time } = easel;
    stand(easel, step, tide(step), 1, () => {
      const size = mix(2.6, 1, pitch);
      if (glow > 0.02) {
        // Rings that widen from where it was struck.
        ctx.strokeStyle = css(blend(color, [1, 1, 1], 0.5), glow * 0.85);
        ctx.lineWidth = 0.6;
        for (const wide of [1, 1.8]) {
          ctx.beginPath();
          ctx.ellipse(0, 1, size * (1.4 + (1 - glow) * 5) * wide, size * 0.34 * (1 + (1 - glow) * 4) * wide, 0, 0, 7);
          ctx.stroke();
        }
        halo(easel, { x: 0, y: -1 }, size * (3 + glow * 4), color, glow * awake);
      }
      // A float that bobs on the waves.
      ctx.translate(0, -glow * 3 + Math.sin(time * 1.6 + step) * 0.4);
      ctx.rotate(Math.sin(time * 1.3 + step * 2) * 0.12);
      ctx.fillStyle = css(blend(lit(color, light, 0.9), [1, 1, 1], glow * 0.7), mix(0.3, 1, awake));
      ctx.beginPath();
      ctx.arc(0, 0, size, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = css(lit(hex("#c9503f"), light, 0.9), mix(0.3, 1, awake));
      ctx.fillRect(-size, 0, size * 2, size * 0.45);
      if (pitch < 0.1) ctx.fillRect(-0.25, -size - 2.6, 0.5, 2.8);
    });
  },

  flyer({ ctx }, color, span, flap) {
    const up = mix(-0.15, 0.55, flap);
    ctx.fillStyle = css(color);
    ctx.save();
    ctx.scale(span, span);
    ctx.beginPath();
    ctx.moveTo(-1, -up * 0.75);
    ctx.quadraticCurveTo(-0.52, -0.3 - up * 0.45, -0.09, -0.04);
    ctx.quadraticCurveTo(0, -0.17, 0.09, -0.04);
    ctx.quadraticCurveTo(0.52, -0.3 - up * 0.45, 1, -up * 0.75);
    ctx.quadraticCurveTo(0.5, -0.12 - up * 0.3, 0.12, 0.12);
    ctx.quadraticCurveTo(0, 0.24, -0.12, 0.12);
    ctx.quadraticCurveTo(-0.5, -0.12 - up * 0.3, -1, -up * 0.75);
    ctx.fill();
    ctx.restore();
  },

  /** A little steamer, whose paddle wheel is the rhythm. */
  carrier({ ctx, light, time }, radius, now) {
    const [hull, line, deck, shade] = [css(lit(hex("#34406b"), light, 0.6)), css(lit(hex("#e2574a"), light, 0.8)), css(lit(WALL, light, 0.9)), css(lit(WALL, light, 0.35))];
    const lamp = css(blend(hex("#54718c"), hex("#ffd98a"), Math.min(1, (1 - light.day) * 1.6)));
    ctx.scale(radius, radius);
    ctx.rotate(Math.sin(time * 0.8) * 0.012);
    for (let puff = 0; puff < 5; puff++) {
      const age = (time * 0.22 + puff / 5) % 1;
      ctx.fillStyle = css(blend(light.low, [1, 1, 1], 0.4), 0.34 * (1 - age));
      ctx.beginPath();
      ctx.arc(-0.78 - age * 1.7, -1.95 - age * 0.55 - Math.sin(age * 5 + puff) * 0.06, 0.1 + age * 0.26, 0, 7);
      ctx.fill();
    }
    // Garlands from the bow to the stern, whose lamps follow the beat.
    ctx.strokeStyle = shade;
    ctx.lineWidth = 0.022;
    ctx.beginPath();
    ctx.moveTo(1.5, -0.3);
    ctx.lineTo(1.42, -1.86);
    ctx.moveTo(2.52, -0.46);
    ctx.quadraticCurveTo(1.8, -0.85, 1.42, -1.84);
    ctx.quadraticCurveTo(0.4, -1.12, -0.6, -1.72);
    ctx.stroke();
    ctx.fillStyle = css(hex("#ffd98a"), 0.95);
    for (let bulb = 1; bulb < 9; bulb++) {
      const at = bulb / 9;
      const [x, y] = [mix(mix(1.42, 0.4, at), mix(0.4, -0.6, at), at), mix(mix(-1.84, -1.12, at), mix(-1.12, -1.72, at), at)];
      ctx.beginPath();
      ctx.arc(x, y + 0.03, 0.034 + (Math.floor(now / 2) % 2 === bulb % 2 ? 0.014 : 0), 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = line;
    ctx.beginPath();
    ctx.moveTo(-0.9, -0.9);
    ctx.lineTo(-0.94, -1.85);
    ctx.lineTo(-0.62, -1.85);
    ctx.lineTo(-0.5, -0.9);
    ctx.fill();
    ctx.fillStyle = hull;
    ctx.fillRect(-0.98, -1.92, 0.4, 0.15);
    for (const [left, right, top, tall, windows] of [[-1.35, 0.35, -1.06, 0.36, 6], [-1.85, 1.15, -0.66, 0.42, 10]]) {
      ctx.fillStyle = deck;
      ctx.fillRect(left, top, right - left, tall);
      ctx.fillStyle = shade;
      ctx.fillRect(left - 0.06, top - 0.05, right - left + 0.12, 0.07);
      ctx.fillStyle = lamp;
      for (let pane = 0; pane < windows; pane++) ctx.fillRect(mix(left, right, (pane + 0.5) / windows) - 0.07, top + 0.12, 0.13, 0.15);
    }
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(-2.35, -0.36);
    ctx.quadraticCurveTo(-1.6, -0.22, 0, -0.22);
    ctx.quadraticCurveTo(1.6, -0.22, 2.62, -0.5);
    ctx.quadraticCurveTo(2.3, 0.2, 1.75, 0.8);
    ctx.lineTo(-1.75, 0.8);
    ctx.quadraticCurveTo(-2.35, 0.35, -2.35, -0.36);
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.moveTo(-2.3, -0.16);
    ctx.quadraticCurveTo(-1.6, -0.04, 0, -0.04);
    ctx.quadraticCurveTo(1.6, -0.04, 2.46, -0.26);
    ctx.stroke();
  },

  wake({ ctx, light, time }, radius) {
    // The sea comes up to its axle.
    ctx.scale(radius, radius);
    const wave = (x: number) => 0.58 + 0.035 * Math.sin(x * 4 + time * 2.2) - 0.05 * Math.exp(-(x * x));
    const sea = blend(light.top, [0.02, 0.04, 0.12], 0.4);
    const water = ctx.createRadialGradient(0, 0.7, 0.4, 0, 0.7, 2.6);
    for (const [at, alpha] of [[0, 0.72], [0.7, 0.66], [1, 0]]) water.addColorStop(at, css(sea, alpha));
    ctx.fillStyle = water;
    ctx.beginPath();
    for (let x = -2.6; x <= 2.6; x += 0.1) ctx.lineTo(x, wave(x));
    ctx.lineTo(2.6, 1.6);
    ctx.lineTo(-2.6, 1.6);
    ctx.fill();
    const foam = ctx.createLinearGradient(-2.9, 0, 2.2, 0);
    for (const [at, alpha] of [[0, 0], [0.5, 0.6], [0.85, 0.5], [1, 0]]) foam.addColorStop(at, css(blend(light.low, [1, 1, 1], 0.6), alpha));
    ctx.strokeStyle = foam;
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    for (let x = -2.9; x <= 2.2; x += 0.1) ctx.lineTo(x, wave(x));
    ctx.stroke();
  }
};

function lighthouse(easel: Easel, step: number, height: number, color: Rgb) {
  const { ctx, light, time } = easel;
  stand(easel, step, height - 0.01, 1, () => {
    const [wall, stripe] = [css(lit(WALL, light, 0.9)), css(lit(color, light, 0.9))];
    ctx.fillStyle = wall;
    ctx.beginPath();
    ctx.moveTo(-2.4, 0.6);
    ctx.lineTo(-1.6, -17);
    ctx.lineTo(1.6, -17);
    ctx.lineTo(2.4, 0.6);
    ctx.fill();
    ctx.fillStyle = stripe;
    ctx.fillRect(-2.1, -6.2, 4.2, 3);
    ctx.fillRect(-1.85, -12.4, 3.7, 3);
    ctx.fillRect(-2.3, -17.8, 4.6, 1);
    ctx.fillRect(-1.2, -22.4, 2.4, 1);
    halo(easel, { x: 0, y: -19.6 }, 8 + 3 * Math.sin(time * 2), light.sun, 0.55 + 0.4 * (1 - light.day));
    ctx.fillStyle = css(blend(light.sun, [1, 1, 1], 0.6));
    ctx.fillRect(-1, -21.4, 2, 3.6);
  });
}
