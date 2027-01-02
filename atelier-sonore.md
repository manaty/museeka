# Créer un son dans Museeka

Ouvre **Atelier sonore** depuis l’accueil ou la page Instruments. Le Studio fonctionne localement sur `/studio/#/sounds`.
Dans la bibliothèque, choisis aussi une voix du compositeur pour créer une prise modifiable. Pour travailler une mélodie, consulte [Interpréter un morceau](interpretation.md).


## Trois essais

1. **Une lame à jouer.** Choisis Lame de cuivre, puis joue sur le clavier à l’écran ou avec les lettres indiquées. Sélectionne la première couche et saisis 432 Hz dans la valeur de hauteur. Baisse la couleur pour atténuer les résonances aiguës. Écoute la deuxième couche seule en mettant le volume de la première à zéro.
2. **Un choc.** Pars de Bois creux. « Créer une variante » change les réglages enregistrables. « Variation » change légèrement la hauteur à chaque frappe. À zéro, elle la laisse fixe. Utilise « + Audio » pour ajouter un enregistrement que tu as le droit de partager.
3. **Une boucle réactive.** Lance Moteur ou Rivière. Déplace Vitesse et Intensité pendant l’écoute. Dans Osage, l'expérience peut envoyer ces mêmes valeurs à chaque changement de régime. Pour un son continu, choisis Boucle et mets le déclin à zéro.

Les valeurs numériques sont modifiables au clavier. Une couche se retire à partir de son onglet. Si tu veux partir d’une onde simple, utilise **Nouveau**.

## Garder et partager

**Enregistrer** conserve une création dans IndexedDB sur cet appareil. Un préréglage crée une copie personnelle. Pour conserver plusieurs variantes personnelles, utilise **Dupliquer**. Recherche par nom ou catégorie. Une suppression concerne seulement cette bibliothèque.

Pour jouer un son dans une composition, enregistre-le puis ouvre la marée du compositeur. Dans le menu d’instrument d’une partie mélodique, choisis le son sous « Atelier sonore ». Le morceau conserve la recette choisie et le registre de sa partie. Des échantillons volumineux peuvent épuiser le stockage local réservé aux morceaux.

| Export | Contenu et usage |
|---|---|
| Osage JSON | Recette complète et rééditable, importable par un autre navigateur. Les prises sont incluses. |
| Partager | Envoie la recette par le menu du système ou télécharge le fichier à transmettre. |
| WAV | Une prise mono 48 kHz, PCM 16 bits, sans spatialisation. |
| SF2 | Une banque SoundFont avec un instrument, un échantillon et une zone. |
| SFZ | Une archive ZIP contenant la définition SFZ et son WAV. Extraire les deux dans le même dossier. |

Les exports audio et les banques utilisent la hauteur d’origine à vitesse normale. Les réglages d’écoute Intensité et Vitesse restent des commandes de jeu. La variation entre les frappes est propre aux lecteurs de recettes. Une transposition modifie aussi la durée. Les boucles répétées ne constituent pas une simulation continue des fluides ou du moteur.

## Contrat museeka/1

Un document UTF-8 de 4 000 000 octets au plus. Le nom compte de 1 à 80 unités UTF-16 après suppression des espaces externes. Tous les champs ci-dessous sont requis. Une couche de type sample ajoute le champ pcm. Les lecteurs refusent les autres champs.

```json
{
  "format": "museeka/1",
  "name": "Lame",
  "category": "instrument",
  "mode": "instrument",
  "seconds": 2,
  "seed": 17,
  "cutoff": 9400,
  "echo": 0.18,
  "variation": 0,
  "layers": [
    {"kind":"bar","hz":261.63,"gain":0.78,"attack":0.003,"decay":2.2,"color":0.72}
  ]
}
```

