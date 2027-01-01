import { pulseOf, type Pulse } from "./beat";
import { EDGE, FRAMES, KEPT, type Heard } from "./heard";
import { strikesIn } from "./judge";
import { glimpse } from "./network";
import { notesIn, type HeardNote } from "./notes";
import { spectrumOf } from "./spectrum";

/** What is understood of a piece: every note there may be, and its pulse. */
export type Understood = { notes: HeardNote[]; pulse: Pulse };

/** Listens to two seconds of sound, and tells what is in the middle of them. */
export function hear(window: Float32Array): Heard {
  const levels = spectrumOf(window);
  const { held, starts } = glimpse(levels);
  const middle = (values: Float32Array) => {
    const wide = values.length / FRAMES;
    return values.slice(EDGE * wide, (EDGE + KEPT) * wide);
  };
  return { held: middle(held), starts: middle(starts), levels: middle(levels) };
}

/** Makes sense of all that was heard. */
export function understand(heard: Heard): Understood {
  const strikes = strikesIn(heard);
  return { notes: notesIn(heard, strikes), pulse: pulseOf(heard, strikes) };
}
