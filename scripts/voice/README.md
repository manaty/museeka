# Modèle acoustique de Museeka

Le fichier [acoustic.json](../../src/compose/singing/acoustic.json) est inclus dans le site. La lecture et les exports n’utilisent aucun serveur d’inférence. Les fichiers ONNX et les outils d’entraînement restent hors du site.

## Origine et attribution

Les sondes sont des suites de phonèmes parlés créées avec [Piper fr_FR-siwis-medium](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/fr/fr_FR/siwis/medium/MODEL_CARD). Le [dépôt de voix de rhasspy](https://huggingface.co/rhasspy/piper-voices/tree/8d2c956a41f53fda9e69322732b123196795ab29) indique MIT. La fiche de cette voix précise la licence CC BY 4.0 du corpus français et la filiation avec le modèle anglophone hifi_tts_92.

Crédit du corpus original — Junichi Yamagishi, Pierre-Edouard Honnet, Philip Garner et Alexandros Lazaridis, [The SIWIS French Speech Synthesis Database, 2016](https://doi.org/10.7488/ds/1705), University of Edinburgh, 2017, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Transformations effectuées pour Museeka — génération de sondes phonétiques par le modèle de parole, extraction des enveloppes et de la périodicité, entraînement d’un réseau distinct, puis quantification. Les paramètres de Piper et les enregistrements du corpus ne sont pas distribués dans Museeka. Aucun morceau de musique ou texte des utilisateurs n’a servi à l’entraînement.

## Reproduire la version livrée

Depuis la racine du dépôt, avec Python 3.12 et uv, sous Linux.

```bash
work=$(mktemp -d)
uv venv --python 3.12 "$work/venv"
uv pip install --python "$work/venv/bin/python" numpy==2.6.0 scipy==1.18.1 onnx==1.24.0 onnxruntime==1.32.0 scikit-learn==1.10.0
base=https://huggingface.co/rhasspy/piper-voices/resolve/8d2c956a41f53fda9e69322732b123196795ab29/fr/fr_FR/siwis/medium
curl -fLsS "$base/fr_FR-siwis-medium.onnx" -o "$work/fr.onnx"
curl -fLsS "$base/fr_FR-siwis-medium.onnx.json" -o "$work/config.json"
OPENBLAS_NUM_THREADS=1 "$work/venv/bin/python" scripts/voice/train.py "$work"
```

Le script vérifie les empreintes SHA-256 des deux entrées avant d’ouvrir le modèle. Il réécrit le JSON suivi par Git. Les graines et les entrées sont fixées. Les dernières décimales peuvent varier selon la machine et les bibliothèques numériques. Python ne fait pas partie de la compilation du site.

## Méthode et limites

1. Pour chacun des 320 couples consonne-voyelle, le script crée neuf occurrences puis mélange le tout en 320 séquences entourées de syllabes tampons. Il lit les durées internes de VITS pour attribuer les trames aux phonèmes.
2. À 22 050 Hz, chaque fenêtre de 768 échantillons avance de 256 échantillons. On calcule 64 niveaux spectraux logarithmiques et une estimation de périodicité par autocorrélation. Le réseau reçoit le phonème, ses deux voisins pondérés et trois indicateurs de progression.
3. Le réseau dense utilise 111 entrées, deux couches cachées de 64 et 48 unités à tangente hyperbolique et 65 sorties. Ses 13 296 poids de connexion sont quantifiés sur 8 bits signés avec une échelle par neurone. Les biais et les échelles restent en virgule flottante. Le JSON fait 25 380 octets.
4. Le [moteur de lecture](../../src/compose/singing/neural.ts) impose la fréquence des notes, le vibrato et les liaisons. Il filtre une excitation périodique et bruitée par recouvrement de fenêtres de 512 échantillons. Les chanteurs d’un pupitre partagent les prédictions, avec de petits écarts de fréquence, d’attaque et de longueur du conduit vocal.

Sur les 44 600 trames produites, 4 539 appartiennent à 32 séquences réservées à l’évaluation. Les autres servent à l’apprentissage et à la normalisation. Avec la limite de 160 époques atteinte, le réseau quantifié présente une erreur absolue moyenne de **3,24 dB** sur les niveaux spectraux et de **0,044** sur la périodicité. La référence fixe calculée en moyennant les trames d’apprentissage de chaque phonème donne **5,90 dB**. Cette référence statistique est distincte du moteur Classique de Museeka.

Ces scores évaluent l’imitation de sondes parlées synthétiques. Ils ne mesurent ni l’intelligibilité des paroles ni le naturel d’un chant. Il reste à les évaluer par écoute à niveau comparable, notamment pour les voyelles aiguës, les groupes de consonnes, l’anglais et les voix graves. Les seize chanteurs utilisent le même réseau. Leurs différences sont produites par le moteur de synthèse.
