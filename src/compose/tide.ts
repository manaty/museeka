import { fit, layersOf, type Block, type Piece } from "./piece";
import type { PartId } from "./voices";

export const LONGEST = 12;

export const setPassage = (piece: Piece, index: number, change: Partial<Block>): Piece =>
  fit({ ...piece, tide: piece.tide.map((block, at) => (at === index ? { ...block, ...change } : block)) });

/** The same passage once more, right after the first. */
export const repeatPassage = (piece: Piece, index: number): Piece =>
  piece.tide.length < LONGEST ? { ...piece, tide: piece.tide.flatMap((block, at) => (at === index ? [block, { ...block }] : [block])) } : piece;

export const removePassage = (piece: Piece, index: number): Piece =>
  piece.tide.length > 1 ? gather({ ...piece, tide: piece.tide.filter((_, at) => at !== index) }) : piece;

/** A light that every passage has is that of the whole piece. */
export function gather(piece: Piece): Piece {
  const { mode } = piece.tide[0];
  if (!mode || piece.tide.some((block) => block.mode !== mode)) return piece;
  return { ...piece, mode, tide: piece.tide.map((block) => ({ ...block, mode: undefined })) };
}

/** A piece as it sounds during one of its passages, which may have a light of its own. */
export function during(piece: Piece, passage: number): Piece {
  const { mode } = piece.tide[passage];
  return mode ? { ...piece, mode } : piece;
}

/** The first passage where a section is heard, or -1 when nobody hears it. */
export const firstOf = ({ tide }: Piece, section: number) => tide.findIndex((block) => block.section === section);

/** A piece in the light where one of its sections is first heard. */
export function litFor(piece: Piece, section: number): Piece {
  const passage = firstOf(piece, section);
  return passage < 0 ? piece : during(piece, passage);
}

/** What was changed during a passage, back in the whole piece: a light of its own touches nothing else. */
export function bringBack(piece: Piece, passage: number, changed: Piece): Piece {
  const { mode: own } = piece.tide[passage];
  if (!own) return changed;
  return setPassage({ ...changed, mode: piece.mode }, passage, { mode: changed.mode });
}

/** Lets a part in or leaves it out. The passages go on covering the parts they covered. */
export function togglePart(piece: Piece, id: PartId): Piece {
  const parts = piece.parts.map((part) => (part.id === id ? { ...part, on: !part.on } : part));
  const joins = parts.some((part) => part.id === id && part.on);
  const full = layersOf(piece).length;
  const seat = layersOf(joins ? { ...piece, parts } : piece).findIndex((part) => part.id === id);
  const level = ({ level }: Block) => {
    if (!joins) return level > seat ? level - 1 : level;
    // Where everything played, everything still does.
    return level > seat || level === full ? level + 1 : level;
  };
  return fit({ ...piece, parts, tide: piece.tide.map((block) => ({ ...block, level: Math.max(1, level(block)) })) });
}

/** Moves a part up or down among those that play. */
export function movePart(piece: Piece, id: PartId, by: 1 | -1): Piece {
  const layers = layersOf(piece);
  const other = layers[layers.findIndex((part) => part.id === id) + by];
  if (!other) return piece;
  const [from, to] = [id, other.id].map((each) => piece.parts.findIndex((part) => part.id === each));
  const parts = [...piece.parts];
  [parts[from], parts[to]] = [parts[to], parts[from]];
  return { ...piece, parts };
}
