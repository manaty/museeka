import { mix } from "../../compose/drawing";
import { blend, css, hex, type Rgb } from "../color";
import { body, carved, HALF, halo, once, pour, stand, type Easel } from "../easel";
import { lit } from "../lights";
import { clouds } from "./air";
import { beams, below, bump, detail, dice, folds, glowUnder, hop, horizonOf, ridges, shaded, slopeOf, smoke } from "./nature";
import type { Skin } from "./skin";

const MOSS = hex("#6f9a5a");
const PINE = hex("#1f4a3f");
const LEAF = hex("#93ba62");
const BARK = hex("#6b4a3a");
const CREAM = hex("#fbeed6");
const LAMP = hex("#ffd27a");
const WHITE: Rgb = [1, 1, 1];

/** Rows of pines that fade into the mist. */
const treeline = (x: number, layer: number) => {
  const seed = layer * 7 + 2;
  const row = x * 13;
  const tree = Math.floor(row);
  const tall = 7 + 11 * dice(tree + layer * 100);
  return 14 + layer * 3 + Math.sin(x * 1.3 + seed) * 9 + Math.sin(x * 0.61 + seed * 2) * 8 + tall * (1 - Math.abs((row - tree) * 2 - 1));
};

/** The floor of the forest, between its knolls. */
const floor = (at: number) => 0.035 + 0.012 * Math.sin(at * 0.7) + 0.006 * Math.sin(at * 2.3 + 1);

/** A pine, an oak or a birch. */
function tree({ ctx }: Easel, kind: number, leaf: Rgb, bark: string, sway: number) {
  ctx.rotate(sway);
  ctx.fillStyle = bark;
  if (kind < 0.55) {
    ctx.fillRect(-0.5, -3, 1, 3.6);
    ctx.fillStyle = css(leaf);
    ctx.beginPath();
    for (const [foot, wide] of [[-2.2, 4.6], [-6.4, 3.7], [-10.6, 2.7]]) {
      ctx.moveTo(-wide, foot);
      ctx.quadraticCurveTo(-wide * 0.3, foot - 2.2, 0, foot - 7);
      ctx.quadraticCurveTo(wide * 0.3, foot - 2.2, wide, foot);
      ctx.quadraticCurveTo(0, foot + 1, -wide, foot);
    }
    ctx.fill();
  } else if (kind < 0.88) {
    ctx.fillRect(-0.6, -7, 1.2, 7.6);
    ctx.fillStyle = css(leaf);
    ctx.beginPath();
    for (const [x, y, size] of [[0, -11, 5], [-3.4, -8.6, 3.6], [3.4, -8.8, 3.7]]) {
      ctx.moveTo(x + size, y);
      ctx.arc(x, y, size, 0, 7);
    }
    ctx.fill();
    ctx.fillStyle = css(WHITE, 0.07);
    ctx.beginPath();
    ctx.arc(-1, -12, 3.2, 0, 7);
    ctx.fill();
  } else {
    ctx.fillStyle = css(blend(leaf, CREAM, 0.6));
    ctx.fillRect(-0.4, -7, 0.8, 7.6);
    ctx.fillStyle = css(blend(leaf, LAMP, 0.25));
    ctx.beginPath();
    ctx.ellipse(0, -10.5, 3.3, 6.2, 0, 0, 7);
    ctx.fill();
  }
}

/** A cottage whose chimney smokes, for those who come home. */
function cottage(easel: Easel, roof: Rgb) {
  const { ctx, light } = easel;
  smoke(easel, 3.2, -14, 1.1);
  ctx.fillStyle = css(lit(BARK, light, 0.8));
  ctx.fillRect(2.5, -13.6, 1.6, 4);
  ctx.fillStyle = css(lit(CREAM, light, 0.95));
  ctx.fillRect(-5, -7, 10, 7.8);
  ctx.fillStyle = css(lit(CREAM, light, 0.3));
  ctx.fillRect(2.4, -7, 2.6, 7.8);
  ctx.fillStyle = css(lit(roof, light, 0.95));
  ctx.beginPath();
  ctx.moveTo(-6.8, -6.2);
  ctx.quadraticCurveTo(-1.6, -9.4, 0, -14);
  ctx.quadraticCurveTo(1.6, -9.4, 6.8, -6.2);
  ctx.fill();
  ctx.fillStyle = css(lit(BARK, light, 0.7));
  ctx.beginPath();
  ctx.ellipse(-0.2, -2.6, 1.4, 2, 0, Math.PI, 0);
  ctx.lineTo(1.2, 0.8);
  ctx.lineTo(-1.6, 0.8);
  ctx.fill();
  ctx.fillStyle = css(blend(hex("#5d7f86"), LAMP, 1 - light.day * 0.8));
  ctx.fillRect(-4.2, -5, 1.8, 1.9);
  ctx.fillRect(2.4, -5, 1.6, 1.9);
}

