import type { Sound } from "../../compose/perform";
import type { Piece } from "../../compose/piece";

/** What makes several changes one, to be undone at once: the object of a drag, or the name of the thing whose keys are pressed. */
export type Hand = object | string;
/** Changes the piece. */
export type Edit = (next: Piece, hand?: Hand) => void;
/** Lets a few notes be heard when the music is stopped. */
export type Taste = (sounds: Sound[]) => void;
