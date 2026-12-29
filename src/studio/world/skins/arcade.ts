import { mod } from "../../../compose/theory";
import { mix } from "../../compose/drawing";
import { blend, css, hex, type Rgb } from "../color";
import { carved, HALF, halo, once, snap, trace, type Easel } from "../easel";
import { leanAt, seen } from "../lens";
import { lit } from "../lights";
import { below, details, dice, edge, horizonOf, ridges } from "./nature";
import type { Skin } from "./skin";

const NIGHT: Rgb = [0.07, 0.02, 0.16];
const PINK = hex("#ff4fb0");
const CYAN = hex("#4ff0ff");
const GOLD = hex("#ffd84f");
const WHITE: Rgb = [1, 1, 1];
/** Blocks in a hill. */
const BLOCKS = 9;

/** Towers, one behind the other. */
const skyline = (x: number, layer: number) => {
  const at = Math.floor(x * 6 + layer * 0.4);
  return 8 + layer * 4 + Math.floor(dice(at + layer * 50) ** 1.6 * 9) * 4;
};

/** Draws dot by dot something that stands on the land. */
function dots(easel: Easel, step: number, height: number, draw: () => void) {
  const { ctx, lens, hair, unit } = easel;
  const { x, y } = seen(lens, step, height);
  ctx.save();
  ctx.translate(snap(x, hair), snap(y, hair));
  ctx.rotate(leanAt(lens, step));
  // A dot of the drawing is a whole number of dots on the screen, unless the land is too small for that.
  const size = Math.max(Math.min(hair, unit * 2.4), hair * Math.round((unit * 2.4) / hair));
  ctx.scale(size, size);
  draw();
  ctx.restore();
}

/** A drawing made of dots: each letter names a colour, a space lets the sky through. */
function sprite(ctx: CanvasRenderingContext2D, rows: string[], colors: Record<string, string>, left = -Math.floor(rows[0].length / 2), top = -rows.length) {
  for (const [name, color] of Object.entries(colors)) {
    ctx.fillStyle = color;
    ctx.beginPath();
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === name) ctx.rect(left + x, top + y, 1, 1);
    });
    ctx.fill();
  }
}

/** A block of the land between two steps, whose corners fall on dots. */
function block(easel: Easel, from: number, to: number, top: number, bottom: number) {
  const { ctx, lens, hair, round } = easel;
  const dot = round > 0 ? 1 : hair;
  ctx.beginPath();
  for (const [step, height] of [[from, top], [to, top], [to, bottom], [from, bottom]]) {
    const { x, y } = seen(lens, step, height);
    ctx.lineTo(snap(x, dot), snap(y, dot));
  }
  ctx.closePath();
}

/** Windows of a tower: they go up and down like the needles of a mixer. */
function windows({ ctx, lens, hair, round, time }: Easel, from: number, to: number, top: number, seed: number, color: Rgb) {
  if (round > 0.3) return;
  const [left, right] = [snap(seen(lens, from, 0).x, hair) + 2 * hair, snap(seen(lens, to, 0).x, hair) - 2 * hair];
  const [roof, floor] = [snap(lens.y - top * lens.rise, hair) + 3 * hair, snap(lens.y, hair)];
  const rows = Math.floor((floor - roof) / (3 * hair));
  const level = rows * (0.35 + 0.6 * Math.abs(Math.sin(time * (0.8 + seed) + seed * 9)));
  const alpha = 1 - round / 0.3;
  for (const [shade, low, high] of [[css(blend(color, NIGHT, 0.55), 0.7 * alpha), level, rows], [css(color, 0.95 * alpha), 0, level - 1], [css(GOLD, alpha), Math.max(0, level - 1), level]] as const) {
    ctx.fillStyle = shade;
    ctx.beginPath();
    for (let row = Math.ceil(low); row < high; row++) for (let x = left; x + 2 * hair <= right; x += 3 * hair) ctx.rect(x, floor - (row + 1) * 3 * hair, 2 * hair, hair);
    ctx.fill();
  }
}