| Champ | Valeurs |
|---|---|
| category | instrument, impact, nature, machine, signal, texture |
| mode | shot pour une frappe, loop pour une boucle, instrument pour une note avec relâchement |
| seconds, seed | 0,1 à 5 secondes et graine entière de 1 à 2 147 483 647 |
| cutoff, echo, variation | 80 à 20 000 Hz, deux valeurs de 0 à 1. Le retard est de 180 ms. L’écart maximal vaut deux demi-tons multipliés par variation. |
| layers | 1 à 4 couches additionnées avant le filtre, l’écho et la limitation douce |
| kind | bar, string, sine, triangle, noise, sample |
| hz, gain, color | 20 à 4 000 Hz, gain et couleur de 0 à 1. La couleur règle les modes supérieurs des lames et cordes ou la modulation du bruit. |
| attack, decay | 0 à 2 s, 0 à 8 s. Le déclin est le temps de décroissance à environ 5 % du niveau initial. Zéro le désactive. |
| pcm | De 2 à 240 000 valeurs mono à 48 kHz. Chaque entier signé 16 bits est écrit sur quatre chiffres hexadécimaux minuscules, poids fort en premier. La vitesse de lecture de référence correspond à 261,63 Hz. |

La note MIDI 60 restitue la prise d’origine. Les cinq écarts possibles sont choisis à partir de la graine sans répétition immédiate. Les préréglages procéduraux occupent moins de 1 Ko. Une seconde de prise intégrée ajoute 192 000 octets au JSON. Le rendu est spécifié par [la synthèse Museeka](src/sound/render.ts) et comparé échantillon par échantillon au moteur Rust par [le contrôle croisé](scripts/check-osage.mjs).

## Jouer dans une expérience Osage

Construis `osage-sound-web` comme indiqué ci-dessous. Sers le WASM et les trois modules `recipes.js`, `osage-sound.js` et `osage-sound-worklet.js` du dossier `crates/osage-sound-web/web` sous HTTPS ou sur localhost. Sers le WASM avec le type `application/wasm`. Démarre le contexte depuis un geste de l’utilisateur.

```js
import { openSounds } from "./recipes.js";

const context = new AudioContext({ sampleRate: 48000 });
await context.resume();
const module = await WebAssembly.compileStreaming(fetch("./osage_sound_web.wasm"));
const moteur = await fetch("./moteur.museeka.json").then(r => r.json());
const sons = await openSounds(context, module, { moteur });
sons.move("moteur", [-2, 0, -1]);
sons.play("moteur", { level: 0.6, speed: 1 });
```

Pendant l’expérience, appelle `sons.control("moteur", { level: 0.8, speed: 1.5 })` et `sons.move("moteur", position, vitesse)` en mètres et mètres par seconde. La position de l’auditeur se règle par `sons.listen(position, quaternion, vitesse)`. Pour terminer, appelle `sons.stop("moteur")` puis `sons.close()` quand la scène est retirée. Le contexte appartient toujours à l’expérience. Pour un instrument, utilise `play` avec une propriété `note` entre 0 et 127, puis `release(nom, note)`.

Une expérience possédant déjà une scène acoustique peut lier directement la recette à un émetteur. La clé est le chemin complet, par exemple `room / bell : body`. En Rust, utilise le module `osage_sound::recipe`.

```rust
let recipe = Recipe::from_json(&json)?;
let h = engine.bind_recipe("room / bell : body", recipe).ok_or("émetteur absent")?;
engine.perform(h, Command::Play { note: 60, level: 0.8, speed: 1.0 });
engine.perform(h, Command::Control { level: 0.6, speed: 1.5 });
engine.perform(h, Command::Stop);
```

Prépare les recettes avant lecture. Le niveau va de 0 à 1, la vitesse de 0,25 à 3. Envoie les deux ensemble. Les émetteurs positionnels héritent de l’acoustique du monde. Le lecteur natif accepte douze notes simultanées par émetteur.

## Vérifications

Dans le dépôt Osage avec la prise en charge des recettes, prépare les deux cibles.

```sh
cargo build --release -p osage-sound --example recipe
cargo build --release --target wasm32-unknown-unknown -p osage-sound-web
```

Dans Museeka, après installation des dépendances et de Chromium pour Playwright, lance les tests. La variable CHROME peut désigner un exécutable Chrome déjà disponible.

```sh
npm run check
npm run build
NODE_OPTIONS=--no-experimental-webstorage npm test
npx playwright test sounds.spec.ts
npx tsx scripts/check-osage.mjs ../osage-son
```

L’option Node évite un conflit entre son stockage expérimental et celui de jsdom sous Node 26. Le dernier script teste les sept préréglages et un échantillon, puis mesure séparément la préparation et le coût par bloc. Les résultats dépendent de la machine et de la charge.

## Réutilisation open source

