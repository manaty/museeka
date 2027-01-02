# Atelier sonore pour Museeka et Osage

Étude du 2 janvier 2027 · Museeka `450e422` · Osage local `e6e9f1c`

## Une création, plusieurs usages

Imaginons une lame de métal. Dans Museeka on choisit sa taille sonore, la durée de sa résonance et la dureté de la frappe. On peut la jouer au clavier, en faire le tintement d'une interaction ou l'associer à un objet qui sonne quand il tombe. Dans chaque expérience, l'auteur choisit la création dans une bibliothèque et l'attache à un objet ou à un événement. Il peut écouter le résultat sans ouvrir l'éditeur de synthèse.

La **source** définit le timbre. Le **mode de jeu** précise ce qui le fait évoluer. La **scène** choisit la position, la portée et l'acoustique. Cette séparation permet de réutiliser le même objet sonore dans une petite pièce et en plein air.

| Mode de jeu | Geste d’essai dans Museeka | Commande de l’expérience | Exemple |
|---|---|---|---|
| Ponctuel | Taper sur une surface, doucement ou fort | Déclencher avec une intensité | Choc, déclic, signal |
| Continu | Maintenir puis relâcher | Démarrer et arrêter avec un fondu | Eau, fond d'atelier |
| Réactif | Faire glisser un curseur et écouter la transition | Fournir vitesse ou charge au cours du temps | Roulement, moteur |
| Instrument | Jouer plusieurs touches ensemble | Note, vélocité et relâchement | Lames accordées |

Un son continu peut aussi être réactif. Les quatre entrées servent à choisir un premier geste, sans imposer quatre formats de fichiers.

## Projets à étudier, par décision de conception

