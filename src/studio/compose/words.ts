import type { Gesture } from "../../compose/advice";
import type { CueId } from "../../compose/game";
import type { GrooveId, StoryId } from "../../compose/inspire";
import type { JourneyId } from "../../compose/journeys";
import type { CounterRole, RingId } from "../../compose/piece";
import type { Meter } from "../../compose/rhythm";
import type { SceneId } from "../../compose/scenes";
import type { ChordColor, Mode } from "../../compose/theory";
import type { PartId, VoiceId } from "../../compose/voices";
import { locale } from "../../ui/i18n";
import type { Takeaway } from "./takeaway";

const fr = {
  gestures: {
    light: {
      name: "Lumière",
      title: "Choisis la lumière",
      secret: "Fais glisser le soleil. Sa hauteur donne l'humeur, son trajet la vitesse."
    },
    journey: {
      name: "Voyage",
      title: "Trace le voyage",
      secret: "Chaque île est un accord. En bas, on est chez soi. Plus on monte, plus on a envie de rentrer."
    },
    theme: {
      name: "Thème",
      title: "Dessine le thème",
      secret: "Trace la ligne d'un trait, comme une colline. Au sol, touche un bond pour le couper en deux."
    },
    stars: {
      name: "Constellations",
      title: "Raconte-le",
      secret: "On retient une mélodie parce qu'elle revient. Fais voyager la même figure dans le ciel."
    },
    wheel: {
      name: "Roue",
      title: "Fais tourner le rythme",
      secret: "Un rythme est un cercle. Pose des galets : chaque anneau dessine sa propre forme."
    },
    tide: {
      name: "Marée",
      title: "Fais monter la marée",
      secret: "Chaque couche est un instrument. La marée choisit ceux qu'on entend, comme dans un jeu quand la tension monte."
    },
    loop: {
      name: "Boucle",
      title: "Referme la boucle",
      secret: "Voici tout ton morceau. Sa fin touche son début : il peut tourner sans fin."
    }
  } satisfies Record<Gesture, { name: string; title: string; secret: string }>,

  gesturesLabel: "Les sept gestes",
  next: (name: string) => `Suivant : ${name}`,
  surprise: "Surprends-moi",
  undo: "Défaire",
  redo: "Refaire",
  tuning: "Les instruments s'accordent",
  section: (letter: string) => `Partie ${letter}`,
  notices: {
    sound: "Un instrument n'est pas arrivé. Vérifie ta connexion, puis relance la lecture.",
    room: "Ce navigateur n'a plus la place de garder ton morceau. Télécharge-le depuis la Boucle pour ne pas le perdre.",
    gone: "Ce morceau n'est plus dans ce navigateur.",
    file: (name: string) => `« ${name} » n'est pas un morceau du Studio.`
  },

  remarks: {
    title: "Ce que l'oreille remarque",
    home: "Le voyage part de la maison",
    elsewhere: "Cette partie commence ailleurs que la première",
    away: "Il s'éloigne assez pour qu'on ait envie de rentrer",
    back: "Le dernier accord ramène au début",
    summit: "La ligne a un seul sommet, ou un seul creux",
    reach: "Elle tient dans une octave : on peut la chanter",
    breath: "Elle respire, sur une note longue ou un silence",
    known: "On reconnaît la figure quand elle revient",
    change: "Elle se transforme au moins une fois",
    ending: "La fin est une question ou une réponse",
    ground: "Le premier temps est posé",
    shapes: "Au moins trois anneaux dessinent des formes différentes",
    air: "Il reste de l'air entre les galets",
    swell: "La marée passe par trois hauteurs",
    patience: "Elle garde le plus fort pour plus tard",
    contrast: "Une seconde partie change de paysage",
    length: "La boucle dure assez pour ne pas lasser",
    layers: "Quatre couches peuvent aller et venir",
    seam: "La fin donne envie de réentendre le début"
  } as Record<string, string>,

  start: {
    title: "Où commence ta musique ?",
    hint: "Choisis un lieu. Il sonne déjà, et tout peut y changer.",
    mine: "Tes morceaux",
    untitled: "Sans titre",
    open: (name: string) => `Ouvrir ${name}`,
    remove: (name: string) => `Supprimer ${name}`,
    confirm: "Supprimer pour de bon ?",
    yes: "Supprimer",
    no: "Garder",
    file: "Ouvrir un morceau enregistré"
  },
  scenes: {
    forest: ["Forêt", "Une valse claire sous les feuilles"],
    village: ["Village", "Jour de marché, on se salue"],
    stars: ["Étoiles", "Lent, immense, sans un bruit"],
    ocean: ["Océan", "Le large et son balancement"],
    tavern: ["Taverne", "On tape du pied sur le plancher"],
    memory: ["Souvenir", "Un piano, une lettre retrouvée"],
    battle: ["Bataille", "Tambours, cordes, pas de recul"],
    cave: ["Grotte", "Quelque chose respire au fond"],
    arcade: ["Arcade", "Huit bits et un cœur rapide"],
    blank: ["Page blanche", "Tout reste à dessiner"]
  } satisfies Record<SceneId, [string, string]>,

  light: {
    modes: {
      lydian: ["Féerique", "lydien"],
      major: ["Joyeux", "majeur"],
      mixolydian: ["Aventureux", "mixolydien"],
      dorian: ["Rêveur", "dorien"],
      minor: ["Mélancolique", "mineur"],
      phrygian: ["Menaçant", "phrygien"]
    } satisfies Record<Mode, [string, string]>,
    mode: "Humeur",
    sun: "Soleil",
    slow: "lent",
    fast: "vif",
    tempo: "Vitesse",
    beats: (tempo: number) => `${tempo} battements par minute`,
    paces: ["Berceuse", "Promenade", "Danse", "Course"],
    scale: "Les sept notes",
    became: (from: string, to: string) => `${from} devient ${to}`,
    same: "Entre deux lumières voisines, une seule note change.",
    meter: "Mesure",
    meters: { "4/4": ["Marche", "à 4 temps"], "3/4": ["Valse", "à 3 temps"], "6/8": ["Bercé", "à 6/8"] } satisfies Record<Meter, [string, string]>,
    home: "Note de départ"
  },

  journey: {
    calm: "repos",
    storm: "tension",
    dark: "ombre",
    bright: "lumière",
    island: (chord: string, pull: string) => `${chord}, ${pull}`,
    pulls: ["on est chez soi", "un peu loin", "loin", "envie de rentrer"],
    far: "terre lointaine",
    stops: "Ton voyage",
    stop: (index: number, chord: string) => `Étape ${index} : ${chord}`,
    current: "Les courants montrent où cet accord a envie d'aller.",
    colors: "Couleur de cet accord",
    color: { seventh: "Velours", ninth: "Étoile", sus2: "Brume", sus4: "Attente" } satisfies Record<ChordColor, string>,
    plain: "Nu",
    bars: "Longueur",
    bar: (count: number) => `${count} étapes`,
    follow: "Chercher des îles pour mon thème",
    famous: "Voyages célèbres",
    routes: {
      friends: "Les quatre amis",
      canon: "Le canon",
      ballad: "La ballade",
      dawn: "L'aube",
      memory: "Le souvenir",
      victory: "La victoire",
      wonder: "L'émerveillement",
      tale: "Le conte",
      epic: "L'épopée",
      andalusian: "L'andalouse",
      night: "La nuit",
      legend: "La légende",
      quest: "La quête",
      lament: "La plainte",
      secret: "Le secret"
    } satisfies Record<JourneyId, string>
  },

  theme: {
    note: (index: number) => `Note ${index}`,
    hop: (index: number, length: number) => `Bond ${index}, ${length} pas. Appuie pour le couper en deux`,
    silence: (index: number) => `Silence ${index}. Appuie pour y poser une note`,
    landing: (index: number) => `Fin du bond ${index}`,
    rhythm: "D'autres rythmes pour la même ligne",
    rhythmOf: (notes: number) => `Rythme de ${notes} notes`,
    chosen: (name: string) => `Note choisie : ${name}`,
    split: "Couper en deux",
    merge: "Prolonger",
    hush: "Faire silence",
    span: "Durée du thème",
    spans: { 1: "1 mesure", 2: "2 mesures" },
    magnet: "Aimant",
    magnetHint: "Les notes qui durent glissent vers l'accord le plus proche.",
    apart: (index: number) => `Tu écris la constellation ${index} à part. Le thème ne change pas.`,
    backToTheme: "Revenir au thème"
  },

  ear: {
    title: "Un air en tête ?",
    hum: "Le fredonner",
    tap: "Taper son rythme",
    opening: "Autorise le micro pour que la luciole t'entende.",
    humming: "Fredonne ton thème sur « la ».",
    kept: "Ta voix ne quitte pas cet appareil.",
    tapping: "Tape ton rythme ici.",
    byKey: "La barre d'espace marche aussi.",
    done: "C'est ça",
    cancel: "Annuler",
    heard: (notes: number) => (notes === 1 ? "1 note entendue." : `${notes} notes entendues.`),
    chords: "Trouver ses accords",
    closed: "Le micro est fermé. Autorise-le pour cette page dans ton navigateur, puis réessaie.",
    nothing: "Aucune mélodie entendue. Chante un peu plus fort, sur « la », et détache les notes."
  },

  stars: {
    cell: (index: number, about: string) => `Constellation ${index} : ${about}`,
    cellName: (index: number) => `Constellation ${index}`,
    plain: "le thème",
    apart: "ses propres notes",
    raised: (steps: number) => `${steps > 0 ? "plus haut" : "plus bas"} de ${Math.abs(steps)}`,
    turns: {
      up: "Plus haut",
      down: "Plus bas",
      mirror: "Miroir",
      backward: "À rebours",
      question: "Question",
      answer: "Réponse",
      rest: "Silence",
      own: "Écrire à part"
    },
    follow: "Suivre le thème",
    edit: "Retoucher ses notes",
    stories: "Façons de raconter",
    story: {
      dialogue: "Dialogue",
      stairs: "Escalier",
      return: "Retour",
      mirror: "Reflet",
      breath: "Souffle",
      spiral: "Spirale"
    } satisfies Record<StoryId, string>
  },

  wheel: {
    rings: { cascade: "Cascade", chords: "Accords", bass: "Basse", low: "Grave", bright: "Clair", grain: "Grain", wood: "Bois" } satisfies Record<RingId, string>,
    lanes: {
      cascade: "Les notes de l'accord, une à une. Plus loin du cœur, plus aigu.",
      chords: "Sans galet, l'accord est tenu. Avec, il danse. Au bord, plus fort.",
      bass: "Du cœur vers le bord : la racine, la quinte, l'octave, puis l'élan vers l'accord suivant.",
      low: "Le tambour grave, les pieds de la musique. Au bord, plus fort.",
      bright: "La caisse claire, qui répond au grave. Au bord, plus fort.",
      grain: "Les petites cymbales, qui comptent le temps. Au bord, plus fort.",
      wood: "Le bois, qui surprend entre les temps. Au bord, plus fort."
    } satisfies Record<RingId, string>,
    pebbles: (count: number) => (count === 0 ? "aucun galet" : count === 1 ? "1 galet" : `${count} galets`),
    step: (ring: string, step: number) => `${ring}, pas ${step}`,
    spread: "Répartir les galets",
    spin: "Tourner",
    spinBack: "Tourner l'anneau en arrière",
    spinOn: "Tourner l'anneau en avant",
    grooves: "Des roues qui roulent déjà",
    groove: { lullaby: "Berceuse", stroll: "Balade", dance: "Danse", gallop: "Galop", rain: "Pluie" } satisfies Record<GrooveId, string>
  },

  tide: {
    parts: { pad: "Nappe", bass: "Basse", cascade: "Cascade", melody: "Mélodie", counter: "Contrechant", drums: "Percussions" } satisfies Record<PartId, string>,
    voices: {
      mist: "Brume",
      strings: "Cordes",
      choir: "Chœur",
      horn: "Cor",
      piano: "Piano",
      guitar: "Guitare",
      harp: "Harpe",
      musicbox: "Boîte à musique",
      bells: "Clochettes",
      bows: "Archets",
      flute: "Flûte",
      ocarina: "Ocarina",
      violin: "Violon",
      cello: "Violoncelle",
      bass: "Guitare basse",
      sub: "Basse profonde",
      chip: "Console",
      chipbass: "Basse console",
      soft: "Balais",
      hands: "Mains",
      taiko: "Grands tambours",
      kit: "Batterie",
      retro: "Boîte à rythmes"
    } satisfies Record<VoiceId, string>,
    passage: (index: number, letter: string) => `Niveau de l'eau, passage ${index}, partie ${letter}`,
    passageName: (index: number) => `Passage ${index}`,
    which: "Partie jouée",
    repeat: "Répéter",
    remove: "Retirer",
    contrast: (letter: string) => `Écrire une partie ${letter} qui contraste`,
    rewrite: (letter: string) => `Réinventer la partie ${letter}`,
    layers: "Les couches, de la surface au fond",
    up: (part: string) => `Monter ${part}`,
    down: (part: string) => `Descendre ${part}`,
    voiceOf: (part: string) => `Instrument, ${part}`,
    volume: (part: string) => `Volume, ${part}`,
    counter: "Contrechant",
    roles: {
      thread: ["Fil", "Une ligne lente qui glisse sous la mélodie."],
      shadow: ["Ombre", "La mélodie, doublée quelques notes plus bas."],
      echo: ["Écho", "La mélodie revient une demi-mesure plus tard."]
    } satisfies Record<CounterRole, [string, string]>
  },

  takeaway: {
    position: "Où en est la musique",
    name: "Nom du morceau",
    game: "Dans un jeu",
    gameHint: "C'est le jeu qui choisit la marée, selon ce que vit le joueur. Essaie :",
    intensity: "Intensité",
    calm: "calme",
    danger: "danger",
    byTide: "la marée du morceau",
    heard: (parts: string[]) => `On entend ${parts.join(", ")}`,
    backToTide: "Revenir à ma marée",
    cues: "Quatre signaux",
    cuesHint: "Le début de ton thème, pour les grands moments du jeu.",
    cue: { treasure: "Trésor", victory: "Victoire", defeat: "Défaite", alarm: "Alerte" } satisfies Record<CueId, string>,
    take: "Emporte ta musique",
    files: {
      kit: ["Kit de jeu", "Boucle, couches, signaux et mode d'emploi"],
      song: ["Morceau", "WAV, avec une fin"],
      loop: ["Boucle", "WAV, sans couture"],
      midi: ["Partition", "MIDI"],
      file: ["Fichier du Studio", "Pour le rouvrir ici"]
    } satisfies Record<Takeaway, [string, string]>,
    packing: (percent: number) => `Le groupe enregistre, ${percent} %. Tu peux continuer à composer.`,
    failed: "L'enregistrement s'est interrompu. Vérifie ta connexion et réessaie.",
    credit: "Dans un jeu, cite les enregistrements dont ta musique se sert : le kit contient les lignes à copier.",
    island: "Dans Museeka",
    islandHint: "Chaque note devient une pierre, et la musique un vol au-dessus d'elles.",
    grow: "En faire une île",
    leafletName: "LISEZ-MOI.txt",
    leaflet: ({ name, key, mode, tempo, meter, layers }: Leaflet) => `${name}
Composé dans le Studio Museeka, https://museeka.com/studio/
${key} ${fr.light.modes[mode][1]}, ${tempo} battements par minute, ${meter}.


CE QUE CONTIENT CE DOSSIER

loop.wav      Le morceau, qui recommence sans couture.
layers/       Ses couches, de la plus calme à la plus vive. Elles durent toutes le même temps.
${layers.map(({ id, file }) => `                ${file.replace("layers/", "").padEnd(16)}${fr.tide.parts[id].toLowerCase()}`).join("\n")}
cues/         Quatre signaux tirés du thème : trésor, victoire, défaite, alerte.
music.mid     Les notes, pour un autre logiciel.
piece.json    Le morceau, à rouvrir dans le Studio.
CREDITS.txt   Les lignes à copier dans les crédits de ton jeu.


UNE MUSIQUE QUI SUIT LE JEU

Lance toutes les couches au même instant, en boucle, et ne touche plus qu'à leur volume : la première
seule pour explorer, toutes ensemble pour le combat. Un changement qui dure deux secondes passe
inaperçu, et la musique semble écrite pour ce que vit le joueur.

Web     Copie ce dossier dans ton jeu, puis :

            import { MuseekaMusic } from "./museeka-music.js";
            const music = await MuseekaMusic.load("music.json");
            bouton.addEventListener("click", () => music.play());
            music.setIntensity(0.4); // 0 : calme, 1 : toutes les couches
            music.cue("victory");

Godot   Un AudioStreamSynchronized (Godot 4.3), une couche par flux, puis set_sync_stream_volume.
Unity   Une AudioSource par couche avec Loop coché, lancées ensemble par PlayScheduled, puis volume.
`,
    credits: (name: string, instruments: string[]) =>
      `Musique : « ${name} », composée avec le Studio Museeka, https://museeka.com\n${
        instruments.length > 0
          ? `Instruments : ${instruments.join(", ")}, enregistrements du projet tonejs-instruments,\nhttps://github.com/Makefully-Studios/tonejs-instruments, sous licence CC BY 3.0,\nhttps://creativecommons.org/licenses/by/3.0/\n`
          : ""
      }`
  }
};

type Leaflet = { name: string; key: string; mode: Mode; tempo: number; meter: Meter; layers: Array<{ id: PartId; file: string }> };

export const words = fr;