/** The oldest tree, with a hut in its arms and a lamp that can be seen from afar. */
function lookout(easel: Easel, leaf: Rgb) {
  const { ctx, light, time } = easel;
  const [bark, dark] = [css(lit(BARK, light, 0.75)), css(lit(leaf, light, 0.55))];
  ctx.fillStyle = dark;
  ctx.beginPath();
  for (const [x, y, size] of [[0, -31, 6.4], [-6.4, -26.6, 5], [6.4, -27, 5.2]]) {
    ctx.moveTo(x + size, y);
    ctx.arc(x, y, size, 0, 7);
  }
  ctx.fill();
  ctx.fillStyle = bark;
  ctx.beginPath();
  ctx.moveTo(-2.4, 1);
  ctx.quadraticCurveTo(-1.2, -10, -1.4, -26);
  ctx.lineTo(1.4, -26);
  ctx.quadraticCurveTo(1.2, -10, 2.4, 1);
  ctx.fill();
  ctx.fillRect(-6, -14, 12, 1.1);
  ctx.fillStyle = css(lit(CREAM, light, 0.7));
  ctx.fillRect(-3.8, -20.4, 7.6, 6.5);
  ctx.fillStyle = css(lit(hex("#b5483c"), light, 0.9));
  ctx.beginPath();
  ctx.moveTo(-5.2, -20);
  ctx.lineTo(0, -25);
  ctx.lineTo(5.2, -20);
  ctx.fill();
  ctx.fillStyle = css(LAMP);
  ctx.fillRect(-1.1, -18.8, 2.2, 2.6);
  halo(easel, { x: 0, y: -17.4 }, 9 + 2.5 * Math.sin(time * 2), LAMP, 0.5 + 0.4 * (1 - light.day));
}

