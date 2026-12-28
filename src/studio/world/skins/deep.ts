import { mix } from "../../compose/drawing";
import { blend, css, hex, type Rgb } from "../color";
import { body, carved, HALF, halo, once, pour, stand, trace, type Easel } from "../easel";
import { seen } from "../lens";
import { lit } from "../lights";
import { beams, below, bump, detail, dice, edge, folds, glowUnder, hop, horizonOf, ridges, shaded, slopeOf } from "./nature";
import type { Skin } from "./skin";

const ROCK = hex("#4f7f8c");
const SAND = hex("#d8c79a");
const WEED = hex("#3f9a72");
const CREAM = hex("#ffeeda");
const RUST = hex("#d9653f");
const LAMP = hex("#ffd98a");
const WHITE: Rgb = [1, 1, 1];
const NIGHT: Rgb = [0.02, 0.05, 0.13];

/** Rocks, and the forests of weed that hide them. */
const reef = (x: number, layer: number) => {
  const seed = layer * 5 + 1;
  return 16 + layer * 3 + Math.sin(x * 1.7 + seed) * 11 + Math.sin(x * 4.1 + seed * 2) * 5 + Math.abs(Math.sin(x * 9 + seed)) * 4;
};

/** A blade of weed, that the water bends. */
function weed({ ctx, time }: Easel, tall: number, phase: number) {
  const bend = (at: number) => Math.sin(time * 0.9 + phase + at * 2.4) * at * tall * 0.13;
  ctx.moveTo(-0.7, 0.6);
  for (let at = 0; at <= 1.001; at += 0.2) ctx.lineTo(bend(at) - 0.7 * (1 - at), -at * tall);
  for (let at = 1; at >= -0.001; at -= 0.2) ctx.lineTo(bend(at) + 0.7 * (1 - at), -at * tall);
}

