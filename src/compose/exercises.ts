import type { Gesture } from "./advice";
import { dress, openingOf, outfitOf, readChords, type GenreId } from "./genres";
import { readRing, readTheme, tide } from "./notation";
import { editSection, fit, layersOf, type Piece, type Ring, type RingId } from "./piece";
import { barOf, beatOf } from "./rhythm";
import { natural, sameChord, type Chord, type Mode } from "./theory";
import type { ThemeNote } from "./theme";

/** What to do with one's own hands at each stop of the river. */
export type Exercise = {
  /** The drawing it takes place in. */
  gesture: Gesture;
  /** The genre as it is played. */
  model: Piece;
  /** The same without what makes it that genre. */
  start: Piece;
  /** What has to be true of the piece once it is found again. */
  goals: Record<string, (piece: Piece) => boolean>;
};

/** Steps where a ring strikes. */
const laid = (ring: Ring) => ring.flatMap((lane, step) => (lane === null ? [] : [step]));
/** Whether a ring strikes there, and nowhere else. */
const falls = (ring: Ring, ...steps: number[]) => laid(ring).join() === steps.join();
/** Whether the strikes of a ring cut the circle in equal parts, wherever they start. */
const cuts = (ring: Ring, parts: number) => {
  const steps = laid(ring);
  return steps.length === parts && steps.every((step, index) => step - steps[0] === (index * ring.length) / parts);
};
/** The same music, with some rings laid otherwise. */
const wheel = (rings: Partial<Record<RingId, string>>) => (piece: Piece): Piece =>
  fit({ ...piece, wheel: { ...piece.wheel, ...Object.fromEntries(Object.entries(rings).map(([id, text]) => [id, readRing(text)])) } });
const line = (theme: string) => (piece: Piece): Piece => editSection(piece, 0, () => ({ theme: readTheme(theme) }));

const themeOf = ({ sections: [{ theme }] }: Piece) => theme;
/** Notes that begin between two beats and still sound on the next one. */
const syncopes = ({ meter, ...piece }: Piece) => {
  const beat = beatOf(meter);
  return piece.sections[0].theme.filter(({ at, length }) => at % beat !== 0 && at + length > Math.ceil(at / beat) * beat).length;
};
const gaps = (theme: ThemeNote[]) => theme.slice(1).map(({ step }, index) => Math.abs(step - theme[index].step));

/** Four notes in the order of Domenico Alberti: the lowest, the highest, the one between them, the highest again. */
const alberti = ({ wheel: { cascade } }: Piece, from: number) => {
  const [low, high, middle, again] = [0, 2, 4, 6].map((step) => cascade[from + step]);
  return low !== null && high !== null && middle !== null && low < middle && middle < high && high === again;
};

/** Whether a chord is the one a figure stands for, whatever colour it wears. */
const isOn = (mode: Mode, figure: string, chord: Chord) => sameChord(natural(mode, chord), readChords(mode, figure)[0]);

/** The second line of the tune goes down one step at a time: one figure, said four times, always a step lower. */
const stairs = (...shifts: number[]) => (piece: Piece): Piece => {
  const own = ["8:0 2:0 2:1 2:2 2:3", "8:4 8:4", "6:5 2:6 4:7 4:5", "12:4 4:4"].map((figure) => ({ shift: 0, own: readTheme(figure) }));
  return editSection(piece, 0, () => ({ span: 1, theme: readTheme("4:3 2:5 2:4 4:3 4:3"), path: [...own, ...shifts.map((shift) => ({ shift }))] }));
};
const lastShifts = ({ sections: [{ path }] }: Piece) => path.slice(4).map(({ shift }) => shift);

/** Two bars at a time, with the drums at the bottom of the water, where they stay when everyone else has left. */
const looping = (piece: Piece): Piece => {
  const [{ chords, theme, path }] = piece.sections;
  const order = ["drums", "bass", "pad", "melody", "cascade", "counter"] as const;
  return {
    ...piece,
    parts: order.map((id) => piece.parts.find((part) => part.id === id)!),
    sections: [0, 2].map((from) => {
      const [{ own = theme, ...first }, second] = path.slice(from, from + 2);
      return { chords: chords.slice(from, from + 2), span: 1, theme: own, path: [first, second] };
    })
  };
};
const flooded = (...levels: number[]) => (piece: Piece): Piece => fit({ ...piece, tide: tide(...levels.map((level, index): [number, number] => [index % 2, level])) });
const levels = ({ tide }: Piece) => tide.map(({ level }) => level);
/** The first of two passages in a row that only keep the drums, or -1. */
const looped = (piece: Piece) => levels(piece).findIndex((level, index, all) => level === 1 && all[index + 1] === 1);

type Draft = Omit<Exercise, "model" | "start"> & {
  /** What makes the model, when it is not the genre as it is. A tune written by hand is better heard without its second part. */
  model?: (piece: Piece) => Piece;
  start: (piece: Piece) => Piece;
};

