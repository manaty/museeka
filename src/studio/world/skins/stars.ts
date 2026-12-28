import { mix } from "../../compose/drawing";
import { blend, css, hex, oklch, type Rgb } from "../color";
import { carved, HALF, halo, once, pour, stand, trace, type Easel } from "../easel";
import { seen } from "../lens";
import { lit } from "../lights";
import { below, bump, detail, details, dice, edge, glowUnder, hop, shaded, slopeOf } from "./nature";
import type { Skin } from "./skin";

const ROCK = hex("#7d6bb0");
const GRASS = hex("#7fd0b4");
const LAMP = hex("#ffd98a");
const WHITE: Rgb = [1, 1, 1];
const SPACE: Rgb = [0.05, 0.03, 0.16];

/** A cut stone of so many sides, its foot at the origin. */
function crystal({ ctx }: Easel, tall: number, wide: number, color: Rgb, alpha: number) {
  const face = (shade: Rgb, ...corners: Array<[number, number]>) => {
    ctx.fillStyle = css(shade, alpha);
    ctx.beginPath();
    for (const [x, y] of corners) ctx.lineTo(x, y);
    ctx.fill();
  };
  const shoulder = -tall * 0.72;
  face(blend(color, WHITE, 0.4), [-wide, shoulder], [-wide * 0.2, 0.4], [wide * 0.15, 0.4], [wide * 0.1, shoulder * 0.94], [0, -tall]);
  face(blend(color, SPACE, 0.22), [wide * 0.15, 0.4], [wide, shoulder * 1.02], [0, -tall], [wide * 0.1, shoulder * 0.94]);
}

/** Those who watch the sky. */
function observatory(easel: Easel, color: Rgb) {
  const { ctx, light, time } = easel;
  ctx.fillStyle = css(lit(hex("#efe6ff"), light, 0.9));
  ctx.fillRect(-6, -5, 12, 6);
  ctx.fillRect(7, -3.4, 5.4, 4.4);
  ctx.save();
  ctx.translate(0, -5);
  ctx.rotate(-0.62 + Math.sin(time * 0.2) * 0.18);
  ctx.fillStyle = css(lit(blend(color, SPACE, 0.4), light, 0.8));
  ctx.fillRect(-1.1, -11.6, 2.2, 8);
  ctx.fillStyle = css(LAMP);
  ctx.fillRect(-1.1, -12, 2.2, 0.6);
  ctx.restore();
  ctx.fillStyle = css(lit(blend(color, WHITE, 0.35), light, 1));
  ctx.beginPath();
  ctx.arc(0, -5, 6.4, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = css(WHITE, 0.25);
  ctx.beginPath();
  ctx.ellipse(-2.4, -8.6, 1.8, 1, -0.7, 0, 7);
  ctx.fill();
  ctx.fillStyle = css(LAMP);
  for (const x of [-4.2, -0.8, 2.6, 8, 10.4]) ctx.fillRect(x, -3.2, 1.5, 1.7);
}

/** A crystal so high that it calls from one island to the next. */
function beacon(easel: Easel, color: Rgb) {
  const { ctx, time } = easel;
  const beam = ctx.createLinearGradient(0, -20, 0, -110);
  beam.addColorStop(0, css(blend(color, WHITE, 0.5), 0.5 + 0.14 * Math.sin(time * 2)));
  beam.addColorStop(1, css(color, 0));
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-1.1, -20);
  ctx.lineTo(-5, -110);
  ctx.lineTo(5, -110);
  ctx.lineTo(1.1, -20);
  ctx.fill();
  for (const [x, turn, tall, wide] of [[-3.2, -0.42, 12, 2], [3.4, 0.4, 10.5, 1.9], [0, 0, 25, 3.4]]) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.rotate(turn);
    crystal(easel, tall, wide, blend(color, WHITE, 0.15), 1);
    ctx.restore();
  }
  halo(easel, { x: 0, y: -23 }, 12 + 2 * Math.sin(time * 2), blend(color, WHITE, 0.6), 0.8);
}

