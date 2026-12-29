import type { Piece, WorldId } from "../../compose/piece";
import { presenceIn } from "../compose/listening";
import { aim } from "./camera";
import { Landscape } from "./landscape";
import { scoreOf } from "./score";

/** Paints a piece as a land seen from afar, where the most of it can be heard. The card may be of any size and any shape. */
export function paintPostcard(canvas: HTMLCanvasElement, piece: Piece, world: WorldId, card: { width: number; height: number }) {
  // The land is composed as for a page, then made as small as the card.
  const scale = Math.min(card.width / 960, card.height / 600);
  const frame = { width: card.width / scale, height: card.height / scale };
  const score = scoreOf(piece);
  const fullest = score.levels.indexOf(Math.max(...score.levels));
  const step = score.starts[fullest] + score.bar * 1.5;
  const shot = aim(score, piece, { gesture: null, passage: fullest, step, cell: [0, 0] }, frame);
  const landscape = new Landscape(canvas);
  landscape.resize(frame.width, frame.height, scale * Math.min(2, window.devicePixelRatio || 1));
  landscape.draw(piece, score, { world, shot, passage: fullest, heard: presenceIn(piece, null, fullest), turn: 0, rolling: 1, place: step }, null, 4, 1);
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
