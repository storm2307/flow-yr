# Flow YR v1.1 (anciennement Flow Pilot) – Automatisation de contenu IA (extension Chrome)

Envoie une liste de prompts, un par un, à une IA, avec **une image de départ en option** pour chaque prompt.
Pour chaque prompt, l'extension joint l'image, tape le texte, attend la fin de la génération, télécharge les images
et vidéos produites, puis passe au suivant.

**Sites reconnus automatiquement :** Gemini, Google Flow (labs.google), ChatGPT, Meta AI, Grok, Copilot, Qwen.
**Autres sites :** ouvrez le site, cliquez « Autoriser Flow YR sur ce site » dans le panneau, puis choisissez « Autre site ».

## Installation (2 minutes)

1. Le dossier est déjà prêt : `C:\IA\extensions\flow-pilot` (ne pas le déplacer).
2. Dans Chrome, ouvrez `chrome://extensions` et activez le **Mode développeur** (en haut à droite).
3. Cliquez sur **Charger l'extension non empaquetée** et choisissez le dossier `flow-pilot`.
   (Si une ancienne version est déjà chargée : cliquez simplement sur la flèche ↻ « Actualiser » de Flow YR.)
4. Épinglez l'icône Flow YR dans la barre d'outils (pièce de puzzle, puis punaise).

## Utilisation simple (texte seul)

1. Ouvrez le site de l'IA et connectez-vous.
2. Cliquez sur l'icône Flow YR : le panneau latéral s'ouvre.
3. Collez vos prompts (un par ligne), puis **Démarrer**.

## Avec une image de départ

1. Dans « Images de départ », cliquez **Choisir les images** et sélectionnez-les (plusieurs d'un coup).
2. Choisissez l'association :
   - **Dans l'ordre** : 1re image → 1er prompt, 2e image → 2e prompt…
   - **Par numéro** : l'image `05.jpg` va avec le prompt qui commence par `05` (ex. `05 Elle marche sur la plage…`).
     Le numéro est retiré du texte envoyé à l'IA.
   - **La même image pour tous**.
3. **Démarrer.** Les résultats sont nommés avec le numéro de l'image (`05_elle-marche-sur-la-plage_1.mp4`).

## Google Flow : régler l'image de départ (une seule fois)

Flow demande d'ouvrir l'emplacement « image de départ » avant d'envoyer l'image. Si l'image n'est pas prise :
1. Ouvrez « Réglages avancés ».
2. Dans **Clics AVANT l'image**, écrivez le texte des boutons à cliquer, un par ligne, avec `text:` devant.
   Exemple : `text:Images vers vidéo` puis `text:Ajouter`.
3. Dans **Clics APRÈS l'image**, si Flow affiche un recadrage : `text:Recadrer et enregistrer` (déjà tenté par défaut).
4. Testez avec 1 seul prompt, puis lancez la file.

## Firefox

Un seul code pour les deux navigateurs. La version Firefox est fabriquée automatiquement :
`python C:\IA\extensions\build_firefox.py` crée `C:\IA\extensions\flow-pilot-firefox` (et un .zip).
Dans Firefox, le panneau s'ouvre dans la **barre latérale** (clic sur l'icône Flow YR).

- **Installation rapide (temporaire)** : `about:debugging#/runtime/this-firefox`, puis « Charger un module
  complémentaire temporaire… », et choisir `manifest.json` dans `flow-pilot-firefox`. À refaire après chaque fermeture de Firefox.
- **Installation permanente** : faire signer gratuitement le .zip par Mozilla (« distribution autonome », non publiée)
  sur addons.mozilla.org avec un compte Mozilla, puis installer le fichier .xpi signé.
- Si le badge indique « accès à autoriser » : cliquez « Autoriser Flow YR sur ce site » (Firefox demande l'accès site par site).

## Réglages

| Réglage | Rôle |
|---|---|
| Pause entre prompts | 30 s par défaut. Une valeur assez haute limite le risque de restriction de compte. |
| Attente minimale | Temps minimal après l'envoi avant de vérifier si c'est fini. |
| Stabilité DOM | C'est fini quand la page ne change plus pendant ce temps. |
| Délai max | Abandonne le prompt au-delà (une vidéo peut prendre plusieurs minutes). |
| Attente après l'image | Temps laissé au site pour charger l'image de départ. |
| Attendre un média | Ne passe au suivant qu'après l'apparition d'une nouvelle image ou vidéo. |
| Nouvelle conversation | Nouveau chat à chaque prompt (Gemini, ChatGPT, Grok). |
| Méthode pour joindre l'image | Automatique, ou forcer : champ fichier, coller, glisser-déposer. |

## Si ça ne marche plus

Les sites changent souvent leur interface. Si « Zone de saisie introuvable » apparaît, si rien n'est envoyé
ou si l'image n'est pas jointe : clic droit sur l'élément, **Inspecter**, repérez un sélecteur stable
(id, `aria-label`…) ou utilisez `text:Libellé du bouton`, et collez-le dans **Réglages avancés**.

## Avertissement

Automatiser ces services peut être contraire à leurs conditions d'utilisation et entraîner des limitations de compte.
Gardez des pauses raisonnables et testez d'abord avec 2 ou 3 prompts.

## Historique

- v1.3 (1/12/2026) : « Type de création » (image / vidéo) choisi automatiquement sur Qwen avant chaque prompt ; message si aucun média.
- v1.2 (1/12/2026) : Qwen reconnu automatiquement.
- v1.1 (1/12/2026) : version Firefox (barre latérale) en plus de Chrome ; image de départ par prompt (ordre, numéro ou image unique), ChatGPT, Meta AI, Grok, Copilot,
  autres sites sur autorisation, clics avant/après l'image, pause par défaut 30 s, noms de fichiers au numéro de l'image.
- v1.0 : Gemini et Google Flow, texte seul. Copie de sauvegarde : `C:\IA\extensions\flow-pilot-v1.0-original`.
