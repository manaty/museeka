import { newPieceId, readPiece, type Piece } from "../../compose/piece";

/** The pieces composed in this browser. */
const KEY = "museeka.studio.pieces.v1";

function readAll(): Record<string, unknown> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return kept && typeof kept === "object" ? (kept as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** False when the browser has no room left. What cannot be read is left alone: a newer Studio may know how. */
function write(pieces: Record<string, unknown>): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(pieces));
    return true;
  } catch {
    return false;
  }
}

/** Every piece, the last one touched first. */
export const listPieces = (): Piece[] =>
  Object.values(readAll())
    .flatMap((value) => readPiece(value) ?? [])
    .sort((a, b) => b.updatedAt - a.updatedAt);

export const findPiece = (id: string): Piece | null => readPiece(readAll()[id]);

/** Keeps a piece, unless a more recent version of it is already here. False when there is no room. */
export function keepPiece(piece: Piece): boolean {
  const pieces = readAll();
  const here = readPiece(pieces[piece.id]);
  return (here !== null && here.updatedAt > piece.updatedAt) || write({ ...pieces, [piece.id]: piece });
}

/** Keeps a piece that comes from a file. Another version of it may be here: both stay. Null when there is no room. */
export function welcome(piece: Piece): Piece | null {
  const here = readAll()[piece.id];
  const guest = here && readPiece(here)?.updatedAt !== piece.updatedAt ? { ...piece, id: newPieceId() } : piece;
  return keepPiece(guest) ? guest : null;
}

export function forgetPiece(id: string): void {
  const { [id]: _gone, ...others } = readAll();
  write(others);
}