export const forest: Skin = {
  air: (light) => ({ ...light, middle: blend(light.middle, LEAF, 0.16), veil: blend(light.veil, light.middle, 0.25) }),

  relief(random) {
    const [middle, left, right] = [(random() - 0.5) * 0.24, -0.5 - random() * 0.12, 0.48 + random() * 0.14];
    const [low, lower] = [0.32 + random() * 0.3, 0.3 + random() * 0.3];
    const width = 0.36 + random() * 0.07;
    return carved((x) => (bump(x, middle, width) + low * bump(x, left, 0.24) + lower * bump(x, right, 0.24)) * Math.min(1, (1 - x * x) * 2));
  },

  backdrop(easel) {
    const { ctx, width, height, light, unit, round } = easel;
    const horizon = horizonOf(easel);
    clouds(easel, 6, height * mix(0.16, 0.1, round), mix(horizon - unit * 60, height * 0.9, round));
    beams(easel, 0.14);
    ridges(easel, horizon + unit * 4, PINE, treeline, { grain: 3 });
    ctx.globalAlpha = 1 - round;
    ctx.fillStyle = css(blend(lit(MOSS, light, 0.8), light.low, 0.35));
    ctx.fillRect(0, horizon + unit * 4, width, height);
    ctx.globalAlpha = 1;
  },

  hill(easel, mound) {
    const { light, bar, time, tide } = easel;
    const { name, step, height, relief, color, home, tension } = mound;
    const heightAt = slopeOf(mound, bar);
    body(easel, step - HALF * bar, step + HALF * bar, detail(easel), heightAt, -0.1);
    pour(easel, step, [
      [height, css(lit(blend(color, LEAF, 0.3), light, 0.95))],
      [height * 0.5, css(lit(blend(color, MOSS, 0.5), light, 0.7))],
      [-0.1, css(lit(blend(color, PINE, 0.6), light, 0.45))]
    ]);
    shaded(easel, step, heightAt, -0.02);
    const trees = once(name, (random) =>
      Array.from({ length: 26 }, () => ({ place: (random() - 0.5) * 1.6, down: 1 - random() ** 1.4 * 0.75, kind: random(), size: 0.7 + random() * 0.65, tone: random() })).sort((a, b) => b.down - a.down)
    );
    const bark = css(lit(BARK, light, 0.45));
    for (const { place, down, kind, size, tone } of trees) {
      const stands = height * relief(place) * down;
      if (stands < 0.04 || (home > 0.5 && Math.abs(place) < 0.34)) continue;
      const leaf = lit(blend(blend(color, kind < 0.55 ? PINE : LEAF, kind < 0.55 ? 0.7 : 0.3), PINE, tone * 0.35), light, 0.45 + 0.4 * down);
      stand(easel, step + place * HALF * bar, stands - 0.004, size, () => tree(easel, kind, leaf, bark, Math.sin(time * 0.8 + place * 9) * 0.015));
    }
    if (home > 0.02) stand(easel, step, Math.max(height, tide(step) - 0.02) - 0.01, home * 1.25, () => cottage(easel, blend(color, hex("#c4553f"), 0.45)));
    else if (tension > 0.62) stand(easel, step, heightAt(step) - 0.01, 1, () => lookout(easel, blend(color, PINE, 0.35)));
  },

  /** Mushrooms, whose hats glow. */
  bloom(easel, { step, pitch, color, glow, awake }) {
    const { ctx, light, land, tide } = easel;
    const tall = 3 + pitch * 9;
    stand(easel, step, Math.max(land(step), tide(step) - 0.03) - 0.004, 1, () => {
      ctx.rotate(Math.sin(step * 7) * 0.14);
      ctx.strokeStyle = css(lit(CREAM, light, 0.95), mix(0.5, 1, awake));
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(0.7, -tall * 0.5, 0, -tall);
      ctx.stroke();
      if (awake > 0) halo(easel, { x: 0, y: -tall }, 6 + glow * 13, color, awake * (0.35 + glow * 0.65));
      const wide = mix(1.6, 2.5, awake) * (1 + glow * 0.35);
      ctx.fillStyle = css(blend(color, WHITE, glow * 0.6), mix(0.5, 1, awake));
      ctx.beginPath();
      ctx.ellipse(0, -tall, wide, wide * 0.95, 0, Math.PI, 0);
      ctx.quadraticCurveTo(0, -tall + wide * 0.35, -wide, -tall);
      ctx.fill();
      ctx.fillStyle = css(WHITE, mix(0.4, 0.85, awake));
      ctx.beginPath();
      for (const [x, y, size] of [[-0.45, 0.35, 0.13], [0.1, 0.62, 0.16], [0.52, 0.28, 0.11]]) {
        ctx.moveTo((x + size) * wide, -tall - y * wide);
        ctx.arc(x * wide, -tall - y * wide, size * wide, 0, 7);
      }
      ctx.fill();
    });
  },

  tide(easel) {
    const { ctx, light, tide, time, from, to, unit, lens, round } = easel;
    below(easel, floor, [
      [0.05, lit(blend(MOSS, LEAF, 0.5), light, 0.95)],
      [-0.12, lit(MOSS, light, 0.75)],
      [-0.4, lit(blend(MOSS, PINE, 0.5), light, 0.55)],
      [-0.9, lit(PINE, light, 0.4)]
    ]);
    folds(easel, [-0.09, -0.2, -0.36, -0.56], lit(PINE, light, 0.3), 0.16);
    // Ferns, larger as they come closer.
    if (unit > 1.1) {
      ctx.strokeStyle = css(lit(blend(MOSS, PINE, 0.3), light, 0.8));
      const bottom = round > 0 ? -0.2 : (lens.y - easel.height) / lens.rise;
      for (let tuft = Math.floor(from / 1.4); tuft < to / 1.4; tuft++) {
        const at = (tuft + dice(tuft)) * 1.4;
        const near = dice(tuft + 0.5) ** 1.5;
        stand(easel, at, mix(floor(at) - 0.012, bottom, near), 0.8 + near * 2.2, () => {
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          for (const lean of [-3.2, -1.7, 0.2, 1.9, 3.3]) {
            ctx.moveTo(0, 0.4);
            ctx.quadraticCurveTo(lean * 0.3, -3.4, lean + Math.sin(time + at) * 0.2, -3.6 + Math.abs(lean) * 0.6);
          }
          ctx.stroke();
        });
      }
    }
    // The mist wakes what it touches.
    const mist = blend(light.low, WHITE, 0.25 + 0.3 * light.day);
    for (let layer = 0; layer < 4; layer++) {
      const drift = (at: number) => tide(at) + 0.035 - layer * 0.022 + 0.012 * Math.sin(at * (0.5 + layer * 0.17) + time * (0.35 - layer * 0.12) + layer * 2) + 0.006 * Math.sin(at * 1.7 - time * 0.4 + layer);
      below(easel, drift, [[0.4, mist, 0.2], [-0.02, mist, 0.2], [-0.2, mist, 0]]);
    }
  },

  /** Ponds in the clearing, that light up. */
  deep(easel, spark) {
    const { ctx, light, lens, unit } = easel;
    const { step, length, color, glow, awake, pitch } = spark;
    const height = mix(-0.4, -0.14, pitch);
    stand(easel, step + length / 2, height, 1, () => {
      const wide = Math.min(16, Math.max(5, (length * lens.scale) / unit / 2.6));
      ctx.fillStyle = css(blend(lit(color, light, 0.5), light.middle, 0.35), 0.35 + 0.4 * awake);
      ctx.beginPath();
      ctx.ellipse(0, 0, wide, wide * 0.24, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = css(WHITE, 0.16 + glow * 0.4);
      ctx.beginPath();
      ctx.ellipse(-wide * 0.2, -wide * 0.07, wide * 0.55, wide * 0.07, 0, 0, 7);
      ctx.fill();
    });
    glowUnder(easel, spark, height);
  },

  /** Leaves that a stroke sends into the air. */
  drop(easel, spark) {
    const { ctx, light, time } = easel;
    const { step, pitch, color, glow, awake } = spark;
    const size = mix(2.5, 1.1, pitch);
    hop(easel, spark, size, 6, () => {
      ctx.rotate(step * 2 + Math.sin(time * 0.9 + step) * 0.2 + glow * 2.5);
      ctx.fillStyle = css(blend(lit(blend(color, hex("#d9663f"), 0.55), light, 1), WHITE, glow * 0.6), mix(0.35, 1, awake));
      ctx.beginPath();
      ctx.moveTo(-size * 1.7, 0);
      ctx.quadraticCurveTo(0, -size * 1.5, size * 1.7, 0);
      ctx.quadraticCurveTo(0, size * 1.5, -size * 1.7, 0);
      ctx.fill();
    });
  },

  /** Butterflies. */
  flyer({ ctx }, color, span, flap) {
    ctx.save();
    ctx.scale(span * 0.7, span * 0.7);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * mix(0.5, 1, flap), 1);
      ctx.fillStyle = css(color);
      ctx.beginPath();
      ctx.moveTo(0, -0.05);
      ctx.bezierCurveTo(0.22, -0.8, 1.08, -0.92, 1.05, -0.36);
      ctx.bezierCurveTo(1, -0.02, 0.4, 0.06, 0, 0.05);
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(0.5, 0.04, 0.88, 0.3, 0.62, 0.64);
      ctx.bezierCurveTo(0.42, 0.86, 0.12, 0.42, 0, 0.08);
      ctx.fill();
      ctx.fillStyle = css(WHITE, 0.4);
      ctx.beginPath();
      ctx.ellipse(0.66, -0.45, 0.17, 0.12, -0.5, 0, 7);
      ctx.ellipse(0.46, 0.4, 0.1, 0.08, 0, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = css(blend(color, [0.1, 0.08, 0.1], 0.65));
    ctx.beginPath();
    ctx.ellipse(0, -0.02, 0.055, 0.3, 0, 0, 7);
    ctx.fill();
    ctx.restore();
  },

  /** A caravan, whose hind wheel is the rhythm. */
  carrier(easel, { turn }) {
    const { ctx, light, time } = easel;
    const paint = (code: string, sunny: number) => css(lit(hex(code), light, sunny));
    const gold = paint("#f0c064", 0.95);
    const lamp = css(blend(hex("#6f8d92"), LAMP, Math.min(1, (1 - light.day) * 1.6)));
    ctx.rotate(Math.sin(time * 1.1) * 0.008);
    smoke(easel, -1.58, -3.1, 0.18);
    ctx.fillStyle = paint("#4a4552", 0.6);
    ctx.fillRect(-1.7, -3.05, 0.24, 0.8);
    // Shafts, that wait for a horse.
    ctx.strokeStyle = paint("#6b4a3a", 0.7);
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.moveTo(1.6, 0.05);
    ctx.quadraticCurveTo(2.4, 0.1, 3.1, 0.62);
    ctx.stroke();
    ctx.fillStyle = paint("#b3443a", 0.85);
    ctx.beginPath();
    ctx.moveTo(-2.2, 0.05);
    ctx.lineTo(-2.45, -1.75);
    ctx.lineTo(1.95, -1.75);
    ctx.lineTo(1.7, 0.05);
    ctx.fill();
    ctx.strokeStyle = paint("#7c2c2a", 0.6);
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    for (let plank = -2; plank <= 1.6; plank += 0.3) {
      ctx.moveTo(plank, 0.05);
      ctx.lineTo(plank * 1.12, -1.75);
    }
    ctx.stroke();
    for (const x of [-1.72, 1.02]) {
      ctx.fillStyle = paint("#3f7a5e", 0.8);
      ctx.fillRect(x - 0.27, -1.4, 1.02, 0.68);
      ctx.fillStyle = lamp;
      ctx.beginPath();
      ctx.arc(x + 0.24, -1.16, 0.25, Math.PI, 0);
      ctx.lineTo(x + 0.49, -0.72);
      ctx.lineTo(x - 0.01, -0.72);
      ctx.fill();
      ctx.fillStyle = gold;
      ctx.fillRect(x + 0.215, -1.4, 0.05, 0.68);
    }
    ctx.fillStyle = paint("#3f7a5e", 0.95);
    ctx.beginPath();
    ctx.moveTo(-2.75, -1.68);
    ctx.bezierCurveTo(-1.9, -2.75, 1.4, -2.75, 2.25, -1.68);
    ctx.fill();
    ctx.fillStyle = gold;
    ctx.fillRect(-2.26, -0.08, 4, 0.13);
    ctx.beginPath();
    for (let scallop = 0; scallop < 17; scallop++) {
      const x = mix(-2.55, 2.05, scallop / 16);
      ctx.moveTo(x + 0.13, -1.7);
      ctx.arc(x, -1.7, 0.13, 0, Math.PI);
    }
    ctx.fill();
    // The fore wheel, smaller. It turns faster: with more spokes, it would seem to go backwards.
    ctx.save();
    ctx.translate(1.42, 0.42);
    ctx.rotate(turn * 2 * Math.PI * 1.7);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, 0.56, 0, 7);
    for (let spoke = 0; spoke < 4; spoke++) {
      const angle = (spoke * Math.PI) / 4;
      ctx.moveTo(-Math.cos(angle) * 0.56, -Math.sin(angle) * 0.56);
      ctx.lineTo(Math.cos(angle) * 0.56, Math.sin(angle) * 0.56);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = gold;
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(2.2, -1.66);
    ctx.lineTo(2.2, -1.32);
    ctx.stroke();
    halo(easel, { x: 2.2, y: -1.18 }, 0.7 + 0.12 * Math.sin(time * 3), LAMP, 0.75);
    ctx.fillStyle = css(LAMP);
    ctx.fillRect(2.11, -1.32, 0.18, 0.26);
  },

  /** Grass grows as high as its axles. */
  wake({ ctx, light, time }) {
    const [near, far] = [lit(blend(MOSS, PINE, 0.45), light, 0.75), lit(PINE, light, 0.6)];
    for (const [row, color] of [far, near].entries()) {
      // Its foot melts into the clearing.
      const foot = ctx.createLinearGradient(0, 0.95, 0, 1.6);
      foot.addColorStop(0, css(color));
      foot.addColorStop(1, css(color, 0));
      ctx.fillStyle = foot;
      ctx.beginPath();
      ctx.moveTo(-3, 1.6);
      for (let blade = 0; blade <= 60; blade++) {
        const x = -3.2 + blade * 0.11 + row * 0.05;
        const tall = (0.34 + 0.3 * dice(blade + row * 70)) * Math.min(1, (3.3 - Math.abs(x)) * 1.4) * (row ? 0.75 : 1);
        ctx.lineTo(x - 0.05, 0.98 + row * 0.08);
        ctx.lineTo(x + Math.sin(time * 1.2 + x * 2) * 0.03 + (dice(blade) - 0.5) * 0.16, 0.98 + row * 0.08 - tall);
        ctx.lineTo(x + 0.05, 0.98 + row * 0.08);
      }
      ctx.lineTo(3.2, 1.6);
      ctx.fill();
    }
  }
};
