import type { Meter } from "./rhythm";

/** A note of a theme. `step` counts the steps of the scale above home, so a new light recolours it. */
export type ThemeNote = { at: number; length: number; step: number };

/** Lowest and highest steps a theme can be drawn on. */
export const LOWEST = -5;
export const HIGHEST = 9;
export const within = (step: number) => Math.max(LOWEST, Math.min(HIGHEST, Math.round(step)));

/** A theme seen as hops from one moment to the next, silences included. */
export type Hop = { at: number; length: number; step: number | null };

export function hopsOf(theme: ThemeNote[], size: number): Hop[] {
  const hops: Hop[] = [];
  let at = 0;
  for (const note of theme) {
    if (note.at > at) hops.push({ at, length: note.at - at, step: null });
    hops.push({ ...note });
    at = note.at + note.length;
  }
  if (at < size) hops.push({ at, length: size - at, step: null });
  return hops;
}

export const themeOf = (hops: Hop[]): ThemeNote[] => hops.filter((hop): hop is ThemeNote => hop.step !== null);

/** Height of the line that joins the notes of a theme, at any moment. */
export function heightAt(theme: ThemeNote[], at: number): number {
  const after = theme.findIndex((note) => note.at >= at);
  if (after === -1) return theme.at(-1)?.step ?? 0;
  if (after === 0) return theme[0].step;
  const [from, to] = [theme[after - 1], theme[after]];
  return from.step + ((to.step - from.step) * (at - from.at)) / (to.at - from.at);
}

/** Where a hand is in the sky a theme is drawn in: a moment, and a height that may lie between two steps. */
export type Place = { at: number; step: number };

/** Every note a stroke crosses takes the height of the stroke there. `under` is the note the hand ends on, `touched` the last one it moved. */
export function trace(theme: ThemeNote[], from: Place, to: Place): { theme: ThemeNote[]; under: number; touched: number } {
  let [under, touched] = [-1, -1];
  const drawn = theme.map((note, index) => {
    const [start, end] = [note.at, note.at + note.length];
    const middle = Math.max(Math.min(from.at, to.at), Math.min((start + end) / 2, Math.max(from.at, to.at)));
    if (middle < start || middle >= end) return note;
    if (to.at >= start && to.at < end) under = index;
    const share = from.at === to.at ? 1 : (middle - from.at) / (to.at - from.at);
    const step = within(from.step + (to.step - from.step) * share);
    if (step === note.step) return note;
    touched = index;
    return { ...note, step };
  });
  return { theme: drawn, under, touched };
}

const replace = (hops: Hop[], index: number, count: number, ...next: Hop[]) => [
  ...hops.slice(0, index),
  ...next,
  ...hops.slice(index + count)
];

/** Cuts a hop in two. The new half steps towards the next note. */
export function split(hops: Hop[], index: number, meter: Meter): Hop[] {
  const hop = hops[index];
  if (!hop || hop.length < 2) return hops;
  const power = 2 ** Math.floor(Math.log2(hop.length));
  const first = meter === "6/8" && hop.length === 12 ? 6 : power === hop.length ? power / 2 : power;
  const next = hops.slice(index + 1).find(({ step }) => step !== null)?.step ?? null;
  const step = hop.step === null ? null : within(hop.step + (Math.sign((next ?? hop.step) - hop.step) || 1));
  return replace(hops, index, 1, { ...hop, length: first }, { at: hop.at + first, length: hop.length - first, step });
}

/** Lets a hop last until the end of the next one. */
export function merge(hops: Hop[], index: number): Hop[] {
  const [hop, next] = [hops[index], hops[index + 1]];
  if (!hop || !next) return hops;
  return replace(hops, index, 2, { at: hop.at, length: hop.length + next.length, step: hop.step ?? next.step });
}

/** Moves the moment where a hop lands, taking time from one side to give it to the other. */
export function stretch(hops: Hop[], index: number, landing: number): Hop[] {
  const [hop, next] = [hops[index], hops[index + 1]];
  if (!hop || !next) return hops;
  const end = next.at + next.length;
  const at = Math.max(hop.at + 1, Math.min(end - 1, landing));
  return replace(hops, index, 2, { ...hop, length: at - hop.at }, { ...next, at, length: end - at });
}

/** Turns a note into silence, or a silence into a note on the line between its neighbours. */
export function hush(hops: Hop[], index: number): Hop[] {
  const hop = hops[index];
  if (!hop) return hops;
  const step = hop.step === null ? within(heightAt(themeOf(hops), hop.at)) : null;
  return replace(hops, index, 1, { ...hop, step });
}

/** Gives a theme another rhythm, as lengths of hops, while its line keeps its shape. */
export function dance(theme: ThemeNote[], rhythm: number[]): ThemeNote[] {
  let at = 0;
  const hops = rhythm.map((hop): Hop => {
    const length = Math.abs(hop);
    const step = hop < 0 ? null : within(heightAt(theme, at));
    at += length;
    return { at: at - length, length, step };
  });
  return themeOf(hops);
}
