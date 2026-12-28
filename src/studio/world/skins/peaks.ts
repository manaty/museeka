import { mix } from "../../compose/drawing";
import { blend, css, hex, type Rgb } from "../color";
import { body, carved, HALF, halo, once, pour, stand, trace, type Easel } from "../easel";
import { seen } from "../lens";
import { lit } from "../lights";
import { below, detail, details, dice, glowUnder, hop, horizonOf, ridges, shaded, slopeOf, smoke } from "./nature";
import type { Skin } from "./skin";

const ROCK = hex("#8b8fa3");
const SNOW = hex("#f8fbff");
const PINE = hex("#2d5650");
const WOOD = hex("#8a5a3c");
const LAMP = hex("#ffd27a");
const WHITE: Rgb = [1, 1, 1];

/** Summits behind the summits. */
const range = (x: number, layer: number) => {
  const row = x * 1.9 + layer * 3.7;
  const at = Math.floor(row);
  const tall = (index: number) => 16 + layer * 5 + 30 * dice(index + layer * 31);
  const slope = row - at;
  const crack = 3 * Math.abs(((row * 5.3) % 1) - 0.5);
  return Math.max(tall(at) * (1 - Math.abs(slope - 0.5) * 1.5), tall(at + 1) * (0.25 + slope * 0.6) * 0.8, tall(at - 1) * (0.85 - slope * 0.6) * 0.8) - crack;
};

function chalet(easel: Easel, color: Rgb) {
  const { ctx, light } = easel;
  smoke(easel, 3.6, -13, 1);
  ctx.fillStyle = css(lit(blend(WOOD, WHITE, 0.55), light, 0.9));
  ctx.fillRect(-6, -4, 12, 5);
  ctx.fillStyle = css(lit(WOOD, light, 0.85));
  ctx.fillRect(-6, -8, 12, 4.2);
  ctx.fillRect(2.9, -12.6, 1.5, 4);
  ctx.fillStyle = css(lit(blend(WOOD, color, 0.4), light, 0.9));
  ctx.beginPath();
  ctx.moveTo(-9, -6.6);
  ctx.lineTo(0, -13);
  ctx.lineTo(9, -6.6);
  ctx.fill();
  ctx.fillStyle = css(lit(SNOW, light, 1));
  ctx.beginPath();
  ctx.moveTo(-9.6, -6.8);
  ctx.lineTo(0, -14.6);
  ctx.lineTo(9.6, -6.8);
  ctx.quadraticCurveTo(7, -7.2, 5.6, -8.8);
  ctx.quadraticCurveTo(2.4, -10, 0, -12.2);
  ctx.quadraticCurveTo(-2.4, -10, -5.6, -8.8);
  ctx.quadraticCurveTo(-7, -7.2, -9.6, -6.8);
  ctx.fill();
  ctx.fillStyle = css(blend(hex("#6b8396"), LAMP, 1 - light.day * 0.75));
  for (const x of [-4.4, -0.9, 2.6]) ctx.fillRect(x, -7, 1.8, 1.8);
}

/** The last shelter, with its flag and its lamp. */
function shelter(easel: Easel, color: Rgb) {
  const { ctx, light, time } = easel;
  ctx.strokeStyle = css(lit(ROCK, light, 0.5));
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(0, -19);
  ctx.stroke();
  ctx.fillStyle = css(lit(blend(color, hex("#e2574a"), 0.6), light, 1));
  ctx.beginPath();
  ctx.moveTo(0, -19);
  ctx.quadraticCurveTo(3.5, -20.4 + Math.sin(time * 3.4), 8.5, -17.6 + Math.sin(time * 3.4 + 1.2));
  ctx.quadraticCurveTo(4, -15.6 + Math.sin(time * 3.4 + 0.5), 0, -14);
  ctx.fill();
  ctx.fillStyle = css(lit(blend(WOOD, ROCK, 0.3), light, 0.8));
  ctx.beginPath();
  ctx.moveTo(-6.6, 1.6);
  ctx.lineTo(-6.6, -3.4);
  ctx.lineTo(-3.4, -6.4);
  ctx.lineTo(-0.2, -3.4);
  ctx.lineTo(-0.2, 1.6);
  ctx.fill();
  halo(easel, { x: -3.4, y: -2 }, 7 + 1.6 * Math.sin(time * 2), LAMP, 0.5 + 0.45 * (1 - light.day));
  ctx.fillStyle = css(LAMP);
  ctx.fillRect(-4.3, -3.2, 1.8, 2);
}

