import type { Gesture } from "../../compose/advice";
import type { Sound } from "../../compose/perform";
import type { Piece } from "../../compose/piece";

/** What makes several changes one, to be undone at once: the object of a drag, or the name of the thing whose keys are pressed. */
export type Hand = object | string;
/** Changes the piece. */
export type Edit = (next: Piece, hand?: Hand) => void;
/** Lets a few notes be heard when the music is stopped. */
export type Taste = (sounds: Sound[]) => void;
/** Comes closer to something of a land, or steps back to see the whole of it. */
export type Approach = (gesture: Gesture | null, to?: { passage?: number; chosen?: number; cell?: number | null }) => void;
