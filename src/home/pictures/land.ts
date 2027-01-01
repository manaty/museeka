import { mod } from "../../compose/theory";
import { worldOf } from "../../compose/worlds";
import { passageAt, presenceIn } from "../../studio/compose/listening";
import { aim } from "../../studio/world/camera";
import { Landscape } from "../../studio/world/landscape";
import { onceFor, type Picture } from "./sheet";

/** The land is composed as on a page of this width, then made as small as the pane. */
const PAGE = 400;
/** Bars in sight. */
const BARS = 1.9;

/** The piece as a living land, that goes by while it sounds. */
export function land(): Picture {
  let landscape: Landscape | null = null;
  const presence = onceFor(({ piece }) => presenceIn(piece, null, 0));
  return ({ ctx: { canvas } }, music, { now, clock, seconds, still }) => {
    const { piece, score } = music;
    const [width, height] = [PAGE, (PAGE * canvas.height) / canvas.width];
    landscape ??= new Landscape(canvas);
    landscape.resize(width, height, canvas.width / width);
    // In silence, one walks where the most can be seen.
    const fullest = score.starts[score.levels.indexOf(Math.max(...score.levels))];
    const step = now ?? mod(fullest + score.bar + clock * 1.2, score.total);
    const passage = passageAt(piece, step);
    // Whoever wants less motion sees it turn like pages, two bars at a time.
    const eye = still ? (Math.floor(step / score.bar / 2) + 0.5) * 2 * score.bar : step + score.bar * 0.15;
    const shot = aim(score, piece, { gesture: "light", passage, step: eye, cell: [0, 0] }, { width, height });
    landscape.draw(
      piece,
      score,
      {
        world: worldOf(piece),
        shot: {
          ...shot,
          lens: { ...shot.lens, step: eye, scale: width / (score.bar * BARS), y: height * 0.82, rise: height * 0.35 },
          sun: { x: width * 0.72, y: height * 0.27 },
          wheel: { x: 0, y: height * 9, radius: 1 } // out of sight
        },
        passage,
        heard: presence(music),
        turn: 0,
        rolling: 0,
        place: step
      },
      now,
      clock,
      seconds
    );
  };
}