| Projet et source primaire | Ce qu’il apporte | Décision pour Museeka |
|---|---|---|
| [jsfxr](https://github.com/chr15m/jsfxr) et [ZzFX](https://github.com/KilledByAPixel/ZzFX) | Effets courts dans le navigateur, familles de préréglages, génération de variations et représentation compacte | Reprendre le parcours « choisir, écouter, varier, garder ». Sauvegarder les valeurs obtenues pour retrouver un résultat. Leur représentation seule ne décrit pas un objet qui évolue avec la physique. |
| [Sound Design Toolkit](https://github.com/SkAT-VG/SDT) | Synthèse inspirée des phénomènes physiques et exemples pédagogiques | Référence pour les gestes et les matériaux. Comparer ses modèles aux voix Osage avant tout portage. |
| [Amplitude Audio SDK](https://github.com/AmplitudeAudio/sdk) et [démonstration](https://amplitudeaudiosdk.com/) | Contrôle de paramètres en temps réel et sons liés aux entités d'un jeu | Reprendre la séparation entre les commandes du monde et les paramètres audio. Osage assure déjà le calcul spatial. |
| [Godot AudioStreamRandomizer](https://docs.godotengine.org/en/stable/classes/class_audiostreamrandomizer.html) | Choix pondéré, évitement des répétitions et variation de hauteur ou de volume | Ajouter une écoute de dix déclenchements successifs. Pour les impacts, conserver la reproductibilité par graine d'Osage. Le tirage existant ne garantit pas à lui seul l'absence de répétitions. |
| [Tone.js](https://tonejs.github.io/) et [BeepBox](https://github.com/johnnesky/beepbox) | Polyphonie dans le navigateur et édition musicale intégrée à la composition | Garder le clavier et l'écoute en contexte musical. Éviter de faire dépendre un monde Osage de la présence de Tone.js. |
| [SFZ](https://sfzformat.com/tutorials/basics/) et [SpessaSynth Core](https://github.com/spessasus/spessasynth_core) | Zones de notes et de vélocité pour SFZ, lecture et écriture de banques SoundFont pour SpessaSynth | À envisager pour les instruments multi-échantillonnés. Ces formats ne décrivent pas directement la liaison à un objet Osage. |
| [FaustWasm](https://github.com/grame-cncm/faustwasm) et [bibliothèque de modèles physiques](https://faustlibraries.grame.fr/libs/physmodels/) | Synthèse polyphonique, rendu hors ligne, cordes, membranes et résonateurs | Candidat pour expérimenter de nouvelles sources. Comparer le coût de compilation, le poids et le rendu avec le moteur Rust existant. |
| [FunDSP](https://docs.rs/fundsp/latest/fundsp/) | Composition de traitements audio en Rust | À évaluer si les voix actuelles manquent de briques réutilisables. Ne fournit pas à lui seul l'éditeur ni le format d'échange. |

Ces choix reposent sur les documentations et la lecture des deux dépôts. Aucune comparaison d'écoute ou de performances n'a été menée. Avant intégration, vérifier séparément les licences du code, des modèles et des enregistrements. Par exemple, ZzFX et Tone.js indiquent MIT, Amplitude et SpessaSynth Core Apache-2.0, SDT GPL-3.0. Une référence d'ergonomie ne suppose aucune incorporation de code.

## Points d'intégration vérifiés

**Museeka.** [La page Instruments](src/studio/pages/InstrumentsEditor.svelte) propose une écoute via [AudioEngine](src/audio/AudioEngine.ts) et Tone.js. Le compositeur utilise aussi [ses propres voix Web Audio](src/compose/sound/instruments.ts) et un [rendu hors ligne](src/compose/sound/render.ts) à 44,1 kHz capable de préparer des boucles. Pour un export Osage, créer un rendu de source isolée à 48 kHz, mono et sans réverbération de salle. Garder le rendu musical existant.

**Osage.** Dans le dépôt voisin, consulter les fichiers suivants.

- `crates/osage-sound-voices/src/lib.rs` expose un catalogue de générateurs, leurs paramètres et valeurs par défaut. Des unités et des plages adaptées à l'interface seront à documenter. Les commandes de fonctionnement sont distinctes des réglages initiaux.
- `crates/osage-sound-voices/src/contact.rs` propose déjà les paramètres de la lame métallique. La voix réagit aux coups. Pour jouer une gamme, il faudra aussi convertir chaque note en fréquence et gérer les voix simultanées.
- `crates/osage-sound/src/scene.rs` distingue les prises ponctuelles sur les contacts et les boucles sur les émetteurs. Les boucles suivent la vitesse ou la charge. Une couche synthétique peut compléter les enregistrements.
- `crates/osage-sound/src/clips.rs` décode WAV et Ogg Vorbis en mono à la fréquence du moteur. L'interface examinée dans `crates/osage-sound-web/src/lib.rs` ouvre une scène et pilote les poses. Elle n'expose pas de chargement général des clips ni de déclenchement arbitraire par identifiant. Tester ces deux besoins séparément.
- `knowledge/modules/osage-sound.md` décrit le rendu spatial, les blocs de 128 échantillons à 48 kHz et les niveaux de qualité. Une source positionnelle doit laisser au moteur la distance, les réflexions et le Doppler.

## Comment livrer une création

Conserver dans Museeka une fiche versionnée avec identifiant stable, nom, source, paramètres, contrôles publics, valeurs par défaut, provenance et licence. Dans le catalogue, permettre l'écoute, la duplication et la recherche par geste ou matériau. À l'export, produire les données qu'accepte la cible.

1. **Générateur Osage existant.** Fournir ses paramètres et leur emplacement dans la scène. Pour l'écoute fidèle, évaluer une compilation WebAssembly des seules voix nécessaires. Vérifier les conditions de distribution avant d'inclure du code Osage dans Museeka.
2. **Source propre à Museeka.** Calculer des WAV mono à 48 kHz et fournir les déclarations de clips, leur empreinte et le manifeste de provenance. Pour un moteur, exporter plusieurs régimes de boucle avec leurs vitesses de référence. Une prise unique ne conserve pas toute la réactivité du modèle.
3. **Instrument.** Garder la définition jouable dans Museeka. Pour Osage, proposer des frappes préparées ou, plus tard, une interface de notes. Le lecteur de morceaux d'Osage n'assure pas cette fonction.

Exemple de fragment à intégrer sous `osageSound.contactSounds` pour un matériau de collision déjà déclaré sous le nom `metal`. Les valeurs sont proposées pour l'essai. Le lecteur de scène prend la dureté au niveau du contact.

```json
{
  "metal": {
    "voice": "impact",
    "hardness": 0.85,
    "params": { "shape": 2, "tone": 440, "ring": 0.8, "scuff": 0.04, "grain": 0 }
  }
}
```

Ce fragment associe un son à un matériau. Il ne crée pas de bouton de lecture libre. Pour un signal d'interface, prévoir une commande ponctuelle indépendante des collisions. Pour éviter qu'une modification change tous les objets métalliques, montrer la portée de l'association avant validation.

## Premier essai de bout en bout

Commencer par la lame frappée. Comparer deux réglages à niveau proche, conserver une variante, la rejouer au clavier, puis l'associer à un matériau dans deux scènes distinctes. L'auteur du monde doit pouvoir le faire sans écrire de JSON. L'exporteur ou l'outil d'import se charge des références.

| Essai | Ce qu'il faut vérifier |
|---|---|
| Lame frappée | Sauvegarder puis rouvrir conserve les paramètres. Deux intensités restent distinctes. À graine et commandes identiques, le même moteur restitue la même frappe. |
| Eau continue | L'écoute prolongée ne révèle ni raccord audible ni seconde réverbération. Le déplacement de la source reste géré par Osage. |
| Roulement | Une rampe de vitesse puis un freinage traversent les changements de prises sans clic. Mesurer le coût sur navigateur et en natif. |
| Signal libre | Déclencher sans collision, répéter rapidement, arrêter et décharger la scène sans laisser de voix active. Cette capacité reste à développer dans l'interface examinée. |

Mesurer séparément le temps avant le premier son, le poids livré, la mémoire des clips et les blocs audio manqués. À 48 kHz, 128 échantillons représentent environ 2,67 ms pour l'ensemble du rendu. Ne pas attribuer tout ce délai à une seule voix.
