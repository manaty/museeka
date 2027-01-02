/**
 * Minimal i18n: French (default for fr-* browsers) and English (fallback for
 * everything else). One flat dictionary, one t() function. Detected once at
 * module load.
 */

export type Locale = "fr" | "en";

const STRINGS = {
  // Loading + start screen
  island_title:       { fr: "L'île",                                                   en: "The island" },
  tagline:            { fr: "Une île où chaque pierre garde une note.",                en: "An island where every stone keeps a note." },
  sound_hint:         { fr: "Monte le son, ou mets un casque",                         en: "Turn your sound up, or wear headphones" },
  loading_samples:    { fr: "Chargement des instruments",                              en: "Loading instruments" },
  start_button:       { fr: "Réveiller l'île",                                         en: "Wake the island" },
  error_title:        { fr: "L'île n'a pas pu s'ouvrir",                               en: "The island could not open" },
  error_webgl:        { fr: "Museeka a besoin de WebGL 2. Active l'accélération graphique ou essaie un navigateur récent.", en: "Museeka needs WebGL 2. Turn on hardware acceleration or try a recent browser." },
  error_load:         { fr: "Vérifie ta connexion, puis recharge la page.",            en: "Check your connection, then reload the page." },

  // Studio
  studio_prepare:             { fr: "Préparer ton île",                                           en: "Prepare your island" },
  studio_study:               { fr: "Étudier la musique",                                         en: "Study the music" },
  studio_back_to_home:        { fr: "← Retour à l'accueil",                                       en: "← Back to home" },
  studio_legacy_title:        { fr: "Studio classique",                                           en: "Classic Studio" },
  studio_legacy_desc:         { fr: "L'atelier d'origine, étape par étape, du MIDI à la scène.",  en: "The original workshop, step by step, from MIDI to scene." },

  // Per-editor titles + descriptions
  studio_midi_title:          { fr: "MIDI",                                                       en: "MIDI" },

  studio_melody_title:        { fr: "Melody Lab",                                                 en: "Melody Lab" },
  studio_melody_desc:         { fr: "Créer, comparer et mesurer la structure perceptive des mélodies.", en: "Create, compare, and measure the perceptual structure of melodies." },

  studio_corpus_title:        { fr: "Corpus & goûts",                                             en: "Corpus & taste" },
  studio_corpus_desc:         { fr: "Écouter le corpus, noter préférence et émotions, puis constituer les données d’apprentissage.", en: "Listen to the corpus, rate preference and emotion, and build the learning dataset." },

  studio_cloud_title:         { fr: "Cloud privé",                                                en: "Private cloud" },
  studio_cloud_desc:          { fr: "Synchroniser corpus personnel et annotations avec Supabase pour les retrouver sur tous tes appareils.", en: "Sync your personal corpus and annotations with Supabase across devices." },

  studio_scene_title:         { fr: "Le terrain",                                                 en: "The land" },
  studio_scene_desc:          { fr: "Sculpter ses collines et ses rivages, choisir ses couleurs.", en: "Sculpt its hills and shores, choose its colors." },

  studio_sounds_title: { fr: "Atelier sonore", en: "Sound workshop" },
  studio_sounds_desc: { fr: "Crée des sons et des instruments pour tes expériences Osage.", en: "Create sounds and instruments for your Osage experiences." },
  studio_instruments_title:   { fr: "Instruments",                                                en: "Instruments" },
  studio_instruments_desc:    { fr: "Écouter les dix voix de Museeka.",                           en: "Hear the ten voices of Museeka." },

  studio_objects_title:       { fr: "Objets",                                                     en: "Objects" },
  studio_objects_desc:        { fr: "Choisir l'allure de chaque instrument sur l'île.",          en: "Choose how each instrument looks on the island." },

  studio_learn_title:         { fr: "Apprendre",                                                  en: "Learn" },
  studio_compose_title:       { fr: "Composer",                                                   en: "Compose" },
  studio_world_title:         { fr: "Mondes",                                                     en: "Worlds" },
  studio_music_title:         { fr: "Mon île",                                                    en: "My island" },
  studio_music_desc:          { fr: "Faire pousser une île à partir de tes morceaux, puis toucher à ses pierres.", en: "Grow an island from your songs, then play with its stones." },

  // Player
  brand:              { fr: "Museeka",                                                 en: "Museeka" },
  caption_concept:    { fr: "Aucune bande-son : chaque note vient d'une pierre que la luciole frôle.", en: "There is no backing track. Each note comes from a stone the firefly brushes past." },
  caption_flock:      { fr: "Chaque instrument a sa luciole, et chaque luciole a ses pierres.", en: "Every instrument has its firefly, and every firefly its own stones." },
  player_label:       { fr: "Lecteur",                                                 en: "Player" },
  play:               { fr: "Lecture",                                                 en: "Play" },
  pause:              { fr: "Pause",                                                   en: "Pause" },
  voices_label:       { fr: "Instruments",                                             en: "Instruments" },
  previous_track:     { fr: "Morceau précédent",                                       en: "Previous piece" },
  next_track:         { fr: "Morceau suivant",                                         en: "Next piece" },
  seek:               { fr: "Position dans le morceau",                                en: "Position in the piece" },
  choose_track:       { fr: "Choisir un morceau",                                      en: "Choose a piece" },
  settings:           { fr: "Réglages",                                                en: "Settings" },
  fullscreen:         { fr: "Plein écran",                                             en: "Full screen" },
  mute:               { fr: "Couper le son",                                           en: "Mute" },
  unmute:             { fr: "Remettre le son",                                         en: "Unmute" },
  speed:              { fr: "Vitesse",                                                 en: "Speed" },
  volume:             { fr: "Volume",                                                  en: "Volume" },
  debug:              { fr: "Debug",                                                   en: "Debug" },
  create_island:      { fr: "Créer mon île",                                           en: "Create my island" },
  all_tools:          { fr: "Tous les outils",                                         en: "All the tools" },
  invitation_from:    { fr: "Aussi dans Museeka",                                      en: "Also in Museeka" },
  github:             { fr: "Code sur GitHub",                                         en: "Code on GitHub" },

  // Free fly
  fly:                { fr: "Voler soi-même",                                          en: "Fly it yourself" },
  fly_exit:           { fr: "Revenir à la musique",                                    en: "Back to the music" },
  fly_intro:          { fr: "À toi de jouer : frôle les pierres.",                     en: "Your turn to play: brush past the stones." },
  controls_label:     { fr: "Contrôles",                                               en: "Controls" },
  rise:               { fr: "Monter",                                                  en: "Rise" },
  descend:            { fr: "Descendre",                                               en: "Descend" },

  // Finale
  finale_kicker:      { fr: "Voici, dessiné sur l'île",                                en: "Drawn across the island" },
  finale_notes:       { fr: "notes chantées",                                          en: "notes sung" },
  finale_stones:      { fr: "pierres éveillées",                                       en: "stones awake" },
  finale_next:        { fr: "Ensuite",                                                 en: "Next" },
  replay:             { fr: "Réécouter",                                               en: "Play again" },
  close:              { fr: "Fermer",                                                  en: "Close" },

  // Driver picker
  driver_fps:         { fr: "Souris + clavier (FPS)",                                  en: "Mouse + keyboard (FPS)" },
  driver_drag:        { fr: "Clic-glisser + clavier",                                  en: "Click-drag + keyboard" },
  driver_joystick:    { fr: "Joysticks tactiles",                                      en: "Touch joysticks" },
  driver_click:       { fr: "Tap-pour-aller",                                          en: "Tap-to-go" },

  // Driver hints
  hint_pointerlock_locked:   { fr: "Souris : regarder · WASD/ZQSD : se déplacer · Espace : monter · C : descendre · Maj : sprint · Esc : libérer",  en: "Mouse: look · WASD: move · Space: rise · C: descend · Shift: sprint · Esc: release" },
  hint_pointerlock_unlocked: { fr: "Clique sur la scène pour verrouiller la souris (Esc pour libérer)",                                                en: "Click the scene to lock the mouse (Esc to release)" },
  hint_drag:                 { fr: "Clique-glisse pour orienter · WASD/ZQSD : déplacer · Espace : monter · C : descendre",                          en: "Click-drag to look · WASD: move · Space: rise · C: descend" },
  hint_click:                { fr: "Clique sur l'île pour t'y rendre · ▲/▼ pour monter/descendre",                                                     en: "Click the island to fly there · ▲/▼ to go up/down" },
  hint_joystick:             { fr: "Pouce gauche : voler · pouce droit : regarder · vise vers le haut pour monter",                                    en: "Left thumb: fly · right thumb: look · aim up to rise" },
} as const;

export type StringKey = keyof typeof STRINGS;

function detectLocale(): Locale {
  if (typeof navigator === "undefined") return "en";
  const lang = (navigator.language || (navigator as Navigator & { userLanguage?: string }).userLanguage || "en").toLowerCase();
  return lang.startsWith("fr") ? "fr" : "en";
}

export const locale: Locale = detectLocale();

export function t(key: StringKey): string {
  const entry = STRINGS[key];
  return entry[locale] ?? entry.en;
}
