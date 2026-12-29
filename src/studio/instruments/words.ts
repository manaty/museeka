import type { InstrumentId } from "../../core/types";
import { locale } from "../../ui/i18n";

const fr = {
  looksHint: "Choisis l'objet et la couleur de chaque instrument, pour les prochaines îles que tu feras pousser. À plusieurs, chacun aura aussi sa luciole, de la même couleur.",
  groupsHint: "Quand un instrument joue seul, ses accords restent des arches et ses traits rapides des cristaux : on les reconnaît ainsi de loin.",
  shape: "Forme",
  color: "Couleur",
  usual: "Allure d'origine",
  toIsland: "Faire pousser une île",
  listen: (instrument: string) => `Écouter : ${instrument}`,
  listenHint: "Les dix voix de Museeka. Touche-en une pour l'entendre.",
  failed: "Ce son n'a pas pu être chargé. Vérifie ta connexion, puis réessaie.",
  voices: {
    piano: "Un piano acoustique, clair et rond.",
    glass_bell: "Des cloches aiguës et cristallines.",
    flute: "Un souffle aérien qui chante.",
    violin: "Des cordes aiguës et tenues.",
    cello: "Des cordes graves et chaleureuses.",
    pluck: "Des cordes pincées, légères.",
    crystal: "Un tintement qui flotte.",
    warm_pad: "Une nappe ronde qui enveloppe.",
    low_pad: "Une basse profonde et tenue.",
    woodblock: "Un coup sec sur du bois."
  } satisfies Record<InstrumentId, string>
};

const en: typeof fr = {
  looksHint: "Choose the object and the color of each instrument, for the next islands you grow. When several play, each also gets its own firefly, in the same color.",
  groupsHint: "When one instrument plays alone, its chords stay arches and its quick runs crystals, so you can tell them apart from afar.",
  shape: "Shape",
  color: "Color",
  usual: "Original look",
  toIsland: "Grow an island",
  listen: (instrument) => `Listen: ${instrument}`,
  listenHint: "The ten voices of Museeka. Touch one to hear it.",
  failed: "This sound could not be loaded. Check your connection, then try again.",
  voices: {
    piano: "An acoustic piano, clear and round.",
    glass_bell: "High bells, like struck glass.",
    flute: "An airy breath that sings.",
    violin: "High strings that hold their note.",
    cello: "Low, warm strings.",
    pluck: "Light plucked strings.",
    crystal: "A chime that floats.",
    warm_pad: "A round, enveloping layer.",
    low_pad: "A deep bass that lingers.",
    woodblock: "A dry knock on wood."
  }
};

export const words = locale === "fr" ? fr : en;