const DRAFTS: Record<GenreId, Draft> = {
  chant: {
    gesture: "theme",
    model: openingOf,
    start: line("4:0 4:0 4:4 4:4 4:5 4:5 8:4"),
    goals: {
      walk: (piece) => themeOf(piece).length >= 6 && gaps(themeOf(piece)).every((gap) => gap <= 1),
      arch(piece) {
        const steps = themeOf(piece).map(({ step }) => step);
        const top = Math.max(...steps);
        return steps[0] < top && steps[steps.length - 1] < top;
      }
    }
  },

  ewe: {
    gesture: "wheel",
    start: wheel({ low: "", bright: "" }),
    goals: {
      two: ({ wheel }) => cuts(wheel.low, 2),
      three: ({ wheel }) => cuts(wheel.bright, 3)
    }
  },

  baroque: {
    gesture: "stars",
    model: (piece) => stairs(0, -1, -2, -3)(openingOf(piece)),
    start: stairs(0, 0, 0, 0),
    goals: {
      down: (piece) => lastShifts(piece).every((shift, index, all) => index === 0 || shift < all[index - 1]),
      even: (piece) => lastShifts(piece).every((shift, index, all) => index === 0 || shift === all[index - 1] - 1)
    }
  },

  classical: {
    gesture: "wheel",
    start: wheel({ cascade: "3.3.3.3.3.3.3.3." }),
    goals: {
      figure: (piece) => alberti(piece, 0) || alberti(piece, 8),
      again: (piece) => alberti(piece, 0) && alberti(piece, 8)
    }
  },

  waltz: {
    gesture: "wheel",
    start: wheel({ bass: "0...0...0...", chords: "x...x...x...", low: "X...X...X..." }),
    goals: {
      one: ({ wheel }) => falls(wheel.low, 0) && falls(wheel.bass, 0),
      two: ({ wheel }) => falls(wheel.chords, 4, 8)
    }
  },

  ragtime: {
    gesture: "theme",
    model: openingOf,
    start: line("4:0 4:0 4:2 4:2 4:4 4:4 4:5 4:4"),
    goals: {
      early: (piece) => syncopes(piece) >= 1,
      ragged: (piece) => syncopes(piece) >= 3
    }
  },

  blues: {
    gesture: "journey",
    start: (piece) => [1, 2].reduce((changed, section) => editSection(changed, section, ({ chords }) => ({ chords: chords.map(() => piece.sections[0].chords[0]) })), piece),
    goals: {
      four: ({ mode, sections: [, { chords }] }) => isOn(mode, "IV", chords[0]),
      five: ({ mode, sections: [, , { chords }] }) => isOn(mode, "V", chords[0]),
      home: ({ mode, sections }) => sections.slice(1).every(({ chords }) => isOn(mode, "I", chords[2]))
    }
  },

  swing: {
    gesture: "wheel",
    start: (piece) => wheel({ bass: "0.......0......." })({ ...piece, swing: undefined }),
    goals: {
      lean: ({ swing }) => swing?.size === 2 && swing.late >= 0.3,
      walk: ({ wheel }) => falls(wheel.bass, 0, 4, 8, 12)
    }
  },

  rock: {
    gesture: "wheel",
    start: wheel({ bright: "X.......X.......", bass: "0.......0......." }),
    goals: {
      back: ({ wheel }) => falls(wheel.bright, 4, 12),
      drive: ({ wheel }) => laid(wheel.bass).length >= 8
    }
  },

  bossa: {
    gesture: "wheel",
    start: wheel({ wood: "" }),
    goals: {
      five: ({ wheel }) => laid(wheel.wood).length === 5,
      uneven: ({ wheel }) => falls(wheel.wood, 0, 3, 6, 10, 13)
    }
  },

  funk: {
    gesture: "wheel",
    start: wheel({ low: "x...x...x...x...", bass: "0...0...0...0...", grain: "x...x...x...x..." }),
    goals: {
      one: ({ wheel }) => wheel.low[0] === 1 && wheel.bass[0] !== null,
      air: ({ wheel }) => wheel.bass.slice(4, 8).every((lane) => lane === null),
      sixteen: ({ wheel }) => laid(wheel.grain).length >= 12
    }
  },

  reggae: {
    gesture: "wheel",
    start: wheel({ low: "X.......X.......", bright: "....X.......X...", chords: "X...X...X...X..." }),
    goals: {
      empty: ({ wheel: { low, bright, chords } }) => [low, bright, chords].every((ring) => laid(ring).every((step) => step >= 4)),
      drop: ({ wheel }) => falls(wheel.low, 8) && falls(wheel.bright, 8),
      skank: ({ wheel }) => falls(wheel.chords, 4, 12)
    }
  },

  hiphop: {
    gesture: "tide",
    model: (piece) => flooded(4, 1, 1, 4)(looping(piece)),
    start: flooded(4, 4, 4, 4),
    goals: {
      bare: (piece) => levels(piece).includes(1),
      again: (piece) => looped(piece) >= 0,
      back: (piece) => looped(piece) >= 0 && levels(piece).slice(looped(piece) + 2).includes(layersOf(piece).length)
    }
  },

  house: {
    gesture: "wheel",
    start: wheel({ low: "X.......X.......", wood: "" }),
    goals: {
      floor: ({ wheel }) => falls(wheel.low, 0, 4, 8, 12),
      open: ({ wheel }) => falls(wheel.wood, 2, 6, 10, 14)
    }
  },

  chiptune: {
    gesture: "wheel",
    start: wheel({ cascade: "2...3...4...5..." }),
    goals: {
      fast: ({ meter, wheel }) => laid(wheel.cascade).length === barOf(meter),
      turn: ({ meter, wheel }) => [0, 1, 2, 3].every((beat) => new Set(wheel.cascade.slice(beat * beatOf(meter), (beat + 1) * beatOf(meter)).filter((lane) => lane !== null)).size >= 3)
    }
  }
};

/** Every piece of a stop has the same id, so that the music goes on from one to the other. */
export function exerciseOf(id: GenreId, piece = dress(outfitOf(id), `genre_${id}`)): Exercise {
  const { gesture, goals, start, model = (whole: Piece) => whole } = DRAFTS[id];
  return { gesture, goals, model: model(piece), start: start(model(piece)) };
}
