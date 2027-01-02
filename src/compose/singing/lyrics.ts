/** Spelling for the score, phonetic cues for the singer. The middle phone is stretched. */
export type Syllable = { text: string; onset: string; vowel: string; coda: string };
export type Language = "fr" | "en";
const nucleus = /[aeɛiɔouyøœəɑAEOU]/;
const french: Record<string, string> = {
  les: "le",
  des: "de",
  mes: "me",
  tes: "te",
  ses: "se",
  ces: "se",
  est: "ɛ",
  et: "e",
  es: "ɛ",
  le: "lə",
  je: "ʒə",
  ne: "nə",
  de: "də",
  se: "sə",
  ce: "sə",
  me: "mə",
  te: "tə",
  que: "kə",
  un: "U",
  une: "yn",
  dans: "dA",
  on: "O",
  nous: "nu",
  vous: "vu",
  tout: "tu",
  tous: "tu",
  plus: "ply",
  aux: "o",
  au: "o",
  en: "A",
  du: "dy",
  "j'ai": "ʒe",
  ai: "e",
  avec: "avɛk",
  sur: "syʁ",
  sous: "su",
  mon: "mO",
  ton: "tO",
  son: "sO",
  sont: "sO",
  ont: "O",
  font: "fO",
  "c'est": "sɛ",
  fait: "fɛ",
  femme: "fam",
  yeux: "jø",
  ciel: "sjɛl",
  soleil: "sɔlɛj",
  nuit: "nɥi",
  joie: "ʒwa",
  voix: "vwa",
  vie: "vi",
  viens: "vjE",
  vient: "vjE",
  bien: "bjE",
  rien: "ʁjE",
  toi: "twa",
  moi: "mwa",
  oui: "wi",
  amour: "amuʁ",
  coeur: "kœʁ",
  choeur: "kœʁ",
  musique: "myzik",
  temps: "tA",
  vent: "vA",
  mer: "mɛʁ",
  bonjour: "bOʒuʁ",
  bonsoir: "bOswaʁ",
  étoile: "etwal",
  étoiles: "etwal",
  coeurs: "kœʁ",
  chanson: "ʃAsO",
  chant: "ʃA",
  chanter: "ʃAte",
  chantons: "ʃAtO",
  choeurs: "kœʁ",
  encore: "Akɔʁ",
  jour: "ʒuʁ",
  matin: "matE",
  lune: "lyn",
  pluie: "plɥi",
  bleu: "blø",
  monde: "mOd",
  chantent: "ʃAt",
  chante: "ʃAt",
  lumière: "lymjɛʁ",
  doucement: "dusəmA",
  eau: "o",
  oiseaux: "wazo",
  oiseau: "wazo",
  belle: "bɛl",
  beau: "bo",
  fille: "fij",
  à: "a",
  a: "a",
  la: "la"
};
const english: Record<string, string> = {
  the: "ðə",
  a: "ə",
  i: "ai",
  you: "ju",
  me: "mi",
  my: "mai",
  we: "wi",
  in: "in",
  to: "tu",
  are: "aɹ",
  is: "iz",
  of: "ɔv",
  and: "ænd",
  on: "ɔn",
  sing: "siŋ",
  sings: "siŋz",
  song: "sɔŋ",
  singing: "siŋiŋ",
  our: "aʊɹ",
  your: "jɔɹ",
  with: "wið",
  for: "fɔɹ",
  it: "it",
  this: "ðis",
  love: "lʌv",
  hello: "həlo",
  world: "wəɹld",
  light: "lait",
  moon: "mun",
  sky: "skai",
  stars: "staɹz",
  star: "staɹ",
  shine: "ʃain",
  night: "nait",
  day: "dei",
  bright: "bɹait",
  heart: "haɹt",
  dream: "dɹim",
  blue: "blu",
  sun: "sʌn",
  music: "mjuzik",
  sea: "si",
  one: "wʌn",
  voice: "vɔis",
  together: "təgɛðəɹ",
  fly: "flai",
  away: "əwei",
  free: "fɹi"
};

