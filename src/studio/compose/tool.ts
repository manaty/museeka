import type { Sound } from "../../compose/perform";
import type { Piece } from "../../compose/piece";

/** Changes the piece. Every move of one drag comes with the same object, to be undone at once. */
export type Edit = (next: Piece, drag?: object) => void;
/** Lets a few notes be heard when the music is stopped. */
export type Taste = (sounds: Sound[]) => void;
