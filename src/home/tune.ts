import { dreamTheme, follow } from "../compose/inspire";
import { on, parts, readTheme, readWheel, section, tide } from "../compose/notation";
import { cellSize, editSection, newPieceId, type Piece, type Section } from "../compose/piece";
import { dance, hopsOf, type ThemeNote } from "../compose/theme";
import { litFor } from "../compose/tide";

/** The section a piece opens on: its theme is the line of the sky. */
const openingOf = ({ tide }: Piece) => tide[0].section;

const rhythmOf = (piece: Piece, section: Section) => hopsOf(section.theme, cellSize(piece, section)).map(({ length, step }) => (step === null ? -length : length));

/** A new piece grown from a line. Everyone dances as in the one before, and the chords go where the line leads. */
export function grow(piece: Piece, line: ThemeNote[]): Piece {
  const opening = openingOf(piece);
  return piece.sections.reduce(
    (grown, each, index) => {
      const written = editSection(grown, index, ({ path }) =>
        index === opening ? { theme: line, path: path.map((cell, at) => (at === 0 ? { shift: 0 } : cell)) } : { theme: dance(line, rhythmOf(piece, each)) }
      );
      return editSection(written, index, (section) => ({ chords: follow(litFor(written, index), section) }));
    },
    { ...piece, id: newPieceId(), name: "", updatedAt: Date.now() }
  );
}

/** Another line, as chance draws it. */
export function dream(piece: Piece): ThemeNote[] {
  const opening = piece.sections[openingOf(piece)];
  return dance(dreamTheme(piece, opening, Math.random), rhythmOf(piece, opening));
}

/** The tune that waits in the sky. */
const LINE = "4:0 2:2 2:4 4:7 4:5 4:4 2:2 2:4 8:1";
/** Four bars whose chords are still to come. */
const BARE = [on(0), on(0), on(0), on(0)];

/** Its music: the line, then the same in broad strokes. Nothing its band plays comes from the network, so it answers a hand at once. */
export const FIRST: Piece = grow(
  {
    version: 1,
    id: "",
    name: "",
    world: "ocean",
    tonic: 2,
    mode: "major",
    tempo: 100,
    meter: "4/4",
    sections: [section(BARE, LINE, {}, { ending: "answer" }), section(BARE, "8:0 4:0 4:0 8:0 8:0", { shift: 2 }, { shift: 1, ending: "question" })],
    tide: tide([0, 4], [0, 5], [1, 5], [0, 6], [1, 6], [0, 3]),
    parts: parts(["melody", "musicbox"], ["pad", "mist"], ["bass", "sub"], ["cascade", "epiano", 0.8], ["drums", "soft", 0.9], ["counter", "choir", 0.9]),
    wheel: readWheel({
      cascade: "2.3.4.5.4.3.4.5.",
      chords: "................",
      bass: "0.....0.1.....3.",
      low: "X.....x.X.......",
      bright: "....X.......X...",
      grain: "..x...x...x...x.",
      wood: ".........x......"
    }),
    counter: "thread",
    magnet: true,
    updatedAt: 0
  },
  readTheme(LINE)
);
