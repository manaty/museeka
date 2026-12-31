import type { FacetId, GenreId } from "../../compose/genres";
import { locale } from "../../ui/i18n";

/** A title of a few words, then what it means. */
type Trait = [title: string, text: string];

type GenreWords = {
  name: string;
  /** The name as it stands in a sentence. */
  the: string;
  when: string;
  where: string;
  /** What gives it away, as the end of a sentence. */
  tell: string;
  about: string;
  traits: Record<FacetId, Trait>;
  /** What it took from each genre it comes from. */
  from: Partial<Record<GenreId, string>>;
  /** For a spring of the river, what there was before. */
  source?: string;
  task: string;
  goals: Record<string, string>;
  keep: string;
  /** Works to look for. */
  works: string[];
  /** What it says in a game. */
  games: string;
};

const fr = {
  map: {
    title: "Le fleuve des genres",
    door: "Un seul air, quinze genres, du plain-chant au chiptune.",
    lessons: "Les huit leçons",
    hint: "Un seul air, « Ah ! vous dirai-je, maman », traverse l'histoire et change d'habits à chaque halte. Touche une halte pour y entrer.",
    others: "Ce fleuve n'est pas le seul : l'Inde, la Chine, le monde arabe ou Java ont les leurs.",
    stops: "Les quinze haltes",
    found: "terminée",
    /** The two springs also say where they rise. */
    springs: { chant: "Europe, IXe siècle", ewe: "Afrique de l'Ouest" } as Partial<Record<GenreId, string>>,
    descend: "Descendre le fleuve",
    minutes: (minutes: number) => `${minutes} minutes`,
    tune: { name: "L'air tout simple", when: "Publié en 1761", about: "Retiens-le bien : c'est lui que tu vas reconnaître à chaque halte." },
    know: (tell: string) => `À quoi on reconnaît cette musique : ${tell}.`,
    back: "Halte précédente",
    skip: "Halte suivante",
    stop: "Arrêter"
  },

  game: {
    door: "Deviner à l'oreille",
    open: "Quel genre entends-tu ?",
    turn: (index: number, count: number) => `Écoute ${index} sur ${count}`,
    ask: "Quatre haltes s'allument sur la carte. Laquelle joue ?",
    right: (genre: string, tell: string) => `Oui, on reconnaît ${genre} à ceci : ${tell}.`,
    wrong: (genre: string, tell: string) => `Non. On reconnaît ${genre} à ceci : ${tell}.`,
    next: "Suivant",
    end: "Voir mon score",
    score: (found: number, count: number) => (found === count ? `${count} sur ${count} du premier coup. Quelle oreille !` : `${found} sur ${count} du premier coup.`),
    missed: "À réécouter :",
    again: "Rejouer",
    leave: "Revenir à la carte"
  },

  page: {
    habits: "Ses quatre habits",
    facets: { beat: "Le rythme", chords: "Les accords", phrase: "La mélodie", band: "Les instruments" } satisfies Record<FacetId, string>,
    wear: (facet: string) => `Garder ${facet.toLowerCase()}`,
    ask: (genre: string) => `Éteins-les un par un. À quel moment ne reconnais-tu plus ${genre} ?`,
    bare: "Tout est éteint : il ne reste que l'air, au piano.",
    from: "D'où vient cette musique",
    heirs: "Où elle mène",
    hear: "À écouter",
    games: "Dans un jeu",
    model: "Le modèle",
    yours: "Ta version",
    back: "Revenir aux quatre habits",
    map: "La carte",
    after: (name: string) => `Halte suivante : ${name}`,
    end: "Revenir à la carte"
  },

  mix: {
    open: "Mélanger les genres",
    title: "Le confluent",
    hint: "Prends le rythme d'un genre, les accords d'un autre, et écoute ce qui naît. Bien des genres sont nés ainsi.",
    columns: { beat: "Rythme", chords: "Accords", phrase: "Mélodie", band: "Instruments" } satisfies Record<FacetId, string>,
    /** The tune as it is, in the same words as the genres. */
    plain: { beat: "Un pas tranquille", chords: "Trois accords simples", phrase: "L'air, note pour note", band: "Un piano" } satisfies Record<FacetId, string>,
    choose: (genre: string, trait: string) => `${genre} : ${trait}`,
    all: (genre: string) => `Les quatre habits : ${genre}`,
    surprise: "Au hasard",
    ideas: "Des mélanges à goûter",
    idea: { crypt: "Un club dans une crypte", beach: "Bach à la plage", ball: "Le bal des consoles", kingston: "Le blues de Kingston" },
    carry: "Emporter dans Composer"
  },

  genres: {
    chant: {
      name: "Plain-chant",
      the: "le plain-chant",
      when: "IXe siècle",
      where: "Monastères d'Europe",
      tell: "des voix seules, sans accords ni battement",
      about:
        "Dans les monastères, des voix chantent ensemble une seule ligne, sans instrument. C'est pour garder ces mélodies que l'on commence, au IXe siècle, à dessiner des signes au-dessus des mots. L'écriture de la musique européenne part de là.",
      traits: {
        beat: ["Personne ne compte", "Rien ne marque le temps. Les notes durent presque toutes autant, et la phrase respire avec les mots."],
        chords: ["Une seule ligne", "Il n'y a pas d'accords : tout le monde chante la même note. La couleur vient de la gamme, un vieux mode appelé dorien."],
        phrase: ["De petits pas", "La voix glisse d'une note à sa voisine. Elle monte, puis redescend, comme une arche."],
        band: ["Des voix nues", "Un chœur d'hommes dans une grande église de pierre. L'écho fait le reste."]
      },
      from: {},
      source: "Ici commence l'une des deux sources de la carte. Avant elle, il y a les chants de Rome et ceux de la Gaule, que l'empire de Charlemagne a mêlés.",
      task: "Cette ligne saute d'un coup du bas vers le haut, comme une chanson d'enfant. Redessine-la : monte marche par marche, puis redescends.",
      goals: {
        walk: "Au moins six notes, et la voix ne passe que de l'une à sa voisine",
        arch: "Elle monte, puis redescend"
      },
      keep: "Une ligne qui marche à petits pas se chante facilement à plusieurs, même sans rien pour la soutenir.",
      works: ["« Dies irae »", "« Salve Regina »", "Hildegarde de Bingen, « O vis aeternitatis »"],
      games: "Le thème de Halo s'ouvre sur un chant d'hommes inspiré du grégorien. Une seule ligne suffit à dire le sacré et l'immense."
    },

    ewe: {
      name: "Tambours éwé",
      the: "les tambours éwé",
      when: "Sans date",
      where: "Ghana, Togo, Bénin",
      tell: "une cloche mène, et des tambours comptent en deux et en trois à la fois",
      about:
        "Chez les Éwé, une cloche de fer répète un motif de sept coups. Le hochet, les tambours et les chants se calent sur elle, chacun avec son propre cycle. Ce n'est qu'un peuple parmi des centaines, mais beaucoup de musiques d'Afrique de l'Ouest tissent ainsi leurs rythmes. De 1501 à 1866, plus de douze millions d'Africains ont été déportés vers les Amériques. Leur façon de faire de la musique a traversé l'océan avec eux.",
      traits: {
        beat: ["Deux et trois ensemble", "La cloche tourne sur douze pas. Un tambour coupe le cercle en deux, l'autre en trois, et les deux ont raison."],
        chords: ["On reste chez soi", "Pas de suite d'accords. La musique avance par le rythme et par les voix."],
        phrase: ["Un appel, une réponse", "Quelqu'un lance la ligne, le groupe la reprend. Les syllabes tombent sur les coups de la cloche."],
        band: ["Cloche, hochet, tambours", "La cloche donne le repère, le hochet la suit, les tambours parlent. Par-dessus, on chante."]
      },
      from: {},
      source: "Voici la seconde source de la carte. Ces musiques passent de bouche à oreille : personne ne peut leur donner une date.",
      task: "La cloche et le hochet tournent déjà. Pose le grave en deux points face à face, puis le clair en trois points : une ligne et un triangle, sur la même roue.",
      goals: { two: "Le grave coupe le cercle en deux", three: "Le clair le coupe en trois" },
      keep: "Quand deux cycles partagent la même roue, la musique tourne sans jamais paraître immobile. Cherche ces rythmes croisés plus bas sur le fleuve.",
      works: ["Agbadza et Gahu, deux danses éwé", "Steve Reich, « Drumming » (1971), écrit après des leçons au Ghana"],
      games: "Une foule, une chasse, une fête : ajoute les tambours un à un, et la tension monte sans un seul accord."
    },

    baroque: {
      name: "Baroque",
      the: "le baroque",
      when: "1600 à 1750",
      where: "Italie, Allemagne, France",
      tell: "un clavecin, une basse qui marche et des guirlandes de notes",
      about:
        "Une mélodie très ornée devant, une basse qui marche derrière, et entre les deux un clavecin qui invente ses accords au vol. Les voix se suivent, se répondent et s'imitent. C'est le temps de l'opéra, du concerto et de Bach.",
      traits: {
        beat: ["Une basse qui marche", "La basse pose une note sur chaque temps et ne s'arrête jamais."],
        chords: ["Une chaîne d'accords", "Un accord nouveau à chaque mesure, et chacun tire le suivant."],
        phrase: ["Des guirlandes et un écho", "Les notes longues se remplissent de petites. Une flûte reprend ensuite la ligne, plus loin."],
        band: ["Cordes et clavecin", "Le clavecin pince ses cordes toujours avec la même force : il ne joue ni plus doux, ni plus fort."]
      },
      from: { chant: "Vers l'an 900, on ajoute une deuxième voix au plain-chant. De siècle en siècle, les lignes se multiplient, et les accords naissent de leur rencontre." },
      task: "Les quatre dernières figures sont à la même hauteur. Fais-en un escalier : chacune une marche plus bas que la précédente.",
      goals: { down: "Chacune est plus basse que celle d'avant", even: "On descend toujours d'une seule marche" },
      keep: "Redire une figure une marche plus bas, puis encore : on appelle cela une marche harmonique. L'oreille devine la suite et se laisse porter.",
      works: ["Vivaldi, « Les Quatre Saisons » (1725)", "Bach, « Concertos brandebourgeois » (1721)", "Pachelbel, « Canon »"],
      games: "Castlevania: Symphony of the Night fait sonner clavecin et orgue dans un château de vampires. Et le Tetris du Game Boy cache un menuet de Bach."
    },

    classical: {
      name: "Classique",
      the: "le style classique",
      when: "1750 à 1820",
      where: "Vienne",
      tell: "un piano clair, des accords brisés et des phrases qui se répondent",
      about:
        "Haydn, Mozart puis Beethoven veulent une musique claire : une mélodie devant, un accompagnement léger derrière, des phrases qui se répondent. C'est l'époque de notre air. Il est publié en 1761, et Mozart en tire douze variations vingt ans plus tard.",
      traits: {
        beat: ["Des accords brisés", "La main gauche défait chaque accord : grave, aigu, milieu, aigu. On l'appelle la basse d'Alberti."],
        chords: ["Deux piliers", "Presque tout tient sur deux accords : la maison, et celui qui donne envie d'y rentrer."],
        phrase: ["Question, réponse", "Des phrases de même longueur vont par deux. La première attend, la seconde conclut."],
        band: ["Le piano chante", "Il peut jouer doux ou fort, ce que le clavecin ne savait pas faire. Les cordes le soutiennent à peine."]
      },
      from: { baroque: "On garde les accords du baroque et on allège le reste : moins de voix, plus d'air." },
      task: "L'accompagnement répète une seule note. Choisis la cascade et brise l'accord comme Alberti : la plus grave, la plus aiguë, celle du milieu, la plus aiguë.",
      goals: { figure: "Grave, aigu, milieu, aigu : la figure est posée une fois", again: "Elle revient sur l'autre moitié du tour" },
      keep: "Briser un accord le garde vivant sans couvrir la mélodie.",
      works: ["Mozart, douze variations sur « Ah ! vous dirai-je, maman »", "Mozart, « Petite musique de nuit »", "Haydn, symphonie « La Surprise »"],
      games: "Un jeu de réflexion, un menu, un musée : cette musique tient compagnie sans gêner la pensée."
    },

    waltz: {
      name: "Valse",
      the: "la valse",
      when: "Vers 1815",
      where: "Vienne",
      tell: "trois temps, une basse puis deux accords légers",
      about:
        "Un couple s'enlace et tourne. Venue d'une danse de campagne, le Ländler, la valse choque, puis conquiert l'Europe pendant le congrès de Vienne, en 1814 et 1815. En 1867, Vienne entend pour la première fois « Le Beau Danube bleu », de Johann Strauss fils.",
      traits: {
        beat: ["Un, deux, trois", "La basse pousse sur le premier temps, les accords rebondissent sur les deux autres."],
        chords: ["Une balançoire", "On va de la maison à l'accord qui donne envie d'y rentrer, puis on revient, comme un pas de danse."],
        phrase: ["Un long élan", "Une note longue s'élance, deux courtes la relancent. Un second violon la suit, un peu plus bas."],
        band: ["L'orchestre de bal", "Les violons chantent, les cors font les deux temps légers."]
      },
      from: { classical: "L'harmonie vient des salons de Mozart et de Haydn. Les pieds viennent du village." },
      task: "Ici, tout tombe sur les trois temps : on marche au lieu de tourner. Garde la basse et le grave sur le premier temps, et les accords sur les deux autres.",
      goals: { one: "La basse et le grave ne jouent que le premier temps", two: "Les accords ne jouent que les deux autres" },
      keep: "Un temps lourd, deux temps légers : le corps tourne tout seul.",
      works: ["Johann Strauss fils, « Le Beau Danube bleu » (1867)", "Tchaïkovski, « Valse des fleurs »", "Chopin, valses pour piano"],
      games: "Sous l'eau, Super Mario Bros. danse une valse. Tout ce qui flotte, tourne ou rêve aime les trois temps."
    },

    ragtime: {
      name: "Ragtime",
      the: "le ragtime",
      when: "1895 à 1918",
      where: "Missouri, États-Unis",
      tell: "la main gauche marche droit, la main droite tombe entre les temps",
      about:
        "Des pianistes afro-américains jouent de la main gauche une marche bien droite, et de la main droite une mélodie déchirée, « ragged », qui tombe entre les temps. Le « Maple Leaf Rag » de Scott Joplin paraît en 1899. Joplin répète qu'il ne faut jamais jouer le ragtime vite.",
      traits: {
        beat: ["La main gauche marche", "Basse, accord, basse, accord : toute une fanfare dans une seule main."],
        chords: ["De porte en porte", "Chaque accord ouvre sur le suivant, jusqu'à la maison."],
        phrase: ["Toujours en avance", "Les notes arrivent juste avant le temps et durent par-dessus. C'est la syncope."],
        band: ["Un vieux piano", "Un seul piano, un peu faux. Le ragtime s'écrit pour lui, note après note."]
      },
      from: {
        classical: "Le piano, la partition et les reprises viennent des marches et des salons.",
        ewe: "Les rythmes qui jouent contre le temps viennent des musiques afro-américaines et, avant elles, d'Afrique de l'Ouest."
      },
      task: "Toutes les notes tombent sur les temps : c'est une marche. Déchire-la. Au sol, coupe des bonds et fais glisser des points d'appui pour que des notes partent entre deux temps et durent par-dessus le suivant.",
      goals: { early: "Une note part entre deux temps et passe par-dessus le suivant", ragged: "Elles sont au moins trois à le faire" },
      keep: "La syncope ne se sent que si quelqu'un garde les temps. Plus une main est droite, plus l'autre peut s'amuser.",
      works: ["Scott Joplin, « Maple Leaf Rag » (1899)", "Scott Joplin, « The Entertainer » (1902)", "Scott Joplin, « Bethena », un ragtime à trois temps (1905)"],
      games: "Cuphead mêle le ragtime à un grand orchestre de jazz, comme un vieux dessin animé. Un saloon, un film muet, une poursuite pour rire."
    },

    blues: {
      name: "Blues",
      the: "le blues",
      when: "Vers 1900",
      where: "Sud des États-Unis",
      tell: "trois accords sur douze mesures, des notes qui pleurent, une guitare qui répond",
      about:
        "Dans le sud des États-Unis, des Afro-Américains, enfants et petits-enfants d'esclaves, chantent la peine, le travail et l'humour. Le blues vient des chants de travail, des appels dans les champs et des spirituals. Sa forme la plus connue tient en douze mesures : on dit une ligne, on la redit, puis on conclut.",
      traits: {
        beat: ["Un pas qui traîne", "Chaque temps se partage en une longue et une courte. La caisse claire répond au grave."],
        chords: ["Trois accords, trois lignes", "Douze mesures en tout : on part de la maison, on monte à la quatrième marche de la gamme, puis à la cinquième, et on rentre. Tous les musiciens savent ce chemin par cœur."],
        phrase: ["Des notes bleues", "Certaines notes descendent un peu, entre majeur et mineur. Et quand la voix se tait, la guitare répond."],
        band: ["Harmonica et guitare", "Deux instruments que l'on emporte partout. Derrière, une contrebasse et une batterie."]
      },
      from: {
        ewe: "L'appel et la réponse, et ces notes un peu abaissées, entre deux touches du piano, ont des racines africaines.",
        classical: "Les trois accords viennent de l'harmonie européenne."
      },
      task: "Rien ne bouge : on reste à la maison pendant douze mesures. En bas, choisis la partie B et commence-la sur l'île Do. Puis la partie C, sur l'île Ré.",
      goals: {
        four: "La partie B commence sur Do, la quatrième marche",
        five: "La partie C commence sur Ré, la cinquième",
        home: "Au milieu, chacune repasse par la maison, Sol"
      },
      keep: "Dire, redire, conclure. Avec douze mesures et trois accords, des inconnus peuvent jouer ensemble toute la nuit.",
      works: ["W. C. Handy, « The Memphis Blues » (1912)", "Bessie Smith, « St. Louis Blues » (1925)", "Robert Johnson, « Cross Road Blues » (1936)"],
      games: "Une route vide, un bar, un héros fatigué : le blues raconte avant même que l'on parle."
    },

    swing: {
      name: "Jazz swing",
      the: "le swing",
      when: "1935 à 1946",
      where: "États-Unis",
      tell: "des croches qui se penchent, une contrebasse qui marche, des cuivres qui répondent",
      about:
        "Né à La Nouvelle-Orléans, gravé sur disque dès 1917, le jazz remplit les salles de danse des années 1930. De grands orchestres jouent pour des foules entières. Chacun lit sa partition, puis se lève et improvise.",
      traits: {
        beat: ["Des croches qui se penchent", "Deux notes égales deviennent une longue et une courte. La contrebasse marche, la cymbale danse."],
        chords: ["Des accords à quatre étages", "Chaque accord porte une note de plus, et tous s'enchaînent presque sans repos."],
        phrase: ["Lancer, renvoyer", "Le saxophone lance une phrase courte, les cuivres la renvoient."],
        band: ["Le grand orchestre", "Saxophone, cuivres, piano, contrebasse, et une batterie qui joue surtout de la cymbale."]
      },
      from: {
        ragtime: "Le goût de la syncope et des pianistes brillants. Mais on n'écrit plus tout : on improvise.",
        blues: "Les notes bleues, l'appel et la réponse, et souvent les douze mesures elles-mêmes."
      },
      task: "Tout est droit comme une règle. Plus bas, dans Balancement, penche la musique « en croches ». Puis pose une note de basse sur chaque temps.",
      goals: { lean: "Les croches se penchent, deux par deux", walk: "La basse joue chaque temps, et rien d'autre" },
      keep: "Le swing s'écrit mal et s'entend tout de suite. Un peu plus de retard, un peu moins, et c'est quelqu'un d'autre qui joue.",
      works: ["Duke Ellington, « It Don't Mean a Thing » (1932)", "Count Basie, « One O'Clock Jump » (1937)", "Glenn Miller, « In the Mood » (1939)"],
      games: "Une ville la nuit, une enquête, un casino. Cuphead l'a enregistré avec un vrai grand orchestre."
    },

    rock: {
      name: "Rock",
      the: "le rock",
      when: "Années 1950",
      where: "États-Unis",
      tell: "des guitares saturées, et une caisse claire qui claque sur deux et quatre",
      about:
        "Le rhythm and blues accélère, la guitare électrique passe devant, la batterie frappe fort. Personne ne s'accorde sur le premier disque : on cite souvent « Rocket 88 », en 1951. Sister Rosetta Tharpe jouait déjà ainsi dans les années 1940.",
      traits: {
        beat: ["Deux et quatre", "Le grave ouvre, la caisse claire claque sur les temps deux et quatre, la basse roule sans s'arrêter."],
        chords: ["Trois accords et un voisin", "Les trois accords du blues, plus un quatrième venu d'à côté, plus sombre et plus fier."],
        phrase: ["Marteler", "La mélodie insiste sur la même note, puis frappe la suivante. Quelques notes bleues la salissent."],
        band: ["Guitares saturées", "On pousse l'amplificateur trop fort, et le son se déchire. Deux guitares, une basse, une batterie."]
      },
      from: { blues: "Les trois accords, les notes bleues et la guitare du blues, plus vite et plus fort." },
      task: "Le clair, la caisse claire, tombe sur les temps un et trois, et la basse dort. Pose le clair sur deux et quatre, puis fais rouler la basse : huit notes par tour, ou plus.",
      goals: { back: "Le clair ne frappe que sur les temps deux et quatre", drive: "La basse joue au moins huit notes" },
      keep: "Ce coup sur deux et quatre fait taper dans les mains. Il n'a presque plus quitté la musique populaire.",
      works: ["Chuck Berry, « Johnny B. Goode » (1958)", "Sister Rosetta Tharpe, « Strange Things Happening Every Day »", "Little Richard, « Tutti Frutti » (1955)"],
      games: "Pour Doom, en 1993, Bobby Prince s'inspire du métal, l'enfant bruyant du rock. Une course, un combat, un générique."
    },

    bossa: {
      name: "Bossa nova",
      the: "la bossa nova",
      when: "1958",
      where: "Rio de Janeiro",
      tell: "une guitare douce, cinq coups inégaux, une mélodie murmurée",
      about:
        "À Rio, João Gilberto fait tenir tout un orchestre de samba dans une guitare, et chante comme on parle, tout bas. Son disque « Chega de Saudade » lance la bossa nova en 1958. La samba, elle, descend de la samba de roda, une fête née à Bahia chez les Africains réduits en esclavage, puis portée à Rio.",
      traits: {
        beat: ["Cinq coups inégaux", "Le bois frappe cinq fois en seize pas : trois, trois, quatre, trois, trois. Dessous, le grave bat comme un cœur."],
        chords: ["Des accords dans la brume", "Chaque accord porte une note de plus, et la maison n'est jamais tout à fait nette."],
        phrase: ["Murmurer", "La mélodie se glisse à côté des temps, sans jamais appuyer."],
        band: ["Guitare et flûte", "Peu de monde, tout près de l'oreille."]
      },
      from: {
        ewe: "Des Africains déportés au Brésil, surtout du Congo et d'Angola, y ont apporté l'art de tisser des rythmes autour d'un motif inégal.",
        swing: "Les accords enrichis du jazz, mais tout bas."
      },
      task: "Le bois se tait. Donne-lui cinq coups sur les seize pas, à partir du premier : trois pas d'écart à chaque fois, sauf une fois, au milieu, où il en faut quatre.",
      goals: { five: "Le bois frappe cinq fois", uneven: "Les écarts sont de 3, 3, 4, 3 et 3 pas" },
      keep: "Cinq coups ne se partagent pas également sur seize pas. Cette petite inégalité suffit à faire flotter la musique.",
      works: ["João Gilberto, « Chega de Saudade » (1958)", "Antônio Carlos Jobim, « Garota de Ipanema »", "Elis Regina et Tom Jobim, « Águas de Março » (1974)"],
      games: "Une boutique, une plage, un après-midi sans fin. Animal Crossing a sa « K.K. Bossa »."
    },

    funk: {
      name: "Funk",
      the: "le funk",
      when: "Vers 1965",
      where: "États-Unis",
      tell: "la basse, la batterie et la guitare tombent ensemble sur le un, puis laissent des trous",
      about:
        "James Brown demande à tous ses musiciens de jouer comme des tambours, et de se retrouver sur le premier temps, « the One ». En 1965 avec « Papa's Got a Brand New Bag », puis en 1967 avec « Cold Sweat », les accords s'arrêtent presque. Il reste un motif, où chacun pose sa pièce.",
      traits: {
        beat: ["Le un", "La basse, la batterie et la guitare se retrouvent sur le premier temps, puis s'éparpillent entre les seize pas."],
        chords: ["Un accord, longtemps", "Quatre mesures sans bouger. Ce n'est plus l'harmonie qui avance, c'est le rythme."],
        phrase: ["Des bribes", "Quatre notes brèves, puis un trou. Les cuivres répondent."],
        band: ["La basse devant", "Elle parle plus fort que la guitare, qui gratte à peine. Saxophone et cuivres ponctuent."]
      },
      from: {
        blues: "Les notes bleues, et ces accords à quatre notes qui, ici, ne cherchent plus à rentrer à la maison.",
        swing: "Les cuivres qui répondent. Pour « Cold Sweat », le saxophoniste Pee Wee Ellis avait Miles Davis en tête."
      },
      task: "Le grave, la basse et le grain tombent sur les quatre temps, comme des robots. Frappe fort le grave sur le premier pas, fais taire la basse pendant tout le deuxième temps, et remplis le grain : douze pas ou plus.",
      goals: {
        one: "Basse et grave ensemble sur le premier pas, et le grave y est fort",
        air: "La basse se tait pendant tout le deuxième temps",
        sixteen: "Le grain joue au moins douze pas"
      },
      keep: "Un silence fait danser autant qu'une note. Choisis avec soin ce que la basse ne joue pas.",
      works: ["James Brown, « Papa's Got a Brand New Bag » (1965)", "James Brown, « Cold Sweat » (1967)", "Herbie Hancock, « Chameleon » (1973)"],
      games: "ToeJam & Earl, en 1991, marche entièrement au funk. Une basse suffit à donner une démarche à un personnage."
    },

    reggae: {
      name: "Reggae",
      the: "le reggae",
      when: "1968",
      where: "Kingston",
      tell: "un premier temps vide, un seul grand coup sur le troisième, et la guitare entre les deux",
      about:
        "En Jamaïque, on écoute à la radio le rhythm and blues de La Nouvelle-Orléans, et on déplace son poids hors des temps forts : c'est le ska, puis le rocksteady, puis le reggae. En 1968, une chanson lui donne son nom, « Do the Reggay ». L'Unesco l'a inscrit au patrimoine de l'humanité en 2018.",
      traits: {
        beat: ["Un trou sur le un", "Le premier temps reste vide : ni grave, ni clair, ni basse, ni guitare. Grave et clair tombent ensemble sur le troisième : c'est le « one drop »."],
        chords: ["Deux accords à la fois", "Ils se balancent de l'un à l'autre. Au milieu, deux autres prennent leur place."],
        phrase: ["Après le temps, puis en écho", "La mélodie laisse toujours passer le premier temps, et un écho la répète."],
        band: ["Basse énorme, guitare étouffée", "La guitare ne fait qu'un « tchac », la basse remplit la pièce. La mélodie imite le mélodica, un clavier dans lequel on souffle."]
      },
      from: {
        blues: "Le rhythm and blues américain, fils du blues, capté à la radio.",
        ewe: "Les tambours des rastas, qui gardent des traditions venues d'Afrique."
      },
      task: "Cette batterie est celle d'un groupe de rock. Vide le premier temps. Fais tomber le grave et le clair ensemble sur le troisième, et nulle part ailleurs. Puis garde les accords sur les temps deux et quatre seulement.",
      goals: {
        empty: "Rien sur le premier temps : ni grave, ni clair, ni accord",
        drop: "Grave et clair ensemble sur le troisième temps, et là seulement",
        skank: "Les accords ne jouent que les temps deux et quatre"
      },
      keep: "Retirer le coup que tout le monde attend donne plus de poids à celui qui vient après.",
      works: ["Toots and the Maytals, « Do the Reggay » (1968)", "Augustus Pablo, « Java » (1972)", "Bob Marley and the Wailers, « One Drop » (1979)"],
      games: "Hirokazu Tanaka, qui a écrit la musique de Metroid, aimait le dub, le reggae des studios. Il y voyait un bon moyen de faire beaucoup avec une petite console."
    },

    hiphop: {
      name: "Hip-hop",
      the: "le hip-hop",
      when: "1973",
      where: "Le Bronx, New York",
      tell: "une boucle courte, une batterie lourde, une ligne qui parle plus qu'elle ne chante",
      about:
        "Le 11 août 1973, DJ Kool Herc anime la fête de sa sœur Cindy, dans leur immeuble du Bronx. Il a remarqué que les danseurs attendent le moment où il ne reste que la batterie. Avec deux platines, il fait durer ce passage, le « break ». Les danseurs s'y installent, puis les rappeurs.",
      traits: {
        beat: ["Un break qui tourne", "Une mesure de batterie, lourde et un peu en retard, répétée sans fin."],
        chords: ["Une boucle", "Deux accords, comme quelques secondes prises sur un vieux disque, qui reviennent toujours."],
        phrase: ["Parler en rythme", "La ligne répète la même note et joue avec les syllabes. C'est presque de la parole."],
        band: ["Des sons de vieux disques", "Piano électrique, trompette, basse très ronde : des couleurs de funk et de jazz, rassemblées par une machine."]
      },
      from: {
        funk: "Les passages de batterie des disques de funk, mis en boucle.",
        reggae: "Kool Herc est né à Kingston. Il connaît les énormes sonos de rue et l'art de parler sur les disques."
      },
      task: "Fais comme Kool Herc. Baisse l'eau au milieu du morceau pour ne garder que la batterie, deux passages de suite. Puis fais revenir tout le monde.",
      goals: { bare: "Un passage ne garde que la batterie", again: "Il y en a deux de suite", back: "Après eux, tout le monde revient" },
      keep: "Enlever, c'est aussi composer. Le moment le plus fort est souvent celui où il ne reste presque rien.",
      works: ["The Sugarhill Gang, « Rapper's Delight » (1979)", "Grandmaster Flash and the Furious Five, « The Message » (1982)", "A Tribe Called Quest, « Electric Relaxation » (1993)"],
      games: "En 1996, PaRappa the Rapper fait rapper les joueurs en rythme. Une ville, une planche à roulettes, un marché la nuit."
    },

    house: {
      name: "House",
      the: "la house",
      when: "1984",
      where: "Chicago",
      tell: "un coup sourd sur chaque temps, et une cymbale qui s'ouvre entre les deux",
      about:
        "Le disco passe de mode, les danseurs restent. À Chicago, dans des clubs au public surtout noir et gay, des DJ comme Frankie Knuckles prolongent les disques avec des boîtes à rythmes. On raconte que la house doit son nom à l'un de ces clubs, le Warehouse. Les premiers disques sortent vers 1984.",
      traits: {
        beat: ["Quatre au sol", "Le grave tombe sur chaque temps, la cymbale s'ouvre entre les deux."],
        chords: ["Quatre accords qui tournent", "Des accords à quatre notes, qui reviennent sans se poser. Ils ne finissent jamais, et c'est fait pour."],
        phrase: ["Un motif obstiné", "Peu de notes, répétées et décalées : la mélodie devient un rouage de plus."],
        band: ["Machines, orgue et piano", "La boîte à rythmes ne se fatigue jamais. Par-dessus, un orgue, un piano et une basse très grave."]
      },
      from: { funk: "Le funk donne le disco, où le batteur Earl Young pose le grave sur chaque temps. La house garde ce pas." },
      task: "Le grave ne tombe que deux fois, et personne ne danse. Pose-le sur les quatre temps, puis ouvre la cymbale, ici le bois, juste au milieu de chacun.",
      goals: { floor: "Le grave tombe sur les quatre temps, et seulement là", open: "Le bois répond au milieu de chaque temps" },
      keep: "Quand le pas ne change jamais, le plus petit changement devient un événement.",
      works: ["Marshall Jefferson, « Move Your Body » (1986)", "Mr. Fingers, « Can You Feel It » (1986)", "Frankie Knuckles, « Your Love » (1987)"],
      games: "En 1991, Yuzo Koshiro fait entrer la house et la techno dans Streets of Rage. Une ville la nuit, une course, un combat en rythme."
    },

    chiptune: {
      name: "Chiptune",
      the: "la musique de console",
      when: "1985",
      where: "Japon",
      tell: "des ondes toutes simples, et des accords égrenés à toute vitesse",
      about:
        "La console de Nintendo ne joue que cinq sons à la fois : deux ondes carrées, un triangle, un souffle et de tout petits échantillons. Il faut donc faire croire à un orchestre. En 1985, Koji Kondo y parvient avec Super Mario Bros., la première musique de jeu entrée au registre national des enregistrements des États-Unis.",
      traits: {
        beat: ["Un accord en miettes", "Une seule voix égrène l'accord, si vite que l'oreille le recolle."],
        chords: ["Des accords francs", "Trois notes, pas plus, et un accord emprunté au rock pour l'héroïsme."],
        phrase: ["Des bonds", "À force de sauter d'une octave à l'autre, une seule voix en paraît deux."],
        band: ["Carrés, triangle et souffle", "La basse est un triangle, la batterie un souffle. Aucun instrument n'a été enregistré."]
      },
      from: {
        classical: "Les accords brisés d'Alberti, joués beaucoup plus vite.",
        rock: "Les basses qui roulent et les accords fiers."
      },
      task: "La cascade avance à petits pas : on entend des notes, pas un accord. Remplis les seize pas, et passe par trois hauteurs différentes au moins dans chaque temps.",
      goals: { fast: "La cascade joue les seize pas", turn: "Chaque temps passe par trois hauteurs ou plus" },
      keep: "Une limite peut devenir un style. Avec une voix de moins, il faut une idée de plus.",
      works: ["Koji Kondo, « Super Mario Bros. » (1985)", "« Mega Man 2 » (1988)", "« Tetris » sur Game Boy (1989)"],
      games: "C'est la voix des premières consoles. Aujourd'hui, elle dit le souvenir, la vitesse et le jeu lui-même."
    }
  } satisfies Record<GenreId, GenreWords> as Record<GenreId, GenreWords>
};

