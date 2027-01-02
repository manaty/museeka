/** Samples a second that the ear listens to, and samples from one frame to the next. */
export const RATE = 22050;
export const HOP = 256;
/** Samples and frames in what is listened to at once: two seconds. */
export const WINDOW = 43844;
export const FRAMES = 172;
/** Frequencies told apart: three for each semitone, from the lowest key of a piano up. */
export const BINS = 309;
/** Keys of a piano, and the MIDI note of the lowest one. */
export const KEYS = 88;
export const LOWEST = 21;

/** What was heard of a piece, or of a moment of it, frame after frame. */
export type Heard = {
  /** For each key, how likely it is that a note is held. */
  held: Float32Array;
  /** For each key, how likely it is that a note begins. */
  starts: Float32Array;
  /** How strong each frequency is, in decibels. */
  levels: Float32Array;
};

/** At the edges of what it hears at once, the ear sees only half of what it needs: this many frames are left out, and those between are kept. */
export const EDGE = 15;
export const KEPT = 142;

const framesOf = (samples: number) => Math.floor(samples / HOP);
export const secondsOf = (frame: number) => (frame * HOP) / RATE;
export const frameOf = (seconds: number) => Math.round((seconds * RATE) / HOP);
/** How many times one has to listen to hear a whole piece. */
export const turnsFor = (samples: number) => Math.ceil(framesOf(samples) / KEPT);

const startOf = (turn: number) => (turn * KEPT - EDGE) * HOP;
/** Samples there have to be before one can listen this time. */
export const samplesFor = (turn: number) => startOf(turn) + WINDOW;

/** Two seconds of sound, with silence before and after the piece. */
export function windowOf(sound: Float32Array, turn: number): Float32Array<ArrayBuffer> {
  const window = new Float32Array(WINDOW);
  const start = startOf(turn);
  window.set(sound.subarray(Math.max(0, start), Math.max(0, start + WINDOW)), Math.max(0, -start));
  return window;
}

/** Room for all there is to hear in a piece. */
export function nothingYet(samples: number): Heard {
  const frames = framesOf(samples);
  return { held: new Float32Array(frames * KEYS), starts: new Float32Array(frames * KEYS), levels: new Float32Array(frames * BINS) };
}

/** What was heard of the first samples, in the same memory. */
export function upTo({ held, starts, levels }: Heard, samples: number): Heard {
  const frames = framesOf(samples);
  return { held: held.subarray(0, frames * KEYS), starts: starts.subarray(0, frames * KEYS), levels: levels.subarray(0, frames * BINS) };
}

/** What was heard between two frames, on its own. */
export function between({ held, starts, levels }: Heard, from: number, to: number): Heard {
  return { held: held.slice(from * KEYS, to * KEYS), starts: starts.slice(from * KEYS, to * KEYS), levels: levels.slice(from * BINS, to * BINS) };
}

/** How strong a frequency is, in the three thirds of its semitone. */
export function levelAt({ levels }: Heard, frame: number, bin: number): number {
  if (bin < 0 || bin >= BINS) return -Infinity;
  const at = frame * BINS + bin;
  return Math.max(levels[at], bin > 0 ? levels[at - 1] : -Infinity, bin < BINS - 1 ? levels[at + 1] : -Infinity);
}

/** How strong the loudest frequency is, frame after frame. */
export function loudestIn({ levels }: Heard): Float32Array {
  return Float32Array.from({ length: levels.length / BINS }, (_, frame) => {
    let most = -Infinity;
    for (let at = frame * BINS; at < (frame + 1) * BINS; at++) most = Math.max(most, levels[at]);
    return most;
  });
}

/** The memory it takes, to be handed over rather than copied: there can be a lot of it. */
export const memoryOf = ({ held, starts, levels }: Heard): Transferable[] => [held.buffer, starts.buffer, levels.buffer];

/** Puts what was heard at one time in its place. The last time may go past the end of the piece. */
export function remember(whole: Heard, turn: number, heard: Heard): void {
  for (const what of ["held", "starts", "levels"] as const) {
    const start = turn * heard[what].length;
    whole[what].set(heard[what].subarray(0, whole[what].length - start), start);
  }
}
