import type { MusicEventKind } from "../../core/types";
import { locale } from "../../ui/i18n";

const fr = {
  lead: "Tes morceaux, tels que Museeka les lit.",
  add: "Ajouter MP3, vidéo ou MIDI",
  library: "Morceaux",
  added: (when: number) => `Ajouté le ${new Date(when).toLocaleDateString(locale)}`,
  composed: "Composé dans Museeka",
  rewrite: "Continuer à composer",
  remove: (name: string) => `Supprimer ${name}`,
  where: "Où trouver des fichiers MIDI",
  whereHint: "Ces sites ne dépendent pas de Museeka. Vérifie la licence d'un morceau avant de le partager.",
  grow: "Faire pousser une île",
  wholeSong: "Tout le morceau",
  restart: "Reprendre au début",
  loading: "Chargement des sons",
  kinds: {
    note: (count: number) => (count === 1 ? "note seule" : "notes seules"),
    chord: (count: number) => (count === 1 ? "accord" : "accords"),
    phrase: (count: number) => (count === 1 ? "trait rapide" : "traits rapides"),
    drone: (count: number) => (count === 1 ? "note tenue" : "notes tenues"),
    percussion: (count: number) => (count === 1 ? "coup de percussion" : "coups de percussion")
  } as Record<MusicEventKind, (count: number) => string>,
  melodies: "Mélodies trouvées",
  melodiesHint: "Les pistes qui portent sans doute la mélodie, de la plus sûre à la moins sûre.",
  candidate: (sure: number, alone: number, notes: number, range: number) => `Sûr à ${sure} % · ${notes} notes, à ${alone} % une par une · étendue de ${range} demi-tons`,
  origin: (track: number, method: string) => `Piste ${track}, ${method}`,
  alone: "Écouter seule",
  toCorpus: "Ajouter au corpus",
  inCorpus: (name: string) => `${name} est maintenant dans le corpus.`,
  openCorpus: "Ouvrir le corpus",
  noMelody: "Aucune mélodie trouvée. Si tu as ajouté ce fichier il y a longtemps, ajoute-le de nouveau.",
  events: (count: number) => `Tous les événements (${count})`,
  columns: ["Début", "Genre", "Durée", "Notes", "Force", "Instrument"],
  badFile: (name: string) => `« ${name} » n'est ni un son, ni une vidéo, ni un fichier MIDI.`,
  noNotes: (name: string) => `« ${name} » ne contient aucune note.`,
  noRoom: (name: string) => `Ce navigateur n'a plus la place de garder « ${name} ». Il disparaîtra quand tu reviendras à l'accueil ou fermeras la page.`,
  noSound: "Les sons n'ont pas pu être chargés. Vérifie ta connexion, puis réessaie.",
  noLibrary: "Les morceaux n'ont pas pu être chargés. Vérifie ta connexion, puis recharge la page."
};

const en: typeof fr = {
  lead: "Your songs, the way Museeka reads them.",
  add: "Add MP3, video or MIDI",
  library: "Songs",
  added: (when) => `Added ${new Date(when).toLocaleDateString(locale)}`,
  composed: "Composed in Museeka",
  rewrite: "Keep composing",
  remove: (name) => `Delete ${name}`,
  where: "Where to find MIDI files",
  whereHint: "These sites have nothing to do with Museeka. Check a song's license before you share it.",
  grow: "Grow an island",
  wholeSong: "Whole song",
  restart: "Back to the start",
  loading: "Loading the sounds",
  kinds: {
    note: (count) => (count === 1 ? "single note" : "single notes"),
    chord: (count) => (count === 1 ? "chord" : "chords"),
    phrase: (count) => (count === 1 ? "quick run" : "quick runs"),
    drone: (count) => (count === 1 ? "held note" : "held notes"),
    percussion: (count) => (count === 1 ? "drum hit" : "drum hits")
  },
  melodies: "Melodies found",
  melodiesHint: "The tracks most likely to carry the tune, best guess first.",
  candidate: (sure, alone, notes, range) => `${sure}% sure · ${notes} notes, ${alone}% one at a time · range of ${range} semitones`,
  origin: (track, method) => `Track ${track}, ${method}`,
  alone: "Hear it alone",
  toCorpus: "Add to the corpus",
  inCorpus: (name) => `${name} is now in the corpus.`,
  openCorpus: "Open the corpus",
  noMelody: "No melody found. If you added this file a long time ago, add it again.",
  events: (count) => `Every event (${count})`,
  columns: ["Start", "Kind", "Length", "Notes", "Velocity", "Instrument"],
  badFile: (name) => `“${name}” is not a sound, a video or a MIDI file.`,
  noNotes: (name) => `“${name}” has no notes in it.`,
  noRoom: (name) => `This browser has no room left to keep “${name}”. It will be gone once you go back to the home page or close this one.`,
  noSound: "The sounds could not be loaded. Check your connection, then try again.",
  noLibrary: "The songs could not be loaded. Check your connection, then reload the page."
};

export const words = locale === "fr" ? fr : en;
