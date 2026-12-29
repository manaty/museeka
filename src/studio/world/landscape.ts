import { DRUMS } from "../../compose/perform";
import { RINGS, type Piece, type WorldId } from "../../compose/piece";
import { mod, MODES, type Mode } from "../../compose/theory";
import type { PartId } from "../../compose/voices";
import { createSeededRandom } from "../../generation/random";
import { between, mix, RING_HUES, type Point } from "../compose/drawing";
import { flight } from "../compose/flight";
import type { Shot } from "./camera";
import { blend, css, hex, hue, oklch, type Rgb } from "./color";
import { chance, HALF, halo, snap, trace, type Easel, type Relief } from "./easel";
import { placeAt, reach, seen } from "./lens";
import { lightBetween, type Light } from "./lights";
import type { Flyer, Score } from "./score";
import { arcade } from "./skins/arcade";
import { deep } from "./skins/deep";
import { forest } from "./skins/forest";
import { ocean } from "./skins/ocean";
import { peaks } from "./skins/peaks";
import type { Mound, Roll, Skin, Spark } from "./skins/skin";
import { stars as sky } from "./skins/stars";
import { village } from "./skins/village";

const SKINS: Record<WorldId, Skin> = { forest, village, stars: sky, ocean, peaks, deep, arcade };
export const EMBER = hex("#ffd98a");
const WHITE: Rgb = [1, 1, 1];
const RING_COLORS = RINGS.map((ring) => oklch(0.78, 0.13, RING_HUES[ring]));

/** What a light becomes in the air of a world. */
const airOf = (skin: Skin, light: Light): Light => skin.air?.(light) ?? light;
export const lightIn = (world: WorldId, mode: Mode): Light => airOf(SKINS[world], lightBetween(MODES.map((each) => (each === mode ? 1 : 0))));

/** Height of a note over the land. */
export const lift = (step: number) => 1.12 + between(step, -9, 19) * 0.05;
/** Height of a hill, from the most restful chord to the one that wants the most to move on. */
export const tallness = (tension: number) => mix(0.4, 1, tension);
/** Height of the water when it covers so many parts. */
export const flood = (level: number, swell: number) => 0.01 + level * swell;
/** Radius of the sun in a picture. */
export const sunSize = ({ width, height }: { width: number; height: number }) => Math.max(18, Math.min(width, height) * 0.045);

/** How much of a change is done after some time: everything in the land moves at its own pace, nothing jumps. */
export const settle = (seconds: number, pace: number) => 1 - Math.exp(-seconds / pace);

type Moving = { height: number; color: Rgb; home: number };

export type View = {
  world: WorldId;
  shot: Shot;
  /** The passage whose light fills the sky. */
  passage: number;
  /** How present a part is during a passage, from 0 when it is left out to 1. */
  heard: (part: PartId, passage: number) => number;
  /** How far the wheel has rolled, in turns, and how much of it is left to paint while its own drawing covers it. */
  turn: number;
  rolling: number;
  /** Where the firefly sleeps while nothing is heard. */
  place: number;
};

/** Something of the land a finger can point at. */
export type Target =
  | { kind: "sun" | "wheel" | "sky" }
  | { kind: "bird"; bird: Flyer }
  | { kind: "hill"; hill: number }
  | { kind: "water"; passage: number };

/** What a land is made of while one image is painted. */
type Life = {
  skin: Skin;
  world: WorldId;
  score: Score;
  /** How strongly something struck at a step still sounds. */
  ringing: (at: number, length: number, fade: number) => number;
  presence: (part: PartId, passage: number) => number;
};
/** All of it, or only what makes no sound, or only what does. */
type Share = "all" | "asleep" | "sounding";

/** The distance between two steps of a loop, the shorter way round. */
const apart = (from: number, to: number, total: number) => mod(from - to + total / 2, total) - total / 2;

const stars = (() => {
  const random = createSeededRandom(7);
  return Array.from({ length: 170 }, () => ({ x: random(), y: random() ** 1.3, size: 0.5 + random() * 1.3, pace: 0.6 + random() * 2 }));
})();

