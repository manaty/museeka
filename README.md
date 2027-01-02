# Museeka

Des outils pour apprendre, composer et transformer la musique, sur `museeka.com`. C'est un site statique : tout se passe dans le navigateur.

- Accueil : `/`
- [Atelier sonore et export Osage](atelier-sonore.md) — `/studio/#/sounds`
- [Interpréter une phrase, un passage ou une partie](interpretation.md) — `/studio/#/compose`
- [Voix et chœur](voix-et-choeur.md) et [étude des moteurs de chant](etude-chant.md) — `/studio/#/compose`
- Composer une musique : `/studio/#/compose` ou dans un paysage, `/studio/#/world`, et l'apprendre : `/studio/#/learn`
- Les genres de musique et leur histoire : `/studio/#/learn/genres`
- MP3, vidéos et MIDI : `/studio/#/midi`
- L'île en 3D que la musique réveille : `/island/`, et faire pousser la sienne : `/studio/#/music`
- Melody Lab : `/studio/#/melody`
- Corpus & goûts : `/studio/#/corpus`
- Build : `npm run build`
- Dev local : `npm run dev`
- Tests : `npm test` (unit) / `npm run test:e2e` (Playwright)
- Diagnostic du rendu : `npx tsx scripts/diagnose-render.ts`

Le Melody Lab ajoute un domaine indépendant de la 3D pour éditer et analyser des mélodies, détecter des motifs, mener des expériences A/B et collecter localement des annotations de préférence, émotion et perception. Le build génère également des snapshots d'analyse compacts et versionnés pour le corpus.

L'import MIDI calcule désormais des candidats mélodiques compacts avant suppression des pistes brutes : l'utilisateur peut écouter chaque candidat isolément, choisir la ligne pertinente et l'ajouter au corpus avec la version exacte de l'extracteur.

## L'accueil

Dans un ciel du soir, une ligne est une mélodie : une étoile par note. On la redessine du doigt ou à la souris, et tout le morceau la suit (`src/home/tune.ts`) : il garde son rythme, et ses accords vont où va la ligne. Dessous, six portes, une par outil. Chacune montre en direct ce que son outil fait de cette musique (`src/home/pictures/`).

- Une musique dessinée ici n'est gardée que lorsqu'on suit un lien avec elle, une porte ou un outil du bas. Quand on revient, le ciel joue le dernier morceau.
- La page s'ouvre vite : elle ne charge ni la 3D, ni les leçons, ni aucun son enregistré. Des tests y veillent.
- Une porte de plus, c'est une ligne dans `DOORS` (`src/home/Home.svelte`), un dessin dans `pictures/` et ses textes dans `words.ts`.

## L'île

La musique y naît des rencontres entre un vol et des objets sonores posés sur le terrain. Il n'y a pas de bande-son cachée.

Pendant un morceau, la lumière passe de l'heure dorée à la nuit. Chaque pierre qui sonne s'allume dans la couleur de sa note (cercle des quintes, `src/graphics/hues.ts`) et reste éveillée : à la fin, la caméra recule et le morceau apparaît dessiné sur l'île.

- À plusieurs instruments, chacun a sa luciole, ses objets et sa couleur. Une légende dit qui joue.
- L'image ne réagit qu'aux notes réellement jouées (`RuntimeSnapshot.notes`), jamais à une timeline.
- La lecture écoute les champs sonores sur la même grille de 20 ms que le simulateur (`ENCOUNTER_STEP`) : les notes vérifiées à la génération sont celles qu'on entend, quel que soit l'écran.
- La qualité graphique baisse d'elle-même si la machine ne suit pas (`QUALITY` dans `MuseekaRenderer.ts`).
- Pierres et décors (`src/graphics/sculptures.ts`) ont deux finesses : simple au loin et pour les ombres, détaillée près de la caméra.
- À la fin de chaque morceau, une carte présente pendant dix secondes un autre outil, chaque fois différent (`src/ui/invitations.ts`). Le reste du temps, un lien « Créer mon île » reste en vue.
- Raccourcis : `Espace` lecture, `←` `→` morceau, `F` vol libre, `M` son. `/island/?debug` ajoute l'option de debug dans les réglages.