const en: typeof fr = {
  map: {
    title: "The river of genres",
    door: "One tune, fifteen genres, from plainchant to chiptune.",
    lessons: "The eight lessons",
    hint: "A single tune, “Ah ! vous dirai-je, maman”, known elsewhere as “Twinkle, Twinkle, Little Star”, runs through history and changes clothes at every stop. Touch a stop to step ashore.",
    others: "This river is not the only one: India, China, the Arab world and Java have their own.",
    stops: "The fifteen stops",
    found: "done",
    springs: { chant: "Europe, 9th century", ewe: "West Africa" },
    descend: "Go down the river",
    minutes: (minutes) => `${minutes} minutes`,
    tune: { name: "The plain tune", when: "Published in 1761", about: "Keep it in mind: this is what you will recognise at every stop." },
    know: (tell) => `What gives this music away: ${tell}.`,
    back: "Previous stop",
    skip: "Next stop",
    stop: "Stop"
  },

  game: {
    door: "Guess by ear",
    open: "Which genre is playing?",
    turn: (index, count) => `Round ${index} of ${count}`,
    ask: "Four stops light up on the map. Which one is playing?",
    right: (genre, tell) => `Yes, this is ${genre}: ${tell}.`,
    wrong: (genre, tell) => `No. This is how to know ${genre}: ${tell}.`,
    next: "Next",
    end: "See my score",
    score: (found, count) => (found === count ? `${count} out of ${count} at the first try. What an ear!` : `${found} out of ${count} at the first try.`),
    missed: "To hear again:",
    again: "Play again",
    leave: "Back to the map"
  },

  page: {
    habits: "What it wears",
    facets: { beat: "The rhythm", chords: "The chords", phrase: "The melody", band: "The instruments" },
    wear: (facet) => `Keep ${facet.toLowerCase()}`,
    ask: (genre) => `Switch them off one by one. When does it stop being ${genre}?`,
    bare: "Everything is off. Only the tune is left, at the piano.",
    from: "Where it comes from",
    heirs: "Where it leads",
    hear: "To listen to",
    games: "In a game",
    model: "The model",
    yours: "Yours",
    back: "Back to what it wears",
    map: "The map",
    after: (name) => `Next stop: ${name}`,
    end: "Back to the map"
  },

  mix: {
    open: "Mix the genres",
    title: "The confluence",
    hint: "Take the rhythm of one genre, the chords of another, and listen to what is born. Many genres began this way.",
    columns: { beat: "Rhythm", chords: "Chords", phrase: "Melody", band: "Instruments" },
    plain: { beat: "A quiet step", chords: "Three plain chords", phrase: "The tune, note for note", band: "One piano" },
    choose: (genre, trait) => `${genre}: ${trait}`,
    all: (genre) => `Take all four from: ${genre}`,
    surprise: "At random",
    ideas: "Mixes to taste",
    idea: { crypt: "A club in a crypt", beach: "Bach at the beach", ball: "The consoles' ball", kingston: "Kingston blues" },
    carry: "Take it to Compose"
  },

  genres: {
    chant: {
      name: "Plainchant",
      the: "plainchant",
      when: "9th century",
      where: "Monasteries of Europe",
      tell: "voices alone, without chords or a beat",
      about:
        "In the monasteries, voices sing a single line together, without any instrument. To keep these melodies, people begin in the 9th century to draw signs above the words. The writing of European music starts here.",
      traits: {
        beat: ["Nobody counts", "Nothing marks the time. The notes last almost as long as each other, and the phrase breathes with the words."],
        chords: ["A single line", "There are no chords: everyone sings the same note. The colour comes from the scale, an old mode called Dorian."],
        phrase: ["Small steps", "The voice slides from one note to its neighbour. It rises, then comes down again, like an arch."],
        band: ["Bare voices", "A choir of men in a great stone church. The echo does the rest."]
      },
      from: {},
      source: "One of the two springs of this map rises here. Before it come the chants of Rome and those of Gaul, blended under the empire of Charlemagne.",
      task: "This line leaps from low to high, like a nursery rhyme. Draw it again: climb step by step, then come back down.",
      goals: {
        walk: "At least six notes, and the voice only moves from each to its neighbour",
        arch: "It rises, then comes down"
      },
      keep: "A line that walks in small steps is easy to sing together, even with nothing to hold it up.",
      works: ["“Dies irae”", "“Salve Regina”", "Hildegard of Bingen, “O vis aeternitatis”"],
      games: "The theme of Halo opens on men's voices inspired by Gregorian chant. A single line is enough to say what is sacred and immense."
    },

    ewe: {
      name: "Ewe drumming",
      the: "Ewe drumming",
      when: "No date",
      where: "Ghana, Togo, Benin",
      tell: "a bell leads, while the drums count in two and in three at once",
      about:
        "Among the Ewe, an iron bell repeats a pattern of seven strokes. The rattle, the drums and the songs settle on it, each with a cycle of its own. This is one people among hundreds, but much of the music of West Africa weaves its rhythms this way. From 1501 to 1866, more than twelve million Africans were deported to the Americas. Their way of making music crossed the ocean with them.",
      traits: {
        beat: ["Two and three together", "The bell turns over twelve steps. One drum cuts the circle in two, the other in three, and both are right."],
        chords: ["Staying home", "No chain of chords. The music moves forward through rhythm and voices."],
        phrase: ["A call, an answer", "Someone throws the line, the group takes it up. The syllables fall on the strokes of the bell."],
        band: ["Bell, rattle, drums", "The bell shows the way, the rattle follows it, the drums talk. Above them, people sing."]
      },
      from: {},
      source: "Here is the second spring of this map. This music is passed on by ear: nobody can give it a date.",
      task: "The bell and the rattle are already turning. Lay the low drum on two points face to face, then the bright one on three: a line and a triangle, on the same wheel.",
      goals: { two: "The low drum cuts the circle in two", three: "The bright drum cuts it in three" },
      keep: "When two cycles share one wheel, the music goes round without ever seeming still. Look for these crossed rhythms further down the river.",
      works: ["Agbadza and Gahu, two Ewe dances", "Steve Reich, “Drumming” (1971), written after lessons in Ghana"],
      games: "A crowd, a hunt, a feast: add the drums one by one, and the tension rises without a single chord."
    },

    baroque: {
      name: "Baroque",
      the: "Baroque music",
      when: "1600 to 1750",
      where: "Italy, Germany, France",
      tell: "a harpsichord, a walking bass and garlands of notes",
      about:
        "A richly decorated melody in front, a bass that walks behind, and between them a harpsichord that invents its chords on the fly. The voices follow, answer and imitate each other. This is the time of the opera, of the concerto and of Bach.",
      traits: {
        beat: ["A walking bass", "The bass lays a note on every beat and never stops."],
        chords: ["A chain of chords", "A new chord in every bar, and each one pulls the next."],
        phrase: ["Garlands and an echo", "Long notes fill up with small ones. A flute then takes up the line, further away."],
        band: ["Strings and harpsichord", "The harpsichord always plucks its strings with the same strength: it plays neither softer nor louder."]
      },
      from: { chant: "Around the year 900, a second voice is added to plainchant. Century after century the lines multiply, and chords are born where they meet." },
      task: "The last four figures are all at the same height. Make a staircase of them: each one a step below the one before.",
      goals: { down: "Each one is lower than the one before", even: "They always go down by a single step" },
      keep: "Saying a figure again one step lower, and then again, is called a sequence. The ear guesses what comes next and lets itself be carried.",
      works: ["Vivaldi, “The Four Seasons” (1725)", "Bach, “Brandenburg Concertos” (1721)", "Pachelbel, “Canon”"],
      games: "Castlevania: Symphony of the Night lets harpsichord and organ ring through a castle of vampires. And Tetris on the Game Boy hides a minuet by Bach."
    },

    classical: {
      name: "Classical",
      the: "the Classical style",
      when: "1750 to 1820",
      where: "Vienna",
      tell: "a clear piano, broken chords and phrases that answer each other",
      about:
        "Haydn, Mozart and then Beethoven want music to be clear: a melody in front, a light accompaniment behind, phrases that answer each other. This is the time of our tune. It is published in 1761, and Mozart writes twelve variations on it twenty years later.",
      traits: {
        beat: ["Broken chords", "The left hand takes each chord apart: low, high, middle, high. This is called an Alberti bass."],
        chords: ["Two pillars", "Almost everything rests on two chords: home, and the one that makes you want to go back there."],
        phrase: ["Question, answer", "Phrases of the same length go in pairs. The first one waits, the second one concludes."],
        band: ["The piano sings", "It can play softly or loudly, which the harpsichord could not. The strings barely hold it up."]
      },
      from: { baroque: "The chords of the Baroque are kept and everything else grows lighter: fewer voices, more air." },
      task: "The accompaniment repeats a single note. Choose the cascade and break the chord as Alberti did: the lowest note, the highest, the middle one, the highest.",
      goals: { figure: "Low, high, middle, high: the figure is laid once", again: "It comes back on the other half of the turn" },
      keep: "Breaking a chord keeps it alive without covering the melody.",
      works: ["Mozart, twelve variations on “Ah ! vous dirai-je, maman”", "Mozart, “Eine kleine Nachtmusik”", "Haydn, “Surprise” Symphony"],
      games: "A puzzle, a menu, a museum: this music keeps you company without getting in the way of thinking."
    },

    waltz: {
      name: "Waltz",
      the: "the waltz",
      when: "Around 1815",
      where: "Vienna",
      tell: "three beats, a bass note then two light chords",
      about:
        "A couple embraces and turns. Born from a country dance, the Ländler, the waltz shocks people, then conquers Europe during the Congress of Vienna, in 1814 and 1815. In 1867, Vienna hears “The Blue Danube”, by Johann Strauss II, for the first time.",
      traits: {
        beat: ["One, two, three", "The bass pushes on the first beat, the chords bounce on the other two."],
        chords: ["A seesaw", "From home to the chord that longs to go back there, then home again, like a dance step."],
        phrase: ["A long sweep", "A long note takes off, two short ones send it on. A second violin follows a little lower."],
        band: ["The ballroom orchestra", "The violins sing, the horns play the two light beats."]
      },
      from: { classical: "The harmony comes from the drawing rooms of Mozart and Haydn. The feet come from the village." },
      task: "Here everything falls on all three beats: people march instead of turning. Keep the bass and the low drum on the first beat, and the chords on the other two.",
      goals: { one: "The bass and the low drum only play the first beat", two: "The chords only play the other two" },
      keep: "One heavy beat, two light ones: the body turns by itself.",
      works: ["Johann Strauss II, “The Blue Danube” (1867)", "Tchaikovsky, “Waltz of the Flowers”", "Chopin, waltzes for piano"],
      games: "Under water, Super Mario Bros. dances a waltz. Whatever floats, turns or dreams loves three beats."
    },

    ragtime: {
      name: "Ragtime",
      the: "ragtime",
      when: "1895 to 1918",
      where: "Missouri, United States",
      tell: "the left hand marches straight, the right hand falls between the beats",
      about:
        "African American pianists play a straight march with the left hand and, with the right, a torn melody, “ragged”, that falls between the beats. Scott Joplin's “Maple Leaf Rag” comes out in 1899. Joplin says it again and again: never play ragtime fast.",
      traits: {
        beat: ["The left hand marches", "Bass, chord, bass, chord: a whole marching band in one hand."],
        chords: ["From door to door", "Each chord opens onto the next, all the way home."],
        phrase: ["Always early", "The notes arrive just before the beat and last across it. This is syncopation."],
        band: ["An old piano", "A single piano, a little out of tune. Ragtime is written for it, note by note."]
      },
      from: {
        classical: "The piano, the written page and the repeated strains come from marches and drawing rooms.",
        ewe: "Rhythms that play against the beat come from African American music and, before it, from West Africa."
      },
      task: "Every note falls on a beat: this is a march. Tear it up. On the ground, cut some leaps in two and slide the landing points, so that notes start between two beats and last across the next one.",
      goals: { early: "A note starts between two beats and lasts across the next", ragged: "At least three of them do" },
      keep: "Syncopation is only felt when someone keeps the beat. The straighter one hand is, the more the other can play around.",
      works: ["Scott Joplin, “Maple Leaf Rag” (1899)", "Scott Joplin, “The Entertainer” (1902)", "Scott Joplin, “Bethena”, a ragtime in three (1905)"],
      games: "Cuphead mixes ragtime with a big jazz band, like an old cartoon. A saloon, a silent film, a chase just for fun."
    },

    blues: {
      name: "Blues",
      the: "the blues",
      when: "Around 1900",
      where: "South of the United States",
      tell: "three chords over twelve bars, notes that weep, a guitar that answers",
      about:
        "In the South of the United States, African Americans, the children and grandchildren of enslaved people, sing of sorrow, work and humour. The blues comes from work songs, field hollers and spirituals. Its best known form takes twelve bars: you say a line, you say it again, then you conclude.",
      traits: {
        beat: ["A dragging step", "Each beat is shared between a long note and a short one. The snare answers the low drum."],
        chords: ["Three chords, three lines", "Twelve bars in all: leave home, climb to the fourth step of the scale, then to the fifth, and come back. Every musician knows this path by heart."],
        phrase: ["Blue notes", "Some notes sink a little, between major and minor. And when the voice is silent, the guitar answers."],
        band: ["Harmonica and guitar", "Two instruments you can take anywhere. Behind them, a double bass and a drum kit."]
      },
      from: {
        ewe: "Call and response, and those slightly lowered notes, between two keys of the piano, have African roots.",
        classical: "The three chords come from European harmony."
      },
      task: "Nothing moves: we stay home for twelve bars. At the bottom, choose part B and start it on the island C. Then part C, on the island D.",
      goals: {
        four: "Part B starts on C, the fourth step",
        five: "Part C starts on D, the fifth",
        home: "Halfway, both come back through home, G"
      },
      keep: "Say it, say it again, conclude. With twelve bars and three chords, strangers can play together all night long.",
      works: ["W. C. Handy, “The Memphis Blues” (1912)", "Bessie Smith, “St. Louis Blues” (1925)", "Robert Johnson, “Cross Road Blues” (1936)"],
      games: "An empty road, a bar, a tired hero: the blues tells the story before anyone speaks."
    },

    swing: {
      name: "Swing",
      the: "swing",
      when: "1935 to 1946",
      where: "United States",
      tell: "notes that lean two by two, a walking double bass, brass that answers",
      about:
        "Born in New Orleans, on record since 1917, jazz fills the dance halls of the 1930s. Big bands play for whole crowds. Everyone reads their part, then stands up and improvises.",
      traits: {
        beat: ["Notes that lean", "Two equal notes become a long one and a short one. The double bass walks, the cymbal dances."],
        chords: ["Chords four floors high", "Each chord carries one more note, and they follow each other almost without rest."],
        phrase: ["Toss and return", "The saxophone tosses a short phrase, the brass sends it back."],
        band: ["The big band", "Saxophone, brass, piano, double bass, and a drummer who mostly plays the cymbal."]
      },
      from: {
        ragtime: "A taste for syncopation and for brilliant pianists. But not everything is written any more: people improvise.",
        blues: "Blue notes, call and response, and often the twelve bars themselves."
      },
      task: "Everything is as straight as a ruler. Below, under Swing, make the music lean “in eighths”. Then lay a bass note on every beat.",
      goals: { lean: "The notes lean, two by two", walk: "The bass plays every beat, and nothing else" },
      keep: "Swing is hard to write down and heard at once. A little later, a little earlier, and it is someone else playing.",
      works: ["Duke Ellington, “It Don't Mean a Thing” (1932)", "Count Basie, “One O'Clock Jump” (1937)", "Glenn Miller, “In the Mood” (1939)"],
      games: "A city at night, an investigation, a casino. Cuphead recorded it with a real big band."
    },

    rock: {
      name: "Rock",
      the: "rock",
      when: "1950s",
      where: "United States",
      tell: "distorted guitars, and a snare that cracks on two and four",
      about:
        "Rhythm and blues speeds up, the electric guitar steps forward, the drums hit hard. Nobody agrees on the first record: “Rocket 88”, from 1951, is often named. Sister Rosetta Tharpe was already playing this way in the 1940s.",
      traits: {
        beat: ["Two and four", "The low drum opens, the snare cracks on beats two and four, the bass rolls without stopping."],
        chords: ["Three chords and a neighbour", "The three chords of the blues, and a fourth from next door, darker and prouder."],
        phrase: ["Hammering", "The melody insists on one note, then strikes the next. A few blue notes make it dirty."],
        band: ["Distorted guitars", "Push the amplifier too hard and the sound tears. Two guitars, a bass, a drum kit."]
      },
      from: { blues: "The three chords, the blue notes and the guitar of the blues, faster and louder." },
      task: "The bright drum, the snare, falls on beats one and three, and the bass is asleep. Lay the bright drum on two and four, then make the bass roll: eight notes a turn, or more.",
      goals: { back: "The bright drum only strikes on beats two and four", drive: "The bass plays at least eight notes" },
      keep: "That stroke on two and four makes people clap. It has hardly left popular music since.",
      works: ["Chuck Berry, “Johnny B. Goode” (1958)", "Sister Rosetta Tharpe, “Strange Things Happening Every Day”", "Little Richard, “Tutti Frutti” (1955)"],
      games: "For Doom, in 1993, Bobby Prince draws on metal, the noisy child of rock. A race, a fight, an opening title."
    },

    bossa: {
      name: "Bossa nova",
      the: "bossa nova",
      when: "1958",
      where: "Rio de Janeiro",
      tell: "a gentle guitar, five uneven strokes, a murmured melody",
      about:
        "In Rio, João Gilberto fits a whole samba band into one guitar, and sings as people speak, very softly. His record “Chega de Saudade” launches bossa nova in 1958. Samba itself comes down from samba de roda, a celebration born in Bahia among enslaved Africans, then carried to Rio.",
      traits: {
        beat: ["Five uneven strokes", "The wood strikes five times in sixteen steps: three, three, four, three, three. Below, the low drum beats like a heart."],
        chords: ["Chords in the mist", "Each chord carries one more note, and home is never quite in focus."],
        phrase: ["Murmuring", "The melody slips in beside the beats, without ever leaning on them."],
        band: ["Guitar and flute", "Few people, very close to your ear."]
      },
      from: {
        ewe: "Africans deported to Brazil, mostly from Congo and Angola, brought the art of weaving rhythms around an uneven pattern.",
        swing: "The rich chords of jazz, but very softly."
      },
      task: "The wood is silent. Give it five strokes on the sixteen steps, starting on the first: three steps apart each time, except once, in the middle, where it takes four.",
      goals: { five: "The wood strikes five times", uneven: "The gaps are 3, 3, 4, 3 and 3 steps" },
      keep: "Five strokes cannot be shared equally over sixteen steps. That small unevenness is enough to make the music float.",
      works: ["João Gilberto, “Chega de Saudade” (1958)", "Antônio Carlos Jobim, “The Girl from Ipanema”", "Elis Regina and Tom Jobim, “Águas de Março” (1974)"],
      games: "A shop, a beach, an endless afternoon. Animal Crossing has its “K.K. Bossa”."
    },

    funk: {
      name: "Funk",
      the: "funk",
      when: "Around 1965",
      where: "United States",
      tell: "the bass, the drums and the guitar land together on the one, then leave holes",
      about:
        "James Brown asks all his musicians to play like drums, and to meet on the first beat, “the One”. In 1965 with “Papa's Got a Brand New Bag”, then in 1967 with “Cold Sweat”, the chords almost stop. What is left is a pattern where everyone lays their own piece.",
      traits: {
        beat: ["The one", "The bass, the drums and the guitar meet on the first beat, then scatter between the sixteen steps."],
        chords: ["One chord, for a long time", "Four bars without moving. Harmony no longer leads: rhythm does."],
        phrase: ["Scraps", "Four short notes, then a hole. The brass answers."],
        band: ["The bass up front", "It speaks louder than the guitar, which barely scratches. Saxophone and brass punctuate."]
      },
      from: {
        blues: "Blue notes, and those chords of four notes which, here, no longer try to go home.",
        swing: "The brass that answers. For “Cold Sweat”, saxophonist Pee Wee Ellis had Miles Davis in mind."
      },
      task: "The low drum, the bass and the grain fall on the four beats, like robots. Strike the low drum hard on the first step, silence the bass for the whole second beat, and fill the grain: twelve steps or more.",
      goals: {
        one: "Bass and low drum together on the first step, and the drum is loud",
        air: "The bass is silent for the whole second beat",
        sixteen: "The grain plays at least twelve steps"
      },
      keep: "A silence makes people dance as much as a note. Choose with care what the bass does not play.",
      works: ["James Brown, “Papa's Got a Brand New Bag” (1965)", "James Brown, “Cold Sweat” (1967)", "Herbie Hancock, “Chameleon” (1973)"],
      games: "ToeJam & Earl, in 1991, runs entirely on funk. A bass line is enough to give a character a walk."
    },

    reggae: {
      name: "Reggae",
      the: "reggae",
      when: "1968",
      where: "Kingston",
      tell: "an empty first beat, a single big stroke on the third, and the guitar in between",
      about:
        "In Jamaica, people listen to the rhythm and blues of New Orleans on the radio, and move its weight off the strong beats: this is ska, then rocksteady, then reggae. In 1968 a song gives it its name, “Do the Reggay”. UNESCO added it to the heritage of humanity in 2018.",
      traits: {
        beat: ["A hole on the one", "The first beat stays empty: no low drum, no bright drum, no bass, no guitar. Low and bright drums fall together on the third: this is the “one drop”."],
        chords: ["Two chords at a time", "They sway from one to the other. In the middle, two others take their place."],
        phrase: ["After the beat, then an echo", "The melody always lets the first beat go by, and an echo repeats it."],
        band: ["Huge bass, muted guitar", "The guitar only goes “chack”, the bass fills the room. The melody imitates a melodica, a keyboard you blow into."]
      },
      from: {
        blues: "American rhythm and blues, the child of the blues, picked up on the radio.",
        ewe: "The drums of the Rastas, which keep traditions brought from Africa."
      },
      task: "These drums belong to a rock band. Empty the first beat. Make the low and the bright drums fall together on the third, and nowhere else. Then keep the chords on beats two and four only.",
      goals: {
        empty: "Nothing on the first beat: no low drum, no bright drum, no chord",
        drop: "Low and bright drums together on the third beat, and only there",
        skank: "The chords only play beats two and four"
      },
      keep: "Taking away the stroke everyone expects gives more weight to the next one.",
      works: ["Toots and the Maytals, “Do the Reggay” (1968)", "Augustus Pablo, “Java” (1972)", "Bob Marley and the Wailers, “One Drop” (1979)"],
      games: "Hirokazu Tanaka, who wrote the music of Metroid, loved dub, the reggae of the studios. He saw in it a good way to do a lot with a small console."
    },

    hiphop: {
      name: "Hip-hop",
      the: "hip-hop",
      when: "1973",
      where: "The Bronx, New York",
      tell: "a short loop, heavy drums, a line that speaks more than it sings",
      about:
        "On 11 August 1973, DJ Kool Herc plays at a party given by his sister Cindy, in their building in the Bronx. He has noticed that dancers wait for the moment when only the drums are left. With two turntables, he makes that passage last: the “break”. The dancers settle in it, and then the rappers.",
      traits: {
        beat: ["A break that turns", "One bar of drums, heavy and a little late, repeated for ever."],
        chords: ["A loop", "Two chords, like a few seconds taken from an old record, that always come back."],
        phrase: ["Speaking in rhythm", "The line repeats a note and plays with the syllables. It is almost speech."],
        band: ["Sounds of old records", "Electric piano, trumpet, a very round bass: colours of funk and jazz, gathered by a machine."]
      },
      from: {
        funk: "The drum passages of funk records, looped.",
        reggae: "Kool Herc was born in Kingston. He knows the huge street sound systems and the art of talking over records."
      },
      task: "Do as Kool Herc did. Lower the water in the middle of the piece to keep only the drums, two passages in a row. Then bring everyone back.",
      goals: { bare: "One passage keeps only the drums", again: "There are two of them in a row", back: "After them, everyone comes back" },
      keep: "Taking away is composing too. The strongest moment is often the one when almost nothing is left.",
      works: ["The Sugarhill Gang, “Rapper's Delight” (1979)", "Grandmaster Flash and the Furious Five, “The Message” (1982)", "A Tribe Called Quest, “Electric Relaxation” (1993)"],
      games: "In 1996, PaRappa the Rapper has players rap in time. A city, a skateboard, a market at night."
    },

    house: {
      name: "House",
      the: "house",
      when: "1984",
      where: "Chicago",
      tell: "a thud on every beat, and a cymbal that opens in between",
      about:
        "Disco goes out of fashion, the dancers stay. In Chicago, in clubs whose crowd is mostly Black and gay, DJs such as Frankie Knuckles stretch records with drum machines. House is said to be named after one of these clubs, the Warehouse. The first records come out around 1984.",
      traits: {
        beat: ["Four on the floor", "The low drum falls on every beat, the cymbal opens in between."],
        chords: ["Four chords that turn", "Chords of four notes that keep coming back without settling. They never end, and that is the point."],
        phrase: ["A stubborn pattern", "Few notes, repeated and shifted: the melody becomes one more cog."],
        band: ["Machines, organ and piano", "The drum machine never tires. Above it, an organ, a piano and a very deep bass."]
      },
      from: { funk: "Funk leads to disco, where drummer Earl Young lays the low drum on every beat. House keeps that step." },
      task: "The low drum only falls twice, and nobody dances. Lay it on all four beats, then open the cymbal, which is the wood here, right in the middle of each.",
      goals: { floor: "The low drum falls on the four beats, and nowhere else", open: "The wood answers in the middle of every beat" },
      keep: "When the step never changes, the smallest change becomes an event.",
      works: ["Marshall Jefferson, “Move Your Body” (1986)", "Mr. Fingers, “Can You Feel It” (1986)", "Frankie Knuckles, “Your Love” (1987)"],
      games: "In 1991, Yuzo Koshiro brings house and techno into Streets of Rage. A city at night, a race, a fight in time."
    },

    chiptune: {
      name: "Chiptune",
      the: "console music",
      when: "1985",
      where: "Japan",
      tell: "very simple waves, and chords told note by note at full speed",
      about:
        "Nintendo's console only plays five sounds at a time: two square waves, a triangle, a hiss and very small samples. So it has to make you believe in an orchestra. In 1985 Koji Kondo does so with Super Mario Bros., the first game music in the National Recording Registry of the United States.",
      traits: {
        beat: ["A chord in crumbs", "A single voice runs through the chord, so fast that the ear glues it back together."],
        chords: ["Plain chords", "Three notes, no more, and one chord borrowed from rock for the heroes."],
        phrase: ["Leaps", "By jumping from one octave to another, a single voice seems to be two."],
        band: ["Squares, triangle and hiss", "The bass is a triangle, the drums are a hiss. No instrument was recorded."]
      },
      from: {
        classical: "Alberti's broken chords, played much faster.",
        rock: "Rolling basses and proud chords."
      },
      task: "The cascade walks slowly: you hear notes, not a chord. Fill the sixteen steps, and go through at least three different heights within each beat.",
      goals: { fast: "The cascade plays all sixteen steps", turn: "Each beat goes through three heights or more" },
      keep: "A limit can become a style. With one voice less, you need one more idea.",
      works: ["Koji Kondo, “Super Mario Bros.” (1985)", "“Mega Man 2” (1988)", "“Tetris” on the Game Boy (1989)"],
      games: "This is the voice of the first consoles. Today it speaks of memories, of speed and of play itself."
    }
  }
};

export const words = locale === "fr" ? fr : en;
