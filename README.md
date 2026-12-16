# Museeka

Static 3D musical island for `museeka.com`. La musique émerge des rencontres entre un parcours volant et des objets sonores spatialisés — pas de timeline cachée.

- Démo publique : `/`
- Studio de composition : `/studio/`
- Melody Lab : `/studio/#/melody`
- Corpus & goûts : `/studio/#/corpus`
- Build : `npm run build`
- Dev local : `npm run dev`
- Tests : `npm test` (unit) / `npm run test:e2e` (Playwright)
- Diagnostic du rendu : `npx tsx scripts/diagnose-render.ts`

Le Melody Lab ajoute un domaine indépendant de la 3D pour éditer et analyser des mélodies, détecter des motifs, mener des expériences A/B et collecter localement des annotations de préférence, émotion et perception. Le build génère également des snapshots d'analyse compacts et versionnés pour le corpus.

L'import MIDI calcule désormais des candidats mélodiques compacts avant suppression des pistes brutes : l'utilisateur peut écouter chaque candidat isolément, choisir la ligne pertinente et l'ajouter au corpus avec la version exacte de l'extracteur.

## L'expérience publique

Pendant un morceau, la lumière passe de l'heure dorée à la nuit. Chaque pierre qui sonne s'allume dans la couleur de sa note (cercle des quintes, `src/graphics/palette.ts`) et reste éveillée : à la fin, la caméra recule et le morceau apparaît dessiné sur l'île.

- L'image ne réagit qu'aux notes réellement jouées (`RuntimeSnapshot.notes`), jamais à une timeline.
- La lecture écoute les champs sonores sur la même grille de 20 ms que le simulateur (`ENCOUNTER_STEP`) : les notes vérifiées à la génération sont celles qu'on entend, quel que soit l'écran.
- La qualité graphique baisse d'elle-même si la machine ne suit pas (`QUALITY` dans `MuseekaRenderer.ts`).
- Pierres et décors (`src/graphics/sculptures.ts`) ont deux finesses : simple au loin et pour les ombres, détaillée près de la caméra.
- À la fin de chaque morceau, une carte présente pendant dix secondes une fonction du Studio, chaque fois une autre (`src/ui/invitations.ts`). Le reste du temps, un lien « Créer mon île » reste en vue.
- Raccourcis : `Espace` lecture, `←` `→` morceau, `F` vol libre, `M` son. `/?debug` ajoute l'option de debug dans les réglages.

## Comment une île pousse

`src/generation/` transforme des partitions en pierres et en vols :

1. `src/music/arrange.ts` et `stops.ts` ramènent un morceau à une suite de moments : une note, un accord, un trait rapide ou une percussion par pierre.
2. `weaver.ts` pose les pierres et dessine le vol en même temps. Un passage qui revient survole les mêmes pierres. Un trajet n'est gardé que si la vraie courbe, à sa vraie vitesse (`FLIGHT_LIMITS` dans `flight.ts`), ne réveille aucune autre pierre.
3. `scoreSimulator.ts` refait chaque vol et `scoreCompare.ts` compare les notes entendues à la partition.

`npm run build` refait l'île de la démo et s'arrête si un morceau n'est pas joué note pour note. Après un changement du générateur, lancer `npm run generate:scene` et committer les fichiers modifiés de `public/data/` : les tests comparent cette île aux fichiers MIDI.

## Le Studio

- **Mon île** (`/studio/#/music`) : choisir des morceaux, faire pousser l'île, puis toucher une pierre pour l'écouter, la déplacer ou la transformer. L'île s'ouvre ensuite dans le lecteur public (`/?island=mine`).
- **Le terrain** (`#/scene`) : sculpter l'île, choisir sa taille et ses couleurs.
- **MIDI** (`#/midi`) : ajouter des morceaux, les écouter en entier ou mélodie par mélodie.
- **Instruments** et **Objets** (`#/instruments`, `#/objects`) : écouter les dix voix, choisir l'allure de chacune sur l'île.
- **Studio classique** (`#/legacy`) : l'ancien éditeur, avec l'analyse détaillée du rendu.

Les petits films des cartes (`public/films/`) sont tournés dans le vrai Studio. Quand une page change d'allure, lancer `npm run film:studio` pour tous les refaire, ou `npm run film:studio -- land stones` pour quelques-uns. Il faut `ffmpeg` avec `libsvtav1`, et le Chromium de Playwright ou le chemin d'un autre dans `CHROMIUM`.

Morceaux, terrain et île restent dans le navigateur (`localStorage`). L'île pousse dans un worker (`src/studio/island/`), la page reste fluide.

La démo utilise du matériel musical traditionnel (domaine public) et des samples d'instruments. Voir `public/audio/ATTRIBUTION.md`.