/** A sea of clouds: one bank, whose puffs stand so many steps apart. */
function bank(easel: Easel, lift: number, gap: number, stops: Array<[number, Rgb, number?]>) {
  const { ctx, lens, tide, time, from, to } = easel;
  const drift = time * 0.03 * gap;
  const size = gap * lens.scale;
  below(easel, (at) => tide(at) + lift - (size * 0.3) / lens.rise, stops);
  ctx.beginPath();
  for (let puff = Math.floor((from - drift) / gap) - 1; puff * gap + drift < to + gap; puff++) {
    const at = (puff + dice(puff * 1.7 + gap) * 0.5) * gap + drift;
    const wide = size * (0.52 + 0.5 * dice(puff + gap));
    const { x, y } = seen(lens, at, tide(at) + lift - (wide * 0.6) / lens.rise);
    ctx.moveTo(x + wide, y);
    ctx.arc(x, y, wide, 0, 7);
  }
  ctx.fill();
}

export const peaks: Skin = {
  air: (light) => ({ ...light, top: blend(light.top, hex("#1d3f7a"), 0.25), middle: blend(light.middle, hex("#b9d4f2"), 0.2 * light.day), sea: blend(light.sea, hex("#8fb0dc"), 0.3) }),

  relief(random) {
    const middle = (random() - 0.5) * 0.34;
    const ridge: Array<[number, number]> = [
      [-1, 0], [-0.74, 0.08 + random() * 0.1], [-0.5, 0.3 + random() * 0.22], [-0.38, 0.26 + random() * 0.08], [middle - 0.08, 0.86], [middle, 1], [middle + 0.1, 0.8],
      [0.36, 0.3 + random() * 0.08], [0.48, 0.34 + random() * 0.22], [0.74, 0.1 + random() * 0.08], [1, 0]
    ];
    return carved((x) => {
      const next = Math.max(1, ridge.findIndex(([at]) => at >= x));
      const [[left, low], [right, high]] = [ridge[next - 1], ridge[next]];
      return mix(low, high, (x - left) / (right - left || 1)) + 0.02 * Math.sin(x * 41) * (1 - Math.abs(x));
    });
  },

  backdrop(easel) {
    const { ctx, width, height, light, unit, round } = easel;
    const horizon = horizonOf(easel);
    ridges(easel, horizon + unit * 6, blend(ROCK, SNOW, 0.35), range);
    if (round >= 1) return;
    ctx.globalAlpha = 1 - round;
    ctx.fillStyle = css(blend(light.low, WHITE, 0.3 * light.day));
    ctx.fillRect(0, horizon + unit * 6, width, height);
    ctx.globalAlpha = 1;
  },

  hill(easel, mound) {
    const { ctx, light, bar, lens, time } = easel;
    const { name, step, height, relief, color, home, tension } = mound;
    const heightAt = slopeOf(mound, bar);
    const [from, to, count] = [step - HALF * bar, step + HALF * bar, detail(easel) + 12];
    body(easel, from, to, count, heightAt, -0.12);
    pour(easel, step, [
      [height, css(lit(blend(color, ROCK, 0.35), light, 0.95))],
      [height * 0.4, css(lit(blend(color, ROCK, 0.5), light, 0.65))],
      [-0.12, css(lit(blend(color, light.top, 0.5), light, 0.4))]
    ]);
    // Snow, down to a torn line.
    const line = (at: number) => height * (0.6 + 0.07 * Math.sin(at * 3.1 + step) + 0.06 * Math.abs(((at * 0.9 + step) % 1) - 0.5));
    ctx.beginPath();
    trace(easel, from, to, count, (at) => Math.max(heightAt(at), line(at)));
    trace(easel, to, from, count, line, true);
    ctx.fillStyle = css(lit(blend(SNOW, color, 0.08), light, 1));
    ctx.save();
    ctx.clip();
    body(easel, from, to, count, heightAt, 0);
    ctx.fill();
    ctx.restore();
    // The side of the summit that never sees the sun.
    const crack = once(`${name} crack`, (random) => Array.from({ length: 6 }, (_, index) => ({ down: 1 - (index + 1) / 6, aside: (random() - 0.35) * 0.1 })));
    const top = once(`${name} top`, () => {
      let best = 0;
      for (let place = -0.5; place <= 0.5; place += 0.02) if (relief(place) > relief(best)) best = place;
      return best;
    });
    const summit = step + top * HALF * bar;
    ctx.beginPath();
    trace(easel, summit, to, count, heightAt);
    for (const { down, aside } of crack.slice().reverse()) {
      const { x, y } = seen(lens, summit + (aside + (1 - down) * 0.1) * bar, height * down * 0.96 - 0.02);
      ctx.lineTo(x, y);
    }
    ctx.fillStyle = css(blend(light.top, [0.05, 0.06, 0.2], 0.4), 0.24);
    ctx.fill();
    shaded(easel, step, heightAt, -0.02, 0.22);
    const pines = once(name, (random) => Array.from({ length: 13 }, () => ({ place: (random() - 0.5) * 1.7, down: 0.1 + random() * 0.5, size: 0.6 + random() * 0.5 })).sort((a, b) => b.down - a.down));
    ctx.fillStyle = css(lit(blend(PINE, color, 0.2), light, 0.6));
    for (const { place, down, size } of pines) {
      const stands = height * relief(place) * down;
      if (stands < 0.03) continue;
      stand(easel, step + place * HALF * bar, stands, size, () => {
        ctx.rotate(Math.sin(time * 0.7 + place * 8) * 0.012);
        ctx.beginPath();
        for (const [foot, wide] of [[0.6, 3.4], [-3.4, 2.7], [-6.8, 1.9]]) {
          ctx.moveTo(-wide, foot);
          ctx.lineTo(0, foot - 6);
          ctx.lineTo(wide, foot);
        }
        ctx.fill();
      });
    }
    if (home > 0.02) stand(easel, step, Math.max(heightAt(step), easel.tide(step)) - 0.02, home * 1.1, () => chalet(easel, color));
    else if (tension > 0.62) stand(easel, summit, heightAt(summit) - 0.01, 1, () => shelter(easel, color));
  },

  /** Flags on their poles, that the wind reads. */
  bloom(easel, { step, pitch, color, glow, awake }) {
    const { ctx, light, land, tide, time } = easel;
    const tall = 6 + pitch * 10;
    stand(easel, step, Math.max(land(step), tide(step)) - 0.01, 1, () => {
      ctx.strokeStyle = css(lit(WOOD, light, 0.7), mix(0.45, 1, awake));
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -tall);
      ctx.stroke();
      if (awake > 0) halo(easel, { x: 1.8, y: -tall + 1.3 }, 6 + glow * 13, color, awake * (0.3 + glow * 0.7));
      const long = mix(2.8, 4.2, awake) * (1 + glow * 0.4);
      const wave = (at: number) => Math.sin(time * 4 + step - at * 3) * at * 0.7;
      ctx.fillStyle = css(blend(color, WHITE, 0.1 + glow * 0.6), mix(0.5, 1, awake));
      ctx.beginPath();
      ctx.moveTo(0, -tall);
      ctx.quadraticCurveTo(long / 2, -tall + wave(0.5), long, -tall + 0.5 + wave(1));
      ctx.lineTo(long * 0.8, -tall + 1.4 + wave(0.8));
      ctx.lineTo(long, -tall + 2.5 + wave(1));
      ctx.quadraticCurveTo(long / 2, -tall + 2.7 + wave(0.5), 0, -tall + 2.7);
      ctx.fill();
    });
  },

  tide(easel) {
    const { light } = easel;
    const pale = blend(light.low, WHITE, 0.35 + 0.4 * light.day);
    const far = blend(blend(light.sea, light.middle, 0.5), pale, 0.35);
    const near = blend(light.sea, light.top, 0.5);
    bank(easel, 0.1, 2.3, [[0.5, blend(pale, far, 0.4), 0.7], [0, far, 0.8], [-0.5, near, 0.95]]);
    bank(easel, 0.03, 1.7, [[0.4, pale, 0.95], [0.02, blend(pale, far, 0.45), 0.95], [-0.28, blend(far, near, 0.4)], [-0.9, blend(near, [0.05, 0.07, 0.2], 0.35)]]);
    bank(easel, -0.16, 3.1, [[0.2, blend(pale, far, 0.25), 0.5], [-0.2, blend(far, near, 0.4), 0.45], [-0.6, near, 0]]);
    bank(easel, -0.42, 4.3, [[-0.1, blend(pale, far, 0.5), 0.35], [-0.5, blend(far, near, 0.6), 0.35], [-0.9, near, 0]]);
  },

  /** Light that goes through the clouds, from below. */
  deep(easel, spark) {
    glowUnder(easel, spark, easel.tide(spark.step) - mix(0.34, 0.12, spark.pitch));
  },

  /** Snow crystals. */
  drop(easel, spark) {
    const { ctx, light, time } = easel;
    const { step, pitch, color, glow, awake } = spark;
    const size = mix(2.8, 1.3, pitch);
    hop(easel, spark, size, 6, () => {
      ctx.translate(0, -5);
      ctx.rotate(time * 0.4 + step + glow * 1.5);
      // Dark enough to be seen on the clouds.
      ctx.strokeStyle = css(blend(blend(light.top, color, 0.25), WHITE, Math.max(glow, 1 - light.day * 1.4)), mix(0.35, 0.9, awake));
      ctx.lineWidth = 0.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let branch = 0; branch < 6; branch++) {
        const [x, y] = [Math.cos((branch * Math.PI) / 3), Math.sin((branch * Math.PI) / 3)];
        ctx.moveTo(0, 0);
        ctx.lineTo(x * size, y * size);
        for (const side of [-1, 1]) {
          ctx.moveTo(x * size * 0.55, y * size * 0.55);
          ctx.lineTo((x * 0.82 - y * side * 0.27) * size, (y * 0.82 + x * side * 0.27) * size);
        }
      }
      ctx.stroke();
    });
  },

  /** Paper cranes. */
  flyer({ ctx }, color, span, flap) {
    const up = mix(0.35, 1.15, flap);
    const ink: Rgb = [0.08, 0.1, 0.24];
    const fold = (shade: Rgb, ...corners: Array<[number, number]>) => {
      ctx.fillStyle = css(shade);
      ctx.beginPath();
      for (const [x, y] of corners) ctx.lineTo(x, y);
      ctx.fill();
    };
    ctx.save();
    ctx.scale(span * 0.9, span * 0.9);
    fold(blend(color, ink, 0.32), [0.02, 0.02], [0.32, 0.04], [0.3, -up * 0.92]);
    fold(blend(color, ink, 0.16), [-0.34, 0.12], [-0.06, 0.02], [-1, -0.46]);
    fold(blend(color, WHITE, 0.3), [0.3, 0.14], [0.12, 0], [0.86, -0.56]);
    fold(blend(color, ink, 0.3), [0.86, -0.56], [0.72, -0.4], [1.12, -0.36]);
    fold(blend(color, WHITE, 0.12), [-0.36, 0.1], [0, -0.04], [0.34, 0.12], [0, 0.36]);
    fold(blend(color, WHITE, 0.45), [-0.3, 0.08], [0.02, 0.12], [-0.34, -up]);
    fold(color, [0.02, 0.12], [0.24, 0.06], [-0.34, -up]);
    ctx.restore();
  },

  /** A mountain engine, whose driving wheel is the rhythm. */
  carrier(easel, { turn }) {
    const { ctx, light, time } = easel;
    const paint = (code: string, sunny: number) => css(lit(hex(code), light, sunny));
    const [green, dark, brass] = [paint("#2f6b5b", 0.85), paint("#33384a", 0.7), paint("#f0c064", 0.95)];
    const lamp = css(blend(hex("#7f9aa8"), LAMP, Math.min(1, (1 - light.day) * 1.6)));
    ctx.translate(0, Math.sin(time * 9) * 0.006);
    smoke(easel, 1.5, -2.2, 0.27, 7);
    // The carriage behind.
    ctx.fillStyle = paint("#b3443a", 0.85);
    ctx.fillRect(-4.4, -1.5, 2.3, 1.55);
    ctx.fillStyle = dark;
    ctx.fillRect(-4.5, -1.66, 2.5, 0.18);
    ctx.fillRect(-4.5, 0, 2.6, 0.14);
    ctx.fillStyle = lamp;
    for (const x of [-4.15, -3.45, -2.75]) ctx.fillRect(x, -1.2, 0.45, 0.5);
    ctx.fillStyle = green;
    ctx.fillRect(-1.85, -2.05, 1.35, 1.95);
    ctx.beginPath();
    ctx.moveTo(-0.6, -1.32);
    ctx.lineTo(1.9, -1.32);
    ctx.quadraticCurveTo(2.2, -0.78, 1.9, -0.2);
    ctx.lineTo(-0.6, -0.2);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-2.05, -2.24, 1.75, 0.2);
    ctx.fillRect(1.72, -1.4, 0.34, 1.26);
    ctx.fillRect(-1.95, -0.2, 4.1, 0.26);
    ctx.beginPath();
    ctx.moveTo(1.34, -1.3);
    ctx.lineTo(1.2, -2.1);
    ctx.lineTo(1.82, -2.1);
    ctx.lineTo(1.66, -1.3);
    ctx.moveTo(2.05, 0.02);
    ctx.lineTo(2.8, 0.98);
    ctx.lineTo(2.05, 0.98);
    ctx.fill();
    ctx.fillStyle = brass;
    ctx.fillRect(1.16, -2.18, 0.7, 0.12);
    ctx.beginPath();
    ctx.arc(0.42, -1.3, 0.29, Math.PI, 0);
    ctx.fill();
    for (const x of [-0.2, 0.9]) ctx.fillRect(x, -1.32, 0.07, 1.12);
    ctx.fillStyle = lamp;
    ctx.fillRect(-1.58, -1.75, 0.78, 0.62);
    ctx.save();
    ctx.translate(2.05, -1.02);
    halo(easel, { x: 0.12, y: 0 }, 0.75, LAMP, 0.4 + 0.5 * (1 - light.day));
    ctx.fillStyle = css(LAMP);
    ctx.beginPath();
    ctx.arc(0.08, 0, 0.13, 0, 7);
    ctx.fill();
    ctx.restore();
    // The small wheels, faster than the big one.
    ctx.strokeStyle = brass;
    ctx.lineWidth = 0.07;
    for (const x of [1.62, -1.55, -2.5, -3.95]) {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(x, 0.62, 0.34, 0, 7);
      ctx.fill();
      const angle = turn * 2 * Math.PI * 2.9;
      ctx.moveTo(x - Math.cos(angle) * 0.3, 0.62 - Math.sin(angle) * 0.3);
      ctx.lineTo(x + Math.cos(angle) * 0.3, 0.62 + Math.sin(angle) * 0.3);
      ctx.moveTo(x - Math.sin(angle) * 0.3, 0.62 + Math.cos(angle) * 0.3);
      ctx.lineTo(x + Math.sin(angle) * 0.3, 0.62 - Math.cos(angle) * 0.3);
      ctx.stroke();
    }
    ctx.fillStyle = dark;
    ctx.fillRect(-5, 1, 9, 0.09);
  },

  /** The track runs above the clouds. */
  wake({ ctx, light, time }) {
    const pale = blend(light.low, WHITE, 0.35 + 0.4 * light.day);
    for (const [row, [size, alpha]] of [[0.34, 0.75], [0.42, 0.95]].entries()) {
      const air = ctx.createLinearGradient(0, 0.7, 0, 1.6);
      air.addColorStop(0, css(blend(pale, light.sea, 0.12 + 0.12 * (1 - row)), alpha));
      air.addColorStop(1, css(blend(light.sea, light.top, 0.3), alpha));
      ctx.fillStyle = air;
      ctx.beginPath();
      for (let puff = 0; puff < 17; puff++) {
        const x = -5 + puff * 0.56 + row * 0.25 + Math.sin(time * 0.3 + puff) * 0.08;
        const wide = size * (0.7 + 0.6 * dice(puff + row * 20));
        ctx.moveTo(x + wide, 1.32 + row * 0.16);
        ctx.arc(x, 1.32 + row * 0.16, wide, 0, 7);
      }
      ctx.fill();
    }
  }
};
