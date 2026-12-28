import type { Piece, WorldId } from "../../compose/piece";
import { presenceIn } from "../compose/listening";
import { aim } from "./camera";
import { Landscape } from "./landscape";
import { scoreOf } from "./score";

/** The size a land is composed for, whatever that of the card. */
const FRAME = { width: 960, height: 600 };

/** Paints a piece as a land seen from afar, where the most of it can be heard. */
export function paintPostcard(canvas: HTMLCanvasElement, piece: Piece, world: WorldId, width: number) {
  const score = scoreOf(piece);
  const fullest = score.levels.indexOf(Math.max(...score.levels));
  const step = score.starts[fullest] + score.bar * 1.5;
  const shot = aim(score, piece, { gesture: null, passage: fullest, step, cell: [0, 0] }, FRAME);
  const landscape = new Landscape(canvas);
  landscape.resize(FRAME.width, FRAME.height, width / FRAME.width);
  landscape.draw(piece, score, { world, shot, passage: fullest, heard: presenceIn(piece, null, fullest), spin: 0, rolling: 1, place: step }, null, 4, 1);
}

const waiting: Array<() => void> = [];
/** Cards are painted one at a time, between two images of the page. */
export function soon(paint: () => void) {
  waiting.push(paint);
  if (waiting.length === 1) requestAnimationFrame(next);
}

function next() {
  waiting[0]();
  waiting.shift();
  if (waiting.length > 0) requestAnimationFrame(next);
}