## Comment une île pousse

`src/generation/` transforme des partitions en pierres et en vols :

1. `src/music/arrange.ts` et `stops.ts` ramènent un morceau à une suite de moments : une note, un accord, un trait rapide ou une percussion par pierre. Quand l'île est petite pour le morceau, chaque pierre joue un peu plus.
2. `weaver.ts` pose les pierres et dessine le vol en même temps. Un passage qui revient survole les mêmes pierres. Un trajet n'est gardé que si la vraie courbe, à sa vraie vitesse (`FLIGHT_LIMITS` dans `flight.ts`), ne réveille aucune autre pierre. Là où aucun vol n'atteint la pierre suivante à temps, une seule pierre joue deux moments de suite.
3. `scoreSimulator.ts` refait chaque vol et `scoreCompare.ts` compare les notes entendues à la partition.

Un morceau à plusieurs instruments se joue à plusieurs lucioles, une par instrument. Chacune ne fait chanter que ses propres pierres (`singsFor`) et passe devant les autres en silence. `guide.ts` trace d'abord le chemin du groupe, puis `flock.ts` tisse le vol de chacune à moins de 7 m de ce chemin : deux lucioles ne sont jamais à plus de 14 m l'une de l'autre (`LEASH`). Seule une pierre déplacée à la main peut en éloigner une davantage. Celle qui n'a rien à jouer tourne avec les autres, au-dessus des pierres. Le groupe contourne les montagnes. Les dix instruments ont dix objets et dix couleurs qu'on ne peut pas confondre (`USUAL_LOOKS` dans `stones.ts`).

`npm run build` refait l'île de la démo et s'arrête si un morceau n'est pas joué note pour note. Après un changement du générateur, lancer `npm run generate:scene` et committer les fichiers modifiés de `public/data/` : les tests comparent cette île aux fichiers MIDI.

## Le Studio

Les outils eux-mêmes sont dans `/studio/`, un par page. Sans page demandée, cette adresse mène à l'accueil.

- **Apprendre** (`/studio/#/learn`) : huit leçons courtes, à l'oreille, puis le fleuve des genres (`#/learn/genres`). Voir plus bas.
- **Composer** (`#/compose`) : sept gestes pour dessiner une musique et l'emporter dans un jeu. Voir plus bas.
- **Mondes** (`#/world`) : les sept gestes réunis dans un seul paysage, où tout ce qu'on voit s'entend. Voir plus bas.
- **Mon île** (`/studio/#/music`) : choisir des morceaux ou apporter les siens, en MP3, en vidéo ou en MIDI, faire pousser l'île, puis toucher une pierre pour l'écouter, la déplacer ou la transformer. Avec le son du fichier, il y a autant de lucioles que d'instruments ; avec un seul son pour tout, il n'y en a qu'une. L'île s'ouvre ensuite dans le lecteur public (`/island/?island=mine`).
- **Le terrain** (`#/scene`) : sculpter l'île, choisir sa taille et ses couleurs.
- **MIDI** (`#/midi`) : ajouter des morceaux, en MP3, en vidéo ou en MIDI, les écouter en entier ou mélodie par mélodie.
- **Instruments** et **Objets** (`#/instruments`, `#/objects`) : écouter les dix voix, choisir l'objet et la couleur de chacune sur l'île.
- **Studio classique** (`#/legacy`) : l'ancien éditeur, avec l'analyse détaillée du rendu.

Les petits films des cartes (`public/films/`) sont tournés dans le vrai Studio. Quand une page change d'allure, lancer `npm run film:studio` pour tous les refaire, ou `npm run film:studio -- land stones` pour quelques-uns. Il faut `ffmpeg` avec `libsvtav1`, et le Chromium de Playwright ou le chemin d'un autre dans `CHROMIUM`.

