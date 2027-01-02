import type { Singing } from "../singing/score";
import type { Performance, Sound } from "../perform";
import type { Piece } from "../piece";
import { stepSeconds } from "../rhythm";
import { Band } from "./band";

export const RATE = 44100;
/** Seconds a note, its hall and its echoes can still be heard after its end. */
const TAIL = 6;
/** Seconds between two handfuls of notes: a context slows down with every note it holds. */
const HANDFUL = 1;

/** Seconds a performance lasts, rounded so that a loop holds a whole number of samples. */
const wholeSeconds = (piece: Piece, { length }: Performance): number =>
  Math.round(length * stepSeconds(piece.meter, piece.tempo) * RATE) / RATE;

type Options = {
  /** Starts with what still rings from its own end, to follow itself without a seam. Otherwise the last notes fade. */
  loop?: boolean;
  onProgress?: (share: number) => void;
};

/** Plays a performance faster than the clock. */
export async function render(piece: Piece, performance: Performance, { loop = false, onProgress }: Options = {}): Promise<AudioBuffer> {
  const seconds = wholeSeconds(piece, performance);
  const step = seconds / performance.length;
  // A loop starts with what still rings from its own end: the longest of its notes, then the hall.
  const before = loop ? Math.ceil(TAIL + Math.max(0, ...performance.sounds.map(({ length }) => length), ...(performance.vocals ?? []).map(n => n.length)) * step) : 0;
  const total = before + seconds + (loop ? 0 : TAIL);
  const context = new OfflineAudioContext(2, Math.round(total * RATE), RATE);
  const band = new Band(context, context.destination);
  await band.prepare(piece, performance);

  const voices: Array<{note:Singing; at:number}>=[];
  const notes: Array<{ sound: Sound; at: number }> = [];
  for (let pass = loop ? -Math.ceil(before / seconds) : 0; pass <= 0; pass++) {
    for (const note of performance.vocals ?? []) {
      const at = before + pass * seconds + note.at * step;
      if (at >= 0) voices.push({ note, at });
    }
    for (const sound of performance.sounds) {
      const at = before + pass * seconds + sound.at * step;
      if (at >= 0) notes.push({ sound, at });
    }
  }
  let next = 0, singer = 0;
  const hand = (until: number) => {
    for (; singer < voices.length && voices[singer].at < until; singer++) band.singers.play(voices[singer].note, voices[singer].at, step);
    for (; next < notes.length && notes[next].at < until; next++) band.play(notes[next].sound, notes[next].at, step);
  };
  // Firefox cannot pause a context that renders: it takes every note at once, and its time.
  if ("suspend" in context) {
    hand(HANDFUL * 1.5);
    for (let at = HANDFUL; at < total; at += HANDFUL) {
      void context.suspend(at).then(() => {
        hand(at + HANDFUL * 1.5);
        onProgress?.(at / total);
        return context.resume();
      });
    }
  } else {
    hand(Infinity);
  }
  const whole = await context.startRendering();
  if (!loop) return whole;
  const start = Math.round(before * RATE);
  const length = Math.round(seconds * RATE);
  const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: RATE });
  for (const ear of [0, 1]) buffer.copyToChannel(whole.getChannelData(ear).subarray(start, start + length), ear);
  return buffer;
}
