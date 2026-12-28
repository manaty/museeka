import { mod, MODES } from "../../compose/theory";
import { RINGS, type Piece, type WorldId } from "../../compose/piece";
import { DRUMS } from "../../compose/perform";
import { createSeededRandom } from "../../generation/random";
import { between, mix, type Point } from "../compose/drawing";
import { flight } from "../compose/flight";
import { blend, css, hex, hue, type Rgb } from "./color";
import { chance, HALF, halo, trace, type Easel, type Relief } from "./easel";
import { reach, seen, type Lens } from "./lens";
import { lightBetween, type Light } from "./lights";
import { awake, type Flyer, type Score } from "./score";
import { ocean } from "./skins/ocean";
import type { Mound, Skin, Spark } from "./skins/skin";

const SKINS: Partial<Record<WorldId, Skin>> = { ocean };
const EMBER = hex("#ffd98a");
const WHITE: Rgb = [1, 1, 1];

/** Height of a note over the land, and of the tide when it wakes so many parts. */
export const lift = (step: number) => 1.12 + between(step, -9, 19) * 0.05;
export const flood = (level: number) => 0.01 + level * 0.05;
const lowest = 0.4;

/** How much is left of a change after some time: everything in the land moves at its own pace, none jumps. */
const settle = (seconds: number, pace: number) => (pace <= 0 ? 1 : 1 - Math.exp(-seconds / pace));

type Moving = { height: number; color: Rgb; home: number };

export type View = {
  world: WorldId;
  lens: Lens;
  /** Where the sun sits. */
  sun: Point;
  wheel: { x: number; y: number; radius: number };
};

const stars = (() => {
  const random = createSeededRandom(7);
  return Array.from({ length: 170 }, () => ({ x: random(), y: random() ** 1.3, size: 0.5 + random() * 1.3, pace: 0.6 + random() * 2 }));
})();

