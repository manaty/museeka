# Interpréter un morceau dans Museeka

Dans [Composer](https://museeka.com/studio/#/compose), ouvre un morceau et choisis **Interpréter** à droite de **Boucle**. Sur téléphone, le dernier dessin de la barre représente une courbe.

## Afficher les notes

L’interrupteur **Nom des notes** est activé au départ. Désactive-le dans un atelier pour masquer les indications dans tout le compositeur, y compris la fenêtre **Interpréter**. Ce choix reste sur cet appareil et ne change pas le morceau. Les symboles des accords et le sélecteur de tonalité restent disponibles pour composer.

Dans **Thème** et **Constellations**, les noms suivent le dessin et la phrase. **Voyage** indique les notes de l’accord. **Marée** et **Boucle** affichent les hauteurs en cours de lecture. Dans **Roue**, les galets de basse et de cascade indiquent leurs notes quand la place le permet. Les frappes de percussion restent sans hauteur. Sur un petit écran, lis aussi les noms près de l’interrupteur.

## Essai au violon

1. Ouvre **Océan**, puis **Interpréter**. Garde la partie **Mélodie** et choisis **Violon**. Le choix de l’instrument concerne toute cette partie.
2. Choisis la première mesure, puis **Chantant** et **Boucle**. Active **Solo** pour isoler le violon. Le bouton **B · Interprété** passe à **A · Sans expression** pour comparer la même sélection avec les réglages de jeu d’origine. Les autres parties conservent leurs nuances.
3. Compare **Détaché** et **Chantant**. Déplace le sommet, règle la force, choisis **Crescendo** ou dessine directement la courbe. Ses neuf points se règlent aussi au clavier. Choisir un autre caractère ou déplacer le sommet redessine la courbe.
4. Sélectionne une note puis choisis **Pizzicato simulé** pour cette seule note. Pour un glissé, choisis **Portamento** sur la note d’arrivée d’un mouvement lié. Un silence ou une répétition du même son interrompent la liaison.
5. **Appliquer** rend la main au compositeur. Une annulation du compositeur restaure le morceau précédent. **Annuler** ou Échap abandonne la session de travail. Les profils personnels que tu as explicitement enregistrés restent sur cet appareil.

## Portée et réutilisation

- **Toute la partie** applique une intention à chaque passage, avec une courbe qui repart à chaque section.
- **Toutes les reprises** vise les mêmes pas de la section, par exemple toutes les apparitions de A.
- **Ce passage** permet une exception au deuxième retour de A. Une exception locale a priorité sur la section, puis sur la partie. Efface une exception pour retrouver le réglage général.
- Pour une phrase libre, règle les premier et dernier pas inclus. Un pas correspond à une subdivision de la mesure. L’atelier propose aussi des mesures entières et rappelle les intervalles déjà enregistrés. Une correction de note suit sa position dans le passage et son rang dans l’accord.
- Dans **Mes profils et export Osage**, enregistre une intention, une technique et une courbe sous un nom. Les exceptions par note restent dans le morceau. Quand le profil passe à un instrument incompatible, le jeu automatique prend le relais.

## Les sons

[L’Atelier sonore](https://museeka.com/studio/#/sounds) offre les 36 instruments et 8 kits du compositeur en plus des sept sons de départ. Les cinq nouveaux timbres, alto, hautbois, clarinette, basson et trombone, sont synthétisés par addition d’harmoniques et filtrage des résonances. Les sources enregistrées déjà présentes sont identifiées dans la liste.

Clique sur un instrument pour produire une prise locale. Change le jeu, choisis une frappe dans un kit, superpose d’autres instruments et enregistre le résultat. La prise est un échantillon transposé sur le clavier. Le compositeur conserve ses propres moteurs, leurs registres et leurs transitions quand on choisit directement une voix du catalogue. Choisir la copie enregistrée dans l’atelier joue le timbre fixé dans la prise. Les changements de jeu d’une prise remplacent les couches en cours après confirmation si elles ont été modifiées.

## Fichiers et Osage

Le morceau JSON conserve les profils et les exceptions. L’export audio et la lecture utilisent le même moteur. Le MIDI standard transmet principalement hauteurs, intensités initiales et durées. Les courbes continues et techniques propres aux instruments restent dans Museeka.

**Osage JSON** produit une prise autonome du son écouté, y compris l’accompagnement quand Solo est désactivé. Le format [museeka/1](atelier-sonore.md) limite la durée à cinq secondes. Pour un extrait plus long, choisis moins de mesures ou rapproche les limites. Le lecteur Osage peut déclencher, spatialiser et faire varier le niveau et la vitesse de cette prise. Pour changer le phrasé après export, rouvre le morceau dans Museeka et produis une nouvelle prise. Le bouton **Crédits** fournit les mentions des enregistrements du compositeur. Pour une couche enregistrée ou importée, conserve aussi les crédits des sources originales.

## Choix du moteur

- Les [travaux de KTH sur le phrasé](https://www.speech.kth.se/music/performance/Texts/phrasing.htm) inspirent le déplacement du sommet et les légers écarts de placement. La durée de la boucle reste fixe.
- Les [indications de jeu de MuseScore](https://handbook.musescore.org/sound-and-playback/sound-flags) et les [tables d’expression de Dorico](https://www.steinberg.help/r/dorico-pro/6.2/en/dorico/topics/library/library_expression_maps_c.html) inspirent la séparation entre intention et capacités d’un instrument.
- Les [liaisons SFZ](https://sfzformat.com/tutorials/legato/) et l’[alternance des attaques](https://sfzformat.com/opcodes/seq_position/) inspirent le traitement des entrées et répétitions. Museeka adapte l’enveloppe et le décalage d’attaque, avec une alternance déterministe. Le pizzicato utilise une corde pincée synthétique. Le moteur ne dispose pas de prises multiples par articulation ni de transitions enregistrées entre chaque paire de notes.
- [ViolinDiff](https://github.com/daewoung/ViolinDiff) et [VIOLET](https://arxiv.org/abs/2608.07944) illustrent l’intérêt de piloter séparément justesse, technique et dynamique. Museeka réalise ces variations localement avec Web Audio, sans modèle à télécharger.
