import { locale } from "../../ui/i18n";
import {
  neutral,
  phrasesOf,
  putPhrase,
  type Phrase,
  type Profile,
  type Scope,
  type Technique
} from "../../compose/expression";
import { excerpt, perform } from "../../compose/perform";
import { barOf, swung } from "../../compose/rhythm";
import { layersOf, type Piece } from "../../compose/piece";
import type { PartId } from "../../compose/voices";
import type { Programme } from "../../compose/sound/player";

export const tr = (fr: string, en: string) => (locale === "fr" ? fr : en);
export const moods: Record<Profile["mood"], string> = {
  neutral: tr("Neutre", "Neutral"),
  gentle: tr("Doux", "Soft"),
  singing: tr("Chantant", "Singing"),
  energetic: tr("Énergique", "Energetic"),
  wistful: tr("Mélancolique", "Wistful"),
  delicate: tr("Délicat", "Delicate"),
  dramatic: tr("Dramatique", "Dramatic"),
  detached: tr("Détaché", "Detached")
};
export const techniques: Record<Technique, string> = {
  auto: tr("Automatique", "Automatic"),
  normal: tr("Ordinaire", "Ordinary"),
  accent: tr("Accent", "Accent"),
  legato: "Legato",
  detache: tr("Détaché", "Detached"),
  staccato: "Staccato",
  breath: tr("Respiration", "Breath"),
  pizzicato: tr("Pizzicato simulé", "Simulated pizzicato"),
  spiccato: "Spiccato",
  tremolo: tr("Trémolo", "Tremolo"),
  slide: "Portamento",
  vibrato: "Vibrato",
  pedal: tr("Pédale", "Pedal"),
  mute: tr("Étouffé", "Muted"),
  roll: tr("Roulement", "Roll"),
  ghost: tr("Frappe légère", "Ghost note")
};

export function initial(piece: Piece, passage: number, id: PartId, scope: Scope, at = 0): Phrase {
  const section = piece.sections[piece.tide[passage].section];
  const to = section.chords.length * barOf(piece.meter);
  const ranges = phrasesOf(piece, passage, id, scope);
  const existing = ranges.find((p) => p.from <= at && at < p.to);
  if (existing) return { ...existing, to: Math.min(existing.to, to) };
  const inherited =
    scope === "passage" ? phrasesOf(piece, passage, id, "section").find((p) => p.from <= at && at < p.to) : undefined;
  const profile = inherited ?? piece.parts.find((p) => p.id === id)?.profile ?? neutral;
  return {
    ...profile,
    from: Math.max(inherited?.from ?? 0, ...ranges.filter((p) => p.to <= at).map((p) => p.to)),
    to: Math.min(to, inherited?.to ?? to, ...ranges.filter((p) => p.from > at).map((p) => p.from)),
    marks: inherited?.marks ?? []
  };
}

/** Audition the current section with its own mode and backing, including a resting soloist. */
export function listen(piece: Piece, passage: number, id: PartId, p: Phrase, solo: boolean, plain: boolean): Programme {
  const block = piece.tide[passage];
  const playing = layersOf(piece).slice(0, block.level);
  const track = plain
    ? putPhrase(piece, passage, id, "passage", { ...neutral, from: p.from, to: p.to, marks: [] })
    : piece;
  const audible = {
    ...track,
    tide: [{ ...track.tide[passage], level: piece.parts.length }],
    parts: track.parts.map((part) => ({
      ...part,
      on: part.id === id || (!solo && playing.some((b) => b.id === part.id))
    }))
  };
  const from = swung(piece.meter, piece.swing, p.from),
    to = swung(piece.meter, piece.swing, p.to);
  const sounds = excerpt(perform(audible), from, to).map((note) => ({
    ...note,
    length: Math.min(note.length, to - from - note.at)
  }));
  return { piece: audible, performance: { sounds, length: to - from } };
}