/** Paints a piece as a land. */
export class Landscape {
  private readonly ctx: CanvasRenderingContext2D;
  private hills: Moving[] = [];
  private levels: number[] = [];
  private woken: Record<string, number> = {};
  private lights: number[] = [];
  private reliefs = new Map<string, Relief>();
  private width = 0;
  private height = 0;
  private density = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
  }

  resize(width: number, height: number, density: number) {
    [this.width, this.height, this.density] = [width, height, density];
    this.canvas.width = Math.round(width * density);
    this.canvas.height = Math.round(height * density);
  }

  /** Brings what is seen closer to what the piece says. */
  private follow(score: Score, passage: number, seconds: number) {
    const [quick, slow] = [settle(seconds, 0.14), settle(seconds, 0.7)];
    if (this.hills.length !== score.hills.length) this.hills = [];
    score.hills.forEach(({ tension, root, chord }, index) => {
      const goal = { height: mix(lowest, 1, tension), color: hue(root, 0.66, 0.13), home: chord.degree === 0 && !chord.borrowed ? 1 : 0 };
      const hill = this.hills[index];
      if (!hill) this.hills[index] = goal;
      else {
        hill.height = mix(hill.height, goal.height, quick);
        hill.color = blend(hill.color, goal.color, quick);
        hill.home = mix(hill.home, goal.home, quick);
      }
    });
    if (this.levels.length !== score.levels.length) this.levels = score.levels.slice();
    score.levels.forEach((level, index) => (this.levels[index] = mix(this.levels[index], level, quick)));
    const share = MODES.map((mode) => (mode === score.modes[passage] ? 1 : 0));
    this.lights = share.map((goal, index) => mix(this.lights[index] ?? goal, goal, slow));
  }

  private reliefOf(skin: Skin, world: WorldId, name: string): Relief {
    const key = `${world} ${name}`;
    let relief = this.reliefs.get(key);
    if (!relief) this.reliefs.set(key, (relief = skin.relief(chance(key))));
    return relief;
  }

  draw(piece: Piece, score: Score, { world, lens, sun, wheel }: View, now: number | null, clock: number, seconds: number) {
    const { ctx, width, height } = this;
    const skin = SKINS[world] ?? ocean;
    const { bar, total, hills } = score;
    const where = now ?? lens.step;
    const passageAt = (step: number) => {
      const at = mod(step, total);
      return Math.max(0, score.starts.findIndex((start) => start > at) - 1);
    };
    this.follow(score, passageAt(where), seconds);
    const light = lightBetween(this.lights);
    const half = reach(lens, width);
    const count = hills.length;
    const moundAt = (place: number) => {
      const index = mod(place, count);
      return { hill: hills[index], moving: this.hills[index], relief: this.reliefOf(skin, world, hills[index].name), step: (place + 0.5) * bar };
    };
    const land = (step: number) => {
      const place = Math.floor(step / bar);
      let top = 0.03;
      for (const each of [place - 1, place, place + 1]) {
        const { moving, relief, step: middle } = moundAt(each);
        top = Math.max(top, moving.height * relief((step - middle) / (HALF * bar)));
      }
      return top;
    };
    const tide = (step: number) => {
      const at = mod(step, total);
      const passage = passageAt(at);
      const [start, end] = [score.starts[passage], score.starts[passage + 1]];
      const front = bar * 0.5;
      const here = this.levels[passage];
      const toNext = between((at - end + front) / (2 * front), 0, 0.5);
      const toLast = between((start + front - at) / (2 * front), 0, 0.5);
      const [next, last] = [this.levels[mod(passage + 1, this.levels.length)], this.levels[mod(passage - 1, this.levels.length)]];
      const soft = (share: number) => share * share * (3 - 2 * share);
      return flood(here + (next - here) * soft(toNext) + (last - here) * soft(toLast));
    };
    const round = between(lens.curve * width * 0.35, 0, 1);
    const easel: Easel = {
      ctx, width, height, lens, light, sun, bar, land, tide, round,
      time: clock, unit: lens.rise / 100, from: lens.step - half, to: lens.step + half
    };

    ctx.setTransform(this.density, 0, 0, this.density, 0, 0);
    ctx.globalAlpha = 1;
    this.sky(easel, now === null ? 0 : (1 - mod(now, score.beat) / score.beat) ** 2);
    skin.backdrop(easel);

    const [first, last] = [Math.floor(easel.from / bar) - 1, Math.ceil(easel.to / bar) + 1];
    /** How strongly something struck at a step still sounds. */
    const ringing = (at: number, length: number, fade: number) => {
      if (now === null) return 0;
      const since = mod(now - at + total / 2, total) - total / 2;
      if (since < 0) return 0;
      return since < length ? 1 - (since / length) * 0.35 : 0.65 * Math.exp(-(since - length) / fade);
    };
    const wokenIn = (part: Parameters<typeof awake>[1], passage: number) => {
      const key = `${part} ${passage}`;
      const goal = awake(score, part, passage) ? 1 : 0;
      return (this.woken[key] = mix(this.woken[key] ?? goal, goal, settle(seconds, 0.2)));
    };

    // Halos of the chords, then the hills, the furthest first.
    for (let place = first; place <= last; place++) {
      const { hill, moving, step } = moundAt(place);
      const chords = score.bars[mod(place, count)].pad ?? [];
      const glow = Math.max(0, ...chords.map(({ at, length }) => ringing(at, length, 3)));
      const woke = wokenIn("pad", hill.passage);
      const top = seen(lens, step, moving.height * 0.9);
      halo(easel, top, easel.unit * (75 + glow * 45), blend(moving.color, WHITE, 0.35), woke * (0.16 + glow * 0.5));
    }
    for (let place = first; place <= last; place++) {
      const { hill, moving, relief, step } = moundAt(place);
      const mound: Mound = { name: `${world} ${hill.name} ${mod(place, count)}`, step, height: moving.height, relief, color: moving.color, home: moving.home, tension: hill.tension, glow: 0 };
      skin.hill(easel, mound);
    }

    const sparksOf = (part: "cascade" | "bass" | "drums", paint: (easel: Easel, spark: Spark) => void, fade: number) => {
      for (let place = first; place <= last; place++) {
        const index = mod(place, count);
        const sounds = score.bars[index][part] ?? [];
        const woke = wokenIn(part, hills[index].passage);
        const lap = Math.floor(place / count) * total;
        for (const { at, length, midi } of sounds) {
          const drum = part === "drums";
          const pitch = drum ? { [DRUMS.low]: 0, [DRUMS.bright]: 0.45, [DRUMS.wood]: 0.7 }[midi] ?? 1 : between(part === "bass" ? (midi - 28) / 30 : (midi - 45) / 50, 0, 1);
          const color = drum ? blend(EMBER, WHITE, pitch * 0.5) : hue(mod(midi, 12), 0.8, 0.14);
          paint(easel, { step: at + lap, length, pitch, color, glow: ringing(at, drum ? 0.4 : length, fade) * woke, awake: woke });
        }
      }
    };
    sparksOf("cascade", skin.bloom, 3);
    skin.tide(easel);
    sparksOf("bass", skin.deep, 4);
    sparksOf("drums", skin.drop, 2.5);

    this.flight(easel, skin, score.counter, 0.62, (note) => wokenIn("counter", note.passage), ringing, total);
    this.flight(easel, skin, score.melody, 1, (note) => wokenIn("melody", note.passage), ringing, total);
    if (now !== null) this.firefly(easel, score, now, passageAt);
    this.wheel(easel, skin, piece, score, wheel, now ?? 0);
  }

  private sky({ ctx, width, height, light, sun, lens, time, round }: Easel, pulse: number) {
    const horizon = mix(Math.min(height, lens.y), height * 1.7, round);
    const air = ctx.createLinearGradient(0, 0, 0, horizon);
    air.addColorStop(0, css(light.top));
    air.addColorStop(0.3, css(light.veil));
    air.addColorStop(0.6, css(light.middle));
    air.addColorStop(1, css(light.low));
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, width, height);
    if (light.stars > 0.02) {
      ctx.fillStyle = "#fff";
      for (const { x, y, size, pace } of stars) {
        ctx.globalAlpha = light.stars * (0.55 + 0.45 * Math.sin(time * pace + x * 90));
        ctx.fillRect(x * width, y * Math.min(height, horizon) * mix(0.85, 1, round), size * 1.4, size * 1.4);
      }
      ctx.globalAlpha = 1;
    }
    const size = Math.max(18, Math.min(width, height) * 0.045);
    halo({ ctx }, sun, size * (6 + pulse * 0.8), light.sun, 0.85);
    ctx.fillStyle = css(blend(light.sun, WHITE, 0.35 * light.day));
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, size * (1 + pulse * 0.05), 0, 7);
    ctx.fill();
  }

  private flight(
    easel: Easel, skin: Skin, line: Flyer[], share: number, wokenAt: (note: Flyer) => number,
    ringing: (at: number, length: number, fade: number) => number, total: number
  ) {
    const { ctx, lens, light, unit, from, to } = easel;
    const night = 1 - light.day;
    for (let lap = Math.floor(from / total); lap <= Math.floor(to / total); lap++) {
      const near = line.filter(({ at, length }) => at + lap * total < to && at + length + lap * total > from);
      // The wind that carries each group.
      ctx.lineWidth = Math.max(1, unit * 0.5 * share);
      for (let index = 1; index < near.length; index++) {
        const [a, b] = [near[index - 1], near[index]];
        if (a.cell !== b.cell || a.passage !== b.passage) continue;
        ctx.strokeStyle = css(blend(light.low, WHITE, 0.6), 0.34 * share * mix(0.25, 1, wokenAt(a)));
        ctx.beginPath();
        const soft = (step: number) => {
          const at = (step - a.at) / (b.at - a.at);
          return lift(mix(a.step, b.step, at * at * (3 - 2 * at)));
        };
        trace(easel, a.at + lap * total, b.at + lap * total, 10, (step) => soft(step - lap * total));
        ctx.stroke();
      }
      for (const note of near) {
        const woke = wokenAt(note);
        const glow = ringing(note.at, note.length, 2) * woke;
        const start = note.at + lap * total;
        const point = seen(lens, start, lift(note.step));
        const color = blend(hue(note.pitch, mix(0.6, 0.82, night), 0.16), WHITE, glow * 0.55);
        const span = Math.min(unit * 15, Math.max(unit * 5, note.length * lens.scale * 0.3)) * share;
        ctx.globalAlpha = mix(0.22, 1, woke);
        // How long it lasts.
        const thick = unit * (0.9 + glow * 0.8) * share;
        ctx.fillStyle = css(color, 0.55);
        ctx.beginPath();
        trace(easel, start, start + note.length * 0.92, 6, () => lift(note.step) + thick / lens.rise);
        trace(easel, start + note.length * 0.92, start, 1, () => lift(note.step), true);
        ctx.fill();
        halo(easel, point, span * (1.7 + glow * 1.6), blend(color, WHITE, 0.3), 0.3 + glow * 0.7);
        ctx.save();
        ctx.translate(point.x, point.y);
        skin.flyer(easel, color, span * (1 + glow * 0.25), glow > 0.02 ? 0.5 + 0.5 * Math.sin(easel.time * 14) : 0.4 + 0.25 * Math.sin(easel.time * 1.7 + note.at));
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }

  private guide = 1;
  private firefly(easel: Easel, score: Score, now: number, passageAt: (step: number) => number) {
    const { ctx, lens, unit, land, tide } = easel;
    const goal = awake(score, "melody", passageAt(now)) ? 1 : 0;
    this.guide = mix(this.guide, goal, 0.08);
    const heightAt = (step: number) => {
      const at = mod(step, score.total);
      const passage = passageAt(at);
      const near = score.melody.filter((note) => note.passage === passage);
      const sung = near.length ? lift(flight(near, at)) : 1;
      return mix(Math.max(land(step), tide(step)) + 0.12, sung, this.guide);
    };
    const head = seen(lens, now, heightAt(now));
    const length = Math.min(6, (unit * 55) / lens.scale);
    for (let index = 22; index > 0; index--) {
      const share = 1 - index / 22;
      const step = now - (1 - share) * length;
      halo(easel, seen(lens, step, heightAt(step)), unit * (1.2 + share * 4), EMBER, 0.05 + share * 0.4);
    }
    halo(easel, head, unit * 17, EMBER, 0.85);
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.arc(head.x, head.y, Math.max(3, unit * 1.7), 0, 7);
    ctx.fill();
  }

  private wheel(easel: Easel, skin: Skin, piece: Piece, score: Score, { x, y, radius }: View["wheel"], now: number) {
    const { ctx, light } = easel;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 1 - easel.round;
    ctx.save();
    if (easel.round < 1) skin.carrier(easel, radius, now);
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.rotate((-now / score.bar) * 2 * Math.PI);
    ctx.fillStyle = css(blend(light.top, [0.03, 0.05, 0.14], 0.6), 0.92);
    ctx.strokeStyle = css(blend(EMBER, light.low, 0.4), 0.9);
    ctx.lineWidth = Math.max(1.5, radius * 0.035);
    for (let blade = 0; blade < 12; blade++) {
      const turn = (blade / 12) * 2 * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.sin(turn) * radius * 0.9, -Math.cos(turn) * radius * 0.9);
      ctx.lineTo(Math.sin(turn) * radius * 1.14, -Math.cos(turn) * radius * 1.14);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 7);
    ctx.fill();
    ctx.stroke();
    RINGS.forEach((ring, index) => {
      const at = radius * mix(0.24, 0.88, index / (RINGS.length - 1));
      ctx.strokeStyle = css(light.low, 0.14);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, at, 0, 7);
      ctx.stroke();
      piece.wheel[ring].forEach((lane, step) => {
        if (lane === null) return;
        const turn = (step / score.bar) * 2 * Math.PI;
        const since = mod(now - step, score.bar);
        const glow = Math.max(0, 1 - since / 3);
        ctx.fillStyle = css(blend(hue((index * 5) % 12, 0.8, 0.13), WHITE, glow));
        ctx.beginPath();
        ctx.arc(Math.sin(turn) * at, -Math.cos(turn) * at, radius * (0.036 + glow * 0.03), 0, 7);
        ctx.fill();
      });
    });
    ctx.restore();
    ctx.globalAlpha = 1 - easel.round;
    if (easel.round < 1) skin.wake(easel, radius);
    ctx.restore();
  }
}

export type { Light };
