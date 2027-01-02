# Chant de synthèse et direction de chœur pour Museeka

Étude documentaire et choix techniques au 2 janvier 2027. [Guide de l’atelier](voix-et-choeur.md).

## Quel système pour quel musicien ?

Un compositeur doit pouvoir déplacer une attaque sans changer de mot, corriger une voyelle sans changer la partition, et reprendre seulement la mesure qui pose problème. Un chef de chœur doit entendre une ligne seule, l’insérer dans un ensemble et faire varier la pulsation sans relancer un rendu complet. Ce sont les critères qui ont guidé la comparaison. Les publications citées évaluent des corpus et des langues différents. Il n’y a pas eu de concours d’écoute entre ces moteurs dans Museeka.

Le choix pour le site statique est une chaîne locale composée d’une partition modifiable, d’une représentation phonétique et de deux moteurs vocaux au choix. Elle donne la priorité à la réponse au geste, au contrôle des notes, à la reproductibilité et à l’absence de serveur. Le coût est une diction moins naturelle, en particulier sur les syllabes courtes et dans l’aigu. Un réseau acoustique compact pilote désormais le timbre en temps réel. Un moteur spécialisé dans le chant enregistré reste une piste pour le rendu différé.

## 1. D’où vient le son ?

| Projet ou étude | Principe utile | Décision dans Museeka |
| --- | --- | --- |
| [Pink Trombone de Neil Thapen](https://www.leonardo.imaginary.org/program/pink-trombone) et [portage programmable](https://github.com/zakaton/Pink-Trombone) | Une source glottique excite un conduit dont la géométrie change avec la langue, les lèvres et le nez. Le modèle de propagation permet de manipuler les résonances en direct. | Distinguer excitation et articulation. Une interface anatomique complète demanderait ensuite de traduire les syllabes en trajectoires de constriction. Le portage examiné affiche GPL-3.0. |
| [VocalTractLab](https://www.vocaltractlab.de/index.php?page=vocaltractlab-features), [moteur C++](https://github.com/TUD-STKS/VocalTractLabBackend-dev) et [modèle à deux masses de Birkholz](https://www.vocaltractlab.de/publications/birkholz-2011-interspeech-glottis.pdf) | Les modèles de plis vocaux décrivent la production de la source. Les configurations du conduit définissent le filtrage. Le modèle à deux masses permet d’étudier différentes phonations. | Référence pour une future voix soliste articulatoire. Le moteur publié est GPL-3.0. Son coût en WebAssembly pour seize voix simultanées reste à mesurer. |
| [Cantor Digitalis](https://chorus-digitalis.lam.jussieu.fr/cantor-digitalis_eng.html) et [article sur le contrôle gestuel](https://link.springer.com/article/10.1186/s13636-016-0098-5) | Le geste pilote des paramètres continus du chant. Le chanteur instrumental peut phraser en temps réel. | Garder la justesse écrite sur la portée. Confier le tempo et la dynamique au chef. Donner aussi des contrôles au clavier. |
| [Klatt](https://github.com/espeak-ng/klatt), [eSpeak NG](https://github.com/espeak-ng/espeak-ng) et [formant](https://github.com/nucleisi/formant) | Les résonateurs et les sources périodiques ou bruitées rendent contrôlables la durée des voyelles et la couleur des consonnes. Le projet formant illustre le trajet du texte à la note dans le navigateur. | Calcul local par syllabe, enveloppe d’air, résonances et bruits articulatoires. Un moteur de parole seul imposerait de reprendre sa prosodie pour suivre les hauteurs et tenues écrites. |

Le projet qui « simule les cordes vocales » peut donc désigner deux choses. Pink Trombone montre très bien la propagation dans le conduit. Pour étudier le contact, le débit d’air et la vibration mécanique des plis eux-mêmes, le modèle de VocalTractLab est plus directement pertinent.

## 2. De la partition au chant

- [OpenUtau](https://github.com/openutau/OpenUtau) propose des [phonémiseurs](https://github.com/openutau/OpenUtau/wiki/Phonemizers) qui traduisent les syllabes en événements adaptés à une banque de voix. Le musicien peut corriger l’interprétation phonétique. Ce découplage est décisif en français pour les finales muettes et les liaisons. Museeka conserve par note la graphie et une prononciation indépendante. Une extension reporte la consonne finale jusqu’à la fin de la voyelle tenue.
- [NNSVS](https://github.com/nnsvs/nnsvs) explicite dans son [architecture issue de Sinsy](https://github.com/nnsvs/nnsvs/blob/master/docs/overview.rst) les rôles du décalage d’attaque, des durées phonétiques, de l’acoustique et de la reconstruction audio. Pour le jeu temps réel, Museeka réserve aux consonnes une fraction bornée de la durée disponible. La voyelle absorbe le reste. Pour une langue nouvelle, il faut aussi tester les consonnes doubles et les groupes consonantiques.
- [DiffSinger maintenu par OpenVPI](https://github.com/openvpi/DiffSinger) et son [intégration à OpenUtau](https://github.com/openutau/OpenUtau/wiki/DiffSinger-support) offrent une voie vers des voix apprises et des paramètres expressifs. La diffusion acoustique, le modèle de durée, le dictionnaire et le vocodeur ont des rôles distincts. Le dépôt OpenVPI affiche Apache-2.0. Chaque banque, modèle et [vocodeur](https://github.com/openvpi/vocoders/blob/main/index.md) doit faire l’objet d’une vérification séparée avant redistribution. Le code MIT d’OpenUtau ou de NNSVS ne règle pas cette question.
- [TechSinger, AAAI 2025](https://ojs.aaai.org/index.php/AAAI/article/download/34571/36726) étudie le contrôle de techniques de chant et de plusieurs langues par appariement de flux. L’enseignement pour l’éditeur est de séparer la technique, le timbre et la note. Une interprétation apprise nécessite une validation sur des phrases inédites, y compris les transitions.
- [SoulX-Singer](https://arxiv.org/abs/2602.07803) et son [code d’inférence](https://github.com/Soul-AILab/SoulX-Singer) illustrent la synthèse à partir d’une partition MIDI ou d’une mélodie de référence. Les auteurs annoncent le mandarin, l’anglais et le cantonais. Cela ne démontre pas une diction française utilisable. [YingMusic-Singer](https://arxiv.org/abs/2512.04779) explore aussi l’édition de paroles avec guidage mélodique. Museeka embarque son petit modèle dans le code du site et ne demande aucun enregistrement de référence.

## 3. Comment construire un ensemble ?

[Chandna et ses collègues](https://arxiv.org/abs/2009.09875) relient l’impression d’unisson aux petits écarts de hauteur et de temps ainsi qu’aux timbres des interprètes. Les [travaux sur l’analyse et la synthèse chorales](https://www.frontiersin.org/journals/signal-processing/articles/10.3389/frsip.2022.808594/full) distinguent aussi les lignes musicales et les personnes qui les chantent. Ces deux niveaux sont séparés dans Museeka.

Chaque pupitre possède sa partition monodique, son volume, son état actif et son effectif. Chaque membre reçoit des variations de position d’attaque, de hauteur, de vitesse et phase du vibrato et d’échelle des résonances. La graine est stable pour permettre les comparaisons de répétition. Chaque pupitre dispose d’une position stéréo et d’un envoi vers la salle du morceau. Le niveau est compensé pour qu’un changement d’effectif modifie surtout la texture. Les membres d’un même pupitre partagent les mots et les hauteurs. Pour un contrechant indépendant, il faut une autre portée.

L’éditeur s’appuie sur le modèle [MusicXML des paroles](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/lyric/). Il distingue le prolongement d’une syllabe sur plusieurs notes et la liaison de durée d’une même note à travers une barre de mesure. Le sous-ensemble pris en charge est détaillé dans le guide.

## 4. Ce que le moteur classique calcule

Le code de synthèse est une implémentation propre au projet. Les références ci-dessus ont servi à choisir les méthodes. Aucun de leurs codes, poids ou enregistrements vocaux n’a été incorporé.

1. La partition locale utilise la double croche du Composer. La conversion de la mélodie tient compte du mode du passage. Les autres pupitres choisissent des notes dans l’accord en pénalisant les sauts, le croisement et certaines doublures. Les tessitures servent de guides, le musicien garde la main.
2. Le découpage français et anglais associe un petit lexique et des règles. Une syllabe comporte une attaque, un noyau et une fin. Le modèle d’API est partiel. Il ne traite pas automatiquement toutes les liaisons ou les diphtongues. Un changement manuel de prononciation ne modifie pas les paroles écrites.
3. Une impulsion glottique asymétrique modélise le débit périodique. Sa dérivée, le souffle et les sources de bruit alimentent quatre résonateurs parallèles. Leurs fréquences évoluent selon les phonèmes. Les occlusives ont une courte détente. Le vibrato entre progressivement. C’est une approximation acoustique de la phonation qui ne calcule pas le contact des tissus.
4. Les échantillons sont calculés à 22 050 Hz puis lus par Web Audio. La mémoire cache est limitée à environ 45 secondes mono par lecteur. Les faders peuvent modifier le niveau d’une voyelle déjà commencée. Les prochaines notes suivent le tempo demandé. Le WAV et la capture Osage passent par le même moteur.
5. Les événements vocaux restent séparés des pistes instrumentales. Les anciens morceaux ne génèrent aucune voix supplémentaire. Le son instrumental existant « chœur » reste disponible comme nappe sans paroles.

## 5. Moteur neuronal local

Le choix pour l’écoute interactive est un modèle acoustique de 25 ko entraîné sur des sondes synthétisées avec [Piper SIWIS](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/fr/fr_FR/siwis/medium/MODEL_CARD). Il prédit le spectre et la périodicité de chaque son en fonction de ses voisins et du moment de son articulation. Les transitions tiennent compte des notes liées et s’interrompent avec les respirations. Le signal est reconstruit localement à la hauteur et pendant la durée écrites. [Procédure, attribution et mesures](scripts/voice/README.md).

Les modèles génératifs complets ont d’autres contraintes. À titre de comparaison, [VocalRender](https://huggingface.co/pymaster/VocalRender) annonce environ 9,5 Go par variante et son [parcours d’inférence](https://github.com/pymaster17/VocalRender) demande un GPU CUDA. Le modèle de Museeka vise l’interaction immédiate sur le site statique. Il apprend la couleur de la parole française et laisse au moteur musical le contrôle expressif du chant.

## 6. Validation et prochaine décision

Les essais automatiques vérifient la fréquence fondamentale d’une note tenue, la stabilité du signal, les différences de timbre, les liaisons, les tessitures des scènes, les changements de mesure et la conservation après sauvegarde. Les essais navigateur couvrent la direction, le solo, la correction phonétique, l’export audio, l’échange MusicXML, l’annulation et le petit écran. Ces tests ne mesurent pas le naturel ni le taux de reconnaissance des mots.

Pour évaluer un futur rendu de concert, constituer un corpus inédit et autorisé de phrases françaises et anglaises. Faire transcrire à l’aveugle les mots entendus en voix seule puis en chœur, mesurer les écarts de hauteur et d’attaque, et comparer les préférences sur le même passage au même niveau sonore. Sur ordinateurs et téléphones, relever la latence au premier son, les interruptions et la mémoire à 1, 4 et 16 voix. Comparer un moteur neuronal différé au rendu actuel en conservant la même partition corrigée. Le point de décision sera le gain d’intelligibilité obtenu pour le temps d’attente et la taille du modèle.
