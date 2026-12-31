import type { LessonId } from "../../compose/lessons";
import { locale } from "../../ui/i18n";

type LessonWords = {
  name: string;
  title: string;
  about: string;
  /** What the ear should look for. */
  ask: string;
  versions: string[];
  task: string;
  goals: Record<string, string>;
  /** What to keep of it. */
  keep: string;
  famous: { title: string; by: string; about: string };
};

const fr = {
  title: "Apprends à composer",
  hint: "Huit leçons courtes, une idée à la fois. Chacune allume une note, et les huit forment une phrase.",
  begin: "Commencer",
  carryOn: (name: string) => `Continuer : ${name}`,
  hear: "Écouter ma phrase",
  whole: "Ta phrase est complète. Et si elle devenait un morceau ?",
  make: "En faire un morceau",
  phraseName: "Ma première phrase",
  path: "Les huit leçons",
  lit: "terminée",
  met: "c'est fait",
  lesson: (index: number) => `Leçon ${index} sur 8`,
  listen: "Écoute",
  version: (index: number) => `Version ${index}`,
  ready: "À toi",
  yours: "La tienne",
  stage: "Sur la scène",
  again: "Repartir du début",
  keep: "Retiens",
  elsewhere: "La même idée ailleurs",
  next: (name: string) => `Leçon suivante : ${name.toLowerCase()}`,
  last: "Voir ma phrase",
  carry: "Emporter ma version dans Composer",

  lessons: {
    light: {
      name: "Lumière",
      title: "Changer la lumière",
      about: "La même mélodie peut faire la fête ou verser une larme. Il suffit de déplacer trois notes.",
      ask: "La ligne est la même. Où est passée la fête ?",
      versions: ["Midi, jour de fête", "Un soir de pluie"],
      task: "Fais tomber le soir sur cette fête. Attrape le soleil, descends-le jusqu'à l'horizon et tire-le vers la gauche.",
      goals: {
        dusk: "Le soleil touche l'horizon : mélancolique",
        slow: "La musique ralentit, jusqu'à 84 battements ou moins"
      },
      keep: "Du majeur au mineur, trois notes descendent d'un demi-ton. Le thème garde sa forme et raconte autre chose : dans un jeu, c'est le même village, après la bataille.",
      famous: { title: "Le Lac des cygnes", by: "Piotr Ilitch Tchaïkovski", about: "Tout en mineur, et lent comme l'eau." }
    },
    journey: {
      name: "Voyage",
      title: "Partir, puis rentrer",
      about: "Un accord est un endroit. Une musique avance quand elle quitte la maison et qu'on a envie d'y revenir.",
      ask: "À quel moment as-tu envie d'entendre la suite ?",
      versions: ["On reste chez soi", "On part, on rentre"],
      task: "Ce voyage n'a jamais quitté la maison. Choisis une étape, puis touche l'île où elle doit passer.",
      goals: {
        islands: "Le voyage passe par trois îles",
        storm: "L'une d'elles est haut sur la mer, là où ça tangue",
        current: "De la dernière étape, un courant ramène à la première"
      },
      keep: "La tension fait avancer, le retour fait du bien. L'accord qui précède la maison est celui qui donne envie de rentrer.",
      famous: { title: "Canon en ré", by: "Johann Pachelbel", about: "Huit étapes, toujours les mêmes, et un courant qui ramène au départ." }
    },
    rhythm: {
      name: "Rythme",
      title: "Des brèves et des longues",
      about: "On reconnaît une chanson rien qu'en la tapant sur une table. Son rythme est sa façon de marcher.",
      ask: "Laquelle saurais-tu taper de mémoire ?",
      versions: ["Toutes pareilles", "Des brèves, puis une longue"],
      task: "Ici, toutes les notes durent autant. Au sol, touche un bond pour le couper en deux. Fais glisser un point d'appui pour allonger une note.",
      goals: {
        short: "Il y a une note plus courte que les autres",
        long: "La fin se pose, sur une note longue ou un silence"
      },
      keep: "Les brèves courent vers les longues, et la longue laisse respirer. Sans ce contraste, l'oreille ne sait pas où se poser.",
      famous: { title: "Frère Jacques", by: "Traditionnel", about: "« Sonnez les matines » court, « ding, ding, dong » se pose." }
    },
    line: {
      name: "Ligne",
      title: "Une colline, un sommet",
      about: "Une mélodie se chante quand elle marche d'une note à sa voisine, et garde ses sauts pour les grands moments.",
      ask: "Laquelle pourrais-tu chanter ?",
      versions: ["Des sauts partout", "Une seule colline"],
      task: "Redessine cette ligne d'un seul trait, de gauche à droite : elle monte vers un sommet, puis redescend.",
      goals: {
        summit: "Un seul sommet, atteint une seule fois",
        walk: "La ligne marche : un grand saut tout au plus"
      },
      keep: "Le sommet est le moment fort de la phrase. S'il revient sans cesse, il n'y a plus de moment fort.",
      famous: { title: "Ode à la joie", by: "Ludwig van Beethoven", about: "Elle monte et redescend sans un seul saut." }
    },
    return: {
      name: "Retour",
      title: "Redire, puis surprendre",
      about: "On aime une mélodie parce qu'on la reconnaît. On l'écoute jusqu'au bout parce qu'elle change.",
      ask: "Laquelle te reste dans la tête ?",
      versions: ["Quatre idées", "Quatre fois la même", "Une idée qui voyage"],
      task: "Cette figure se répète sans bouger. Fais-la voyager : glisse une constellation plus haut, retournes-en une autre.",
      goals: {
        known: "On la reconnaît au moins deux fois",
        moved: "Deux constellations ont changé de place ou de sens"
      },
      keep: "Répéter fait entrer la mélodie dans la tête. La changer un peu donne envie de la suite.",
      famous: { title: "Frère Jacques", by: "Traditionnel", about: "Quatre idées, et chacune est dite deux fois." }
    },
    question: {
      name: "Question",
      title: "Question, réponse",
      about: "Une phrase musicale peut rester en l'air, comme une question, ou se poser, comme une réponse.",
      ask: "À la fin, laquelle a vraiment fini de parler ?",
      versions: ["Sans ponctuation", "Une question, une réponse"],
      task: "Choisis la constellation 2 et fais-en une question. Choisis ensuite la dernière, et réponds.",
      goals: {
        question: "Une constellation se termine par une question",
        answer: "La dernière répond"
      },
      keep: "Une question finit loin de la maison, une réponse y rentre. À elles deux, elles font une phrase complète.",
      famous: { title: "Ode à la joie", by: "Ludwig van Beethoven", about: "La deuxième figure reste en l'air, la quatrième dit presque la même chose et se pose." }
    },
    wheel: {
      name: "Roue",
      title: "Chacun son tour",
      about: "Un rythme est une conversation. Si tout le monde parle en même temps, on n'entend personne.",
      ask: "Laquelle te fait hocher la tête ? Éteins un instrument, puis un autre : qui répond à qui ?",
      versions: ["Tous ensemble", "Chacun son tour"],
      task: "Tout frappe au même moment. Touche un anneau pour l'ouvrir, puis ses galets pour les retirer ou en poser d'autres.",
      goals: {
        ground: "Le Grave pose le premier temps",
        reply: "Le Clair lui répond, deux fois ou plus, jamais en même temps",
        link: "Le Grain relie tout, avec six galets ou plus"
      },
      keep: "Le grave pose, le clair répond, le grain relie. Le vide entre deux galets compte autant que les galets.",
      famous: { title: "Le Beau Danube bleu", by: "Johann Strauss fils", about: "Une valse est un triangle : un pas grave, deux pas légers." }
    },
    tide: {
      name: "Marée",
      title: "Garder le plus fort pour la fin",
      about: "Une musique forte du début à la fin n'est plus forte. C'est le calme d'avant qui fait la vague.",
      ask: "Dans laquelle le plus fort est-il vraiment fort ?",
      versions: ["Toujours à fond", "Une marée qui monte"],
      task: "Chaque flotteur règle un passage. Fais descendre l'eau au début, puis laisse-la monter jusqu'au grand moment.",
      goals: {
        calm: "Le premier passage garde deux couches tout au plus",
        wave: "L'eau passe par trois hauteurs",
        peak: "Le plus haut n'arrive qu'une fois, après le milieu"
      },
      keep: "Une couche de plus et la tension monte, une de moins et l'on respire. C'est exactement ce que font les jeux quand un ennemi approche.",
      famous: { title: "Dans l'antre du roi de la montagne", by: "Edvard Grieg", about: "Le même air six fois, avec toujours plus de monde." }
    }
  } satisfies Record<LessonId, LessonWords> as Record<LessonId, LessonWords>
};

