# Flow Pilot – Automatisation de contenu IA (extension Chrome)

Envoie une liste de prompts, un par un, à **Gemini** ou à **Google Flow** (labs.google).
Pour chaque prompt, l'extension attend la fin de la génération, télécharge les images et vidéos produites, puis passe au suivant.

## Installation (2 minutes)

1. Décompressez `flow-pilot.zip` dans un dossier.
2. Dans Chrome, ouvrez `chrome://extensions`.
3. Activez le **Mode développeur** (en haut à droite).
4. Cliquez sur **Charger l'extension non empaquetée** et choisissez le dossier `flow-pilot`.
5. Épinglez l'icône Flow Pilot dans la barre d'outils.

## Utilisation

1. Ouvrez https://gemini.google.com ou un projet Google Flow (https://labs.google/fx/tools/flow) et connectez-vous.
2. Cliquez sur l'icône Flow Pilot : le panneau latéral s'ouvre.
3. Collez vos prompts (un par ligne) ou importez un fichier `.txt` ou `.csv` (première colonne).
4. Réglez les options, puis cliquez sur **Démarrer**.
5. Gardez l'onglet et le panneau ouverts pendant l'exécution.

Les fichiers sont enregistrés dans `Téléchargements/FlowPilot/` sous la forme `001_nom-du-prompt_1.mp4`.

## Réglages

| Réglage | Rôle |
|---|---|
| Répétitions / prompt | Génère chaque prompt plusieurs fois (variantes). |
| Pause entre prompts | Temps d'attente entre deux envois. Une valeur assez haute limite le risque de restriction par Google. |
| Attente minimale | Temps d'attente minimal après l'envoi, avant de vérifier si la génération est terminée. |
| Stabilité DOM | La génération est considérée terminée quand la page ne change plus pendant ce temps. |
| Délai max | Abandonne le prompt au-delà de cette durée (une vidéo Flow peut prendre plusieurs minutes). |
| Attendre un média | Ne passe au suivant qu'après l'apparition d'une nouvelle image ou vidéo. À cocher pour Flow. |
| Nouvelle conversation | Ouvre un nouveau chat Gemini pour chaque prompt. |
| Préfixe / suffixe | Texte ajouté à tous les prompts (style, format, etc.). |
| Export JSON / CSV | Sauvegarde les prompts, statuts, réponses texte et liens des médias. |

## Si ça ne marche plus

Google modifie souvent ses interfaces. Si le message « Zone de saisie introuvable » apparaît, ou si rien n'est envoyé :

1. Faites un clic droit sur la zone de texte, puis **Inspecter**, et repérez un sélecteur CSS stable (id, `aria-label`, etc.).
2. Collez-le dans **Réglages avancés** du panneau. Faites de même pour le bouton d'envoi si besoin.

## Avertissement

L'automatisation d'interfaces Google peut être contraire à leurs conditions d'utilisation et entraîner des limitations de compte. Utilisez des pauses raisonnables, à vos risques.
