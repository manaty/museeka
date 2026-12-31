import { HOP, KEYS, LOWEST, RATE, type Heard } from "./heard";
import type { Strike } from "./judge";

/** A note that was heard: when it starts and ends, in seconds, then how strong it is and how sure the ear is, from 0 to 1. */
export type HeardNote = { start: number; end: number; midi: number; velocity: number; sure: number };

const secondsOf = (frame: number) => (frame * HOP) / RATE;

/** A note goes on while it is held at least this much, and this share of how much it was at first. It may be lost for a few frames. */
const HELD = 0.3;
const SHARE = 0.65;
const LOST = 7;
/** Frames in the shortest note, and those when a note is at its strongest. */
const SHORTEST = 4;
const FIRST = 8;

/** Each decibel counts for this much in the strength of a note. Low keys sound louder than they are played. */
const FORCE = 0.012;
const LOWER = 0.4;
const USUAL = 0.63;
const SOFTEST = 0.25;

/** Follows each possible note until it fades. */
export function notesIn({ held }: Heard, strikes: Strike[]): HeardNote[] {
  const frames = held.length / KEYS;
  const force = ({ loudness, key }: Strike) => loudness + LOWER * key;
  const forces = strikes.filter(({ sure }) => sure > 0.5).map(force).sort((a, b) => a - b);
  const usual = forces[forces.length >> 1] ?? 0;
  return strikes.map((strike) => {
    const { frame, key, sure } = strike;
    const heldAt = (at: number) => held[at * KEYS + key];
    let most = 0;
    for (let at = frame + 1; at < Math.min(frames, frame + 1 + FIRST); at++) most = Math.max(most, heldAt(at));
    let last = frame;
    for (let at = frame + 1; at < frames && at - last <= LOST; at++) if (heldAt(at) >= Math.max(HELD, SHARE * most)) last = at;
    return {
      start: secondsOf(frame),
      end: secondsOf(Math.max(last + 1, frame + SHORTEST)),
      midi: LOWEST + key,
      velocity: Math.min(1, Math.max(SOFTEST, USUAL + FORCE * (force(strike) - usual))),
      sure
    };
  });
}

/** A key cannot be struck twice within this many seconds. */
const APART = 0.055;

/** Keeps the notes that are sure enough, the surest first. A note ends where the same key is struck again. */
export function pickNotes(notes: HeardNote[], least: number): HeardNote[] {
  const kept = new Map<number, HeardNote[]>();
  for (const note of notes.filter(({ sure }) => sure >= least).sort((a, b) => b.sure - a.sure)) {
    const same = kept.get(note.midi) ?? [];
    if (same.every(({ start }) => Math.abs(start - note.start) >= APART)) kept.set(note.midi, [...same, note]);
  }
  return [...kept.values()]
    .flatMap((same) => {
      const inOrder = same.sort((a, b) => a.start - b.start);
      return inOrder.map((note, index) => ({ ...note, end: Math.min(note.end, inOrder[index + 1]?.start ?? Infinity) }));
    })
    .sort((a, b) => a.start - b.start || a.midi - b.midi);
}
