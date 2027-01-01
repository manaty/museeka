import { locale } from "../ui/i18n";

/** What a door is called, then what is behind it. */
type Sign = [name: string, about: string];

const fr = {
  /** In the tab of the browser. */
  page: "Museeka, dessine une ligne et c'est déjà une musique",
  title: ["Dessine une ligne.", "C'est déjà une musique."],
  about: {
    first: "Apprends, compose, transforme : six portes sur la même musique.",
    drawn: "C'est ta musique. Continue-la, entre dedans, ou fais-en une île.",
    /** To a browser that lets no sound out before a real click. */
    calling: "C'est ta musique. Touche «\u00a0Écouter\u00a0» pour l'entendre.",
    kept: (name: string) => `Ton dernier morceau : ${name}. Dessine, et c'en est un autre.`
  },
  line: "La mélodie, une étoile par note. Trace une ligne pour la changer.",
  listen: "Écouter",
  pause: "Pause",
  another: "Une autre ligne",
  trouble: "Le son n'a pas pu venir. Vérifie ta connexion, puis réessaie.",
  lost: "Ce navigateur n'a pas la place de garder ta ligne : elle ne te suivra pas. Pour continuer sans elle, choisis encore une fois où aller.",
  doors: {
    learn: ["Apprendre", "Huit leçons courtes, à l'oreille"],
    genres: ["Les genres", "Un air, quinze genres, mille ans d'histoire"],
    compose: ["Composer", "Sept gestes pour écrire ta musique"],
    world: ["Mondes", "Ta musique devient un paysage"],
    midi: ["MP3 en notes", "Un MP3 ou une vidéo YouTube devient un MIDI"],
    island: ["L'île", "Une île en 3D que la musique réveille"]
  } satisfies Record<string, Sign>,
  /** What the doors say once they open on the music of the visitor, by its name when it has one. */
  carried: {
    compose: (name: string) => (name ? `Reprends ${name}` : "Continue ta musique"),
    world: (name: string) => (name ? `Entre dans ${name}` : "Entre dans ta musique")
  },
  mine: "Ton île t'attend",
  ours: "L'île de Museeka",
  grow: "Créer la mienne",
  plant: "En faire une île",
  quoted: (name: string) => `«\u00a0${name}\u00a0»`,
  tune: (number: number) => (number > 1 ? `Ma ligne ${number}` : "Ma ligne")
};

const en: typeof fr = {
  page: "Museeka, draw a line and it's already music",
  title: ["Draw a line.", "It's already music."],
  about: {
    first: "Learn, compose, transform: six doors onto the same music.",
    drawn: "This is your music. Carry on with it, step into it, or grow it into an island.",
    calling: "This is your music. Tap “Listen” to hear it.",
    kept: (name) => `Your last piece: ${name}. Draw, and it becomes another.`
  },
  line: "The melody, one star for each note. Draw a line to change it.",
  listen: "Listen",
  pause: "Pause",
  another: "Another line",
  trouble: "The sound could not come. Check your connection, then try again.",
  lost: "This browser has no room to keep your line, so it will not follow you. To go on without it, choose once more where to go.",
  doors: {
    learn: ["Learn", "Eight short lessons, by ear"],
    genres: ["Genres", "One tune, fifteen genres, a thousand years of history"],
    compose: ["Compose", "Seven gestures to write your music"],
    world: ["Worlds", "Your music becomes a landscape"],
    midi: ["MP3 to notes", "An MP3 or a YouTube video becomes a MIDI file"],
    island: ["The island", "A 3D island that music wakes"]
  },
  carried: {
    compose: (name) => (name ? `Carry on with ${name}` : "Carry on with your music"),
    world: (name) => (name ? `Step into ${name}` : "Step into your music")
  },
  mine: "Your island is waiting",
  ours: "Museeka's island",
  grow: "Create my own",
  plant: "Grow it into an island",
  quoted: (name) => `“${name}”`,
  tune: (number) => (number > 1 ? `My line ${number}` : "My line")
};

export const words = locale === "fr" ? fr : en;
