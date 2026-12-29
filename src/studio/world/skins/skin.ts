import type { Random } from "../../../generation/random";
import type { Rgb } from "../color";
import type { Easel, Relief } from "../easel";
import type { Light } from "../lights";

/** A hill as it stands now, while everything about it may still be moving. */
export type Mound = {
  /** Always the same for the same bar in sight, to draw it the same way at each image. */
  name: string;
  /** The step of its middle, its height and its silhouette. */
  step: number;
  height: number;
  relief: Relief;
  /** Hue of its chord, before any light falls on it. */
  color: Rgb;
  /** 1 when its chord is home. */
  home: number;
  tension: number;
};

/** A note as it looks now: how strongly it sounds, and whether the tide has woken it. */
export type Spark = {
  step: number;
  length: number;
  /** Place among the notes of its part, from 0 for the lowest to 1. */
  pitch: number;
  color: Rgb;
  glow: number;
  awake: number;
};

/** How a world shows what a piece is made of. */
export type Skin = {
  /** Pixels of the page in a dot, for a world that shows its dots. */
  dot?: number;
  /** What the light becomes in its air. */
  air?: (light: Light) => Light;
  /** What hangs in its sky, farther than its sun. */
  heavens?: (easel: Easel) => void;
  /** Its sun, when it is not a plain disc. `pulse` goes from 1 to 0 at each beat. */
  sun?: (easel: Easel, size: number, pulse: number) => void;
  relief: (random: Random) => Relief;
  /** What lies behind the hills. */
  backdrop: (easel: Easel) => void;
  hill: (easel: Easel, mound: Mound) => void;
  /** One note of the cascade, that grows on the land. */
  bloom: (easel: Easel, spark: Spark) => void;
  /** What rises when more parts come in. */
  tide: (easel: Easel) => void;
  /** One note of the bass, under the tide. */
  deep: (easel: Easel, spark: Spark) => void;
  /** One stroke of a drum, on the tide. */
  drop: (easel: Easel, spark: Spark) => void;
  /** One note of a melody: `span` is half its breadth in pixels, `flap` goes from 0 to 1 as its wings beat. */
  flyer: (easel: Easel, color: Rgb, span: number, flap: number) => void;
  /** What carries the wheel, then what stands before it. */
  carrier: (easel: Easel, roll: Roll) => void;
  wake: (easel: Easel, roll: Roll) => void;
};

/** The wheel of the rhythm: everything around it is drawn in radii of it, from its middle. */
export type Roll = {
  /** How far it has rolled, in turns, the way one goes. */
  turn: number;
  /** The step of the music, 0 in silence. */
  now: number;
};