const BIRD = [
  ["  a     ", "  aa    ", "b aaa cc", "bbaaacwc", " bbaaacc", "   ddd  ", "        "],
  ["        ", "b     cc", "bbaaacwc", " bbaaacc", "  aaddd ", "  aa    ", "  a     "]
];
const CHICK = [["  a  ", "baacw", " ddc ", "     "], ["b   c", "baacw", " ad  ", "  a  "]];
const COINS = [[" aaa ", "aabba", "abbba", "aabba", " aaa "], ["  a  ", " aba ", " aba ", " aba ", "  a  "], ["  a  ", "  a  ", "  a  ", "  a  ", "  a  "], ["  a  ", " aba ", " aba ", " aba ", "  a  "]];
const HOUSE = ["      a      ", "    aabaa    ", "  aabbbbbaa  ", "aabbbbbbbbbaa", "  bbhbbbhbb  ", "  bhhhbhhhb  ", "  bhhhhhhhb  ", "  bbhhhhhbb  ", "  bbbhhhbbb  ", "  bbbbhbbbb  ", "  bbbbbbbbb  "];
const CAR = [
  "              aaaaaaa          ",
  "            aagggagggaa        ",
  "           aagggaagggga        ",
  "a         aagggaaagggggaa      ",
  "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa ",
  "raaaaaaaaaaaaaaaaaaaaaaaaaaaaal",
  "rppppppppppppppppppppppppppppal",
  " aaaaaaaaaaaaaaaaaaaaaaaaaaaaa ",
  " ddddddddddddddddddddddddddddd "
];

