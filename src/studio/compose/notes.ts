import { getContext, setContext } from "svelte";
import { writable, type Writable } from "svelte/store";
import type { Sound } from "../../compose/perform";
import type { Piece } from "../../compose/piece";
import { barOf } from "../../compose/rhythm";
import { pitchName } from "../../compose/theory";
import { during } from "../../compose/tide";
import { locale } from "../../ui/i18n";

const key = "museeka.composer.noteNames.v1";

// The lessons reuse the drawings. Only a composer provides the preference.
export function provideNotes() {
  let initial = true;
  try {
    initial = localStorage.getItem(key) !== "off";
  } catch {
    /* Storage can be unavailable in a private browser. */
  }
  const names = writable(initial);
  setContext(key, {
    subscribe: names.subscribe,
    set(value: boolean) {
      names.set(value);
      try {
        localStorage.setItem(key, value ? "on" : "off");
      } catch {
        /* The in-memory setting still works. */
      }
    }
  });
}

export const noteDisplay = () =>
  getContext<Pick<Writable<boolean>, "subscribe" | "set">>(key) ?? writable<boolean | undefined>(undefined);

export function inPassage(piece: Piece, index: number, offset: number, midi: number) {
  const { section } = piece.tide[index];
  const chord = piece.sections[section].chords[Math.floor(offset / barOf(piece.meter))];
  return pitchName(during(piece, index), midi, locale, chord);
}

/** Group by the written attacks, keeping simultaneous chord tones together. */
export function tonesAt(sounds: Sound[], step: number) {
  return sounds.filter((n) => n.part !== "drums" && n.at <= step && step < n.at + n.length);
}

/** Index by bar so following the cursor never scans a whole composition. */
export function byBar(sounds: Sound[], bar: number) {
  const index = new Map<number, Sound[]>();
  for (const s of sounds) {
    if (s.part === "drums") continue;
    for (let i = Math.floor(s.at / bar); i * bar < s.at + s.length; i++) {
      if (!index.has(i)) index.set(i, []);
      index.get(i)!.push(s);
    }
  }
  return (at: number) => tonesAt(index.get(Math.floor(at / bar)) ?? [], at);
}
