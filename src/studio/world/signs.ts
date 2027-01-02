import type { Gesture } from "../../compose/advice";
import { cellSize, layersOf, type Piece } from "../../compose/piece";
import { pitchName, chordName, climb, inChord, mod, MODES, scaleUnder, STEPS, stepName } from "../../compose/theory";
import { HIGHEST, LOWEST } from "../../compose/theme";
import { during } from "../../compose/tide";
import { locale } from "../../ui/i18n";
import { between, mix, roomIn, type Point } from "../compose/drawing";
import { describe } from "../compose/telling";
import { words } from "../compose/words";
import { courseIn, type Frame, type Shot } from "./camera";
import { css, hex, hue, type Rgb } from "./color";
import { trace, type Easel } from "./easel";
import { calls, rhythmsOf, type Grip } from "./hands";
import { EMBER, flood, lift, sunSize, tallness } from "./landscape";
import { placeAt, seen } from "./lens";
import { ladderOf, type Flyer, type Score } from "./score";

const INK = hex("#fff6e6");
const NIGHT = hex("#0b1230");
/** Pixels between two rungs beside a hill: what a finger moves to change its chord. */
export const RUNG = 18;

/** What there is to say about a picture. */
export type Scene = {
  easel: Easel;
  showNames?: boolean;
  /** The part of the page nothing covers. */
  frame: Frame;
  piece: Piece;
  score: Score;
  shot: Shot;
  gesture: Gesture | null;
  passage: number;
  chosen: number;
  /** The appearance of the theme being written apart from the others. */
  cell: number | null;
  /** What a hand holds, or the keyboard, or what a mouse is over. */
  grip: Grip | null;
  /** Whether it is about to change, rather than only shown. */
  held: boolean;
  /** Where the hand came down, if there is one. */
  hand: Point | null;
  /** The step under what points at the grip, or else the one the eye is on: around a short loop, the same thing may be seen twice. */
  near: number;
};

/** `within` is the width of the page a centered text must not leave. */
type Hand = { size?: number; color?: Rgb; alpha?: number; align?: CanvasTextAlign; weight?: number; within?: number };

