import type { Path3D } from "../core/types";
import { pitchClassHue, pitchClassOf } from "../graphics/palette";
import { locale, type Locale } from "./i18n";

type TrackInfo = { title: string; composer: string };

const TRACKS: Record<string, Record<Locale, TrackInfo>> = {
  "path-ode-to-joy": {
    fr: { title: "Ode à la joie", composer: "Ludwig van Beethoven" },
    en: { title: "Ode to Joy", composer: "Ludwig van Beethoven" }
  },
  "path-pachelbel-canon": {
    fr: { title: "Canon en ré", composer: "Johann Pachelbel" },
    en: { title: "Canon in D", composer: "Johann Pachelbel" }
  },
  "path-frere-jacques": {
    fr: { title: "Frère Jacques", composer: "Traditionnel, France" },
    en: { title: "Frère Jacques", composer: "Traditional, France" }
  },
  "path-bach-prelude-c": {
    fr: { title: "Prélude en do majeur", composer: "Jean-Sébastien Bach" },
    en: { title: "Prelude in C major", composer: "Johann Sebastian Bach" }
  },
  "path-greensleeves": {
    fr: { title: "Greensleeves", composer: "Traditionnel, Angleterre" },
    en: { title: "Greensleeves", composer: "Traditional, England" }
  }
};

export function trackInfo(path: Pick<Path3D, "id" | "name">): TrackInfo {
  return TRACKS[path.id]?.[locale] ?? { title: path.name, composer: "" };
}

const SOLFEGE = ["Do", "Do♯", "Ré", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si"];
const LETTERS = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

/** Display name and hue of a note, matching the colour its stone lights up in. */
export function noteLabel(note: string): { name: string; hue: number } | null {
  const pitchClass = pitchClassOf(note);
  if (pitchClass === null) return null;
  return { name: (locale === "fr" ? SOLFEGE : LETTERS)[pitchClass], hue: pitchClassHue(pitchClass) };
}

export function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
