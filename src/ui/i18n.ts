/**
 * Minimal i18n: French (default for fr-* browsers) and English (fallback for
 * everything else). One flat dictionary, one t() function. Detected once at
 * module load.
 */

export type Locale = "fr" | "en";

const STRINGS = {
  // Loading + start screen
  tagline:            { fr: "Une île où chaque pierre garde une note.",                en: "An island where every stone keeps a note." },
  sound_hint:         { fr: "Monte le son, ou mets un casque",                         en: "Turn your sound up, or wear headphones" },
  loading_samples:    { fr: "Chargement des instruments",                              en: "Loading instruments" },
  samples_ready:      { fr: "Instruments prêts",                                       en: "Instruments ready" },
  scene_loading:      { fr: "Chargement de la scène",                                  en: "Loading scene" },
  loading_short:      { fr: "Chargement",                                              en: "Loading" },
  start_button:       { fr: "Réveiller l'île",                                         en: "Wake the island" },
  error_title:        { fr: "L'île n'a pas pu s'ouvrir",                               en: "The island could not open" },
  error_webgl:        { fr: "Museeka a besoin de WebGL 2. Active l'accélération graphique ou essaie un navigateur récent.", en: "Museeka needs WebGL 2. Turn on hardware acceleration or try a recent browser." },
  error_load:         { fr: "Vérifie ta connexion, puis recharge la page.",            en: "Check your connection, then reload the page." },
  manaty_logo_alt:    { fr: "Manaty Games",                                            en: "Manaty Games" },

  // Studio shell
  studio_title:               { fr: "Museeka Studio",                                              en: "Museeka Studio" },
  studio_subtitle:            { fr: "Compose une musique, et fais-en une île.",                   en: "Compose a song, and grow it into an island." },
  studio_yours:               { fr: "Ton île chante : {songs}",                                   en: "Your island sings: {songs}" },
  studio_first_island:        { fr: "Faire pousser une île",                                      en: "Grow an island" },
  studio_open_island:         { fr: "Ouvrir mon île",                                             en: "Open my island" },
  studio_watch:               { fr: "La voir en plein écran",                                     en: "Watch it full screen" },
  studio_prepare:             { fr: "Préparer ton île",                                           en: "Prepare your island" },
  studio_study:               { fr: "Étudier la musique",                                         en: "Study the music" },
  studio_back_to_home:        { fr: "← Retour à l'accueil",                                       en: "← Back to home" },
  studio_legacy_link:         { fr: "Ouvrir le Studio classique →",                               en: "Open the classic Studio →" },
  studio_coming_soon:         { fr: "Bientôt",                                                    en: "Coming soon" },
  studio_placeholder_intro:   { fr: "Cet éditeur est en construction. À venir :",                 en: "This editor is under construction. Planned:" },

  // Per-editor titles + descriptions
  studio_midi_title:          { fr: "MIDI",                                                       en: "MIDI" },
  studio_midi_desc:           { fr: "Ajouter tes morceaux, en MP3 ou en MIDI, et voir leurs notes.", en: "Add your songs, as MP3 or MIDI, and see their notes." },
  studio_midi_planned:        { fr: "Import multi-fichiers · Piano roll interactif · Analyse événementielle · Édition note à note · Quantize / transpose · Export MIDI", en: "Multi-file import · Interactive piano roll · Event analysis · Note-by-note editing · Quantize / transpose · MIDI export" },

  studio_melody_title:        { fr: "Melody Lab",                                                 en: "Melody Lab" },
  studio_melody_desc:         { fr: "Créer, comparer et mesurer la structure perceptive des mélodies.", en: "Create, compare, and measure the perceptual structure of melodies." },

  studio_corpus_title:        { fr: "Corpus & goûts",                                             en: "Corpus & taste" },
  studio_corpus_desc:         { fr: "Écouter le corpus, noter préférence et émotions, puis constituer les données d’apprentissage.", en: "Listen to the corpus, rate preference and emotion, and build the learning dataset." },

  studio_cloud_title:         { fr: "Cloud privé",                                                en: "Private cloud" },
  studio_cloud_desc:          { fr: "Synchroniser corpus personnel et annotations avec Supabase pour les retrouver sur tous tes appareils.", en: "Sync your personal corpus and annotations with Supabase across devices." },

  studio_scene_title:         { fr: "Le terrain",                                                 en: "The land" },
  studio_scene_desc:          { fr: "Sculpter ses collines et ses rivages, choisir ses couleurs.", en: "Sculpt its hills and shores, choose its colors." },
  studio_scene_planned:       { fr: "Paramètres de terrain (rayon, hauteur) · Heightmap personnalisée · Preview 3D en direct · Couleurs et matières · Export de scènes", en: "Terrain parameters (radius, height) · Custom heightmap · Live 3D preview · Colors and materials · Scene export" },

  studio_instruments_title:   { fr: "Instruments",                                                en: "Instruments" },
  studio_instruments_desc:    { fr: "Écouter les dix voix de Museeka.",                           en: "Hear the ten voices of Museeka." },
  studio_instruments_planned: { fr: "Bibliothèque des 10 instruments · Aperçu rapide · Upload de samples personnalisés · Édition de l'enveloppe (ADSR) · Mapping note → sample", en: "Library of 10 instruments · Quick preview · Custom sample upload · ADSR envelope editing · Note → sample mapping" },

  studio_objects_title:       { fr: "Objets",                                                     en: "Objects" },
  studio_objects_desc:        { fr: "Choisir l'allure de chaque instrument sur l'île.",          en: "Choose how each instrument looks on the island." },
  studio_objects_planned:     { fr: "Bibliothèque de presets visuels · Création de nouvelles formes · Choix de la couleur / texture · Définition du champ (sphère, ellipsoïde…) · Association à un instrument", en: "Visual preset library · New shape creation · Color / texture picker · Field definition (sphere, ellipsoid…) · Bind to an instrument" },

  studio_learn_title:         { fr: "Apprendre",                                                  en: "Learn" },
  studio_learn_desc:          { fr: "Huit leçons courtes, une idée à la fois. Chacune allume une note de ta première phrase.", en: "Eight short lessons, one idea at a time. Each one lights a note of your first phrase." },
  studio_compose_title:       { fr: "Composer",                                                   en: "Compose" },
  studio_compose_desc:        { fr: "Sept gestes pour dessiner une musique à toi, prête pour un jeu ou pour une île.", en: "Seven gestures to draw music of your own, ready for a game or an island." },
  studio_world_title:         { fr: "Mondes",                                                     en: "Worlds" },
  studio_world_desc:          { fr: "Toute ta musique dans un seul paysage. Tu tires les collines, les oiseaux, l'eau et le soleil, et tu l'entends changer.", en: "All your music in one landscape. Pull the hills, the birds, the water and the sun, and hear it change." },
  studio_music_title:         { fr: "Mon île",                                                    en: "My island" },
  studio_music_planned:       { fr: "Génération automatique du parcours · Édition note à note · Ajout/suppression d'objets en direct · Édition du tracé · Mesure d'accuracy en temps réel · Export de la scène finale", en: "Automatic parcours generation · Note-by-note editing · Live add/remove of objects · Path editing · Real-time accuracy measurement · Export of the final scene" },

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
  open_studio:        { fr: "Ouvrir le Studio",                                        en: "Open the Studio" },
  back_to_studio:     { fr: "Studio",                                                  en: "Studio" },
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

export function tList(key: StringKey): string[] {
  return t(key).split(" · ").map((item) => item.trim()).filter(Boolean);
}
