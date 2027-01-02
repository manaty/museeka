import type { Gesture } from "../../compose/advice";
import type { CueId } from "../../compose/game";
import type { GrooveId, StoryId } from "../../compose/inspire";
import type { JourneyId } from "../../compose/journeys";
import type { CounterRole, RingId, WorldId } from "../../compose/piece";
import type { Meter } from "../../compose/rhythm";
import type { SceneId } from "../../compose/scenes";
import type { RecordingId } from "../../compose/sound/samples";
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
    file: (name: string) => `« ${name} » n'est pas un morceau de Museeka.`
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
    peaks: ["Sommets", "Un appel, et l'écho qui répond"],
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
    current: "Les courants partent de l'étape d'avant et montrent où elle a envie d'aller.",
    sparks: "Une étincelle marque les accords où l'étape d'avant a envie d'aller.",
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
    pulled: (drawn: string, sung: string) => `${drawn}, attiré vers ${sung}`,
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
    magnetHint: "Les notes qui durent glissent vers la note la plus proche de l'accord.",
    blue: "Notes bleues",
    blueHint: "La troisième et la septième note de la gamme descendent d'un demi-ton, comme dans le blues.",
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
    sound: (instrument: string) => `Son, ${instrument}`,
    pebbles: (count: number) => (count === 0 ? "aucun galet" : count === 1 ? "1 galet" : `${count} galets`),
    step: (ring: string, step: number) => `${ring}, pas ${step}`,
    spread: "Répartir les galets",
    spin: "Tourner",
    spinBack: "Tourner l'anneau en arrière",
    spinOn: "Tourner l'anneau en avant",
    swing: "Balancement",
    straight: "Droit",
    pairs: { 2: "En croches", 1: "En doubles" },
    late: "Force du balancement",
    swingHint: "Les notes vont par deux : une longue, une courte. En croches, c'est le swing du jazz. En doubles, celui du hip-hop.",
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
      viola: "Alto", oboe: "Hautbois", clarinet: "Clarinette", bassoon: "Basson", trombone: "Trombone",
      chipbass: "Basse console",
      soft: "Balais",
      hands: "Mains",
      taiko: "Grands tambours",
      kit: "Batterie",
      retro: "Batterie console",
      harpsichord: "Clavecin",
      saloon: "Piano de saloon",
      epiano: "Piano électrique",
      organ: "Orgue",
      reeds: "Harmonica",
      electric: "Guitare électrique",
      drive: "Guitare saturée",
      muted: "Guitare étouffée",
      upright: "Contrebasse",
      funkbass: "Basse funk",
      sax: "Saxophone",
      trumpet: "Trompette",
      brass: "Cuivres",
      bell: "Cloche et tambours",
      jazz: "Batterie de jazz",
      club: "Boîte à rythmes"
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
      echo: ["Écho", "La mélodie revient une demi-mesure plus tard."],
      answer: ["Réponse", "Quelqu'un écoute, et répond à la mélodie dans ses silences."]
    } satisfies Record<CounterRole, [string, string]>
  },

  land: {
    name: "Monde",
    hint: "Tout ce que tu vois s'entend. Glisse pour changer, touche pour t'approcher.",
    secret(gesture: Gesture, world: WorldId): string {
      const [flyer, rising] = fr.land.beings[world];
      return {
        light: "Fais glisser le soleil. Sa hauteur donne l'humeur, son trajet la vitesse.",
        journey: "Chaque colline est un accord. En bas, on est chez soi. Plus elle monte, plus on a envie de rentrer.",
        theme: `Chaque ${flyer} est une note. Trace leur route d'un seul trait, comme une colline.`,
        stars: "On retient une mélodie parce qu'elle revient. Fais passer le même groupe plus haut, plus bas, à l'envers.",
        wheel: "Un rythme est un cercle. Pose des galets : chaque anneau dessine sa propre forme.",
        tide: `${rising} réveille les instruments qu'elle touche. Tire-la vers le haut ou vers le bas, passage après passage.`,
        loop: "Ton monde est rond : sa fin touche son début. Fais-le tourner, il ne s'arrête jamais."
      }[gesture];
    },
    /** What the notes of a melody are in each world, and what rises there when more parts come in. */
    beings: {
      ocean: ["mouette", "L'eau"],
      forest: ["papillon", "La brume"],
      village: ["cerf-volant", "L'eau"],
      peaks: ["grue de papier", "La mer de nuages"],
      deep: ["méduse", "L'eau sombre"],
      stars: ["comète", "L'aurore"],
      arcade: ["oiseau", "La piste"]
    } satisfies Record<WorldId, [string, string]>,
    hill: (index: number) => `Colline ${index}`,
    wheel: "Roue du rythme",
    rhythm: (id: GrooveId | null): string => (id ? fr.wheel.groove[id] : "Ton rythme"),
    own: "Une lumière à part pour ce passage",
    passages: "Les passages",
    passage: (index: number, letter: string) => `Passage ${index}, partie ${letter}`,
    wish: "Pour aller plus loin",
    whole: "Rien ne manque à ce morceau.",
    take: "L'emporter",
    grow: "Faire pousser le reste",
    move: "Changer de monde",
    drawings: "Les sept dessins",
    gallery: "Dans quel monde ?",
    galleryHint: "Un monde est un morceau entier : sa lumière, ses accords, son thème, son rythme, tout s'y voit et tout s'y change.",
    blank: "Tout à composer",
    mine: "Tes mondes",
    worlds: {
      ocean: ["L'archipel", "Un vapeur entre les îles"],
      forest: ["La forêt", "Une roulotte dans les fougères"],
      village: ["Le village", "Des toits, des lanternes, une grande roue"],
      peaks: ["Les sommets", "Un petit train au-dessus des nuages"],
      deep: ["Les profondeurs", "Un nautile parmi les méduses"],
      stars: ["Les îles du ciel", "Des cristaux et des comètes"],
      arcade: ["La ville néon", "Des pixels et un soleil rayé"]
    } satisfies Record<WorldId, [string, string]>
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
      file: ["Fichier Museeka", "Pour le rouvrir ici"]
    } satisfies Record<Takeaway, [string, string]>,
    packing: (percent: number) => `Le groupe enregistre, ${percent} %. Tu peux continuer à composer.`,
    failed: "L'enregistrement s'est interrompu. Vérifie ta connexion et réessaie.",
    credit: "Dans un jeu, cite les enregistrements dont ta musique se sert : le kit contient les lignes à copier.",
    island: "Dans Museeka",
    islandHint: "Chaque note devient une pierre, et la musique un vol au-dessus d'elles.",
    grow: "En faire une île",
    leafletName: "LISEZ-MOI.txt",
    leaflet: ({ name, key, mode, tempo, meter, layers }: Leaflet) => `${name}
Composé dans Museeka, https://museeka.com
${key} ${fr.light.modes[mode][1]}, ${tempo} battements par minute, ${meter}.


CE QUE CONTIENT CE DOSSIER

loop.wav      Le morceau, qui recommence sans couture.
layers/       Ses couches, de la plus calme à la plus vive. Elles durent toutes le même temps.
${layers.map(({ id, file }) => `                ${file.replace("layers/", "").padEnd(16)}${fr.tide.parts[id].toLowerCase()}`).join("\n")}
cues/         Quatre signaux tirés du thème : trésor, victoire, défaite, alerte.
music.mid     Les notes, pour un autre logiciel.
piece.json    Le morceau, à rouvrir dans Museeka.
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

        Pour un jeu plus léger, convertis les .wav en .flac, qui bouclent aussi bien, et change
        leur nom dans music.json.

Godot   Un AudioStreamSynchronized (Godot 4.3), une couche par flux, puis set_sync_stream_volume.
Unity   Une AudioSource par couche avec Loop coché, lancées ensemble par PlayScheduled, puis volume.
`,
    /** What was recorded, whatever the Studio makes of it. */
    recordings: {
      piano: "piano",
      harp: "harpe",
      guitar: "guitare à cordes en nylon",
      bells: "xylophone",
      flute: "flûte",
      violin: "violon",
      cello: "violoncelle",
      horn: "cor d'harmonie",
      bass: "guitare basse",
      electric: "guitare électrique",
      sax: "saxophone",
      trumpet: "trompette",
      reeds: "harmonium"
    } satisfies Record<RecordingId, string>,
    credits: (name: string, instruments: string[]) =>
      `Musique : « ${name} », composée avec Museeka, https://museeka.com\n${
        instruments.length > 0
          ? `Instruments : ${instruments.join(", ")}, enregistrements du projet tonejs-instruments,\nhttps://github.com/Makefully-Studios/tonejs-instruments, sous licence CC BY 3.0,\nhttps://creativecommons.org/licenses/by/3.0/\n`
          : ""
      }`
  }
};

type Leaflet = { name: string; key: string; mode: Mode; tempo: number; meter: Meter; layers: Array<{ id: PartId; file: string }> };

const en: typeof fr = {
  gestures: {
    light: {
      name: "Light",
      title: "Choose the light",
      secret: "Drag the sun. Its height sets the mood, its path sets the speed."
    },
    journey: {
      name: "Journey",
      title: "Chart the journey",
      secret: "Each island is a chord. At the bottom, you are home. The higher you go, the more you long to return."
    },
    theme: {
      name: "Theme",
      title: "Draw the theme",
      secret: "Trace the line in one stroke, like a hill. On the ground, tap a hop to cut it in two."
    },
    stars: {
      name: "Constellations",
      title: "Tell its story",
      secret: "We remember a melody because it comes back. Send the same figure traveling across the sky."
    },
    wheel: {
      name: "Wheel",
      title: "Spin the rhythm",
      secret: "A rhythm is a circle. Lay down pebbles: each ring draws a shape of its own."
    },
    tide: {
      name: "Tide",
      title: "Raise the tide",
      secret: "Each layer is an instrument. The tide chooses which ones are heard, as in a game when the tension rises."
    },
    loop: {
      name: "Loop",
      title: "Close the loop",
      secret: "Here is your whole piece. Its end touches its beginning: it can turn forever."
    }
  },

  gesturesLabel: "The seven gestures",
  next: (name) => `Next: ${name}`,
  surprise: "Surprise me",
  undo: "Undo",
  redo: "Redo",
  tuning: "The instruments are tuning up",
  section: (letter) => `Part ${letter}`,
  notices: {
    sound: "One instrument did not arrive. Check your connection, then press play again.",
    room: "This browser has no room left to keep your piece. Download it from the Loop so you don't lose it.",
    gone: "This piece is no longer in this browser.",
    file: (name) => `“${name}” is not a Museeka piece.`
  },

  remarks: {
    title: "What the ear notices",
    home: "The journey sets out from home",
    elsewhere: "This part begins somewhere else than the first one",
    away: "It goes far enough to make you want to come back",
    back: "The last chord leads back to the start",
    summit: "The line has a single peak, or a single dip",
    reach: "It stays within an octave: you can sing it",
    breath: "It breathes, on a long note or a silence",
    known: "You recognize the figure when it comes back",
    change: "It changes at least once",
    ending: "It ends on a question or an answer",
    ground: "The first beat is planted",
    shapes: "At least three rings draw different shapes",
    air: "There is still air between the pebbles",
    swell: "The tide goes through three heights",
    patience: "It saves the loudest moment for later",
    contrast: "A second part changes the scenery",
    length: "The loop lasts long enough not to tire the ear",
    layers: "Four layers can come and go",
    seam: "The end makes you want to hear the beginning again"
  },

  start: {
    title: "Where does your music begin?",
    hint: "Choose a place. It already sings, and you can change everything in it.",
    mine: "Your pieces",
    untitled: "Untitled",
    open: (name) => `Open ${name}`,
    remove: (name) => `Delete ${name}`,
    confirm: "Delete it for good?",
    yes: "Delete",
    no: "Keep",
    file: "Open a saved piece"
  },
  scenes: {
    forest: ["Forest", "A bright waltz under the leaves"],
    village: ["Village", "Market day, everyone says hello"],
    stars: ["Stars", "Slow, immense, without a sound"],
    ocean: ["Ocean", "The open sea and its sway"],
    peaks: ["Summits", "A call, and the echo that answers"],
    tavern: ["Tavern", "Boots stomping on the floorboards"],
    memory: ["Memory", "A piano, a letter found again"],
    battle: ["Battle", "Drums, strings, no turning back"],
    cave: ["Cave", "Something is breathing down there"],
    arcade: ["Arcade", "Eight bits and a racing heart"],
    blank: ["Blank page", "Everything is yours to draw"]
  },

  light: {
    modes: {
      lydian: ["Enchanted", "Lydian"],
      major: ["Joyful", "major"],
      mixolydian: ["Adventurous", "Mixolydian"],
      dorian: ["Dreamy", "Dorian"],
      minor: ["Wistful", "minor"],
      phrygian: ["Menacing", "Phrygian"]
    },
    mode: "Mood",
    sun: "Sun",
    slow: "slow",
    fast: "fast",
    tempo: "Speed",
    beats: (tempo) => `${tempo} beats per minute`,
    paces: ["Lullaby", "Stroll", "Dance", "Chase"],
    scale: "The seven notes",
    became: (from, to) => `${from} becomes ${to}`,
    same: "Between two neighboring lights, a single note changes.",
    meter: "Meter",
    meters: { "4/4": ["March", "in 4"], "3/4": ["Waltz", "in 3"], "6/8": ["Rocking", "in 6/8"] },
    home: "Home note"
  },

  journey: {
    calm: "rest",
    storm: "tension",
    dark: "shade",
    bright: "light",
    island: (chord, pull) => `${chord}, ${pull}`,
    pulls: ["home", "not far", "far away", "longing for home"],
    far: "distant land",
    stops: "Your journey",
    stop: (index, chord) => `Stop ${index}: ${chord}`,
    current: "The currents leave from the stop before and show where it wants to go.",
    sparks: "A spark marks the chords the previous stop wants to move to.",
    colors: "Color of this chord",
    color: { seventh: "Velvet", ninth: "Star", sus2: "Mist", sus4: "Waiting" },
    plain: "Plain",
    bars: "Length",
    bar: (count) => `${count} stops`,
    follow: "Find islands for my theme",
    famous: "Famous journeys",
    routes: {
      friends: "The four friends",
      canon: "The canon",
      ballad: "The ballad",
      dawn: "Dawn",
      memory: "The memory",
      victory: "Victory",
      wonder: "Wonder",
      tale: "The tale",
      epic: "The epic",
      andalusian: "The Andalusian",
      night: "Night",
      legend: "The legend",
      quest: "The quest",
      lament: "The lament",
      secret: "The secret"
    }
  },

  theme: {
    note: (index) => `Note ${index}`,
    pulled: (drawn, sung) => `${drawn}, drawn to ${sung}`,
    hop: (index, length) => `Hop ${index}, ${length} ${length === 1 ? "step" : "steps"}. Press to cut it in two`,
    silence: (index) => `Silence ${index}. Press to put a note there`,
    landing: (index) => `End of hop ${index}`,
    rhythm: "Other rhythms for the same line",
    rhythmOf: (notes) => (notes === 1 ? "Rhythm of 1 note" : `Rhythm of ${notes} notes`),
    chosen: (name) => `Chosen note: ${name}`,
    split: "Cut in two",
    merge: "Hold longer",
    hush: "Silence it",
    span: "Length of the theme",
    spans: { 1: "1 bar", 2: "2 bars" },
    magnet: "Magnet",
    magnetHint: "Notes that last slide to the nearest note of the chord.",
    blue: "Blue notes",
    blueHint: "The third and seventh notes of the scale come down half a step, as in the blues.",
    apart: (index) => `You are writing constellation ${index} on its own. The theme does not change.`,
    backToTheme: "Back to the theme"
  },

  ear: {
    title: "Got a tune in mind?",
    hum: "Hum it",
    tap: "Tap its rhythm",
    opening: "Allow the microphone so the firefly can hear you.",
    humming: "Hum your theme on “la”.",
    kept: "Your voice never leaves this device.",
    tapping: "Tap your rhythm here.",
    byKey: "The space bar works too.",
    done: "That's it",
    cancel: "Cancel",
    heard: (notes) => (notes === 1 ? "1 note heard." : `${notes} notes heard.`),
    chords: "Find its chords",
    closed: "The microphone is off. Allow it for this page in your browser, then try again.",
    nothing: "No melody heard. Sing a little louder, on “la”, and separate the notes."
  },

  stars: {
    cell: (index, about) => `Constellation ${index}: ${about}`,
    cellName: (index) => `Constellation ${index}`,
    plain: "the theme",
    apart: "its own notes",
    raised: (steps) => `${Math.abs(steps)} ${steps > 0 ? "higher" : "lower"}`,
    turns: {
      up: "Higher",
      down: "Lower",
      mirror: "Mirror",
      backward: "Backward",
      question: "Question",
      answer: "Answer",
      rest: "Silence",
      own: "Write on its own"
    },
    follow: "Follow the theme",
    edit: "Change its notes",
    stories: "Ways to tell it",
    story: {
      dialogue: "Dialogue",
      stairs: "Staircase",
      return: "Return",
      mirror: "Reflection",
      breath: "Breath",
      spiral: "Spiral"
    }
  },

  wheel: {
    rings: { cascade: "Cascade", chords: "Chords", bass: "Bass", low: "Low", bright: "Bright", grain: "Grain", wood: "Wood" },
    lanes: {
      cascade: "The notes of the chord, one by one. Farther from the heart, higher.",
      chords: "Without pebbles, the chord is held. With them, it dances. At the edge, louder.",
      bass: "From the heart outward: the root, the fifth, the octave, then the push toward the next chord.",
      low: "The low drum, the feet of the music. At the edge, louder.",
      bright: "The snare, which answers the low drum. At the edge, louder.",
      grain: "The small cymbals, which count the time. At the edge, louder.",
      wood: "The wood, which surprises between the beats. At the edge, louder."
    },
    sound: (instrument) => `Sound, ${instrument}`,
    pebbles: (count) => (count === 0 ? "no pebbles" : count === 1 ? "1 pebble" : `${count} pebbles`),
    step: (ring, step) => `${ring}, step ${step}`,
    spread: "Spread the pebbles",
    spin: "Turn",
    spinBack: "Turn the ring backward",
    spinOn: "Turn the ring forward",
    swing: "Swing",
    straight: "Straight",
    pairs: { 2: "In eighths", 1: "In sixteenths" },
    late: "Amount of swing",
    swingHint: "Notes go by pairs: a long one, a short one. In eighths, it is the swing of jazz. In sixteenths, that of hip-hop.",
    grooves: "Wheels that already roll",
    groove: { lullaby: "Lullaby", stroll: "Stroll", dance: "Dance", gallop: "Gallop", rain: "Rain" }
  },

  tide: {
    parts: { pad: "Pad", bass: "Bass", cascade: "Cascade", melody: "Melody", counter: "Countermelody", drums: "Percussion" },
    voices: {
      mist: "Mist",
      strings: "Strings",
      choir: "Choir",
      horn: "Horn",
      piano: "Piano",
      guitar: "Guitar",
      harp: "Harp",
      musicbox: "Music box",
      bells: "Bells",
      bows: "Bows",
      flute: "Flute",
      ocarina: "Ocarina",
      violin: "Violin",
      cello: "Cello",
      bass: "Bass guitar",
      sub: "Deep bass",
      chip: "Console",
      viola: "Viola", oboe: "Oboe", clarinet: "Clarinet", bassoon: "Bassoon", trombone: "Trombone",
      chipbass: "Console bass",
      soft: "Brushes",
      hands: "Hands",
      taiko: "Big drums",
      kit: "Drum kit",
      retro: "Console drums",
      harpsichord: "Harpsichord",
      saloon: "Saloon piano",
      epiano: "Electric piano",
      organ: "Organ",
      reeds: "Harmonica",
      electric: "Electric guitar",
      drive: "Distorted guitar",
      muted: "Muted guitar",
      upright: "Double bass",
      funkbass: "Funk bass",
      sax: "Saxophone",
      trumpet: "Trumpet",
      brass: "Brass",
      bell: "Bell and drums",
      jazz: "Jazz drums",
      club: "Drum machine"
    },
    passage: (index, letter) => `Water level, passage ${index}, part ${letter}`,
    passageName: (index) => `Passage ${index}`,
    which: "Part played",
    repeat: "Repeat",
    remove: "Remove",
    contrast: (letter) => `Write a contrasting part ${letter}`,
    rewrite: (letter) => `Reinvent part ${letter}`,
    layers: "The layers, from the surface down",
    up: (part) => `Move ${part} up`,
    down: (part) => `Move ${part} down`,
    voiceOf: (part) => `Instrument, ${part}`,
    volume: (part) => `Volume, ${part}`,
    counter: "Countermelody",
    roles: {
      thread: ["Thread", "A slow line that glides under the melody."],
      shadow: ["Shadow", "The melody, doubled a few notes lower."],
      echo: ["Echo", "The melody comes back half a bar later."],
      answer: ["Answer", "Someone listens, and answers the melody in its silences."]
    }
  },

  land: {
    name: "World",
    hint: "Everything you see can be heard. Drag to change it, tap to come closer.",
    secret(gesture, world) {
      const [flyer, rising] = en.land.beings[world];
      return {
        light: "Drag the sun. Its height sets the mood, its path sets the speed.",
        journey: "Each hill is a chord. Low down, you are home. The higher it climbs, the more you long to return.",
        theme: `Each ${flyer} is a note. Trace their path in one stroke, like a hill.`,
        stars: "We remember a melody because it comes back. Send the same flock higher, lower, or upside down.",
        wheel: "A rhythm is a circle. Lay down pebbles: each ring draws a shape of its own.",
        tide: `${rising} wakes the instruments it touches. Pull it up or down, one passage after another.`,
        loop: "Your world is round: its end touches its beginning. Spin it, it never stops."
      }[gesture];
    },
    beings: {
      ocean: ["seagull", "The water"],
      forest: ["butterfly", "The mist"],
      village: ["kite", "The water"],
      peaks: ["paper crane", "The sea of clouds"],
      deep: ["jellyfish", "The dark water"],
      stars: ["comet", "The aurora"],
      arcade: ["bird", "The dance floor"]
    },
    hill: (index) => `Hill ${index}`,
    wheel: "Wheel of rhythm",
    rhythm: (id) => (id ? en.wheel.groove[id] : "Your rhythm"),
    own: "A light of its own for this passage",
    passages: "Passages",
    passage: (index, letter) => `Passage ${index}, part ${letter}`,
    wish: "To go further",
    whole: "This piece lacks nothing.",
    take: "Take it away",
    grow: "Grow the rest",
    move: "Change worlds",
    drawings: "The seven drawings",
    gallery: "Which world?",
    galleryHint: "A world is a whole piece: its light, its chords, its theme, its rhythm. You can see it all, and change it all.",
    blank: "Start from nothing",
    mine: "Your worlds",
    worlds: {
      ocean: ["The archipelago", "A steamer among the islands"],
      forest: ["The forest", "A wagon through the ferns"],
      village: ["The village", "Rooftops, lanterns, a big wheel"],
      peaks: ["The peaks", "A little train above the clouds"],
      deep: ["The deep", "A nautilus among jellyfish"],
      stars: ["The sky islands", "Crystals and comets"],
      arcade: ["Neon city", "Pixels and a striped sun"]
    }
  },

  takeaway: {
    position: "Where the music is",
    name: "Name of the piece",
    game: "In a game",
    gameHint: "The game chooses the tide, depending on what the player lives through. Try it:",
    intensity: "Intensity",
    calm: "calm",
    danger: "danger",
    byTide: "the tide of the piece",
    heard: (parts) => `You hear ${parts.join(", ")}`,
    backToTide: "Back to my tide",
    cues: "Four signals",
    cuesHint: "The start of your theme, for the great moments of the game.",
    cue: { treasure: "Treasure", victory: "Victory", defeat: "Defeat", alarm: "Alarm" },
    take: "Take your music with you",
    files: {
      kit: ["Game kit", "Loop, layers, signals and instructions"],
      song: ["Song", "WAV, with an ending"],
      loop: ["Loop", "WAV, seamless"],
      midi: ["Score", "MIDI"],
      file: ["Museeka file", "To open it here again"]
    },
    packing: (percent) => `The band is recording, ${percent}%. You can keep composing.`,
    failed: "The recording stopped halfway. Check your connection and try again.",
    credit: "In a game, credit the recordings your music uses: the kit holds the lines to copy.",
    island: "In Museeka",
    islandHint: "Each note becomes a stone, and the music a flight above them.",
    grow: "Grow it into an island",
    leafletName: "README.txt",
    leaflet: ({ name, key, mode, tempo, meter, layers }) => `${name}
