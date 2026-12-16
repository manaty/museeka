import { locale, type Locale } from "../../ui/i18n";

type License = "public" | "cc" | "mixed" | "users";

const LICENSES: Record<License, Record<Locale, string>> = {
  public: { fr: "Domaine public", en: "Public domain" },
  cc: { fr: "Creative Commons", en: "Creative Commons" },
  mixed: { fr: "Licences variées", en: "Mixed licenses" },
  users: { fr: "Déposés par des utilisateurs", en: "Uploaded by users" }
};

const SOURCES: Array<{ name: string; url: string; license: License } & Record<Locale, string>> = [
  { name: "Mutopia Project", url: "https://www.mutopiaproject.org/", license: "public", fr: "Partitions et MIDI classiques.", en: "Classical scores and MIDI files." },
  { name: "IMSLP / Petrucci", url: "https://imslp.org/", license: "public", fr: "Vaste bibliothèque classique libre de droits.", en: "A vast library of classical music, free of rights." },
  { name: "Kunst der Fuge", url: "https://www.kunstderfuge.com/", license: "public", fr: "Bach, baroque et classique, très complet.", en: "Bach, baroque and classical, very thorough." },
  { name: "Classical Midi", url: "https://classicalmidi.co.uk/", license: "public", fr: "Catalogue classique anglais, en téléchargement libre.", en: "An English classical catalogue, free to download." },
  { name: "8notes", url: "https://www.8notes.com/midi/", license: "mixed", fr: "Partitions et MIDI, en partie payants.", en: "Scores and MIDI files, some of them paid." },
  { name: "MidiWorld", url: "https://www.midiworld.com/", license: "mixed", fr: "Pop, rock et classique : un vieux site, mais riche.", en: "Pop, rock and classical: an old site, but a rich one." },
  { name: "FreeMidi", url: "https://freemidi.org/", license: "users", fr: "Sélection populaire et variée.", en: "A varied, popular selection." },
  { name: "BitMidi", url: "https://bitmidi.com/", license: "users", fr: "Recherche rapide dans plus de 100 000 fichiers.", en: "Quick search through more than 100,000 files." },
  { name: "MuseScore", url: "https://musescore.com/", license: "cc", fr: "Partitions d'une communauté, souvent exportables en MIDI.", en: "A community's scores, often available as MIDI." },
  { name: "VGMusic", url: "https://www.vgmusic.com/", license: "mixed", fr: "Musiques de jeux vidéo faites par des fans.", en: "Video game music made by fans." }
];

/** Other people's sites, in the visitor's language. */
export const midiSources = SOURCES.map(({ name, url, license, ...description }) => ({ name, url, license: LICENSES[license][locale], description: description[locale] }));
