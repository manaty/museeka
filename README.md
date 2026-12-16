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
- Raccourcis : `Espace` lecture, `←` `→` morceau, `F` vol libre, `M` son. `/?debug` ajoute l'option de debug dans les réglages.

La démo utilise du matériel musical traditionnel (domaine public) et des samples d'instruments. Voir `public/audio/ATTRIBUTION.md`.