/** Paints a piece as a land. */
export class Landscape {
  private readonly ctx: CanvasRenderingContext2D;
  /** A small sheet, for the worlds that show their dots. */
  private coarse: CanvasRenderingContext2D | null = null;
  private hills: Moving[] = [];
  private levels: number[] = [];
  private woken = new Map<string, number>();
  private lights: number[] = [];
  private reliefs = new Map<string, Relief>();
  private guide = 1;
  /** A little planet turns in one piece: it is painted on a sheet of its own, only once as long as nothing about it changes. */
  private globe: { ctx: CanvasRenderingContext2D; life: Life; turn: number; signs: number[] } | null = null;
  /** The time it was when the land closed on itself: nothing moves by itself on the sheet. */
  private asleep = 0;
  private width = 0;
  private height = 0;
  private density = 1;
  /** The last picture: whoever writes or points on it needs to know what is where. */
  easel: Easel | null = null;
  private score: Score | null = null;
  private shot: Shot | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
  }

  /** The small sheet, where a dot is so many pixels of the page. */
  private sheet(dot: number): CanvasRenderingContext2D {
    const [wide, high] = [Math.ceil(this.width / dot), Math.ceil(this.height / dot)];
    this.coarse ??= document.createElement("canvas").getContext("2d", { alpha: false })!;
    if (this.coarse.canvas.width !== wide || this.coarse.canvas.height !== high) [this.coarse.canvas.width, this.coarse.canvas.height] = [wide, high];
    this.coarse.setTransform(1 / dot, 0, 0, 1 / dot, 0, 0);
    return this.coarse;
  }

  resize(width: number, height: number, density: number) {
    [this.width, this.height, this.density] = [width, height, density];
  }

  /** The canvas takes its new size right before it is painted: until then, it keeps its last picture. */
  private fit() {
    const [wide, high] = [Math.round(this.width * this.density), Math.round(this.height * this.density)];
    if (this.canvas.width !== wide || this.canvas.height !== high) [this.canvas.width, this.canvas.height] = [wide, high];
  }

  /** What was painted at a point, the nearest to the eye first. */
  under(point: Point): Target {
    const { easel, score, shot } = this;
    if (!easel || !score || !shot) return { kind: "sky" };
    const { lens, unit, bar } = easel;
    const { sun, wheel } = shot;
    const to = ({ x, y }: Point) => Math.hypot(point.x - x, point.y - y);
    if (to(wheel) < wheel.radius * 1.2) return { kind: "wheel" };

    const { step, height } = placeAt(lens, point);
    const near = score.melody.map((bird) => {
      const along = between(apart(step, bird.at, score.total), 0, bird.length * 0.9);
      const start = step - apart(step, bird.at, score.total);
      return { bird, away: to(seen(lens, start + along, lift(bird.step))) + along * 0.01 };
    });
    const closest = near.reduce((best, each) => (each.away < best.away ? each : best), { bird: score.melody[0], away: Infinity });
    // A bird that flies before the sun does not hide it.
    if (to(sun) < Math.min(closest.away, sunSize(easel))) return { kind: "sun" };
    if (closest.away < Math.max(24, unit * 6)) return { kind: "bird", bird: closest.bird };

    const water = easel.tide(step);
    const place = Math.floor(step / bar);
    // Hills on the right are painted over those on the left.
    const hill = [place + 1, place, place - 1].find((each) => height < this.reliefAt(each, step, bar) + this.standing(each, step, bar));
    if (hill !== undefined && height > water - 0.02) return { kind: "hill", hill: mod(hill, score.hills.length) };
    if (height > water) return to(sun) < sunSize(easel) + 20 ? { kind: "sun" } : { kind: "sky" };
    return { kind: "water", passage: this.passageAt(step) };
  }

  private passageAt(step: number): number {
    const { starts, total } = this.score!;
    const at = mod(step, total);
    return Math.max(0, starts.findIndex((start) => start > at) - 1);
  }

  /** Height of one hill at a step. */
  private reliefAt(place: number, step: number, bar: number): number {
    const index = mod(place, this.hills.length);
    return this.hills[index].height * this.shapes[index]((step - (place + 0.5) * bar) / (HALF * bar));
  }
  private shapes: Relief[] = [];
  /** Height of what stands on a hill: a finger that points at a roof means the hill. */
  private standing(place: number, step: number, bar: number): number {
    const away = Math.abs(step - (place + 0.5) * bar) / (HALF * bar);
    return away > 0.9 ? 0 : away < 0.2 ? 0.28 : 0.06;
  }

  /** Brings what is seen closer to what the piece says. */
  private follow(skin: Skin, world: WorldId, score: Score, passage: number, seconds: number) {
    const [quick, slow] = [settle(seconds, 0.14), settle(seconds, 0.7)];
    if (this.hills.length !== score.hills.length) this.hills = [];
    this.shapes = score.hills.map(({ name }) => {
      const key = `${world} ${name}`;
      let relief = this.reliefs.get(key);
      if (!relief) this.reliefs.set(key, (relief = skin.relief(chance(key))));
      return relief;
    });
    score.hills.forEach(({ tension, root, chord }, index) => {
      const goal = { height: tallness(tension), color: hue(root, 0.66, 0.13), home: chord.degree === 0 && !chord.borrowed ? 1 : 0 };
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
    MODES.forEach((mode, index) => {
      const goal = mode === score.modes[passage] ? 1 : 0;
      this.lights[index] = mix(this.lights[index] ?? goal, goal, slow);
    });
  }

  draw(piece: Piece, score: Score, { world, shot, passage, heard, turn, rolling, place: resting }: View, now: number | null, clock: number, seconds: number) {
    this.fit();
    const { width, height } = this;
    const skin = SKINS[world];
    const { lens, sun, swell } = shot;
    const round = between(lens.curve * width * 0.35, 0, 1);
    // A little planet needs finer dots.
    const dot = skin.dot && (round > 0.5 ? skin.dot / 2 : skin.dot);
    const ctx = dot ? this.sheet(dot) : this.ctx;
    const { bar, total, hills } = score;
    [this.score, this.shot] = [score, shot];
    this.follow(skin, world, score, passage, seconds);

    const count = hills.length;
    const land = (step: number) => {
      const place = Math.floor(step / bar);
      return Math.max(0.03, this.reliefAt(place - 1, step, bar), this.reliefAt(place, step, bar), this.reliefAt(place + 1, step, bar));
    };
    const tide = (step: number) => {
      const at = mod(step, total);
      const passage = this.passageAt(at);
      const [start, end] = [score.starts[passage], score.starts[passage + 1]];
      const front = bar * 0.5;
      const soft = (share: number) => share * share * (3 - 2 * share);
      const around = (by: number, near: number) => (this.levels[mod(passage + by, this.levels.length)] - this.levels[passage]) * soft(between(near / (2 * front), 0, 0.5));
      return flood(this.levels[passage] + around(1, at - end + front) + around(-1, start + front - at), swell);
    };
    const half = reach(lens, width);
    const light = lightBetween(this.lights);
    const easel: Easel = {
      ctx, width, height, lens, light: airOf(skin, light), sun, bar, land, tide, round, hair: dot ?? 1,
      time: clock, unit: lens.rise / 100, from: lens.step - half, to: lens.step + half
    };
    // Whoever writes on the picture does it with fine letters, whatever its dots.
    this.easel = { ...easel, ctx: this.ctx };

    this.ctx.setTransform(this.density, 0, 0, this.density, 0, 0);
    ctx.globalAlpha = 1;
    this.sky(easel, skin, now === null ? 0 : (1 - mod(now, score.beat) / score.beat) ** 2);
    skin.backdrop(easel);

    const [first, last] = [Math.floor(easel.from / bar) - 1, Math.ceil(easel.to / bar) + 1];
    /** How strongly something struck at a step still sounds. */
    const ringing = (at: number, length: number, fade: number) => {
      const since = now === null ? -1 : apart(now, at, total);
      if (since < 0) return 0;
      return since < length ? 1 - (since / length) * 0.35 : 0.65 * Math.exp(-(since - length) / fade);
    };
    const pace = settle(seconds, 0.2);
    const presence = (part: PartId, passage: number) => this.woken.get(`${part} ${passage}`) ?? 0;
    for (let passage = 0; passage < score.levels.length; passage++) {
      for (const part of ["pad", "bass", "cascade", "melody", "counter", "drums"] as const) {
        const [key, goal] = [`${part} ${passage}`, heard(part, passage)];
        this.woken.set(key, mix(this.woken.get(key) ?? goal, goal, pace));
      }
    }

    // Halos of the chords, then the hills, from left to right.
    for (let place = first; place <= last; place++) {
      const index = mod(place, count);
      const { height: top, color } = this.hills[index];
      const glow = Math.max(0, ...(score.bars[index].pad ?? []).map(({ at, length }) => ringing(at, length, 3)));
      halo(easel, seen(lens, (place + 0.5) * bar, top * 0.9), easel.unit * (75 + glow * 45), blend(color, WHITE, 0.35), presence("pad", hills[index].passage) * (0.16 + glow * 0.5));
    }
    const life: Life = { skin, world, score, ringing, presence };
    if (shot.bend < 1) {
      this.asleep = clock;
      this.people(easel, life, "all");
    } else this.turn(easel, life, dot ? 2 / dot : Math.max(2, this.density));
    this.firefly(easel, score, now, resting, presence, seconds);
    this.wheel(easel, skin, piece, score, shot, now, turn, rolling);
  }

  /** Everything that lives on the land and over it. */
  private people(easel: Easel, life: Life, share: Share) {
    const { skin, world, score, ringing, presence } = life;
    const { bar, from, to } = easel;
    const { hills, total } = score;
    const count = hills.length;
    if (share !== "sounding") {
      // From left to right, those that can be seen.
      for (let place = Math.ceil(from / bar - 0.5 - HALF); place < to / bar - 0.5 + HALF; place++) {
        const index = mod(place, count);
        const mound: Mound = { ...this.hills[index], name: `${world} ${hills[index].name} ${index}`, step: (place + 0.5) * bar, relief: this.shapes[index], tension: hills[index].tension };
        skin.hill(easel, mound);
      }
    }
    const sparks = (part: "cascade" | "bass" | "drums", paint: Skin["bloom"], fade: number) => {
      // What began a bar before may still last.
      for (let place = Math.floor(from / bar) - 1; place < to / bar; place++) {
        const index = mod(place, count);
        const awake = presence(part, hills[index].passage);
        const lap = Math.floor(place / count) * total;
        for (const { at, length, midi } of score.bars[index][part] ?? []) {
          if (at + lap + length < from || at + lap > to) continue;
          const drum = part === "drums";
          const glow = share === "asleep" ? 0 : ringing(at, drum ? 0.4 : length, fade) * awake;
          if (share === "sounding" && glow < 0.01) continue;
          const pitch = drum ? ({ [DRUMS.low]: 0, [DRUMS.bright]: 0.45, [DRUMS.wood]: 0.7 }[midi] ?? 1) : between(part === "bass" ? (midi - 28) / 30 : (midi - 45) / 50, 0, 1);
          const color = drum ? blend(EMBER, WHITE, pitch * 0.5) : hue(mod(midi, 12), 0.8, 0.14);
          paint(easel, { step: at + lap, length, pitch, color, glow, awake });
        }
      }
    };
    sparks("cascade", skin.bloom, 3);
    if (share !== "sounding") skin.tide(easel);
    sparks("bass", skin.deep, 4);
    sparks("drums", skin.drop, 2.5);
    this.flock(easel, life, "counter", share);
    this.flock(easel, life, "melody", share);
  }

  /** A little planet, as it was painted once, then all that sounds on it now. */
  private turn(easel: Easel, life: Life, finest: number) {
    const { ctx, lens, sun } = easel;
    const radius = 1 / lens.curve;
    const heart = { x: lens.x, y: lens.y + radius };
    const reach = radius + lens.rise * 2.3;
    // Some browsers leave a sheet blank when it is too large.
    const density = Math.min(finest, 3000 / (reach * 2));
    const turn = lens.step * lens.scale * lens.curve;
    /** Half a dot, or a shade of colour, does not show. */
    const signs = [
      density, reach / 100, lens.rise / 100, sun.x / 2000, ...this.lights, ...this.levels, ...this.woken.values(),
      ...this.hills.flatMap(({ height, color, home }) => [height, home, ...color])
    ];
    const old = this.globe;
    const same =
      old && old.life.world === life.world && old.life.score === life.score && old.signs.length === signs.length &&
      old.signs.every((sign, index) => Math.abs(sign - signs[index]) < 0.004);
    // The sun lights one side of each hill: the sheet does not turn far before it is painted again.
    if (!same || Math.abs(old.turn - turn) > 0.1) {
      const sheet = old?.ctx ?? document.createElement("canvas").getContext("2d")!;
      sheet.canvas.width = sheet.canvas.height = Math.ceil(reach * 2 * density);
      sheet.setTransform(density, 0, 0, density, (reach - heart.x) * density, (reach - heart.y) * density);
      this.people({ ...easel, ctx: sheet, time: this.asleep }, life, "asleep");
      this.globe = { ctx: sheet, life, turn, signs };
    }
    const { ctx: sheet, turn: painted } = this.globe!;
    ctx.save();
    ctx.translate(heart.x, heart.y);
    ctx.rotate(painted - turn);
    ctx.drawImage(sheet.canvas, -reach, -reach, reach * 2, reach * 2);
    ctx.restore();
    this.people(easel, life, "sounding");
  }

  private sky(easel: Easel, skin: Skin, pulse: number) {
    const { ctx, width, height, light, sun, lens, time, round, hair } = easel;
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
        ctx.fillRect(snap(x * width, hair), snap(y * Math.min(height, horizon) * mix(0.85, 1, round), hair), Math.max(hair, size * 1.4), Math.max(hair, size * 1.4));
      }
      ctx.globalAlpha = 1;
    }
    skin.heavens?.(easel);
    const size = sunSize({ width, height });
    if (skin.sun) return skin.sun(easel, size, pulse);
    halo({ ctx }, sun, size * (6 + pulse * 0.8), light.sun, 0.85);
    ctx.fillStyle = css(blend(light.sun, WHITE, 0.35 * light.day));
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, size * (1 + pulse * 0.05), 0, 7);
    ctx.fill();
  }

  /** The notes of a melody, that fly in groups. */
  private flock(easel: Easel, { skin, score, ringing, presence }: Life, part: "melody" | "counter", who: Share) {
    const { ctx, lens, light, unit, from, to, hair } = easel;
    const [line, { total }, share] = [score[part], score, part === "melody" ? 1 : 0.62];
    const awake = ({ passage }: Flyer) => presence(part, passage);
    const night = 1 - light.day;
    for (let lap = Math.floor(from / total); lap <= Math.floor(to / total); lap++) {
      const near = line.filter(({ at, length }) => at + lap * total < to && at + length + lap * total > from);
      // The wind that carries each group.
      ctx.lineWidth = Math.max(hair, unit * 0.5 * share);
      for (let index = 1; index < near.length && who !== "sounding"; index++) {
        const [a, b] = [near[index - 1], near[index]];
        if (a.cell !== b.cell || a.passage !== b.passage) continue;
        ctx.strokeStyle = css(blend(light.low, WHITE, 0.6), 0.34 * share * mix(0.25, 1, awake(a)));
        ctx.beginPath();
        const soft = (step: number) => {
          const at = (step - a.at) / (b.at - a.at);
          return lift(mix(a.step, b.step, at * at * (3 - 2 * at)));
        };
        trace(easel, a.at + lap * total, b.at + lap * total, 10, (step) => soft(step - lap * total));
        ctx.stroke();
      }
      for (const note of near) {
        const woke = awake(note);
        const glow = who === "asleep" ? 0 : ringing(note.at, note.length, 2) * woke;
        if (who === "sounding" && glow < 0.01) continue;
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
        ctx.translate(snap(point.x, hair), snap(point.y, hair));
        skin.flyer(easel, color, span * (1 + glow * 0.25), glow > 0.02 ? 0.5 + 0.5 * Math.sin(easel.time * 14) : 0.4 + 0.25 * Math.sin(easel.time * 1.7 + note.at));
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }

  /** What sounds is where the firefly flies: with the melody, or close to the ground when nobody sings. */
  private firefly(easel: Easel, score: Score, now: number | null, resting: number, presence: (part: PartId, passage: number) => number, seconds: number) {
    const { ctx, lens, unit, land, tide } = easel;
    const step = now ?? resting;
    this.guide = mix(this.guide, now === null || presence("melody", this.passageAt(step)) < 0.02 ? 0 : 1, settle(seconds, 0.25));
    const heightAt = (step: number) => {
      const at = mod(step, score.total);
      const passage = this.passageAt(at);
      const near = score.melody.filter((note) => note.passage === passage);
      const low = Math.max(land(step), tide(step)) + 0.09;
      return mix(low, near.length ? lift(flight(near, at)) : low, this.guide);
    };
    const around = lens.step + apart(step, lens.step, score.total);
    const head = seen(lens, around, heightAt(around));
    if (now === null) return halo(easel, head, unit * (9 + 1.5 * Math.sin(easel.time * 2)), EMBER, 0.7);
    const length = Math.min(6, (unit * 55) / lens.scale);
    for (let index = 22; index > 0; index--) {
      const share = 1 - index / 22;
      const behind = around - (1 - share) * length;
      halo(easel, seen(lens, behind, heightAt(behind)), unit * (1.2 + share * 4), EMBER, 0.05 + share * 0.4);
    }
    halo(easel, head, unit * 17, EMBER, 0.85);
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.arc(head.x, head.y, Math.max(3, unit * 1.7, easel.hair), 0, 7);
    ctx.fill();
  }

  /** The rhythm turns once a bar. What sounds is always at the top. */
  private wheel(easel: Easel, skin: Skin, piece: Piece, { bar }: Score, { wheel: { x, y, radius }, bend }: Shot, now: number | null, turn: number, rolling: number) {
    const { light, width, height, round } = easel;
    const roll: Roll = { turn, now: now ?? 0 };
    const hidden = rolling < 0.01 || y - radius * 3.8 > height || x - radius * 4 > width;
    const around = (paint: Skin["carrier"]) => {
      if (hidden || round >= 1) return;
      easel.ctx.save();
      easel.ctx.translate(x, y);
      easel.ctx.scale(radius, radius);
      easel.ctx.globalAlpha = (1 - round) * rolling;
      paint(easel, roll);
      easel.ctx.restore();
    };
    around(skin.carrier);
    if (easel.ctx !== this.ctx) {
      const sheet = easel.ctx.canvas;
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.drawImage(sheet, 0, 0, sheet.width * easel.hair, sheet.height * easel.hair);
      easel = { ...easel, ctx: this.ctx };
    }
    if (hidden) return;
    const { ctx } = easel;
    ctx.save();
    ctx.translate(x, y);
    // Over the land it rolls the way one goes. At the heart of a little planet it shows its other side, and turns with the ground.
    ctx.scale(mix(-1, 1, bend), 1);
    ctx.globalAlpha = rolling;
    ctx.rotate(-turn * 2 * Math.PI);
    ctx.fillStyle = css(blend(light.top, [0.03, 0.05, 0.14], 0.6), 0.92);
    ctx.strokeStyle = css(blend(EMBER, light.low, 0.4), 0.9);
    ctx.lineWidth = Math.max(1.5, radius * 0.035);
    for (let blade = 0; blade < 12; blade++) {
      const angle = (blade / 12) * 2 * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.sin(angle) * radius * 0.9, -Math.cos(angle) * radius * 0.9);
      ctx.lineTo(Math.sin(angle) * radius * 1.14, -Math.cos(angle) * radius * 1.14);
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
        const angle = (step / bar) * 2 * Math.PI;
        const glow = now === null ? 0 : Math.max(0, 1 - mod(now - step, bar) / 3);
        ctx.fillStyle = css(blend(RING_COLORS[index], WHITE, glow));
        ctx.beginPath();
        ctx.arc(Math.sin(angle) * at, -Math.cos(angle) * at, radius * (0.036 + glow * 0.03), 0, 7);
        ctx.fill();
      });
    });
    ctx.restore();
    around(skin.wake);
  }
}
