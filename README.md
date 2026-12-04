# Flow YR

Extension de navigateur (Chrome et Firefox) qui envoie une file de prompts à une IA
(Gemini, Google Flow, ChatGPT, Meta AI, Grok, Copilot, ou tout autre site autorisé),
avec une image de départ en option pour chaque prompt, attend la génération et télécharge les résultats.

- `flow-pilot/` : le code source (version Chrome, Edge, Brave). Mode d'emploi complet : `flow-pilot/README.md`.
- `build_firefox.py` : fabrique la version Firefox (`flow-pilot-firefox/` et `flow-yr-firefox.zip`).
- `flow-pilot-v1.0-original/` : la toute première version (v1.0), gardée pour référence.

Projet de YR Digital Stratégie. Logiciel libre sous licence MIT (voir `LICENSE`) : utilisation, copie et modification libres.
Les contributions sont les bienvenues (issues et pull requests).

## English

Flow YR is a free, open-source browser extension (Chrome, Edge, Brave, Firefox) for AI content creators.
It sends a queue of prompts, each with an optional start image, to Gemini, Google Flow (Veo), ChatGPT, Meta AI,
Grok, Copilot, Qwen or any site you allow, waits for each generation to finish and downloads the results.

- Install: open `chrome://extensions`, enable Developer mode, click "Load unpacked" and pick the `flow-pilot` folder.
- Use: open the AI site, click the Flow YR icon, paste one prompt per line, press Start.
- Licence: MIT. Issues and pull requests are welcome.
