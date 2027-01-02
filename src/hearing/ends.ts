import { clamp } from "../core/vec3";
import { BINS, KEYS, levelAt, loudestIn, type Heard } from "./heard";
import type { Strike } from "./judge";
import { follower } from "./weights";

/** A note is looked at every three frames, for twelve seconds at most. */
const STEP = 3;
const LONGEST = 1032;
/** Frames when a note is at its strongest. */
const FIRST = 8;
/** Semitones, and how many there are from a note to its second and third harmonics. */
const SEMITONES = BINS / 3;
const OCTAVE = 12;
const TWELFTH = 19;
/** Nothing is weaker than this, in decibels. */
const SILENT = -100;
/** A semitone sounds when it is less than this far under the loudest one, in decibels. It is gone when it loses this much from a few frames before to a few frames after. */
const STRONG = 45;
const GONE = 8;
const FEW = 4;
/** A release is near when it is less than these frames away. */
const NEAR = 24;
/** The same key cannot sound beyond a beginning this sure. Closer than these frames, two beginnings are those of a single note. */
const SURE = 0.7;
const SAME = 5;
/** A note is followed until going on is this many times less likely than an end that was found before. */
const HOPELESS = 20;

/** Where half of the chances are behind, between two looks. */
function middleOf(chances: number[]): number {
  let left = chances.reduce((sum, chance) => sum + chance) / 2;
  let look = 0;
  while (left > chances[look]) left -= chances[look++];
  return look - 0.5 + left / chances[look];
}

/**
 * Finds the frame where each possible note stops sounding. The network that listens soon loses a note that fades, or that
 * others cover. So a smaller one looks again at each note, moment after moment: what speaks for going on, and what speaks
 * for an end right there. What speaks for going on adds up, so that a note may hide for a while. The end is the middle of
 * what is likely. It has learned on twelve hours of music made by chance and played by synthesizers, with and without a pedal.
 */
export function endsIn(heard: Heard, strikes: Strike[]): number[] {
  const { starts, held, levels } = heard;
  const frames = held.length / KEYS;
  const within = (frame: number) => clamp(frame, 0, frames - 1);

  /** How strong each semitone is, over five frames: from one to the next, it trembles. */
  const strengths = new Float32Array(frames * SEMITONES);
  const loudest = loudestIn(heard);
  const sound = new Float32Array(frames);
  const beginnings = new Float32Array(frames);
  const surest = new Float32Array(frames);
  /** The share of what sounds that stops at once, as when a pedal comes up or a chord is let go. */
  const released = new Float32Array(frames);
  const levelOf = (frame: number, semitone: number) => Math.max(SILENT, levelAt(heard, frame, 3 * semitone));
  for (let frame = 0; frame < frames; frame++) {
    for (let step = -2; step <= 2; step++) for (let semitone = 0; semitone < SEMITONES; semitone++) strengths[frame * SEMITONES + semitone] += levelOf(within(frame + step), semitone) / 5;
    for (let bin = 0; bin < BINS; bin++) sound[frame] += levels[frame * BINS + bin] / BINS;
    for (let key = 0; key < KEYS; key++) {
      const start = starts[frame * KEYS + key];
      beginnings[frame] += start;
      surest[frame] = Math.max(surest[frame], start);
    }
    const [before, after] = [within(frame - FEW), within(frame + FEW)];
    let [strong, gone] = [0, 0];
    for (let semitone = 0; semitone < SEMITONES; semitone++) {
      const level = levelOf(before, semitone);
      if (level <= loudest[before] - STRONG) continue;
      strong++;
      if (levelOf(after, semitone) < level - GONE) gone++;
    }
    released[frame] = gone / Math.max(1, strong);
  }
  const releasedFrom = (from: number, to: number) => {
    let most = 0;
    for (let frame = from; frame <= to; frame++) most = Math.max(most, released[within(frame)]);
    return most;
  };

  /** Follows a note that begins at this frame, and cannot sound after the last one. */
  function follow(begin: number, key: number, last: number): number {
    const mostOf = (values: Float32Array, from: number, to: number) => {
      let most = 0;
      for (let frame = from; frame <= to; frame++) most = Math.max(most, values[within(frame) * KEYS + key]);
      return most;
    };
    const strength = (frame: number, up = 0) => (key + up < SEMITONES ? strengths[frame * SEMITONES + key + up] : SILENT);
    const peakOf = (up = 0) => {
      let peak = SILENT;
      for (let frame = begin + 1; frame <= begin + FIRST; frame++) peak = Math.max(peak, strength(within(frame), up));
      return peak;
    };
    const firstHeld = mostOf(held, begin + 1, begin + FIRST);
    const [peak, octavePeak, twelfthPeak] = [peakOf(), peakOf(OCTAVE), peakOf(TWELFTH)];
    const frameOf = (look: number) => within(begin + 1 + STEP * Math.max(0, look));
    const change = (from: number, to: number, up = 0) => clamp((strength(frameOf(to), up) - strength(frameOf(from), up)) / 10, -3, 3);

    const likely: number[] = [];
    let goingOn = 0;
    let most = -Infinity;
    for (let look = 0; look === 0 || (begin + 1 + STEP * look <= last && goingOn > most - Math.log(HOPELESS)); look++) {
      const frame = frameOf(look);
      let around = 0;
      for (let step = -3; step <= 3; step++) around += held[within(frame + step) * KEYS + key] / 7;
      const [on, over] = follower([
        Math.log10(held[frame * KEYS + key] + 0.01),
        Math.log10(around + 0.01),
        mostOf(held, frame + 1, frame + 12),
        firstHeld,
        clamp((strength(frame) - peak) / 20, -3, 1),
        clamp((strength(frame, OCTAVE) - octavePeak) / 20, -3, 1),
        clamp((strength(frame, TWELFTH) - twelfthPeak) / 20, -3, 1),
        clamp((strength(frame) - loudest[frame]) / 20, -4, 0),
        change(look - 1, look + 1),
        change(look - 3, look + 3),
        change(look, look + 5),
        change(look - 1, look + 1, OCTAVE),
        clamp((levelOf(frame, key) - Math.max(levelOf(frame, key - 1), levelOf(frame, key + 1))) / 10, -3, 3),
        look > 1 ? mostOf(starts, frame, frame + 2) : 0,
        beginnings[frame] / 4,
        beginnings[within(frame - 4)] / 4,
        surest[frame],
        Math.log1p((frame - begin) / 8),
        (frame - begin) / 86,
        key / (KEYS / 2) - 1,
        clamp((sound[within(frame + 4)] - sound[within(frame - 4)]) / 10, -3, 3),
        3 * released[frame],
        3 * releasedFrom(frame, frame + NEAR - 1),
        3 * releasedFrom(frame - NEAR + 1, frame)
      ]);
      goingOn += on;
      likely.push(goingOn + over);
      most = Math.max(most, goingOn + over);
    }
    return Math.round(begin + 1 + STEP * middleOf(likely.map((each) => Math.exp(each - most))));
  }

  const beginning = Array.from({ length: KEYS }, (): number[] => []);
  for (const { frame, key, sure } of strikes) if (sure > SURE) beginning[key].push(frame);
  return strikes.map(({ frame, key }) => {
    const again = beginning[key].find((at) => at >= frame + SAME) ?? Infinity;
    return follow(frame, key, Math.min(frames - 1, frame + LONGEST, again - 1));
  });
}