Morceaux, terrain et île restent dans le navigateur (`localStorage`). L'île pousse dans un worker (`src/studio/island/`), la page reste fluide.

## D'un enregistrement aux notes

Un MP3 (ou M4A, WAV, OGG, FLAC) ajouté ou déposé dans **Mon île** ou dans **MIDI** est écouté sur l'appareil, sans rien envoyer. On voit ce qui est entendu, on compare l'original et les notes, on règle le détail, on retire ou on ajoute une note, du doigt ou avec les flèches et Entrée, on coupe ce qui précède ou suit le morceau, et on choisit qui joue la mélodie, les accords et la basse. Le morceau est ensuite gardé comme un fichier MIDI, ou téléchargé. Un film (MP4, MOV, WebM) s'ajoute de la même façon : `movie.ts` en sort le son et laisse les images.

Sous **[Voix chantée](voix-et-choeur.md#partir-dune-voix-enregistrée)**, on peut isoler la voix d’un mixage avec Demucs, télécharger la prise vocale, la rejouer avec les instruments et transformer le chant en partition pour l’atelier Voix et chœur. Le traitement se fait dans le navigateur sur une sélection de deux minutes au maximum. L’option de transcription avec SOME est réservée aux usages non commerciaux.

**Télécharger le MP3** conserve le son original entre les deux bords, même si on a modifié les instruments du MIDI. Un MP3 entier est copié à l’identique. Pour les extraits, les autres formats et les enregistrements, [lamejs](https://github.com/shijinyu/lamejs) encode le son sur l’appareil dans un worker séparé. Les prises du micro ou de l’onglet sont en mono à 22,05 kHz. Il faut télécharger le MP3 avant de fermer l’atelier ou de garder le morceau dans la bibliothèque MIDI.

Le champ **Lien YouTube dans le MIDI** reprend la vidéo indiquée au départ. On peut aussi le remplir, le corriger ou l’effacer. Le fichier MIDI contient l’adresse de la vidéo et son éventuel point de départ dans un événement texte (FF 01) au début de la piste de direction. Le lien se retrouve dans la bibliothèque quand on garde ou réimporte le MIDI.

L'oreille est dans `src/hearing/`. Elle travaille dans des workers (`src/studio/hearing/ear.ts`), deux secondes de son à la fois :

1. `spectrum.ts` mesure la force de chaque tiers de demi-ton, 86 fois par seconde.
2. `network.ts` y cherche les notes. Ses nombres (`weights.ts`) sont ceux de [Basic Pitch](https://github.com/spotify/basic-pitch), de Spotify, sous licence Apache 2.0 : la licence est servie avec le site (`public/licenses/basic-pitch.txt`). Le code est réécrit ici, sans dépendance, et les tests le comparent à l'original.
3. `judge.ts` sépare les vraies notes de leurs échos. Ce petit réseau est propre à Museeka : il a appris sur douze heures de musique tirée au hasard et jouée par des synthétiseurs, dont les notes sont connues.
4. `ends.ts` cherche où chaque note finit. Le réseau perd vite une note qui s'éteint, ou que d'autres couvrent. Un second petit réseau la suit donc jusqu'à ce qu'elle ne sonne plus : il a appris de la même façon, avec et sans pédale.
5. `notes.ts`, `voices.ts` et `beat.ts` en tirent les notes, les voix, les battements et les mesures. `phrasing.ts` donne à chaque note la durée que son instrument jouera : celle qui a été entendue, mais un violon ne tient pas deux notes voisines l'une sous l'autre. `write.ts` les écrit en MIDI. Une musique régulière est calée sur ses battements, une musique libre garde ses temps.

### Depuis le lien d'une vidéo

Un site ne peut pas aller chercher le son d'une vidéo YouTube : YouTube le bloque, et ses conditions l'interdisent. Museeka l'écoute donc pendant qu'elle joue (`src/studio/hearing/VideoLink.svelte`) :

1. Le lien collé ouvre une petite fenêtre dorée, encore vide. La personne la partage avec son audio, et la vidéo n'y démarre qu'à ce moment : rien n'est perdu du début (`page.ts`).
2. Le son arrive sur une bande (`recorder.ts`, `tape.ts`), et les mêmes oreilles en écrivent les notes au fur et à mesure. « C'est fini » arrête l'écoute. Sinon elle s'arrête seule, après cinq secondes de silence, ou trente si l'on n'a pas encore entendu une minute de musique : ce n'était peut-être qu'une publicité. Une bande dure dix minutes au plus.
3. Une publicité ou des applaudissements se coupent en tirant les bords de la bande.

Seuls Chrome, Edge et leurs cousins, sur un ordinateur, partagent le son d'une page. Ailleurs, le micro écoute : sur un ordinateur, la vidéo joue dans la petite fenêtre, haut-parleurs allumés ; sur une tablette ou un téléphone, elle joue sur un autre appareil. Le son reste dans la mémoire de la page et n'est envoyé nulle part.

### Ce qu'elle entend bien

Un instrument seul s'entend le mieux. Mesuré sur des enregistrements dont les notes sont connues : au piano, 92 % des notes trouvées sont justes et 79 % des notes jouées sont trouvées ; dans des morceaux entiers, 82 % et 73 %. Les percussions ne sont pas gardées, et la mélodie est la ligne qui chante au-dessus, pas forcément la voix.

## Apprendre et composer

Chaque geste a son dessin, et la luciole y montre ce qui sonne :

| Geste | Ce qu'on fait | Ce qu'on compose |
| --- | --- | --- |
| Lumière | traîner le soleil | le mode et le tempo |
| Voyage | aller d'île en île | les accords |
| Thème | tracer une ligne, couper les sauts, ou bien fredonner et taper | la mélodie et son rythme |
| Constellations | monter, retourner ou renverser une figure | la forme du thème dans la phrase |
| Roue | poser des galets sur des cercles | la batterie, la basse et les arpèges |
| Marée | faire monter l'eau | les instruments, passage après passage |
| Boucle | voir le morceau entier d'un coup d'œil | la musique d'un jeu |

On peut commencer par n'importe lequel : chaque lieu proposé au départ est déjà un morceau. Une note du thème est un degré de la gamme, pas une touche de piano. Elle suit donc la lumière et les accords quand ils changent, et reste juste.

Une leçon fait comparer deux versions à l'oreille, puis donne l'outil lui-même. Elle est apprise quand le morceau le montre (`src/compose/lessons.ts`). Chacune allume une note, et les huit forment une phrase que l'on peut continuer dans le Composer. Dans la leçon de la roue, chaque instrument peut se taire pour que l'on entende mieux les autres.

### Le fleuve des genres

Un seul air, « Ah ! vous dirai-je, maman », descend l'histoire et change d'habits à chaque halte : plain-chant, tambours éwé, baroque, classique, valse, ragtime, blues, jazz swing, rock, bossa nova, funk, reggae, hip-hop, house et chiptune. Les cours d'eau montrent quel genre en nourrit un autre.

- **Descendre** fait entendre toutes les haltes à la suite, sans coupure.
- **Une halte** montre les quatre habits d'un genre : le rythme, les accords, la mélodie et les instruments. On les éteint un par un pour entendre ce que chacun apporte. On lit d'où vient cette musique et où elle mène. Puis on refait soi-même le geste qui la fait reconnaître, et la halte garde son étoile.
- **Deviner à l'oreille** : quatre genres s'allument sur la carte, un seul joue.
- **Mélanger** prend le rythme de l'un, les accords de l'autre. Le mélange s'emporte dans le Composer.

Un genre de plus, c'est ses quatre habits dans `src/compose/genres.ts`, un exercice dans `exercises.ts`, une place sur la carte dans `src/studio/genres/river.ts`, et ses textes. Les tests vérifient que chaque habit s'entend, que l'exercice est faisable et que l'eau ne passe sous aucune autre halte.

### Les Mondes

Un Monde montre le morceau entier comme un paysage vivant. C'est le même morceau que dans le Composer. Depuis les dessins, le premier bouton de la barre mène au Monde. Depuis un Monde, « Changer de monde » ramène aux sept dessins.

| Dans le paysage | Dans la musique |
| --- | --- |
| le soleil : sa hauteur, puis son trajet de gauche à droite | l'humeur, puis la vitesse |
| une colline par mesure, plus haute quand l'accord est plus tendu | les accords |
| ce qui vole : mouettes, papillons, cerfs-volants, comètes… | la mélodie et le contrechant |
| ce qui pousse sur les collines, ce qui dort sous l'eau | la cascade, la basse |
| l'eau, la brume ou l'aurore qui monte | les instruments, passage après passage |
| la roue du bateau, de la roulotte ou du train | le rythme |

- **Glisser change, toucher rapproche.** On tire une colline, un oiseau ou l'eau, et on l'entend aussitôt. Un toucher amène la caméra et les outils du geste.
- **Faire pousser le reste** part de ce qui est dessiné et complète le morceau jusqu'à ce que rien ne manque à l'oreille. Ce qui plaît déjà ne bouge pas.
- **La boucle** referme le paysage en petite planète : la fin y touche le début.
- **Changer de monde** garde les notes et change les instruments et le décor : l'archipel, la forêt, le village, les sommets, les profondeurs, les îles du ciel et la ville néon.

### La musique d'un jeu

Le dernier geste prépare une archive : le morceau en boucle sans couture, une piste par instrument, quatre signaux tirés du thème (trésor, victoire, défaite, alerte), les notes en MIDI, les crédits à recopier et un lecteur web sans dépendance :

```js
import { MuseekaMusic } from "./museeka-music.js";

const music = await MuseekaMusic.load("music.json");
startButton.addEventListener("click", () => music.play());
music.setIntensity(0.4); // 0 : calme, 1 : toutes les couches
music.cue("victory"); // par-dessus la musique
```

La notice jointe explique quoi faire dans Godot et Unity. Les sons sont en WAV, que tous les moteurs lisent. Pour un jeu web, les convertir en FLAC les rend bien plus légers sans toucher à la boucle : il suffit de changer leur nom dans `music.json`.

Un morceau composé devient aussi une île, comme un fichier MIDI.

### Dans le code

`src/compose/` ne dépend pas de l'interface :

- `theory.ts`, `rhythm.ts`, `theme.ts` : gammes, accords, mesures, lignes.
- `piece.ts` : ce qu'est un morceau, tel qu'il est enregistré. `perform.ts` en fait des notes.
- `journeys.ts`, `inspire.ts`, `advice.ts` : la tension des accords, les surprises, les conseils.
- `ear/` : le rythme tapé et l'air fredonné. Le son du micro est analysé sur place et ne quitte pas la page.
- `sound/` : les mêmes instruments pour l'écoute et pour l'export. `files/` : MIDI, WAV, zip et lecteur web.
- `worlds.ts`, `tide.ts` : les instruments de chaque monde, la lumière et la marée de chaque passage.
- `genres.ts`, `exercises.ts` : les habits de chaque genre et leurs exercices. `sound/parade.ts` joue plusieurs morceaux à la suite.

Les dessins sont dans `src/studio/compose/`, et les textes de chaque page dans son `words.ts`, en français et en anglais.

Les paysages sont dans `src/studio/world/` : `score.ts` dit ce qu'un morceau y met, `lens.ts` courbe la terre, `camera.ts` choisit le cadre, `hands.ts` traduit un geste de la main en musique, `landscape.ts` peint. Un nouveau monde est un fichier de plus dans `skins/`, qui suit le modèle de `skin.ts`, et un groupe d'instruments dans `src/compose/worlds.ts`.

La démo utilise du matériel musical traditionnel (domaine public) et des samples d'instruments. Voir `public/audio/ATTRIBUTION.md`.
