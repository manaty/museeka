import type { Gesture } from "../../compose/advice";
import { GROOVES } from "../../compose/inspire";
import { tensionOf } from "../../compose/journeys";
import { layersOf, type Piece } from "../../compose/piece";
import { chordName, MODES, stepName } from "../../compose/theory";
import { HIGHEST, LOWEST } from "../../compose/theme";
import { during } from "../../compose/tide";
import { locale } from "../../ui/i18n";
import { describe, pullOf } from "../compose/telling";
import { words } from "../compose/words";
import { rhythmsOf, type Grip } from "./hands";
import { lift, tallness } from "./landscape";
import { ladderOf, type Score } from "./score";

/** What the keyboard and screen readers find in the land. */
export type Handle = {
  /** Also names it for the tests. */
  id: string;
  grip: Grip;
  label: string;
  value: number;
  low: number;
  high: number;
  text: string;
  /** Where it is in the land. The sun and the wheel keep their place in the picture. */
  step: number;
  height: number;
};

/** Where birds may be heard: a group can shift the theme by an octave, and a chord bring a note two steps further. */
const [LOW, HIGH] = [LOWEST - 9, HIGHEST + 9];

/** The handles of a passage: its sun, its hills, the birds of its theme or its groups, its water, then the wheel. */
export function handlesIn(piece: Piece, score: Score, gesture: Gesture | null, passage: number, cell: number | null): Handle[] {
  const lit = during(piece, passage);
  const { section, level } = piece.tide[passage];
  const { theme, path } = piece.sections[section];
  const start = score.starts[passage];
  const size = path.length ? (score.starts[passage + 1] - start) / path.length : 0;
  const flying = score.melody.filter((bird) => bird.passage === passage);

  const hills = score.hills
    .filter((hill) => hill.passage === passage)
    .map(({ bar, chord, at, tension }): Handle => {
      const ladder = ladderOf(lit.mode, chord);
      return {
        id: `hill-${bar + 1}`,
        grip: { kind: "hill", passage, bar },
        label: words.land.hill(bar + 1),
        value: ladder.at,
        low: 0,
        high: ladder.rungs.length - 1,
        // As the sea chart tells it.
        text: words.journey.island(chordName(lit, chord, locale), chord.borrowed ? words.journey.far : pullOf(tensionOf(lit.mode, ladder.rungs[ladder.at]))),
        step: at + score.bar / 2,
        height: tallness(tension)
      };
    });

  const groups = () =>
    path.map((each, index): Handle => {
      const steps = flying.filter((bird) => bird.cell === index).map(({ step }) => step);
      return {
        id: `group-${index + 1}`,
        grip: { kind: "group", passage, cell: index },
        label: words.stars.cellName(index + 1),
        value: each.shift,
        low: -7,
        high: 7,
        text: describe(each),
        step: start + (index + 0.5) * size,
        height: lift(steps.length ? steps.reduce((sum, step) => sum + step, 0) / steps.length : 2)
      };
    });

  const shown = gesture === "theme" ? cell ?? 0 : flying[0]?.cell;
  const birds = () =>
    flying
      .filter((bird) => bird.cell === shown)
      .map((bird): Handle => ({
        id: `bird-${bird.note + 1}`,
        grip: gesture === "theme" ? { kind: "note", passage, apart: cell, index: bird.note } : { kind: "bird", bird },
        label: words.theme.note(bird.note + 1),
        ...(gesture === "theme"
          ? { value: (cell === null ? theme : path[cell].own ?? theme)[bird.note].step, low: LOWEST, high: HIGHEST }
          : { value: bird.step, low: LOW, high: HIGH }),
        text: stepName(lit, bird.step, locale),
        step: bird.at,
        height: lift(bird.step)
      }));

  const { list, at } = rhythmsOf(piece);
  /** A rhythm written by hand has its own place, before those that roll already. */
  const own = list.length - GROOVES.length;
  const layers = layersOf(piece);
  return [
    {
      id: "land-sun",
      grip: { kind: "sun", passage },
      label: words.light.sun,
      value: MODES.length - 1 - MODES.indexOf(lit.mode),
      low: 0,
      high: MODES.length - 1,
      text: `${words.light.modes[lit.mode][0]}, ${words.light.beats(piece.tempo)}`,
      step: start,
      height: 0
    },
    ...hills,
    ...(gesture === "stars" ? groups() : birds()),
    {
      id: "land-water",
      grip: { kind: "water", passage },
      label: words.tide.passage(passage + 1, "ABC"[section]),
      value: level,
      low: 1,
      high: Math.max(1, layers.length),
      text: layers.slice(0, level).map(({ id }) => words.tide.parts[id].toLowerCase()).join(", "),
      step: start + score.bar / 2,
      height: 0
    },
    {
      id: "land-wheel",
      grip: { kind: "wheel", passage },
      label: words.land.wheel,
      value: at + 1 - own,
      low: 1 - own,
      high: GROOVES.length,
      text: words.land.rhythm(list[at].id),
      step: start,
      height: 0
    }
  ];
}