let family = "";
/** Letters that stay readable whatever lies behind them. */
function write({ ctx }: Easel, text: string, { x, y }: Point, { size = 14, color = INK, alpha = 1, align = "center", weight = 500, within }: Hand = {}) {
  family ||= getComputedStyle(document.body).fontFamily || "sans-serif";
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`;
  if (within) {
    const half = ctx.measureText(text).width / 2 + 10;
    x = Math.max(half, Math.min(within - half, x));
  }
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.3;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = css(NIGHT, 0.6);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = css(color);
  ctx.fillText(text, x, y);
  ctx.restore();
}

function dot({ ctx }: Easel, { x, y }: Point, radius: number, color: Rgb, alpha: number) {
  ctx.fillStyle = css(color, alpha);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 7);
  ctx.fill();
}

function ring({ ctx }: Easel, { x, y }: Point, radius: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 7);
  ctx.stroke();
}

function line({ ctx }: Easel, from: Point, to: Point, width: number, color: string, dashes: number[] = []) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.setLineDash(dashes);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

/** The same place on the lap nearest to another: the one the eye is on, or the one under a hand. */
export const beside = (near: number, step: number, total: number) => step + Math.round((near - step) / total) * total;

/** Where the top of a hill is seen, or the water that covers it. */
export function summitOf({ shot, score, piece }: Pick<Scene, "shot" | "score" | "piece">, index: number, near = shot.lens.step): Point {
  const { at, tension, passage } = score.hills[index];
  const top = Math.max(tallness(tension), flood(piece.tide[passage].level, shot.swell));
  return seen(shot.lens, beside(near, at + score.bar / 2, score.total), top);
}

const hillOf = ({ score }: Scene, passage: number, bar: number) => score.starts[passage] / score.bar + bar;

/** What is written over a land while someone works on it. */
export class Signs {
  private readonly strengths = new Map<string, number>();
  /** The hill whose ladder shows, and goes on showing while it fades, and a step near it. */
  private climbed = { index: -1, near: 0 };
  /** How much of a change is done at this image. */
  private share = 1;

  draw(scene: Scene, share: number) {
    this.share = share;
    this.seats(scene);
    this.chords(scene);
    this.heights(scene);
    this.note(scene);
    this.groups(scene);
    this.poles(scene);
    this.rhythm(scene);
  }

  /** How strongly a sign shows: each comes and goes by itself. */
  private shade(name: string, wanted: boolean): number {
    const strength = mix(this.strengths.get(name) ?? 0, wanted ? 1 : 0, this.share);
    this.strengths.set(name, strength);
    return strength < 0.02 ? 0 : strength;
  }

  /** The seats of the sun: a name for each light, from the brightest to the darkest, and the two ends of its course. */
  private seats({ easel, frame, piece, gesture, passage, grip, held }: Scene) {
    const alpha = this.shade("seats", gesture === "light" || (held && grip?.kind === "sun"));
    if (grip?.kind === "sun" && !held) ring(easel, easel.sun, sunSize(easel) + 8, css(INK, 0.7));
    if (!alpha) return;
    const { sun } = easel;
    const { left } = roomIn(frame.width, frame.height);
    const { west, east, high, low } = courseIn(frame, gesture !== null);
    const { mode } = during(piece, passage);
    MODES.forEach((id, index) => {
      const y = mix(high, low, index / (MODES.length - 1));
      const here = id === mode;
      dot(easel, { x: left + 4, y }, here ? 5 : 3.5, here ? EMBER : INK, alpha * (here ? 1 : 0.7));
      write(easel, words.light.modes[id][0], { x: left + 16, y }, { size: here ? 18 : 14, color: here ? EMBER : INK, weight: here ? 650 : 500, align: "left", alpha });
    });
    line(easel, { x: west, y: sun.y }, { x: east, y: sun.y }, 1.5, css(INK, alpha * 0.5), [1, 7]);
    if (sun.x - west > 70) write(easel, words.light.slow, { x: west, y: sun.y - 14 }, { size: 13, align: "left", alpha: alpha * 0.85 });
    if (east - sun.x > 70) write(easel, words.light.fast, { x: east, y: sun.y - 14 }, { size: 13, align: "right", alpha: alpha * 0.85 });
    write(easel, `${piece.tempo}`, { x: sun.x, y: sun.y + sunSize(easel) + 16 }, { weight: 600, alpha });
  }

  /** The chords over their hills, and beside the chosen one all those it may stand for. */
  private chords(scene: Scene) {
    const { easel, frame, piece, score, shot, gesture, passage, chosen, grip, held } = scene;
    const closer = gesture === "journey";
    const naming = this.shade("chords", closer);
    const pointed = grip?.kind === "hill" ? hillOf(scene, grip.passage, grip.bar) : -1;
    if (pointed >= 0 && (held || closer)) this.climbed = { index: pointed, near: scene.near };
    else if (closer) this.climbed = { index: hillOf(scene, passage, chosen), near: shot.lens.step };
    const { index: climbed, near } = this.climbed;
    const picked = closer || (pointed >= 0 && held);
    const summit = score.hills[climbed] ? summitOf(scene, climbed, near).x : -1;
    const climbing = this.shade("ladder", picked && summit > 0 && summit < frame.width);
    const foot = this.footOf(summit, frame);
    if (naming) {
      const lit = during(piece, passage);
      score.hills.forEach((hill, index) => {
        if (hill.passage !== passage) return;
        const { x, y } = summitOf(scene, index);
        if (x === summit && climbing > 0.5) return;
        // A name gives way to the ladder that would cover it.
        const covered = Math.abs(x - foot.x - foot.side * 24) < 46 ? climbing : 0;
        write(easel, chordName(lit, hill.chord, locale), { x, y: y - 16 }, { size: 16, weight: 650, alpha: naming * (1 - covered) });
      });
    }
    if (pointed >= 0) this.crest(scene, pointed, scene.near, held ? 0.95 : 0.6);
    else if (climbing) this.crest(scene, climbed, near, climbing * 0.95);
    if (climbing) this.ladder(scene, climbed, near, climbing);
  }

  /** The top of a hill, underlined. */
  private crest({ easel, score }: Scene, index: number, near: number, alpha: number) {
    const { ctx, bar, land, tide } = easel;
    const start = beside(near, score.hills[index].at + bar / 2, score.total) - bar / 2;
    ctx.strokeStyle = css(EMBER, alpha);
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    trace(easel, start, start + bar, 30, (step) => Math.max(land(step), tide(step)));
    ctx.stroke();
  }

  /** Where a ladder stands beside its hill, and on which side of it. */
  private footOf(summit: number, { width }: Frame): { x: number; side: 1 | -1 } {
    const side = summit > width - 100 ? -1 : 1;
    return { x: summit + side * 30, side };
  }

  /** From the most restful chord to the one that wants the most to move on. Those the hill before is drawn to have a spark. */
  private ladder(scene: Scene, index: number, near: number, alpha: number) {
    const { easel, piece, score, frame } = scene;
    const { passage, bar, chord } = score.hills[index];
    const lit = during(piece, passage);
    const summit = summitOf(scene, index, near);
    const { x, side } = this.footOf(summit.x, frame);
    const { top, bottom } = roomIn(frame.width, frame.height);
    const { rungs, at } = ladderOf(lit.mode, chord);
    rungs.forEach((each, rung) => {
      const here = rung === at;
      const y = summit.y + (at - rung) * RUNG;
      if (!here && (y < top || y > bottom)) return;
      const strength = alpha * between(1.2 - Math.abs(rung - at) * 0.12, 0.25, 1);
      if (!here && calls(piece, passage, bar, each)) dot(easel, { x: x - side * 9, y }, 3, EMBER, strength);
      write(easel, chordName(lit, here ? chord : each, locale), { x, y }, { size: here ? 20 : 14, weight: here ? 700 : 500, color: here ? EMBER : INK, align: side > 0 ? "left" : "right", alpha: strength });
    });
  }

  /** The heights a theme is drawn on. Those of each chord are lit over its bar. */
  private heights({ easel, showNames, piece, score, shot, gesture, passage, cell }: Scene) {
    const alpha = this.shade("heights", gesture === "theme");
    if (!alpha) return;
    const lit = during(piece, passage);
    const section = piece.sections[piece.tide[passage].section];
    const size = cellSize(piece, section);
    const first = (cell ?? 0) * size;
    const spacing = shot.lens.rise * (lift(1) - lift(0));
    const crowded = spacing < 13;
    for (let bar = 0; bar < size / score.bar; bar++) {
      const chord = section.chords[first / score.bar + bar];
      const scale = scaleUnder(lit.mode, chord);
      const from = beside(shot.lens.step, score.starts[passage] + first, score.total) + bar * score.bar;
      for (let step = LOWEST; step <= HIGHEST; step++) {
        const home = mod(step, STEPS) === 0;
        const holds = inChord(lit.mode, chord, step);
        const [start, end] = [seen(shot.lens, from, lift(step)), seen(shot.lens, from + score.bar, lift(step))];
        const color = hue(mod(lit.tonic + climb(scale, step), 12), 0.88, holds ? 0.12 : 0.04);
        line(easel, { x: start.x + 6, y: start.y }, { x: end.x - 6, y: end.y }, home ? 2.5 : holds ? 1.6 : 1, css(color, alpha * (holds ? 0.6 : 0.22)));
        // Halfway between the edge and the first note, as many names as fit above one another: at least that of home.
        const beside = [1, STEPS - 1].includes(mod(step, STEPS));
        if (showNames === false || bar > 0 || (crowded && !home && (!holds || beside || spacing < 7))) continue;
        write(easel, stepName(lit, step, locale), { x: Math.max(24, start.x / 2), y: start.y }, { size: 12, color: home ? EMBER : INK, weight: home ? 700 : 500, alpha: alpha * (home || holds ? 1 : 0.65) });
      }
    }
  }

  /** The note a hand holds, or the last one written. */
  private note({ easel, showNames, piece, score, shot, gesture, passage, chosen, cell, grip, held, near }: Scene) {
    const written = (index: number, apart: number | null) => (bird: Flyer) => bird.passage === passage && bird.cell === (apart ?? 0) && bird.note === index;
    const same = ({ passage, cell, note }: Flyer) => (bird: Flyer) => bird.passage === passage && bird.cell === cell && bird.note === note;
    const wanted = grip?.kind === "bird" ? same(grip.bird) : grip?.kind === "note" ? written(grip.index, grip.apart) : gesture === "theme" ? written(chosen, cell) : null;
    const bird = wanted && score.melody.find(wanted);
    if (!bird) return;
    const { x, y } = seen(shot.lens, beside(grip?.kind === "bird" ? near : shot.lens.step, bird.at, score.total), lift(bird.step));
    const radius = between(easel.unit * 6, 15, 30);
    ring(easel, { x, y }, radius, css(EMBER, 0.95));
    if (showNames !== false && (held || gesture === "theme")) write(easel, pitchName(during(piece, bird.passage), bird.pitch, locale), { x, y: y - radius - 14 }, { size: 18, weight: 700, color: EMBER });
  }

  /** What each group of birds does to the theme. */
  private groups({ easel, frame, piece, score, shot, gesture, passage, chosen }: Scene) {
    const alpha = this.shade("groups", gesture === "stars");
    if (!alpha) return;
    const section = piece.sections[piece.tide[passage].section];
    const size = cellSize(piece, section);
    section.path.forEach((each, index) => {
      const steps = score.melody.filter((bird) => bird.passage === passage && bird.cell === index).map(({ step }) => step);
      const middle = beside(shot.lens.step, score.starts[passage] + (index + 0.5) * size, score.total);
      const { x, y } = seen(shot.lens, middle, lift(Math.min(3, ...steps)));
      if (x < 0 || x > frame.width) return;
      const here = index === chosen;
      const name = frame.width < 600 && !here ? `${index + 1}` : `${index + 1}. ${describe(each)}`;
      write(easel, name, { x, y: y + 26 }, { size: here ? 17 : 14, weight: here ? 700 : 500, color: here ? EMBER : INK, alpha, within: frame.width });
    });
  }

  /** Poles that measure the water, with one mark for each part it can wake. */
  private poles({ easel, frame, piece, score, shot, gesture, chosen, grip, held, hand, near }: Scene) {
    const closer = gesture === "tide";
    const alpha = this.shade("poles", closer || (held && grip?.kind === "water"));
    if (!alpha) return;
    const active = grip?.kind === "water" ? grip.passage : closer ? chosen : -1;
    const layers = layersOf(piece);
    const size = frame.width < 600 ? 12 : 14;
    const room = roomIn(frame.width, frame.height);
    piece.tide.forEach(({ level, section }, passage) => {
      const here = passage === active;
      if (!closer && !here) return;
      const half = (score.starts[passage + 1] - score.starts[passage]) / 2;
      const middle = beside(here && grip?.kind === "water" ? near : shot.lens.step, score.starts[passage] + half, score.total);
      const [start, end] = [middle - half, middle + half];
      // The one that changes stands beside the hand.
      const wanted = here && hand ? placeAt(shot.lens, { x: hand.x + (hand.x > frame.width - 170 ? -130 : 40), y: hand.y }).step : easel.from + 60 / shot.lens.scale;
      const step = Math.min(Math.max(wanted, start + score.bar * 0.3), end - score.bar * 0.3);
      const at = (parts: number) => seen(shot.lens, step, flood(parts, shot.swell));
      const [bottom, top] = [at(0), at(layers.length)];
      const strength = alpha * (here ? 1 : 0.75);
      // Names need more room than the marks of a low tide, and stay clear of the player.
      const gap = Math.max((bottom.y - top.y) / layers.length, size + 4);
      const foot = between((bottom.y + top.y + gap * layers.length) / 2, room.top + gap * layers.length, room.bottom);
      line(easel, bottom, top, 9, css(NIGHT, strength * 0.5));
      layers.forEach(({ id }, index) => {
        const under = index < level;
        const [low, high] = [at(index), at(index + 1)];
        line(easel, { x: low.x, y: low.y - 3 }, { x: high.x, y: high.y + 3 }, 4, css(under ? EMBER : INK, strength * (under ? 1 : 0.5)));
        if (!here) return;
        write(easel, words.tide.parts[id], { x: low.x + 12, y: foot - (index + 0.5) * gap }, { size, align: "left", weight: under ? 650 : 500, alpha: strength * (under ? 1 : 0.6) });
      });
      if (!closer) return;
      const { x, y } = seen(shot.lens, middle, lift(12));
      write(easel, "ABC"[section], { x, y: Math.max(y, room.top + 12) }, { size: 20, weight: 650, color: here ? EMBER : INK, alpha: alpha * 0.9 });
    });
  }

  /** The name of the rhythm that rolls. */
  private rhythm({ easel, piece, shot, grip, held }: Scene) {
    const { x, y, radius } = shot.wheel;
    if (grip?.kind === "wheel" && !held) ring(easel, shot.wheel, radius * 1.2, css(INK, 0.7));
    const alpha = this.shade("rhythm", held && grip?.kind === "wheel");
    if (!alpha) return;
    const { list, at } = rhythmsOf(piece);
    write(easel, words.land.rhythm(list[at].id), { x: Math.min(x, easel.width - 80), y: y - radius * 1.45 }, { size: 20, weight: 700, color: EMBER, alpha });
  }
}
