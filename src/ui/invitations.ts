import { hasKeptIsland } from "../data/keptIsland";
import type { Route } from "../studio/router";
import { locale, type Locale } from "./i18n";

type Words = { title: string; text: string; action: string };

/** One of the tools, shown for a moment between two pieces. */
export type Invitation = Words & {
  id: string;
  href: string;
  /** Address of its film and of the picture that stands in for it, without extension. */
  film: string;
};

/** In the order visitors meet them. The films are made by `npm run film:studio`. */
export const INVITATIONS: Array<Record<Locale, Words> & { id: string; page: Route; subject?: string; film?: string }> = [
  {
    id: "island",
    page: "music",
    fr: { title: "Et si tu créais ton île ?", text: "Choisis un morceau ou apporte le tien. Museeka en fait une île, avec une luciole pour chaque instrument.", action: "Créer mon île" },
    en: { title: "What would your island look like?", text: "Pick a song or bring your own. Museeka grows it into an island, with a firefly for every instrument.", action: "Create my island" }
  },
  {
    id: "world",
    page: "world",
    fr: { title: "Une musique où l'on se promène", text: "Tire une colline, baisse le soleil, fais monter la mer : tout ce que tu vois s'entend. Le morceau est à toi.", action: "Choisir un monde" },
    en: { title: "Walk around inside your music", text: "Pull up a hill, lower the sun, let the sea rise: you hear everything you see. The piece is yours.", action: "Choose a world" }
  },
  {
    id: "compose",
    page: "compose",
    fr: { title: "Compose ta musique", text: "Baisse le soleil, trace une ligne, pose des galets : chaque geste s'entend, et le morceau est à toi.", action: "Composer" },
    en: { title: "Compose your own music", text: "Lower the sun, trace a line, lay down pebbles: you hear every gesture, and the piece is yours.", action: "Compose" }
  },
  {
    id: "genres",
    page: "learn",
    subject: "genres",
    fr: { title: "Un air, quinze genres", text: "Du plain-chant au chiptune, le même air change d'habits à chaque halte. Écoute ce qui fait un blues, un reggae, une valse.", action: "Descendre le fleuve" },
    en: { title: "One tune, fifteen genres", text: "From plainchant to chiptune, the same tune changes clothes at every stop. Hear what makes a blues, a reggae, a waltz.", action: "Go down the river" }
  },
  {
    id: "land",
    page: "scene",
    fr: { title: "Sculpte le terrain", text: "Élève des montagnes, creuse des lacs et choisis les couleurs du sol.", action: "Sculpter une île" },
    en: { title: "Shape the land", text: "Raise mountains, dig lakes and choose the colors of the ground.", action: "Shape an island" }
  },
  {
    id: "midi",
    page: "midi",
    fr: { title: "Apporte ta musique", text: "Un MP3, un fichier MIDI ou le lien d'une vidéo YouTube : tu vois ses notes, tu écoutes ses mélodies, puis tu en fais une île.", action: "Ajouter un morceau" },
    en: { title: "Bring your own music", text: "An MP3, a MIDI file or the link to a YouTube video: see its notes, listen to its melodies, then turn it into an island.", action: "Add a song" }
  },
  {
    id: "learn",
    page: "learn",
    fr: { title: "Apprends à composer", text: "Huit leçons courtes, à l'oreille. Chacune allume une note, et les huit forment ta première phrase.", action: "Commencer" },
    en: { title: "Learn to compose", text: "Eight short lessons, by ear. Each one lights a note, and the eight make your first phrase.", action: "Start" }
  },
  {
    id: "stones",
    page: "music",
    fr: { title: "Déplace les pierres", text: "Touche une pierre de ton île pour l'entendre. Tu peux la glisser ailleurs : la luciole change de route pour la rejoindre.", action: "Essayer" },
    en: { title: "Move the stones", text: "Tap a stone on your island to hear it. Drag it somewhere else, and the firefly changes course to meet it.", action: "Try it" }
  },
  {
    id: "objects",
    page: "objects",
    fr: { title: "Habille tes notes", text: "Écoute dix instruments, et donne à chacun son objet et sa couleur : oiseau, harpe, coquillage, tambour…", action: "Choisir les objets" },
    en: { title: "Dress up your notes", text: "Listen to ten instruments, and give each one an object and a color: bird, harp, shell, drum…", action: "Choose the objects" }
  },
  {
    id: "melody",
    page: "melody",
    fr: { title: "Mets une mélodie à l'épreuve", text: "Pose des notes sur la grille, écoute le résultat, et découvre ce qui rend un air facile à reconnaître.", action: "Ouvrir le Melody Lab" },
    en: { title: "Put a melody to the test", text: "Place notes on the grid, listen to them, and find out what makes a tune easy to recognize.", action: "Open the Melody Lab" }
  },
  {
    id: "corpus",
    page: "corpus",
    film: `corpus.${locale}`,
    fr: { title: "Dis ce que tu ressens", text: "De courtes mélodies à écouter et à décrire : joyeuses, nostalgiques, faciles à fredonner ?", action: "Écouter et noter" },
    en: { title: "Say how it feels", text: "Listen to short melodies and describe them: joyful, nostalgic, easy to hum?", action: "Listen and rate" }
  }
];

const KEY = "museeka.invitation.v1";
let last = "";
try {
  last = window.localStorage.getItem(KEY) ?? "";
} catch {
  // No storage here: the round starts again with each visit.
}

/** The invitation for the next pause. They take turns, from one visit to the next. */
export function nextInvitation(): Invitation {
  // Someone who already has an island has accepted the first one.
  const round = INVITATIONS.filter(({ id }) => id !== "island" || !hasKeptIsland());
  const { id, page, subject, film = id, [locale]: words } = round[(round.findIndex(({ id }) => id === last) + 1) % round.length];
  return { id, href: `${import.meta.env.BASE_URL}studio/#/${page}${subject ? `/${subject}` : ""}`, film: `${import.meta.env.BASE_URL}films/${film}`, ...words };
}

/** Marks an invitation as seen, so that the next pause brings another one. */
export function rememberInvitation({ id }: Invitation): void {
  last = id;
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Remembered until the page closes.
  }
}
