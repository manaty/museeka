import { grooveIn } from "./inspire";
import { melodyOf } from "./melody";
import { CYMBAL, perform, type Performance } from "./perform";
import { fit, layersOf, type Block, type Cell, type Piece, type Wheel } from "./piece";
import { barOf, beatOf, type Meter } from "./rhythm";
import type { Chord, Mode } from "./theory";
import type { ThemeNote } from "./theme";
import { during } from "./tide";
import type { PartId } from "./voices";

/** The same music with every part always there, for a game to choose what is heard. What would only repeat is left out. */
export function layered(piece: Piece): Piece {
  const level = layersOf(piece).length;
  const same = (a: Block, b?: Block) => a.section === b?.section && (a.mode ?? piece.mode) === (b.mode ?? piece.mode);
  const order = piece.tide.filter((block, index, all) => !same(block, all[index - 1]));
  // The last passage leads back to the first.
  if (order.length > 1 && same(order[0], order[order.length - 1])) order.pop();
  const lap = order.findIndex((_, size) => size > 0 && order.length % size === 0 && order.every((block, index) => same(block, order[index % size])));
  return { ...piece, tide: (lap > 0 ? order.slice(0, lap) : order).map((block) => ({ ...block, level })) };
}

const wheel = (rings: Partial<Wheel>): Wheel => ({ cascade: [], chords: [], bass: [], low: [], bright: [], grain: [], wood: [], ...rings });

/** A piece that stops instead of starting again: one more bar, where everyone comes home and rests. */
export function withEnd(piece: Piece): Performance {
  const { sounds, length, vocals } = perform(piece);
  const bar = barOf(piece.meter);
  const { section, level } = piece.tide[piece.tide.length - 1];
  const dusk = during(piece, piece.tide.length - 1);
  const last = piece.sections[section];
  const sung = melodyOf(dusk, last).at(-1)?.step ?? 0;
  const rest = fit({
    ...dusk,
    counter: "thread",
    wheel: wheel({ cascade: [0, 1, 2, 3, 4, 5, 6, 7], chords: [1], bass: [0], low: [1] }),
    sections: [
      {
        chords: [last.chords[last.chords.length - 1], { degree: 0 }],
        span: 1,
        theme: [{ at: 0, length: bar, step: sung > 3 ? 7 : 0 }],
        path: [{ shift: 0 }, { shift: 0 }]
      }
    ],
    tide: [{ section: 0, level }]
  });
  // Those who had nothing to play until now stay silent.
  const band = new Set(sounds.map(({ part }) => part));
  const end = perform(rest).sounds.filter(({ part, at }) => at >= bar && band.has(part));
  if (end.some(({ part }) => part === "drums")) end.unshift({ part: "drums", at: bar, length: bar, midi: CYMBAL, velocity: 0.6, nudge: 0 });
  return { ...(vocals ? { vocals } : {}), sounds: [...sounds, ...end.map((sound) => ({ ...sound, at: sound.at - bar + length }))], length: length + bar };
}

// ─── Cues ────────────────────────────────────────────────────────────────

/** Short signals drawn from the theme, for the moments of a game that music has to underline. */
export const CUES = ["treasure", "victory", "defeat", "alarm"] as const;
export type CueId = (typeof CUES)[number];

type Cue = {
  mode: Mode;
  /** Seconds a bar lasts. */
  pace: number;
  chords: Chord[];
  theme: (head: ThemeNote[], bar: number) => ThemeNote[];
  path: Array<Partial<Cell>>;
  parts: PartId[];
  wheel: (meter: Meter) => Wheel;
  /** Whether it comes to rest, or leaves the next moment to the game. */
  ends: boolean;
};

const lent = (degree: number, root: number): Chord => ({ degree, borrowed: { root, major: true } });
const steady = (bar: number, every: number, lane: number) => Array.from({ length: bar }, (_, step) => (step % every ? null : lane));

const SIGNALS: Record<CueId, Cue> = {
  treasure: {
    mode: "lydian",
    pace: 1.5,
    chords: [{ degree: 0, color: "ninth" }],
    theme: (head) => head,
    path: [{ shift: 4 }],
    parts: ["pad", "cascade", "melody"],
    wheel: (meter) => wheel({ cascade: steady(barOf(meter), 2, 0).map((lane, step) => (lane === null ? null : 1 + (step / 2) % 7)) }),
    ends: true
  },
  victory: {
    mode: "major",
    pace: 1.25,
    // The way home that every hero knows.
    chords: [lent(5, 8), lent(6, 10), { degree: 0 }],
    theme: (head) => head,
    path: [{ shift: 0 }, { shift: 1 }, { shift: 2 }],
    parts: ["pad", "bass", "cascade", "melody", "counter", "drums"],
    wheel: (meter) => grooveIn(meter, "dance"),
    ends: true
  },
  defeat: {
    mode: "minor",
    pace: 2.3,
    chords: [{ degree: 3 }, { degree: 5, color: "seventh" }],
    theme: (head) => head,
    path: [{ mirror: true }, { mirror: true, shift: -2 }],
    parts: ["pad", "bass", "melody", "counter"],
    wheel: () => wheel({ bass: [0] }),
    ends: true
  },
  alarm: {
    mode: "phrygian",
    pace: 1.1,
    chords: [{ degree: 0 }, { degree: 1 }, { degree: 0 }, { degree: 1 }],
    // Its first two notes, over and over.
    theme: (head, bar) => {
      const [first, second = { step: first.step + 1 }] = head.filter(({ step }, index) => step !== head[index - 1]?.step);
      return Array.from({ length: bar / 2 }, (_, index) => ({ at: index * 2, length: 2, step: index % 2 ? second.step : first.step }));
    },
    path: [{ shift: 0 }, { shift: 1 }, { shift: 0 }, { shift: 1 }],
    parts: ["pad", "bass", "melody", "drums"],
    wheel: (meter) => wheel({ chords: steady(barOf(meter), 2, 0), bass: steady(barOf(meter), 2, 0), low: steady(barOf(meter), beatOf(meter), 1), grain: steady(barOf(meter), 1, 0) }),
    ends: false
  }
};

/** A signal played by the same band, in the same key, on the first notes of the theme. */
export function cueOf(piece: Piece, id: CueId): { piece: Piece; performance: Performance } {
  const { mode, pace, chords, theme, path, parts, wheel, ends } = SIGNALS[id];
  const { meter } = piece;
  const bar = barOf(meter);
  const head = piece.sections[0].theme.filter(({ at }) => at < bar);
  const cue = fit({
    ...piece,
    mode,
    tempo: (60 * bar) / beatOf(meter) / pace,
    sections: [
      { chords, span: 1, theme: theme(head.length ? head : [{ at: 0, length: bar, step: 0 }], bar), path: path.map((cell) => ({ shift: 0, ...cell })) }
    ],
    tide: [{ section: 0, level: piece.parts.length }],
    // A band without drums stays without drums. No signal can do without the melody.
    parts: piece.parts.map((part) => ({ ...part, on: parts.includes(part.id) && (part.on || part.id === "melody") })),
    wheel: wheel(meter),
    magnet: id !== "alarm" // which would lose the note that rubs
  });
  return { piece: cue, performance: ends ? withEnd(cue) : perform(cue) };
}
