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
/** How many times one has to listen to hear a whole piece. */
export const turnsFor = (samples: number) => Math.ceil(framesOf(samples) / KEPT);

/** Two seconds of sound, with silence before and after the piece. */
export function windowOf(sound: Float32Array, turn: number): Float32Array<ArrayBuffer> {
  const window = new Float32Array(WINDOW);
  const start = (turn * KEPT - EDGE) * HOP;
  window.set(sound.subarray(Math.max(0, start), Math.max(0, start + WINDOW)), Math.max(0, -start));
  return window;
}

/** Room for all there is to hear in a piece. */
export function nothingYet(samples: number): Heard {
  const frames = framesOf(samples);
  return { held: new Float32Array(frames * KEYS), starts: new Float32Array(frames * KEYS), levels: new Float32Array(frames * BINS) };
}

/** Puts what was heard at one time in its place. The last time may go past the end of the piece. */
export function remember(whole: Heard, turn: number, heard: Heard): void {
  for (const what of ["held", "starts", "levels"] as const) {
    const start = turn * heard[what].length;
    whole[what].set(heard[what].subarray(0, whole[what].length - start), start);
  }
}
