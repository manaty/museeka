# Voix et chœur dans Museeka

Dans [Composer](https://museeka.com/studio/#/compose), ouvre un morceau puis **Chœur**, à droite d’**Interpréter**. En anglais, cherche **Choir**. Sur téléphone, l’icône représente trois personnes. Le chant est calculé dans le navigateur. Aucun texte ni échantillon de voix n’est envoyé à un service de synthèse.

## Comparer les deux voix

Les nouveaux arrangements utilisent **Voix neuronale** (**Neural voice** en anglais). Un passage enregistré avant cette version s’ouvre en **Classique**. Le choix est enregistré par passage avec **Appliquer** et conservé dans le JSON du morceau. Le WAV et les prises Osage suivent ce choix. MusicXML et MIDI transmettent les notes et les paroles indépendamment du moteur.

Pour comparer, isole une soprano avec **Solo**, règle son effectif à 1, coche **Une mesure** et lance **Diriger**. Alterne entre **Voix neuronale** et **Classique**. À chaque changement, la mesure en cours reprend depuis le début avec les mêmes notes et les mêmes paroles. Réactive ensuite le chœur pour vérifier le mélange des voix.

## Faire chanter une phrase

1. Ouvre **Océan**, choisis **Chœur**, puis le premier passage. Dans **Diction**, choisis **Français**. Écris « Bonjour le monde » et clique sur **Répartir les syllabes**. Les quatre attaques portent « Bon », « jour », « le » et « monde ». Les notes qui suivent restent silencieuses. Sans paroles, le chœur vocalise sur « la ».
2. Pour écouter une seule personne, active **Solo** sur la ligne soprano, sélectionne une note de cette ligne et règle **Soprano · Voix** sur 1. Clique sur **Diriger**. Pour conserver ce solo dans le morceau, coupe les autres pupitres avec leurs boutons ♪. Le bouton Solo sert à la répétition.
3. Sélectionne une note pour ajuster sa hauteur, sa durée en doubles croches, sa syllabe, son intensité et son souffle final. Le champ **Prononciation · API** accepte une syllabe en alphabet phonétique international simplifié, par exemple « ʃɑ̃ » pour « chant ». La première voyelle est tenue. Les consonnes avant et après sont brèves. Efface la syllabe pour garder un emplacement muet, ou efface la note pour faire apparaître des emplacements **+**.
4. Pour imposer le découpage, emploie un tiret dans un mot. Écris « bon-jour _ » pour prolonger la dernière voyelle sur la note contiguë suivante. Le moteur repousse alors le r final. Un souffle ou un silence rompt la liaison. Pour des textes différents, choisis le pupitre dans la partition puis sa ligne dans **Destination** avant de répartir. Répartir de nouveau remplace les syllabes et les corrections phonétiques de la destination.
5. **Appliquer** inscrit la partition dans le morceau. **Annuler** ou Échap abandonne le brouillon. L’annulation générale permet de revenir sur l’ensemble des modifications appliquées. Les paroles sont conservées dans le morceau, y compris son fichier JSON partagé.

## Diriger et répéter

- La première ouverture propose une harmonisation de la mélodie et des accords. En l’absence de mélodie, le module propose une pulsation sur la tonique. Les voix intérieures cherchent une note de l’accord proche de leur position précédente. Il s’agit d’une suggestion musicale éditable. Le module ne vérifie pas toutes les règles du contrepoint.
- Chaque passage a sa propre partition. Une même section peut donc porter plusieurs couplets. Une fois écrites, les hauteurs sont indépendantes du thème. **Reprendre la mélodie** recrée les quatre lignes à partir du thème actuel et redistribue le texte.
- La portée supérieure est en clé de sol, comme celle de l’alto. Les deux autres sont en clé de fa, à hauteur réelle. Chaque mesure occupe une page horizontale. La largeur colorée montre la durée exacte. Les silences disponibles portent un +. Pour les durées complexes, utilise le nombre de pas et la grille. Le curseur suit la lecture. Sur un téléphone, la partition défile horizontalement.
- Clique sur une mesure pour y entrer, puis active **Une mesure** pour la répéter. **Avec instruments** fait entendre l’accompagnement pendant la répétition. Dans le morceau, le chant s’ajoute aux parties instrumentales actives.
- Ouvre **Direction en direct** pendant la lecture. Glisse vers le haut pour augmenter le volume vocal et vers la droite pour accélérer. Les curseurs offrent les mêmes commandes au clavier. **Battre** règle le tempo à partir de deux frappes. Le changement de tempo agit sur les prochaines attaques. Une note déjà lancée termine sa durée initiale.
- Le volume de répétition et le solo sont temporaires. Les volumes, activations, effectifs de 1 à 4 par pupitre, nuances, respirations, vibrato, souffle et dispersion sont conservés. Le tempo s’applique à tout le morceau. Le geste de direction ne crée pas de piste d’automation.

## Échanger

| Format | Ce qui est transmis |
| --- | --- |
| Morceau JSON | Partition, paroles, prononciation, réglages, autres parties et passages. C’est le format de reprise du travail. |
| MusicXML | Le passage sur quatre portées, hauteurs, durées, silences, liaisons de prolongation, respirations et paroles. Une note sans syllabe est exportée en silence. Les timbres et corrections phonétiques restent dans le JSON. |
| MIDI du morceau | Une piste par pupitre actif, hauteurs, durées, nuances et événements de paroles. Le son dépend du lecteur MIDI. |
| WAV de l’atelier | Rendu de la sélection avec les options de répétition. Le WAV du Composer inclut les voix avec les instruments du morceau. |
| Osage JSON | Prise audio réutilisable, limitée à cinq secondes. Coche **Une mesure** pour un extrait court. |

L’import accepte un fichier MusicXML **score-partwise** non compressé de 1,5 Mo maximum. Il lit une à quatre parties monodiques dans l’ordre soprano, alto, ténor, basse, avec une métrique identique au passage et des durées multiples de la double croche. Le nombre de mesures est limité à celui du passage, au plus huit. Il faut préalablement développer les reprises, séparer les voix écrites sur la même portée, convertir les instruments transpositeurs en sons réels et simplifier les triolets. Une note importée sans paroles vocalise sur « la ». La première ligne de paroles est utilisée. Le tempo reste celui du morceau.

## Partir d’une voix enregistrée

1. Dans **MIDI** ou **Mon île**, apporte un fichier ou un enregistrement. Après l’écoute, ajuste les bords de la bande pour garder deux minutes au maximum. Les déplacer ensuite réinitialise l’analyse vocale.
2. Ouvre **Voix chantée**. Sur un mixage, choisis **Isoler la voix**. Pour une prise a cappella, choisis **Ma piste est déjà vocale**. L’enregistrement reste sur ton appareil. La première utilisation de Demucs demande environ 193 Mo pour le modèle et le moteur de calcul. Sur un appareil peu puissant, commence par quelques secondes.
3. Écoute **Voix seule** ou **Voix + accompagnement MIDI**. Cette deuxième écoute utilise les accords et la basse actifs, sans doubler le chant avec la mélodie instrumentale. **Voix WAV** garde la prise isolée. Le bouton **Télécharger le MP3** en bas garde le mixage original de la sélection.
4. Vérifie les notes. Pour un usage non commercial, l’option **Affiner la transcription avec SOME** charge un autre modèle de 472 Mo. Le navigateur peut conserver les modèles en cache. Annuler ou perdre la connexion pendant cet affinage conserve la première estimation.
5. Avec **Éditer dans Voix et chœur**, remplace les syllabes « la » par ton texte. Corrige les notes, le timbre, le vibrato et les respirations. **Appliquer** garde la partition dans Composer. La prise audio, elle, doit être téléchargée avant de quitter.
6. Choisis **MIDI vocal** pour les voix seules. Pour les entendre avec les instruments dans un lecteur MIDI, coche **Remplacer la mélodie par le chant et les paroles dans le MIDI complet**, puis télécharge le MIDI complet. La restitution du timbre dépend du lecteur. Le fichier ne contient aucun enregistrement.

## Limites d’écoute

Les chanteurs sont synthétiques. **Voix neuronale** apprend le timbre et les transitions à partir de parole française synthétisée par Piper SIWIS. La partition pilote les hauteurs, le rythme et le vibrato. Les quatre pupitres utilisent le même modèle avec des variations de registre et de timbre. **Classique** imite le débit d’air de la glotte et les résonances du conduit vocal par des règles. [Origine, crédits et mesures du modèle neuronal](scripts/voice/README.md). La prononciation automatique française et anglaise est approximative. Vérifie les noms propres, le e muet, les liaisons et les diphtongues. Les notes courtes et les grands effectifs réduisent l’intelligibilité. Pour travailler le texte, commence par une voix, ralentis, corrige les syllabes, puis ouvre le chœur.

Voir [Étude des moteurs et choix de conception](etude-chant.md).