export const stars: Skin = {
  air: (light) => ({
    ...light, stars: Math.max(light.stars, 0.55), top: blend(light.top, hex("#1c1250"), 0.72), veil: blend(light.veil, hex("#4a2a92"), 0.6), middle: blend(light.middle, hex("#8a58c8"), 0.45),
    low: blend(light.low, hex("#ffb8d8"), 0.35), sea: blend(light.sea, hex("#2a2a7a"), 0.5)
  }),

  relief(random) {
    const [middle, left, right] = [(random() - 0.5) * 0.3, -0.42 - random() * 0.1, 0.4 + random() * 0.12];
    const [low, lower, width] = [0.34 + random() * 0.3, 0.3 + random() * 0.3, 0.2 + random() * 0.08];
    return carved((x) => (0.12 + bump(x, middle, width) + low * bump(x, left, 0.17) + lower * bump(x, right, 0.17)) * Math.min(1, Math.max(0, (0.8 - Math.abs(x)) * 7)));
  },

  backdrop(easel) {
    const { ctx, width, height, light, time, unit, round, lens } = easel;
    const shift = lens.step * lens.scale;
    // Clouds where stars are born.
    for (const [x, y, size, tone] of [[0.18, 0.3, 0.42, 320], [0.5, 0.16, 0.34, 285], [0.82, 0.36, 0.44, 215], [0.36, 0.52, 0.3, 345]]) {
      const wide = Math.max(width, height) * size;
      halo(easel, { x: ((x * width - shift * 0.015) % (width + wide) + width + wide) % (width + wide) - wide / 2, y: y * height }, wide, oklch(0.68, 0.17, tone), 0.3);
    }
    // A planet and its ring, far away.
    const far = Math.min(width, height) * 0.085;
    ctx.save();
    ctx.translate(width * 0.2 - ((shift * 0.02) % (width * 0.3)), height * 0.3);
    ctx.rotate(-0.34);
    const [face, ring] = [blend(light.middle, light.low, 0.55), css(blend(light.low, WHITE, 0.4), 0.75)];
    ctx.globalAlpha = 0.85 * (1 - round * 0.6);
    ctx.strokeStyle = ring;
    ctx.lineWidth = far * 0.13;
    ctx.beginPath();
    ctx.ellipse(0, 0, far * 1.75, far * 0.42, 0, Math.PI, 0);
    ctx.stroke();
    const shade = ctx.createLinearGradient(-far, -far * 0.5, far, far);
    shade.addColorStop(0, css(blend(face, WHITE, 0.25)));
    shade.addColorStop(1, css(blend(face, light.top, 0.65)));
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, far, 0, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, far * 1.75, far * 0.42, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
    // Now and then a star falls.
    const [turn, age] = [Math.floor(time / 6), (time % 6) / 0.9];
    if (age < 1) {
      const [x, y] = [(0.15 + 0.7 * dice(turn)) * width + age * width * 0.2, (0.05 + 0.25 * dice(turn + 0.5)) * height + age * height * 0.13];
      const trail = ctx.createLinearGradient(x - width * 0.12, y - height * 0.078, x, y);
      trail.addColorStop(0, css(WHITE, 0));
      trail.addColorStop(1, css(WHITE, 0.9 * Math.sin(age * Math.PI)));
      ctx.strokeStyle = trail;
      ctx.lineWidth = Math.max(1, unit * 0.8);
      ctx.beginPath();
      ctx.moveTo(x - width * 0.12, y - height * 0.078);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    if (round >= 1) return;
    // Small islands behind the others.
    for (let islet = 0; islet < 7; islet++) {
      const near = dice(islet + 0.2);
      const span = width + unit * 160;
      const x = ((((dice(islet) * span - shift * (0.04 + 0.08 * near)) % span) + span) % span) - unit * 80;
      const y = lens.y - lens.rise * (0.25 + 0.55 * dice(islet + 0.6)) + Math.sin(time * 0.5 + islet) * unit * 1.5;
      const size = unit * (9 + 11 * near);
      ctx.globalAlpha = (1 - round) * 0.9;
      ctx.fillStyle = css(blend(lit(ROCK, light, 0.6), light.middle, 0.62 - near * 0.25));
      ctx.beginPath();
      ctx.moveTo(x - size, y);
      for (const [at, down] of [[-0.62, 0.34], [-0.3, 0.42], [-0.06, 0.95], [0.26, 0.5], [0.6, 0.3], [1, 0]]) ctx.lineTo(x + at * size, y + down * size);
      ctx.quadraticCurveTo(x + size * 0.3, y - size * 0.42, x - size, y);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },

  hill(easel, mound) {
    const { ctx, light, bar, time, lens } = easel;
    const { name, step, height, relief, color, home, tension } = mound;
    const top = slopeOf(mound, bar);
    const { teeth, stones } = once(name, (random) => ({
      teeth: Array.from({ length: 13 }, (_, index) => (index % 2 ? 0.45 : 1) * (0.75 + random() * 0.5)),
      stones: Array.from({ length: 11 }, () => ({ place: (random() - 0.5) * 1.3, down: 1 - random() * 0.7, tall: 5 + random() * 9, turn: (random() - 0.5) * 0.7, tone: random() })).sort((a, b) => b.down - a.down)
    }));
    // The island hangs in the air: its roots end in points.
    const [from, to] = [step - HALF * bar * 0.8, step + HALF * bar * 0.8];
    const count = detail(easel);
    ctx.beginPath();
    trace(easel, from, to, count, (at) => Math.max(0.02, top(at)));
    for (let tooth = teeth.length - 1; tooth >= 0; tooth--) {
      const at = tooth / (teeth.length - 1);
      const { x, y } = seen(lens, mix(from, to, at), 0.02 - teeth[tooth] * (0.05 + height * 0.42) * (1 - (at * 2 - 1) ** 2) ** 0.8);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    pour(easel, step, [
      [height, css(lit(blend(color, GRASS, 0.3), light, 1))],
      [height * 0.3, css(lit(blend(color, ROCK, 0.4), light, 0.8))],
      [0.02, css(lit(blend(color, ROCK, 0.65), light, 0.55))],
      [-0.4, css(lit(blend(ROCK, SPACE, 0.45), light, 0.3))]
    ]);
    shaded(easel, step, top, 0.02, 0.32);
    for (const { place, down, tall, turn, tone } of stones) {
      const stands = height * relief(place) * down;
      if (stands < 0.05 || (home > 0.5 && Math.abs(place) < 0.3)) continue;
      stand(easel, step + place * HALF * bar, stands, 1, () => {
        ctx.rotate(turn);
        crystal(easel, tall, tall * 0.26, lit(blend(color, tone > 0.5 ? GRASS : WHITE, 0.25), light, 0.8), 0.92);
        if (tone > 0.75) halo(easel, { x: 0, y: -tall * 0.8 }, tall * 0.9, blend(color, WHITE, 0.5), 0.25 + 0.2 * Math.sin(time * 1.6 + place * 20));
      });
    }
    if (home > 0.02) stand(easel, step, Math.max(top(step), easel.tide(step)) - 0.02, home, () => observatory(easel, color));
    else if (tension > 0.62) stand(easel, step, top(step) - 0.01, 1, () => beacon(easel, color));
  },

  /** Crystals that ring. */
  bloom(easel, { step, pitch, color, glow, awake }) {
    const { land, tide, ctx, time } = easel;
    const tall = 5 + pitch * 9;
    stand(easel, step, Math.max(land(step), tide(step)) + 0.015, 1, () => {
      ctx.translate(0, Math.sin(time * 1.2 + step) * 0.6 - glow * 2);
      ctx.rotate(Math.sin(step * 7) * 0.16);
      if (awake > 0) halo(easel, { x: 0, y: -tall * 0.6 }, 7 + glow * 15, color, awake * (0.35 + glow * 0.65));
      crystal(easel, tall, mix(1.5, 2.3, awake) * (1 + glow * 0.3), blend(color, WHITE, glow * 0.7), mix(0.45, 1, awake));
    });
  },

  /** An aurora, that lights what it reaches. */
  tide(easel) {
    const { ctx, light, tide, time, from, to, unit, lens, round } = easel;
    const [green, violet] = [blend(oklch(0.84, 0.16, 168), light.low, 0.25), blend(oklch(0.6, 0.2, 300), light.middle, 0.3)];
    for (let veil = 0; veil < 3; veil++) {
      const wave = (at: number) => tide(at) + 0.02 - veil * 0.05 + 0.03 * Math.sin(at * (0.33 + veil * 0.13) + time * (0.5 - veil * 0.16) + veil * 2) + 0.012 * Math.sin(at * 1.3 - time * 0.8 + veil);
      const color = veil === 1 ? violet : green;
      below(easel, wave, [
        [0.4, color, 0.5 - veil * 0.08],
        [0, blend(color, violet, 0.5), 0.26],
        [-0.3, blend(light.sea, SPACE, 0.5), 0.5],
        [-0.8, SPACE, 0.62]
      ]);
      if (veil < 2) edge(easel, wave, css(blend(color, WHITE, 0.4), 0.7 - veil * 0.3), unit * 0.6);
    }
    // The folds of its curtain.
    const gap = 14 / lens.scale;
    ctx.fillStyle = css(blend(green, WHITE, 0.3));
    for (let fold = Math.floor(from / gap); fold < to / gap; fold++) {
      const shine = 0.5 + 0.5 * Math.sin(fold * 0.9 + time * 0.7) * Math.sin(fold * 0.23 - time * 0.4);
      const at = fold * gap;
      ctx.globalAlpha = shine ** 2 * 0.13;
      const long = 0.1 + 0.26 * shine * dice(fold);
      ctx.beginPath();
      trace(easel, at, at + gap, 1, (step) => tide(step) + 0.01);
      trace(easel, at + gap * 0.7, at + gap * 0.3, 1, (step) => tide(step) - long, true);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Other stars, much further down.
    if (round > 0) return;
    ctx.fillStyle = "#fff";
    const count = details(easel) * 2;
    for (let star = 0; star < count; star++) {
      const at = Math.floor(from / 2) * 2 + ((star + dice(star)) / count) * (to - from + 4);
      const { x, y } = seen(lens, at, -0.18 - dice(Math.round(at * 3) + 0.4) * 0.9);
      ctx.globalAlpha = 0.18 + 0.4 * Math.abs(Math.sin(time * 0.7 + star));
      ctx.fillRect(x, y, Math.max(1, unit * 0.4), Math.max(1, unit * 0.4));
    }
    ctx.globalAlpha = 1;
  },

  /** Moons in the aurora, each with its ring. */
  deep(easel, spark) {
    const { ctx } = easel;
    const { step, length, color, glow, awake, pitch } = spark;
    const height = easel.tide(step) - mix(0.38, 0.14, pitch);
    glowUnder(easel, spark, height);
    stand(easel, step + length / 2, height, 1, () => {
      const size = 2.4 + glow;
      const alpha = awake * (0.6 + glow * 0.4);
      ctx.rotate(-0.3);
      ctx.fillStyle = css(blend(color, WHITE, 0.2 + glow * 0.6), alpha);
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, 7);
      ctx.fill();
      ctx.strokeStyle = css(blend(color, WHITE, 0.6), alpha);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 1.9, size * 0.5, 0, -0.35, Math.PI + 0.35);
      ctx.stroke();
    });
  },

  /** Sparks. */
  drop(easel, spark) {
    const { ctx, time } = easel;
    const { step, pitch, color, glow, awake } = spark;
    const size = mix(3.6, 1.8, pitch) * (1 + glow * 0.5);
    hop(easel, spark, size, 5, () => {
      ctx.translate(0, -size * 0.6);
      ctx.rotate(Math.sin(time * 0.8 + step) * 0.2 + glow * 0.8);
      ctx.fillStyle = css(blend(color, WHITE, 0.25 + glow * 0.7), mix(0.35, 1, awake));
      ctx.beginPath();
      for (let ray = 0; ray < 8; ray++) {
        const [turn, long] = [(ray * Math.PI) / 4, ray % 2 ? size * 0.26 : size];
        ctx.lineTo(Math.sin(turn) * long, -Math.cos(turn) * long);
      }
      ctx.fill();
    });
  },

  /** Comets. */
  flyer({ ctx, time }, color, span, flap) {
    ctx.save();
    ctx.scale(span, span);
    const tail = ctx.createLinearGradient(0, 0, 2.3, 0);
    tail.addColorStop(0, css(blend(color, WHITE, 0.2), 0.9));
    tail.addColorStop(1, css(color, 0));
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(0, -0.34);
    ctx.quadraticCurveTo(0.9, -0.2 + Math.sin(time * 2) * 0.04, 2.3, -0.1);
    ctx.lineTo(1.3, 0);
    ctx.quadraticCurveTo(1.4, 0.06, 1.9, 0.2);
    ctx.quadraticCurveTo(0.8, 0.24, 0, 0.34);
    ctx.fill();
    ctx.fillStyle = css(blend(color, WHITE, 0.2));
    ctx.beginPath();
    ctx.arc(0, 0, 0.36 + flap * 0.05, 0, 7);
    ctx.fill();
    ctx.fillStyle = css(blend(color, WHITE, 0.8));
    ctx.beginPath();
    ctx.arc(-0.05, -0.05, 0.2 + flap * 0.03, 0, 7);
    ctx.fill();
    ctx.restore();
  },

  /** An airship, that the rhythm drives. */
  carrier(easel, { turn }) {
    const { ctx, light, time } = easel;
    const paint = (code: string, sunny: number) => css(lit(hex(code), light, sunny));
    ctx.translate(0, Math.sin(time * 0.9) * 0.05);
    ctx.fillStyle = paint("#d9527e", 0.85);
    for (const [y, tip] of [[-2.5, -3.35], [-1.95, -1.25]]) {
      ctx.beginPath();
      ctx.moveTo(-1.9, y);
      ctx.lineTo(-3.3, tip);
      ctx.lineTo(-3.1, (y + tip) / 2 + 0.05);
      ctx.lineTo(-2.4, mix(y, tip, 0.1));
      ctx.fill();
    }
    const hull = () => {
      ctx.beginPath();
      ctx.moveTo(-2.9, -2.25);
      ctx.bezierCurveTo(-1.7, -3.55, 1.9, -3.7, 2.7, -2.25);
      ctx.bezierCurveTo(1.9, -0.95, -1.7, -1.1, -2.9, -2.25);
    };
    hull();
    ctx.fillStyle = paint("#fbe9ff", 0.95);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = paint("#e86a92", 0.95);
    for (const [low, high] of [[-3.6, -3.05], [-2.62, -2.05], [-1.62, -1]]) {
      ctx.beginPath();
      ctx.moveTo(-3, -2.25);
      ctx.bezierCurveTo(-1.5, mix(-2.25, high, 1.05), 1.7, mix(-2.25, high, 1.05), 2.8, -2.25);
      ctx.bezierCurveTo(1.7, mix(-2.25, low, 1.05), -1.5, mix(-2.25, low, 1.05), -3, -2.25);
      ctx.fill();
    }
    ctx.fillStyle = css(SPACE, 0.2);
    ctx.fillRect(-3, -2, 6, 1.2);
    ctx.restore();
    // What holds the wheel, and those who travel.
    ctx.strokeStyle = paint("#fbe9ff", 0.7);
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    for (const [from, to] of [[-1.5, -0.72], [-0.6, -0.3], [0.6, 0.3], [1.5, 0.72]]) {
      ctx.moveTo(from, -1.35);
      ctx.lineTo(to, -0.72);
    }
    ctx.stroke();
    ctx.fillStyle = paint("#8a5a4a", 0.85);
    ctx.beginPath();
    ctx.moveTo(-2.05, -0.25);
    ctx.lineTo(2, -0.25);
    ctx.quadraticCurveTo(1.9, 0.42, 1.2, 0.48);
    ctx.lineTo(-1.4, 0.48);
    ctx.quadraticCurveTo(-1.95, 0.4, -2.05, -0.25);
    ctx.fill();
    ctx.fillStyle = css(LAMP);
    for (const x of [-1.72, -1.36, 1.2, 1.56]) ctx.fillRect(x, -0.08, 0.2, 0.22);
    ctx.save();
    ctx.translate(-2.2, 0.08);
    ctx.scale(Math.cos(turn * 40) * 0.5 + 0.2, 1);
    ctx.fillStyle = paint("#fbe9ff", 0.8);
    ctx.beginPath();
    ctx.ellipse(0, -0.3, 0.12, 0.32, 0, 0, 7);
    ctx.ellipse(0, 0.3, 0.12, 0.32, 0, 0, 7);
    ctx.fill();
    ctx.restore();
    halo(easel, { x: 2.05, y: 0 }, 0.6, LAMP, 0.85);
  },

  wake({ ctx, light, time }) {
    ctx.fillStyle = css(blend(light.middle, WHITE, 0.3), 0.4);
    ctx.beginPath();
    for (let puff = 0; puff < 12; puff++) {
      const x = -2.8 + puff * 0.5 + Math.sin(time * 0.3 + puff) * 0.1;
      const wide = 0.24 + 0.26 * dice(puff);
      ctx.moveTo(x + wide, 1.36);
      ctx.arc(x, 1.36, wide, 0, 7);
    }
    ctx.fill();
  }
};