Composed in Museeka, https://museeka.com
${key} ${en.light.modes[mode][1]}, ${tempo} beats per minute, ${meter}.


WHAT IS IN THIS FOLDER

loop.wav      The piece, which starts again without a seam.
layers/       Its layers, from the calmest to the liveliest. They all last the same time.
${layers.map(({ id, file }) => `                ${file.replace("layers/", "").padEnd(16)}${en.tide.parts[id].toLowerCase()}`).join("\n")}
cues/         Four signals drawn from the theme: treasure, victory, defeat, alarm.
music.mid     The notes, for another program.
piece.json    The piece, to open again in Museeka.
CREDITS.txt   The lines to copy into the credits of your game.


MUSIC THAT FOLLOWS THE GAME

Start all the layers at the same instant, looping, then only touch their volume: the first one alone
to explore, all of them together for a fight. A change that takes two seconds goes unnoticed, and the
music seems written for what the player is living through.

Web     Copy this folder into your game, then:

            import { MuseekaMusic } from "./museeka-music.js";
            const music = await MuseekaMusic.load("music.json");
            button.addEventListener("click", () => music.play());
            music.setIntensity(0.4); // 0: calm, 1: every layer
            music.cue("victory");

        For a lighter game, convert the .wav files to .flac, which loop just as well, and change
        their names in music.json.

Godot   One AudioStreamSynchronized (Godot 4.3), one layer per stream, then set_sync_stream_volume.
Unity   One AudioSource per layer with Loop checked, started together with PlayScheduled, then volume.
`,
    recordings: {
      piano: "piano",
      harp: "harp",
      guitar: "nylon-string guitar",
      bells: "xylophone",
      flute: "flute",
      violin: "violin",
      cello: "cello",
      horn: "French horn",
      bass: "bass guitar",
      electric: "electric guitar",
      sax: "saxophone",
      trumpet: "trumpet",
      reeds: "harmonium"
    },
    credits: (name, instruments) =>
      `Music: “${name}”, composed with Museeka, https://museeka.com\n${
        instruments.length > 0
          ? `Instruments: ${instruments.join(", ")}, recordings from the tonejs-instruments project,\nhttps://github.com/Makefully-Studios/tonejs-instruments, licensed under CC BY 3.0,\nhttps://creativecommons.org/licenses/by/3.0/\n`
          : ""
      }`
  }
};

export const words = locale === "fr" ? fr : en;