/** A coral: a fan, a brain or a bunch of tubes. */
function coral(easel: Easel, kind: number, color: Rgb, phase: number) {
  const { ctx } = easel;
  ctx.fillStyle = ctx.strokeStyle = css(color);
  ctx.lineCap = "round";
  if (kind < 0.42) {
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    const grow = (x: number, y: number, turn: number, long: number, left: number) => {
      const [toX, toY] = [x + Math.sin(turn) * long, y - Math.cos(turn) * long];
      ctx.moveTo(x, y);
      ctx.lineTo(toX, toY);
      if (left > 0) for (const side of [-1, 1]) grow(toX, toY, turn + side * 0.44, long * 0.74, left - 1);
    };
    grow(0, 0.5, 0, 3.6, 3);
    ctx.stroke();
  } else if (kind < 0.7) {
    ctx.beginPath();
    ctx.ellipse(0, 0.4, 4.2, 4, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = css(WHITE, 0.2);
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    for (const wide of [1, 2.1, 3.2]) {
      ctx.moveTo(wide, 0.2);
      ctx.ellipse(0, 0.4, wide, 3.5, 0, 0, Math.PI, true);
    }
    ctx.stroke();
  } else {
    for (const [x, tall] of [[-2.2, 5], [0, 8], [2.1, 6]]) {
      ctx.fillStyle = css(color);
      ctx.fillRect(x - 0.9, -tall, 1.8, tall + 0.8);
      ctx.fillStyle = css(blend(color, NIGHT, 0.55));
      ctx.beginPath();
      ctx.ellipse(x, -tall, 0.9, 0.4, 0, 0, 7);
      ctx.fill();
    }
  }
  if (phase > 0.7) {
    ctx.fillStyle = css(WHITE, 0.35);
    ctx.fillRect(-0.3, -6.4, 0.6, 0.6);
  }
}

/** Those who live down there, under glass. */
function domes(easel: Easel, color: Rgb) {
  const { ctx, light, time } = easel;
  halo(easel, { x: 0, y: -5 }, 22, LAMP, 0.55);
  for (const [x, size] of [[-9, 4.6], [8.6, 5], [0, 8.4]]) {
    ctx.fillStyle = css(blend(LAMP, color, 0.25), 0.45);
    ctx.beginPath();
    ctx.arc(x, 0.4, size, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = css(blend(lit(color, light, 0.6), NIGHT, 0.35));
    ctx.beginPath();
    for (const [away, wide, tall] of [[-0.45, 0.32, 0.34], [-0.05, 0.36, 0.62], [0.38, 0.3, 0.42]]) {
      const [left, top] = [x + (away - wide / 2) * size, -tall * size];
      ctx.rect(left, top, wide * size, tall * size + 0.6);
      ctx.moveTo(left - 0.3, top);
      ctx.lineTo(left + (wide * size) / 2, top - size * 0.17);
      ctx.lineTo(left + wide * size + 0.3, top);
    }
    ctx.fill();
    ctx.fillStyle = css(LAMP);
    for (const [away, up] of [[-0.45, 0.16], [-0.1, 0.4], [0.02, 0.16], [0.38, 0.22]]) ctx.fillRect(x + away * size - 0.35, -up * size - 0.5, 0.8, 1);
    ctx.strokeStyle = css(WHITE, 0.75);
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.arc(x, 0.4, size, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, 0.4, size * 0.82, Math.PI * 1.14, Math.PI * 1.36);
    ctx.stroke();
  }
  ctx.fillStyle = css(WHITE, 0.6);
  ctx.beginPath();
  for (let bubble = 0; bubble < 4; bubble++) {
    const age = (time * 0.2 + bubble / 4) % 1;
    const x = 2.4 + Math.sin(age * 9 + bubble) * 0.9;
    ctx.moveTo(x + 0.5, -8.4 - age * 15);
    ctx.arc(x, -8.4 - age * 15, 0.5 * (1 - age * 0.6), 0, 7);
  }
  ctx.fill();
}

/** Who waits over the highest rock, a lamp on its brow. */
function angler(easel: Easel, color: Rgb) {
  const { ctx, light, time } = easel;
  const skin = blend(lit(blend(color, ROCK, 0.5), light, 0.5), NIGHT, 0.45);
  ctx.translate(Math.sin(time * 0.5) * 1.6, -17 + Math.sin(time * 0.9) * 1.2);
  ctx.fillStyle = css(skin);
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.quadraticCurveTo(-13, -6, -13.5 + Math.sin(time * 4) * 0.8, -4.6);
  ctx.quadraticCurveTo(-11.4, 0, -13.5 + Math.sin(time * 4) * 0.8, 5);
  ctx.quadraticCurveTo(-13, 6, -6, 1.4);
  ctx.moveTo(-3, -6);
  ctx.quadraticCurveTo(-3.4, -10.5, -7, -10.6);
  ctx.quadraticCurveTo(-7.6, -6, -6, -4);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.bezierCurveTo(-7, -9.6, 5, -9.6, 7.6, -2);
  ctx.quadraticCurveTo(3, -0.6, 1.4, 0.8);
  ctx.quadraticCurveTo(3.6, 2.6, 8.4, 1.4);
  ctx.bezierCurveTo(5, 9.6, -7, 8.8, -8, 0);
  ctx.fill();
  ctx.fillStyle = css(CREAM);
  ctx.beginPath();
  for (const [x, y, down] of [[3, -0.4, 1.9], [4.6, -1, 1.8], [6.2, -1.5, 1.5], [3.4, 2.3, -1.6], [5.2, 2.3, -1.7], [6.9, 1.9, -1.4]]) {
    ctx.moveTo(x - 0.5, y);
    ctx.lineTo(x, y + down);
    ctx.lineTo(x + 0.5, y);
  }
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1.6, -3.8, 1.35, 0, 7);
  ctx.fill();
  ctx.fillStyle = css(NIGHT);
  ctx.beginPath();
  ctx.arc(1.9, -3.7, 0.7, 0, 7);
  ctx.fill();
  const lamp = { x: 9.4, y: -9 + Math.sin(time * 1.3) * 0.8 };
  ctx.strokeStyle = css(skin);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(1, -7.4);
  ctx.quadraticCurveTo(4, -15, lamp.x, lamp.y);
  ctx.stroke();
  halo(easel, lamp, 11 + 2 * Math.sin(time * 2.2), LAMP, 0.95);
  ctx.fillStyle = "#fffaf0";
  ctx.beginPath();
  ctx.arc(lamp.x, lamp.y, 1.3, 0, 7);
  ctx.fill();
}

export const deep: Skin = {
  air(light) {
    // The water keeps a little light of its own, even at night.
    const shine = mix(0.3, 1, light.day);
    const water = (code: string) => blend(NIGHT, hex(code), shine);
    return {
      ...light, stars: 0, top: blend(light.top, water("#0a4a78"), 0.6), veil: blend(light.veil, water("#146a90"), 0.62), middle: blend(light.middle, water("#2a9aa4"), 0.62),
      low: blend(light.low, water("#8fe0c4"), 0.5), sun: blend(light.sun, hex("#dffcf0"), 0.4), sea: blend(light.sea, water("#0d3a63"), 0.55)
    };
  },

  /** The sun, as one sees it from under the waves. */
  sun(easel, size, pulse) {
    const { ctx, light, sun, time } = easel;
    halo(easel, sun, size * (6.4 + pulse), light.sun, 0.8);
    ctx.fillStyle = css(blend(light.sun, WHITE, 0.45), 0.26);
    for (let ring = 0; ring < 4; ring++) {
      const wide = size * (1.25 - ring * 0.2) * (1 + pulse * 0.06);
      ctx.beginPath();
      for (let index = 0; index < 48; index++) {
        const angle = (index / 48) * 2 * Math.PI;
        const wave = 1 + 0.018 * Math.sin(angle * 5 + time * 1.3 + ring) + 0.025 * Math.sin(angle * 3 - time + ring * 2);
        ctx.lineTo(sun.x + Math.cos(angle) * wide * wave, sun.y + Math.sin(angle) * wide * wave);
      }
      ctx.fill();
    }
  },

  relief(random) {
    const [middle, left, right] = [(random() - 0.5) * 0.24, -0.46 - random() * 0.12, 0.44 + random() * 0.14];
    const [low, lower, width] = [0.36 + random() * 0.32, 0.34 + random() * 0.32, 0.25 + random() * 0.08];
    const seed = random() * 6;
    return carved((x) => (bump(x, middle, width) + low * bump(x, left, 0.2) + lower * bump(x, right, 0.2) + 0.05 * Math.abs(Math.sin(x * 11 + seed))) * Math.min(1, (1 - x * x) * 2.4));
  },

  backdrop(easel) {
    const { ctx, width, height, light, time, unit, round, lens } = easel;
    const horizon = horizonOf(easel);
    beams(easel, 0.3);
    if (round < 1) {
      // Something very large goes by, very slowly.
      const far = 46 * unit;
      const x = ((((time * 5 - lens.step * lens.scale * 0.03) % (width + far * 5)) + width + far * 5) % (width + far * 5)) - far * 2.5;
      ctx.save();
      ctx.globalAlpha = 0.34 * (1 - round);
      ctx.translate(x, horizon - unit * 62 + Math.sin(time * 0.3) * unit * 4);
      ctx.scale(far, far);
      ctx.fillStyle = css(blend(light.top, light.middle, 0.35));
      ctx.beginPath();
      ctx.moveTo(1, 0.04);
      ctx.bezierCurveTo(0.92, -0.32, 0.2, -0.34, -0.5, -0.06);
      const tail = Math.sin(time * 0.8) * 0.09;
      ctx.lineTo(-0.94, -0.03 + tail);
      ctx.quadraticCurveTo(-1.2, -0.26 + tail, -1.34, -0.2 + tail);
      ctx.quadraticCurveTo(-1.18, 0.02 + tail, -1.32, 0.18 + tail);
      ctx.quadraticCurveTo(-1.1, 0.16 + tail, -0.94, 0.05 + tail);
      ctx.quadraticCurveTo(-0.3, 0.24, 0.3, 0.22);
      ctx.bezierCurveTo(0.7, 0.24, 0.98, 0.18, 1, 0.04);
      ctx.moveTo(0.34, 0.14);
      ctx.quadraticCurveTo(0.14, 0.4 - tail, -0.06, 0.46 - tail);
      ctx.quadraticCurveTo(0, 0.24, 0.16, 0.12);
      ctx.fill();
      ctx.restore();
    }
    ridges(easel, horizon + unit * 4, ROCK, reef);
    if (round < 1) {
      ctx.globalAlpha = 1 - round;
      ctx.fillStyle = css(light.sea);
      ctx.fillRect(0, horizon + unit * 4, width, height);
      ctx.globalAlpha = 1;
    }
    // Bubbles, and what floats in the light.
    for (let bubble = 0; bubble < 34; bubble++) {
      const age = (time * (0.02 + 0.03 * dice(bubble + 0.3)) + dice(bubble)) % 1;
      const x = ((((dice(bubble + 0.7) * width - lens.step * lens.scale * 0.12 + Math.sin(age * 20 + bubble) * 6) % width) + width) % width);
      const size = unit * (0.5 + 1.6 * dice(bubble + 0.1) ** 3);
      ctx.fillStyle = css(WHITE, 0.28 * Math.sin(age * Math.PI) * (0.5 + 0.5 * light.day));
      ctx.beginPath();
      ctx.arc(x, height * (1 - age), size, 0, 7);
      ctx.fill();
    }
  },

  hill(easel, mound) {
    const { ctx, light, bar, unit } = easel;
    const { name, step, height, relief, color, home, tension } = mound;
    const heightAt = slopeOf(mound, bar);
    body(easel, step - HALF * bar, step + HALF * bar, detail(easel), heightAt, -0.3);
    pour(easel, step, [
      [height, css(lit(blend(color, SAND, 0.25), light, 0.9))],
      [height * 0.45, css(lit(blend(color, ROCK, 0.55), light, 0.65))],
      [0, css(lit(blend(color, ROCK, 0.7), light, 0.4))],
      [-0.3, css(light.sea, 0)]
    ]);
    shaded(easel, step, heightAt, -0.03, 0.4);
    // In the dark, the rocks glow by themselves.
    ctx.beginPath();
    trace(easel, step - HALF * bar * 0.92, step + HALF * bar * 0.92, detail(easel), heightAt);
    ctx.strokeStyle = css(blend(color, WHITE, 0.2), mix(0.62, 0.12, light.day));
    ctx.lineWidth = Math.max(1, unit * 0.7);
    ctx.stroke();
    const garden = once(name, (random) =>
      Array.from({ length: 19 }, () => ({ place: (random() - 0.5) * 1.6, down: 1 - random() ** 1.5 * 0.8, kind: random(), size: 0.6 + random() * 0.7, tone: random(), phase: random() * 6 })).sort((a, b) => b.down - a.down)
    );
    for (const { place, down, kind, size, tone, phase } of garden) {
      const stands = height * relief(place) * down;
      if (stands < 0.04 || (home > 0.5 && Math.abs(place) < 0.3)) continue;
      stand(easel, step + place * HALF * bar, stands - 0.006, size, () => {
        if (tone < 0.45) {
          ctx.fillStyle = css(lit(blend(WEED, color, tone), light, 0.4 + 0.35 * down));
          ctx.beginPath();
          for (const [aside, tall] of [[-1.4, 9], [0, 14], [1.5, 10.5]]) {
            ctx.save();
            ctx.translate(aside, 0);
            weed(easel, tall, phase + aside);
            ctx.restore();
          }
          ctx.fill();
        } else coral(easel, kind, lit(blend(blend(color, RUST, tone * 0.6), WHITE, 0.12), light, 0.5 + 0.4 * down), tone);
      });
    }
    if (home > 0.02) stand(easel, step, Math.max(heightAt(step), easel.tide(step)) - 0.02, home, () => domes(easel, color));
    else if (tension > 0.62) stand(easel, step, heightAt(step), 1, () => angler(easel, color));
  },

  /** Anemones, that open as they sound. */
  bloom(easel, { step, pitch, color, glow, awake }) {
    const { ctx, land, tide, time } = easel;
    const tall = 3 + pitch * 9;
    stand(easel, step, Math.max(land(step), tide(step)) - 0.006, 1, () => {
      ctx.rotate(Math.sin(time * 0.8 + step) * 0.08);
      ctx.strokeStyle = css(blend(color, NIGHT, 0.45), mix(0.45, 1, awake));
      ctx.lineWidth = 1.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -tall);
      ctx.stroke();
      if (awake > 0) halo(easel, { x: 0, y: -tall - 1 }, 6 + glow * 14, color, awake * (0.32 + glow * 0.68));
      ctx.strokeStyle = css(blend(color, WHITE, 0.15 + glow * 0.6), mix(0.5, 1, awake));
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      const open = mix(0.45, 1.25, Math.max(glow, awake * 0.35));
      for (let arm = -3; arm <= 3; arm++) {
        const turn = (arm / 3) * open + Math.sin(time * 2 + arm + step) * 0.08;
        ctx.moveTo(0, -tall);
        ctx.quadraticCurveTo(Math.sin(turn) * 1.6, -tall - 1.2, Math.sin(turn) * 3.4, -tall - Math.cos(turn) * 3.2);
      }
      ctx.stroke();
    });
  },

  tide(easel) {
    const { ctx, light, tide, time, from, to, unit, lens } = easel;
    const plankton = blend(light.low, hex("#6ff0d0"), 0.55);
    const wave = (at: number) => tide(at) + 0.012 * Math.sin(at * 0.7 + time * 0.8) + 0.008 * Math.sin(at * 1.9 - time * 0.6);
    below(easel, wave, [
      [0.34, blend(light.sea, plankton, 0.3), 0.55],
      [0, light.sea, 0.82],
      [-0.25, blend(light.sea, NIGHT, 0.4), 0.95],
      [-0.8, blend(light.sea, NIGHT, 0.85)]
    ]);
    folds(easel, [-0.3, -0.46, -0.62], lit(blend(SAND, light.sea, 0.6), light, 0.5), 0.1);
    edge(easel, wave, css(plankton, 0.75), unit * 0.7);
    // Each spark of plankton keeps its place, and its own pace.
    if (unit < 0.8) return;
    ctx.fillStyle = css(blend(plankton, WHITE, 0.4));
    const gap = 26 / lens.scale;
    for (let spark = Math.floor(from / gap); spark < to / gap; spark++) {
      const at = (spark + dice(spark)) * gap;
      const down = dice(spark + 0.4) ** 1.6;
      const { x, y } = seen(lens, at, tide(at) - 0.02 - down * 0.45 + 0.01 * Math.sin(time + spark));
      ctx.globalAlpha = (0.25 + 0.55 * Math.abs(Math.sin(time * (0.5 + dice(spark + 0.8)) + spark))) * (1 - down * 0.7);
      ctx.beginPath();
      ctx.arc(x, y, unit * (0.3 + 0.5 * dice(spark + 0.6)), 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },

  /** Pearls, whose light fills the water around them. */
  deep(easel, spark) {
    const { ctx } = easel;
    const height = easel.tide(spark.step) - mix(0.36, 0.13, spark.pitch);
    glowUnder(easel, spark, height);
    stand(easel, spark.step + spark.length / 2, height, 1, () => {
      const size = 1.7 + spark.glow * 0.7;
      ctx.fillStyle = css(blend(spark.color, WHITE, 0.45 + spark.glow * 0.5), spark.awake * (0.55 + spark.glow * 0.45));
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, 7);
      ctx.fill();
      ctx.fillStyle = css(WHITE, 0.8 * spark.awake);
      ctx.beginPath();
      ctx.arc(-size * 0.35, -size * 0.35, size * 0.25, 0, 7);
      ctx.fill();
    });
  },

  /** Bubbles. */
  drop(easel, spark) {
    const { ctx } = easel;
    const { pitch, color, glow, awake } = spark;
    const size = mix(2.8, 1.1, pitch);
    hop(easel, spark, size, 9, () => {
      const [wide, high] = [size * (1 + glow * 0.25), size * (1 - glow * 0.15)];
      ctx.fillStyle = css(blend(color, WHITE, 0.3 + glow * 0.5), mix(0.14, 0.34, awake) + glow * 0.4);
      ctx.strokeStyle = css(blend(color, WHITE, 0.55), mix(0.4, 0.95, awake));
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      ctx.ellipse(0, -size * 0.6, wide, high, 0, 0, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = css(WHITE, mix(0.4, 0.95, awake));
      ctx.beginPath();
      ctx.ellipse(-wide * 0.36, -size * 0.98, size * 0.22, size * 0.15, -0.6, 0, 7);
      ctx.fill();
    });
  },

  /** Jellyfish. */
  flyer({ ctx, time }, color, span, flap) {
    const [wide, high] = [mix(0.62, 0.46, flap), mix(0.5, 0.68, flap)];
    ctx.save();
    ctx.scale(span * 0.92, span * 0.92);
    ctx.lineCap = "round";
    for (let arm = -2; arm <= 2; arm++) {
      const long = 0.95 + 0.25 * Math.cos(arm * 1.7);
      ctx.strokeStyle = css(blend(color, WHITE, 0.25), 0.7);
      ctx.lineWidth = arm % 2 ? 0.05 : 0.085;
      ctx.beginPath();
      ctx.moveTo(arm * wide * 0.36, 0.05);
      const sway = Math.sin(time * 2.4 + arm) * 0.13;
      ctx.bezierCurveTo(arm * wide * 0.36 + sway, long * 0.35, arm * wide * 0.44 - sway, long * 0.65, arm * wide * 0.4 + sway, long);
      ctx.stroke();
    }
    ctx.fillStyle = css(color, 0.92);
    ctx.beginPath();
    ctx.moveTo(-wide, 0.08);
    ctx.bezierCurveTo(-wide * 1.05, -high * 1.25, wide * 1.05, -high * 1.25, wide, 0.08);
    for (let scallop = 3; scallop >= 0; scallop--) ctx.quadraticCurveTo(wide * (scallop * 0.5 - 0.75), -0.08, wide * (scallop * 0.5 - 1), 0.08);
    ctx.fill();
    ctx.fillStyle = css(WHITE, 0.34);
    ctx.beginPath();
    ctx.ellipse(-wide * 0.34, -high * 0.5, wide * 0.24, high * 0.15, -0.7, 0, 7);
    ctx.fill();
    ctx.fillStyle = css(blend(color, WHITE, 0.6), 0.55);
    ctx.beginPath();
    ctx.ellipse(0, -high * 0.2, wide * 0.42, high * 0.2, 0, Math.PI, 0);
    ctx.fill();
    ctx.restore();
  },

  /** A nautilus, whose shell is the rhythm. */
  carrier(easel) {
    const { ctx, light, time } = easel;
    const paint = (color: Rgb, sunny: number) => css(lit(color, light, sunny));
    ctx.translate(0, Math.sin(time * 1.1) * 0.04);
    ctx.lineCap = "round";
    // Its arms, and its eye that looks where it goes.
    for (let arm = 0; arm < 9; arm++) {
      const turn = mix(-0.5, 0.95, arm / 8);
      const sway = Math.sin(time * 1.8 + arm * 0.9) * 0.16;
      ctx.strokeStyle = paint(blend(CREAM, RUST, 0.25 + (arm % 3) * 0.16), 0.9);
      ctx.lineWidth = 0.13;
      ctx.beginPath();
      ctx.moveTo(1.2, 0.1 + turn * 0.4);
      ctx.bezierCurveTo(1.9, 0.1 + turn * 0.7, 2.2, turn * 1.1 + sway, 2.6 - Math.abs(turn) * 0.3, turn * 1.3 + sway * 1.6 + 0.2);
      ctx.stroke();
    }
    ctx.fillStyle = paint(blend(CREAM, RUST, 0.3), 0.95);
    ctx.beginPath();
    ctx.ellipse(1.22, 0.14, 0.58, 0.72, 0.1, 0, 7);
    ctx.fill();
    ctx.fillStyle = paint(blend(CREAM, RUST, 0.75), 0.9);
    ctx.beginPath();
    ctx.moveTo(0.7, -0.86);
    ctx.quadraticCurveTo(1.7, -0.9, 1.86, -0.12);
    ctx.quadraticCurveTo(1.3, -0.4, 0.8, -0.3);
    ctx.fill();
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.arc(1.42, 0.12, 0.2, 0, 7);
    ctx.fill();
    ctx.fillStyle = css(NIGHT);
    ctx.beginPath();
    ctx.arc(1.47, 0.12, 0.11, 0, 7);
    ctx.fill();
    // The shell winds up around the wheel.
    const shell = (turn: number) => 1.12 + 0.3 * (1 - turn / 5.4);
    ctx.beginPath();
    for (let index = 0; index <= 40; index++) {
      const turn = (index / 40) * 5.4;
      ctx.lineTo(Math.cos(0.75 - turn) * shell(turn), Math.sin(0.75 - turn) * shell(turn));
    }
    ctx.closePath();
    ctx.fillStyle = paint(CREAM, 0.98);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = paint(RUST, 0.95);
    for (let stripe = 0; stripe < 11; stripe++) {
      const turn = 0.75 - 0.5 - stripe * 0.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(turn) * 0.9, Math.sin(turn) * 0.9);
      ctx.quadraticCurveTo(Math.cos(turn - 0.02) * 1.2, Math.sin(turn - 0.02) * 1.2, Math.cos(turn - 0.1) * 1.6, Math.sin(turn - 0.1) * 1.6);
      ctx.lineTo(Math.cos(turn - 0.32) * 1.6, Math.sin(turn - 0.32) * 1.6);
      ctx.quadraticCurveTo(Math.cos(turn - 0.14) * 1.2, Math.sin(turn - 0.14) * 1.2, Math.cos(turn - 0.08) * 0.9, Math.sin(turn - 0.08) * 0.9);
      ctx.fill();
    }
    ctx.restore();
  },

  wake(easel) {
    const { ctx, light } = easel;
    ctx.fillStyle = css(lit(blend(SAND, light.sea, 0.35), light, 0.75));
    ctx.beginPath();
    ctx.moveTo(-3.6, 2.6);
    ctx.bezierCurveTo(-2.4, 1.1, -1.2, 1.5, 0, 1.2);
    ctx.bezierCurveTo(1.4, 1, 2.4, 1.5, 3.8, 2.6);
    ctx.fill();
    ctx.fillStyle = css(lit(WEED, light, 0.7));
    for (const [x, tall, phase] of [[-2.1, 21, 0], [-1.8, 15, 1], [-2.4, 13, 2], [2.3, 12, 3], [2.55, 17, 4]]) {
      ctx.save();
      ctx.translate(x, 1.55);
      ctx.scale(0.1, 0.1);
      ctx.beginPath();
      weed(easel, tall, phase);
      ctx.fill();
      ctx.restore();
    }
  }
};