const en: typeof fr = {
  title: "Learn to compose",
  hint: "Eight short lessons, one idea at a time. Each one lights a note, and the eight make a phrase.",
  begin: "Start",
  carryOn: (name) => `Continue: ${name}`,
  hear: "Hear my phrase",
  whole: "Your phrase is complete. How about turning it into a piece?",
  make: "Turn it into a piece",
  phraseName: "My first phrase",
  path: "The eight lessons",
  lit: "done",
  met: "done",
  lesson: (index) => `Lesson ${index} of 8`,
  listen: "Listen",
  version: (index) => `Version ${index}`,
  ready: "Your turn",
  yours: "Yours",
  stage: "On stage",
  again: "Start over",
  keep: "Remember",
  elsewhere: "The same idea elsewhere",
  next: (name) => `Next lesson: ${name.toLowerCase()}`,
  last: "See my phrase",
  carry: "Take my version to Compose",

  lessons: {
    light: {
      name: "Light",
      title: "Change the light",
      about: "The same tune can throw a party or shed a tear. All it takes is moving three notes.",
      ask: "The line is the same. Where did the party go?",
      versions: ["Noon, a feast day", "A rainy evening"],
      task: "Bring the evening down on this feast. Grab the sun, lower it to the horizon and pull it to the left.",
      goals: {
        dusk: "The sun touches the horizon: wistful",
        slow: "The music slows down, to 84 beats or fewer"
      },
      keep: "From major to minor, three notes drop by a half step. The theme keeps its shape and tells another story: in a game, it's the same village, after the battle.",
      famous: { title: "Swan Lake", by: "Pyotr Ilyich Tchaikovsky", about: "Minor all the way, and as slow as water." }
    },
    journey: {
      name: "Journey",
      title: "Leave, then come home",
      about: "A chord is a place. Music moves forward when it leaves home and you want to go back.",
      ask: "When do you want to hear what comes next?",
      versions: ["Staying at home", "Leaving and coming back"],
      task: "This journey never left home. Pick a stop, then tap the island it should visit.",
      goals: {
        islands: "The journey visits three islands",
        storm: "One of them is high up, where the sea is rough",
        current: "From the last stop, a current leads back to the first"
      },
      keep: "Tension moves the music forward, coming back feels good. The chord just before home is the one that makes you want to return.",
      famous: { title: "Canon in D", by: "Johann Pachelbel", about: "Eight stops, always the same ones, and a current that leads back to the start." }
    },
    rhythm: {
      name: "Rhythm",
      title: "Short notes, long notes",
      about: "You can recognize a song just by tapping it on a table. Its rhythm is the way it walks.",
      ask: "Which one could you tap from memory?",
      versions: ["All the same", "Short ones, then a long one"],
      task: "Every note here lasts as long as the others. On the ground, tap a hop to cut it in two. Drag a landing point to make a note longer.",
      goals: {
        short: "One note is shorter than the others",
        long: "The end settles, on a long note or a silence"
      },
      keep: "Short notes run towards long ones, and the long one lets you breathe. Without that contrast, the ear has nowhere to rest.",
      famous: { title: "Frère Jacques", by: "Traditional", about: "“Morning bells are ringing” runs, “ding, dang, dong” settles." }
    },
    line: {
      name: "Line",
      title: "One hill, one summit",
      about: "You can sing a melody when it walks from one note to the next and saves its leaps for the big moments.",
      ask: "Which one could you sing?",
      versions: ["Leaps everywhere", "A single hill"],
      task: "Redraw this line in one stroke, from left to right: it climbs to a summit, then comes back down.",
      goals: {
        summit: "A single summit, reached only once",
        walk: "The line walks: one big leap at most"
      },
      keep: "The summit is the high point of the phrase. If it keeps coming back, there is no high point left.",
      famous: { title: "Ode to Joy", by: "Ludwig van Beethoven", about: "It climbs and comes back down without a single leap." }
    },
    return: {
      name: "Return",
      title: "Say it again, then surprise",
      about: "We love a melody because we recognize it. We listen to the end because it changes.",
      ask: "Which one stays in your head?",
      versions: ["Four ideas", "Four times the same", "One idea that travels"],
      task: "This figure repeats without moving. Take it traveling: slide one constellation higher, turn another one over.",
      goals: {
        known: "You can recognize it at least twice",
        moved: "Two constellations have moved or turned"
      },
      keep: "Repeating gets the melody into your head. Changing it a little makes you want to hear more.",
      famous: { title: "Frère Jacques", by: "Traditional", about: "Four ideas, and each one is said twice." }
    },
    question: {
      name: "Question",
      title: "Question and answer",
      about: "A musical phrase can hang in the air, like a question, or settle, like an answer.",
      ask: "At the end, which one has really finished speaking?",
      versions: ["No punctuation", "A question, an answer"],
      task: "Pick constellation 2 and make it a question. Then pick the last one, and answer.",
      goals: {
        question: "One constellation ends with a question",
        answer: "The last one answers"
      },
      keep: "A question ends far from home, an answer comes back to it. Together they make a complete sentence.",
      famous: { title: "Ode to Joy", by: "Ludwig van Beethoven", about: "The second figure hangs in the air. The fourth says almost the same thing, and settles." }
    },
    wheel: {
      name: "Wheel",
      title: "Take turns",
      about: "A rhythm is a conversation. When everybody talks at once, nobody is heard.",
      ask: "Which one makes you nod your head? Switch one instrument off, then another: who answers whom?",
      versions: ["All together", "Taking turns"],
      task: "Everything strikes at the same moment. Tap a ring to open it, then its pebbles to pick them up or lay new ones.",
      goals: {
        ground: "Low lays the first beat",
        reply: "Bright answers it, twice or more, never at the same time",
        link: "Grain ties it all together, with six pebbles or more"
      },
      keep: "Low lays the ground, bright answers, grain ties them together. The gap between two pebbles matters as much as the pebbles.",
      famous: { title: "The Blue Danube", by: "Johann Strauss II", about: "A waltz is a triangle: one low step, two light ones." }
    },
    tide: {
      name: "Tide",
      title: "Save the loudest for last",
      about: "Music that is loud from start to end is no longer loud. The calm before is what makes the wave.",
      ask: "In which one does the loudest part really sound loud?",
      versions: ["Always full on", "A rising tide"],
      task: "Each float sets one passage. Lower the water at the start, then let it rise to the big moment.",
      goals: {
        calm: "The first passage keeps two layers at most",
        wave: "The water goes through three heights",
        peak: "The highest comes only once, after the middle"
      },
      keep: "One more layer and the tension rises, one less and you can breathe. That's exactly what games do when an enemy comes near.",
      famous: { title: "In the Hall of the Mountain King", by: "Edvard Grieg", about: "The same tune six times, with more players each time." }
    }
  }
};

export const words = locale === "fr" ? fr : en;
