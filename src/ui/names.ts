import type { InstrumentId, SoundObjectVisual } from "../core/types";
import { locale, type Locale } from "./i18n";

type Names<Key extends string> = Record<Key, Record<Locale, string>>;

const INSTRUMENTS: Names<InstrumentId> = {
  piano: { fr: "Piano", en: "Piano" },
  glass_bell: { fr: "Cloches de verre", en: "Glass bells" },
  flute: { fr: "Flûte", en: "Flute" },
  violin: { fr: "Violon", en: "Violin" },
  cello: { fr: "Violoncelle", en: "Cello" },
  pluck: { fr: "Harpe", en: "Harp" },
  crystal: { fr: "Cristal", en: "Crystal" },
  warm_pad: { fr: "Nappe chaude", en: "Warm pad" },
  low_pad: { fr: "Basse", en: "Bass" },
  woodblock: { fr: "Bloc de bois", en: "Woodblock" }
};

const SHAPES: Names<SoundObjectVisual["model"]> = {
  statue: { fr: "Statue", en: "Statue" },
  crystal: { fr: "Cristal", en: "Crystal" },
  arch: { fr: "Arche", en: "Arch" },
  flower: { fr: "Fleur", en: "Flower" },
  tree: { fr: "Arbre", en: "Tree" },
  rock: { fr: "Rocher", en: "Rock" },
  bird: { fr: "Oiseau", en: "Bird" },
  bellflower: { fr: "Clochettes", en: "Bellflower" },
  fern: { fr: "Fougère", en: "Fern" },
  amphora: { fr: "Amphore", en: "Amphora" },
  harp: { fr: "Harpe", en: "Harp" },
  shell: { fr: "Coquillage", en: "Shell" },
  mushroom: { fr: "Champignon", en: "Mushroom" },
  drum: { fr: "Tambour", en: "Drum" },
  crab: { fr: "Crabe", en: "Crab" },
  temple: { fr: "Temple", en: "Temple" },
  waterfall: { fr: "Cascade", en: "Waterfall" }
};

export const instrumentIds = Object.keys(INSTRUMENTS) as InstrumentId[];
export const shapeIds = Object.keys(SHAPES) as Array<SoundObjectVisual["model"]>;
export const instrumentName = (id: InstrumentId) => INSTRUMENTS[id][locale];
export const shapeName = (id: SoundObjectVisual["model"]) => SHAPES[id][locale];