export const arcade: Skin = {
  dot: 4,

  air: (light) => ({
    ...light, stars: Math.max(light.stars, 0.3), top: blend(light.top, hex("#1b0b4a"), 0.72), veil: blend(light.veil, hex("#4d1a8a"), 0.62), middle: blend(light.middle, hex("#b03aa8"), 0.45),
    low: blend(light.low, hex("#ff9a6a"), 0.4), sun: blend(light.sun, hex("#ffc04f"), 0.4), sea: blend(light.sea, hex("#1a0b46"), 0.7)
  }),

  /** A big sun, seen through a blind. */
  sun(easel, size, pulse) {
    const { ctx, light, sun, hair } = easel;
    const wide = size * (1.55 + pulse * 0.08);
    halo(easel, sun, size * 6.5, blend(light.sun, PINK, 0.4), 0.6);
    const heat = ctx.createLinearGradient(0, sun.y - wide, 0, sun.y + wide);
    heat.addColorStop(0, css(blend(light.sun, WHITE, 0.3)));
    heat.addColorStop(0.55, css(blend(light.sun, PINK, 0.4)));
    heat.addColorStop(1, css(PINK));
    ctx.fillStyle = heat;
    for (let y = snap(sun.y - wide, hair); y < sun.y + wide; y += hair) {
      const down = (y - sun.y) / wide;
      // The slits widen towards the bottom.
      if (down > 0 && Math.floor((y - sun.y) / hair) % 4 >= 4 - Math.ceil(down * 3)) continue;
      const half = snap(Math.sqrt(Math.max(0, 1 - down * down)) * wide, hair);
      ctx.fillRect(snap(sun.x, hair) - half, y, half * 2, hair);
    }
  },

  relief(random) {
    const middle = Math.floor(BLOCKS / 2) + (random() < 0.5 ? 0 : random() < 0.5 ? -1 : 1);
    const heights = Array.from({ length: BLOCKS }, (_, index) => {
      const away = Math.abs(index - middle);
      if (away === 0) return 1;
      if (index === 0 || index === BLOCKS - 1) return 0;
      return Math.round((0.86 - away * 0.2 + (random() - 0.5) * 0.24) * 10) / 10;
    });
    return carved((x) => Math.max(0, heights[Math.min(BLOCKS - 1, Math.floor(((x + 1) / 2) * BLOCKS))]));
  },

  backdrop(easel) {
    const { light, unit, hair } = easel;
    ridges(easel, snap(horizonOf(easel) + unit * 4, hair), blend(light.top, PINK, 0.4), (x, layer) => snap(skyline(x, layer) * unit, hair) / unit, { grain: hair });
  },

  hill(easel, mound) {
    const { ctx, light, bar, unit, hair, time, lens, round } = easel;
    const { name, step, height, relief, color, home, tension } = mound;
    const [wide, seeds] = [(2 * HALF * bar) / BLOCKS, once(name, (random) => Array.from({ length: BLOCKS }, () => random()))];
    const wall = lit(blend(color, NIGHT, 0.45), light, 0.8);
    const neon = blend(color, WHITE, 0.25);
    for (let index = 0; index < BLOCKS; index++) {
      const place = ((index + 0.5) / BLOCKS) * 2 - 1;
      const top = height * relief(place);
      if (top < 0.02) continue;
      const [from, to] = [step - HALF * bar + index * wide, step - HALF * bar + (index + 1) * wide];
      block(easel, from, to, top, -0.1);
      const { x, y } = seen(lens, (from + to) / 2, 0);
      const shade = ctx.createLinearGradient(x, y - (round > 0 ? 0 : top * lens.rise), x, y);
      shade.addColorStop(0, css(blend(wall, WHITE, index % 2 ? 0.06 : 0)));
      shade.addColorStop(1, css(blend(wall, NIGHT, 0.6)));
      ctx.fillStyle = shade;
      ctx.fill();
      windows(easel, from, to, top, seeds[index], neon);
      ctx.strokeStyle = css(neon, 0.95);
      ctx.lineWidth = Math.max(1, round > 0 ? unit : hair);
      ctx.beginPath();
      trace({ ...easel, lens: { ...lens, y: snap(lens.y, round > 0 ? 1 : hair) } }, from, to, 1, () => (round > 0 ? top : snap(top * lens.rise, hair) / lens.rise));
      ctx.stroke();
    }
    if (home > 0.4) dots(easel, step, Math.max(height * relief(0), easel.tide(step)), () => {
      const beat = 0.75 + 0.25 * Math.sin(time * 4);
      halo(easel, { x: 0.5, y: -5 }, 13, PINK, 0.5 * beat);
      sprite(ctx, HOUSE, { a: css(neon), b: css(blend(wall, NIGHT, 0.45)), h: css(blend(PINK, WHITE, beat * 0.5)) });
    });
    else if (tension > 0.62) dots(easel, step, height * relief(0), () => {
      ctx.fillStyle = css(neon);
      ctx.fillRect(0, -13, 1, 13);
      for (const [x, y, w] of [[-2, -4, 5], [-1, -8, 3]]) ctx.fillRect(x, y, w, 1);
      const on = Math.sin(time * 4) > -0.2;
      ctx.fillStyle = css(on ? hex("#ff4050") : hex("#7a2036"));
      ctx.fillRect(-1, -15, 3, 2);
      if (on) halo(easel, { x: 0.5, y: -14 }, 9, hex("#ff4050"), 0.9);
    });
  },

  /** Coins that turn on their poles. */
  bloom(easel, { step, pitch, color, glow, awake }) {
    const { ctx, light, land, tide, time } = easel;
    const tall = Math.round(2 + pitch * 7);
    dots(easel, step, Math.max(land(step), tide(step)), () => {
      ctx.fillStyle = css(blend(color, light.top, 0.5), mix(0.4, 1, awake));
      ctx.fillRect(0, -tall, 1, tall);
      if (awake > 0) halo(easel, { x: 0.5, y: -tall - 2.5 }, 4 + glow * 8, color, awake * (0.35 + glow * 0.65));
      const coin = COINS[awake < 0.5 ? 2 : Math.floor(time * (glow > 0.05 ? 12 : 3) + step) & 3];
      sprite(ctx, coin, { a: css(blend(color, WHITE, glow * 0.6), mix(0.45, 1, awake)), b: css(blend(color, WHITE, 0.7), mix(0.45, 1, awake)) }, -2, -tall - 5);
    });
  },

  /** A floor of light that comes towards the eye. */
  tide(easel) {
    const { ctx, light, tide, from, to, lens, width, height, round, hair, time, unit } = easel;
    const level = (at: number) => (round > 0 ? tide(at) : snap(tide(at) * lens.rise, hair) / lens.rise);
    below(easel, level, [
      [0.36, blend(light.sea, PINK, 0.5), 0.86],
      [0, blend(light.sea, PINK, 0.2), 0.95],
      [-0.3, light.sea],
      [-0.9, blend(light.sea, NIGHT, 0.7)]
    ]);
    const line = css(blend(PINK, CYAN, 0.35 + 0.2 * Math.sin(time * 0.4)), 0.6);
    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, round > 0 ? unit * 0.6 : hair);
    if (round > 0) {
      ctx.beginPath();
      for (const down of [0.1, 0.24, 0.44]) trace(easel, from, to, details(easel), (at) => tide(at) - down);
      for (let at = Math.ceil(from / 4) * 4; at < to; at += 4) trace(easel, at, at + 0.001, 1, (step) => (step === at ? tide(at) : -0.6));
      ctx.stroke();
    } else {
      const top = lens.y - Math.min(tide(from), tide(lens.step), tide(to)) * lens.rise;
      ctx.fillStyle = line;
      const rows = 9;
      for (let row = 0; row < rows; row++) {
        const near = ((row + ((time * 0.5) % 1)) / rows) ** 2.2;
        ctx.globalAlpha = Math.min(1, near * 9 + 0.15);
        ctx.fillRect(0, snap(top + near * (height - top) + hair, hair), width, hair);
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      for (let at = Math.floor(from / 4) * 4; at < to + 4; at += 4) {
        const x = seen(lens, at, 0).x;
        ctx.moveTo(x, lens.y - level(at) * lens.rise);
        ctx.lineTo(lens.x + (x - lens.x) * 3.4, height + hair);
      }
      ctx.stroke();
    }
    edge(easel, level, css(CYAN), round > 0 ? unit : hair);
  },

  /** Bars of light in the floor. */
  deep(easel, { step, length, pitch, color, glow, awake }) {
    const { ctx, lens, unit, tide } = easel;
    const height = tide(step) - mix(0.38, 0.14, pitch);
    const thick = 0.02 + glow * 0.015;
    halo(easel, seen(lens, step + length / 2, height), unit * (10 + glow * 12), color, awake * (0.25 + glow * 0.6));
    block(easel, step + 0.2, step + length - 0.2, height + thick, height - thick);
    ctx.fillStyle = css(blend(color, WHITE, glow * 0.7), awake * (0.6 + glow * 0.4));
    ctx.fill();
  },

  /** Blocks that jump. */
  drop(easel, { step, pitch, color, glow, awake }) {
    const { ctx, tide } = easel;
    const size = pitch < 0.3 ? 4 : pitch < 0.6 ? 3 : 2;
    dots(easel, step, tide(step), () => {
      const [left, jump] = [-Math.floor(size / 2), Math.round(glow * 5)];
      if (glow > 0.02) halo(easel, { x: 0, y: -jump - size / 2 }, size * (1.5 + glow * 2.5), color, glow * awake);
      ctx.fillStyle = css(blend(color, WHITE, 0.2 + glow * 0.8), mix(0.35, 1, awake));
      ctx.fillRect(left, -size - jump, size, size);
      ctx.fillStyle = css(blend(color, NIGHT, 0.45), mix(0.35, 1, awake));
      ctx.fillRect(left, -1 - jump, size, 1);
      ctx.fillRect(left + size - 1, -size - jump, 1, size);
    });
  },

  /** Birds of an old game. */
  flyer({ ctx, hair }, color, span, flap) {
    const small = span * 2 < hair * 7;
    const dot = hair * Math.max(1, Math.round((span * 2) / 9 / hair));
    ctx.save();
    ctx.scale(dot, dot);
    sprite(ctx, (small ? CHICK : BIRD)[flap > 0.5 ? 0 : 1], { a: css(color), b: css(blend(color, NIGHT, 0.4)), c: css(blend(color, WHITE, 0.4)), d: css(blend(color, WHITE, 0.65)), w: css(NIGHT) }, small ? -2 : -4, small ? -2 : -4);
    ctx.restore();
  },

  /** A car of the coast road, on a very large wheel. */
  carrier(easel, { turn }) {
    const { ctx, light, time } = easel;
    // One dot of the page, in radii of the wheel.
    const dot = 1 / ctx.getTransform().a;
    const size = dot * Math.max(1, Math.round(0.155 / dot));
    ctx.scale(size, size);
    ctx.translate(0, Math.sin(time * 11) > 0.6 ? -dot / size : 0);
    const paint = (color: Rgb, sunny: number) => css(lit(color, light, sunny));
    ctx.translate(5, 3);
    halo(easel, { x: 16, y: -4 }, 9, GOLD, 0.7);
    sprite(ctx, CAR, { a: paint(hex("#e83a7a"), 1), p: css(PINK), g: css(blend(CYAN, NIGHT, 0.35 + 0.3 * light.day)), r: css(hex("#ff4050")), l: css(GOLD), d: css(NIGHT) }, -16, -9);
    // The fore wheel.
    ctx.fillStyle = css(NIGHT);
    ctx.fillRect(7, -3, 6, 6);
    ctx.fillStyle = css(CYAN);
    for (const [x, y] of Math.floor(turn * 12) & 1 ? [[8, -1], [11, 0]] : [[9, -2], [10, 1]]) ctx.fillRect(x, y, 1, 1);
  },

  /** The road, that goes by as the wheel rolls. */
  wake({ ctx, light }, { turn }) {
    // From one end of the picture to the other, however wide it is.
    ctx.fillStyle = css(blend(light.sea, NIGHT, 0.6));
    ctx.fillRect(-60, 0.98, 120, 0.72);
    ctx.fillStyle = css(CYAN);
    for (const y of [0.98, 1.65]) ctx.fillRect(-60, y, 120, 0.05);
    ctx.fillStyle = css(PINK);
    for (let dash = 0; dash < 86; dash++) ctx.fillRect(dash * 1.4 - 60 - mod(turn * 2 * Math.PI, 1.4), 1.3, 0.7, 0.08);
  }
};