function phones(word: string, lang: Language) {
  const s = word.toLowerCase().replace(/œ/g, "oe").replace(/’/g, "'");
  if (lang === "en")
    return (
      Object.hasOwn(english, s)
        ? english[s]
        : s
            .replace(/igh/g, "ai")
            .replace(/ee|ea/g, "i")
            .replace(/oo/g, "u")
            .replace(/ow|oa/g, "o")
            .replace(/ay|ai/g, "ei")
            .replace(/sh/g, "ʃ")
            .replace(/ch/g, "tʃ")
            .replace(/th/g, "θ")
            .replace(/ng/g, "ŋ")
            .replace(/ph/g, "f")
            .replace(/ck/g, "k")
            .replace(/c(?=[iey])/g, "s")
            .replace(/c/g, "k")
            .replace(/r/g, "ɹ")
            .replace(/y$/, "i")
            .replace(/y/g, "j")
            .replace(/([aeiou].*[^aeiou])e$/, "$1")
            .replace(/e/g, "ɛ")
    )
      .replace(/[æʌ]/g, "a")
      .replace(/ʊ/g, "w")
      .replace(/([aɔe])i/g, "$1j");
  if (Object.hasOwn(french, s)) return french[s];
  const elision = s.match(/^([ldmnctsj])'(.+)$/);
  if (elision) return (elision[1] === "j" ? "ʒ" : elision[1]) + frenchPhones(elision[2]);
  return frenchPhones(s);
}
function frenchPhones(s: string): string {
  if (Object.hasOwn(french, s)) return french[s];
  return s
    .replace(/eaux?/g, "o")
    .replace(/eill?/g, "ɛj")
    .replace(/aill?/g, "aj")
    .replace(/ill(?=[aeoué])/g, "ij")
    .replace(/(?:er|ez)$/, "é")
    .replace(/(?:ais|ait|aient)$/, "ɛ")
    .replace(/([aeiouyéèêàâôûüï])s(?=[aeiouyéèêàâôûüï])/g, "$1z")
    .replace(/ch/g, "ʃ")
    .replace(/ph/g, "f")
    .replace(/gn/g, "ɲ")
    .replace(/qu/g, "k")
    .replace(/gu(?=[eéièy])/g, "g")
    .replace(/g(?=[eéièyê])/g, "ʒ")
    .replace(/c(?=[eéièyê])|ç/g, "s")
    .replace(/c/g, "k")
    .replace(/j/g, "ʒ")
    .replace(/h/g, "")
    .replace(/(?:ain|ein|in|im|yn)(?![aeiouyénm])/g, "E")
    .replace(/(?:an|am|en|em)(?![aeiouyénm])/g, "A")
    .replace(/o[nm](?![aeiouyénm])/g, "O")
    .replace(/un(?![aeiouyénm])/g, "U")
    .replace(/oi/g, "wa")
    .replace(/ou/g, "u:")
    .replace(/au/g, "o")
    .replace(/oeu|eu(?=[rflv])/g, "œ")
    .replace(/eu/g, "ø")
    .replace(/ai|ei/g, "ɛ")
    .replace(/([aeiouyéèêàâôûüïɛœø:AEUO].*)es?$/, "$1")
    .replace(/[stdpxz]$/, "")
    .replace(/([lnmrtsfpbk])\1/g, "$1")
    .replace(/r/g, "ʁ")
    .replace(/ui/g, "ɥi")
    .replace(/u(?!:)|[ûùü]/g, "y")
    .replace(/:/g, "")
    .replace(/i(?=[aeɛoɔøéèêAEUO])/g, "j")
    .replace(/[îï]/g, "i")
    .replace(/[àâ]/g, "a")
    .replace(/[èêë]/g, "ɛ")
    .replace(/é/g, "e")
    .replace(/ô/g, "o")
    .replace(/e(?=[^aeiouy]+$)/, "ɛ")
    .replace(/o(?=[^aeiouy]+$)/, "ɔ");
}

export function ipa(s: Syllable) {
  return (s.onset + s.vowel + s.coda).replace(/A/g, "ɑ̃").replace(/O/g, "ɔ̃").replace(/E/g, "ɛ̃").replace(/U/g, "œ̃");
}
export function phonetic(text: string, sound: string): Syllable {
  const p = sound.replace(/ɑ̃/g, "A").replace(/ɔ̃/g, "O").replace(/ɛ̃/g, "E").replace(/œ̃/g, "U");
  const i = p.search(nucleus);
  return i < 0
    ? { text, onset: p, vowel: "ə", coda: "" }
    : { text, onset: p.slice(0, i), vowel: p[i], coda: p.slice(i + 1) };
}

/** Split phonemes before the last consonant between vowels. Keep written letters on the score. */
function split(word: string, lang: Language, forced: boolean): Syllable[] {
  const p = phones(word, lang);
  const indices = Array.from(p.matchAll(/[aeɛiɔouyøœəɑAEOU]/g), (m) => m.index);
  if (forced || indices.length < 2) return [phonetic(word, p)];
  const starts = indices.map((pos, i) =>
    i === 0 ? 0 : Math.max(indices[i - 1] + 1, pos - (/[bptkgdfv][lʁɹjwɥ]$/.test(p.slice(0, pos)) ? 2 : 1))
  );
  const groups = Array.from(word.matchAll(/[aàâeéèêëiîïouûüùyœô]+/gi));
  const letters = [0];
  for (let i = 1; i < starts.length; i++) {
    const g = groups[i];
    const boundary = g
      ? Math.max(groups[i - 1].index + groups[i - 1][0].length, g.index - 1)
      : Math.round((word.length * starts[i]) / p.length);
    letters.push(Math.max(letters[i - 1] + 1, Math.min(word.length - (starts.length - i), boundary)));
  }
  return starts.map((at, i) => phonetic(word.slice(letters[i], letters[i + 1]), p.slice(at, starts[i + 1])));
}

/** Hyphens impose syllable boundaries. An underscore carries the previous vowel. */
export function syllables(text: string, lang: Language): Syllable[] {
  const out: Syllable[] = [];
  for (const word of text.normalize().match(/[\p{L}’']+(?:-[\p{L}’']+)*|_/gu) ?? []) {
    if (word === "_") out.push({ text: "_", onset: "", vowel: out.at(-1)?.vowel ?? "a", coda: "" });
    else for (const part of word.split("-")) out.push(...split(part, lang, word.includes("-")));
  }
  return out;
}