[SpessaSynth Core](https://github.com/spessasus/spessasynth_core) écrit les banques SF2. [fflate](https://github.com/101arrowz/fflate) assemble les paquets [SFZ](https://sfzformat.com/tutorials/basics/). Le compositeur et l’éditeur utilisent Web Audio. Le reste reprend les principes étudiés dans [le comparatif](etude_atelier_sonore_osage.md) avec des implémentations propres aux deux dépôts.

- jsfxr et ZzFX pour les variations rapides et les définitions compactes.
- BeepBox et Tone.js pour l’essai polyphonique et le passage de l’éditeur à la composition.
- Sound Design Toolkit et Faust pour les résonateurs et les modèles de matériaux. Les rapports de modes de la lame suivent le modèle de contact déjà présent dans Osage.
- FunDSP et Surge XT pour la combinaison de sources et leur traitement commun.
- Godot pour les variations sans répétition immédiate et Amplitude pour le pilotage par paramètres d’une entité.

### Résultats du 2 janvier 2027

- Sur Chrome et Linux x86-64, l'écart absolu maximal entre les prises mono de Museeka et du moteur Rust est inférieur à 0,00000003 pour les sept préréglages et le cas PCM.
- Sur une scène à un émetteur, 99 % des blocs de 128 échantillons prennent au plus 0,012 ms en natif et 0,025 ms en WebAssembly dans la série de référence. Un bloc dispose de 2,67 ms à 48 kHz. Une première série pendant des compilations a connu des dépassements ponctuels. Ces mesures ne préjugent pas des performances en scène dense ou sur téléphone.
- Un AudioWorklet Chrome a reçu les commandes de lecture, de changement de vitesse et d’arrêt. Le test contrôle la présence puis la disparition du signal. La latence physique du périphérique reste inconnue.
- Les quatre parcours automatisés couvrent l'édition, les exports, le partage par fichier, les échantillons, la sauvegarde, la réouverture, la composition et une vue mobile simulée. Le test SF2 relit la banque exportée et celui du SFZ inspecte l'archive.
- Les 682 tests unitaires Museeka passent. La compilation de production signale des fichiers JavaScript de plus de 500 Ko. Le Studio charge tous ses outils dès l’ouverture pour conserver son fonctionnement pendant les mises à jour. Les bibliothèques d’export alourdissent donc le chargement initial du Studio.

### Périmètre des contrôles

- Museeka, base `450e422` — contrôle Svelte sans erreur ni avertissement, compilation réussie, 682 tests unitaires réussis. Sur les 24 scénarios Playwright de l’atelier et de l’accueil, 22 sont passés au premier passage. Les deux autres sont passés en relance après mise à jour du nombre d’outils et activation de WebGL logiciel avec un délai plus long pour la page de l’île.
- Osage, base `4d65dc1` — les contrôles de format, Clippy sur tous les membres et cibles avec avertissements bloquants, Cargo Deny et la compilation WebAssembly passent. Les trois suites npm totalisent 124 tests réussis. Le vérificateur de connaissances rapporte 730 fiches et aucune anomalie.
- Cargo — 2 250 tests réussis, 111 ignorés, aucun échec. Commande employée après interruption de deux lancements, avec le profil de dépendances utilisé par Trame et les optimisations dédiées de l’audio conservées.

  ```sh
  cargo test --workspace --exclude osage-client --config 'profile.test.package."*".opt-level=0'
  ```

- Trame — inventaire de 62 membres. La première exécution globale et la première certification ont détecté une modification des sources Web pendant leur exécution. Après stabilisation, la vérification locale et la certification ont été relancées sur les cinq membres du plan. Les deux ont exécuté 258 tests sur 258. La certification a aussi exécuté les 258 tests de référence. Aucun paquet inchangé parmi les cinq, aucun échec, aucun échec manqué et aucun résultat instable. Les changements de tests actifs pour les deux composants audio et de contexte de compilation pour les trois autres ont entraîné des exécutions intégrales. Les 57 autres membres sont hors du périmètre de la certification ciblée.

| Composant | Tests exécutés / total |
|---|---:|
| osage-sound | 124 / 124 |
| osage-sound-web | 6 / 6 |
| osage-paris-native | 26 / 26 |
| osage-ville-paris | 84 / 84 |
| paris-soundscape | 18 / 18 |
