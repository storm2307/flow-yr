// Flow YR v1.1 – script injecté dans la page de l'IA.
// Il reçoit un prompt (et une image de départ en option) du panneau latéral,
// joint l'image, tape le prompt, lance la génération, attend la fin,
// puis renvoie le texte et les médias nouvellement apparus.
(() => {
  if (window.__flowPilotLoaded) return;
  window.__flowPilotLoaded = true;

  // Pour chaque site : zone de saisie, bouton d'envoi, indicateur « en cours »,
  // zone de réponse texte, et ordre des méthodes pour joindre une image.
  const SITES = {
    gemini: {
      name: 'Gemini',
      input: ['rich-textarea div[contenteditable="true"]', 'div.ql-editor[contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]', 'textarea'],
      submit: ['button.send-button', 'button[data-test-id="send-button"]', 'button[aria-label*="Send" i]',
        'button[aria-label*="Envoyer" i]'],
      submitIcons: ['send', 'arrow_upward'],
      busy: ['button[aria-label*="Stop" i]', 'button[aria-label*="Arrêter" i]', 'mat-icon[fonticon="stop"]', '.stop-icon'],
      response: ['message-content', '.model-response-text', 'model-response'],
      attach: ['paste', 'input', 'drop']
    },
    flow: {
      name: 'Google Flow',
      input: ['textarea#PINHOLE_TEXT_AREA_ELEMENT_ID', 'textarea', 'div[contenteditable="true"]'],
      submit: ['button[aria-label*="Create" i]', 'button[aria-label*="Créer" i]', 'button[aria-label*="Generate" i]',
        'button[aria-label*="Générer" i]', 'button[aria-label*="Send" i]', 'button[aria-label*="Envoyer" i]'],
      submitIcons: ['arrow_forward', 'send', 'arrow_upward'],
      busy: ['[role="progressbar"]', '[aria-busy="true"]'],
      response: [],
      attach: ['input', 'drop', 'paste'],
      // Clics tentés après l'envoi de l'image (fenêtre de recadrage de Flow). Ignorés s'ils n'existent pas.
      postClicks: ['text:Crop and Save', 'text:Recadrer et enregistrer', 'text:Recadrer et sauvegarder']
    },
    chatgpt: {
      name: 'ChatGPT',
      input: ['#prompt-textarea', 'div.ProseMirror[contenteditable="true"]', 'textarea'],
      submit: ['button[data-testid="send-button"]', 'button[aria-label*="Send" i]', 'button[aria-label*="Envoyer" i]'],
      submitIcons: [],
      busy: ['button[data-testid="stop-button"]', 'button[aria-label*="Stop" i]', 'button[aria-label*="Arrêter" i]'],
      response: ['[data-message-author-role="assistant"]'],
      attach: ['input', 'paste', 'drop']
    },
    meta: {
      name: 'Meta AI',
      input: ['div[contenteditable="true"][role="textbox"]', 'textarea', 'div[contenteditable="true"]'],
      submit: ['div[aria-label*="Send" i][role="button"]', 'div[aria-label*="Envoyer" i][role="button"]',
        'button[aria-label*="Send" i]', 'button[aria-label*="Envoyer" i]'],
      submitIcons: [],
      busy: ['div[aria-label*="Stop" i][role="button"]', 'button[aria-label*="Stop" i]', '[aria-label*="Arrêter" i]'],
      response: [],
      attach: ['input', 'paste', 'drop']
    },
    grok: {
      name: 'Grok',
      input: ['textarea', 'div[contenteditable="true"]'],
      submit: ['button[type="submit"]', 'button[aria-label*="Submit" i]', 'button[aria-label*="Send" i]',
        'button[aria-label*="Envoyer" i]'],
      submitIcons: [],
      busy: ['button[aria-label*="Stop" i]', 'button[aria-label*="Arrêter" i]'],
      response: ['.message-bubble'],
      attach: ['input', 'paste', 'drop']
    },
    copilot: {
      name: 'Copilot',
      input: ['textarea#userInput', 'textarea', 'div[contenteditable="true"]'],
      submit: ['button[aria-label*="Submit" i]', 'button[aria-label*="Send" i]', 'button[aria-label*="Envoyer" i]',
        'button[type="submit"]'],
      submitIcons: [],
      busy: ['button[aria-label*="Stop" i]', 'button[aria-label*="Arrêter" i]'],
      response: [],
      attach: ['paste', 'input', 'drop']
    },
    qwen: {
      name: 'Qwen',
      input: ['textarea.message-input-textarea', 'textarea#chat-input', 'textarea[placeholder]', 'textarea'],
      submit: ['button.send-button', 'button#send-message-button', 'button[aria-label*="Send" i]',
        'button[aria-label*="Envoyer" i]', 'button[type="submit"]'],
      // Mode : bouton « + » puis l'entrée du menu (image / vidéo). Voir selectMode().
      modeOpener: '.mode-select-open',
      modes: { image: ['Créer une image', 'Create Image', 'Image Generation'], video: ['Créer une vidéo', 'Create Video', 'Video Generation'] },
      submitIcons: [],
      busy: ['button#stop-message-button', 'button[aria-label*="Stop" i]', 'button[aria-label*="Arrêter" i]',
        '[class*="stop" i][role="button"]'],
      response: ['.response-message-content', '[class*="response" i]'],
      attach: ['input', 'paste', 'drop']
    },
    generic: {
      name: 'Autre site',
      input: ['textarea', 'div[contenteditable="true"][role="textbox"]', 'div[contenteditable="true"]', 'input[type="text"]'],
      submit: ['button[type="submit"]', 'button[aria-label*="Send" i]', 'button[aria-label*="Envoyer" i]',
        'button[aria-label*="Generate" i]', 'button[aria-label*="Générer" i]', 'button[aria-label*="Create" i]',
        'button[aria-label*="Créer" i]'],
      submitIcons: ['send', 'arrow_upward', 'arrow_forward'],
      busy: ['button[aria-label*="Stop" i]', 'button[aria-label*="Arrêter" i]', '[role="progressbar"]', '[aria-busy="true"]'],
      response: [],
      attach: ['input', 'paste', 'drop']
    }
  };

  let stopRequested = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function detectSite() {
    const h = location.hostname;
    if (h.includes('gemini.google.com')) return 'gemini';
    if (h.includes('labs.google') || h.includes('flow.google.com')) return 'flow';
    if (h.includes('chatgpt.com')) return 'chatgpt';
    if (h.includes('meta.ai')) return 'meta';
    if (h.includes('grok.com')) return 'grok';
    if (h.includes('copilot.microsoft.com')) return 'copilot';
    if (h.includes('qwen.ai')) return 'qwen';
    return 'generic';
  }

  function isVisible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  }

  function splitSelectors(custom) {
    return (custom || '').split('\n').map((s) => s.trim()).filter(Boolean);
  }

  // Un sélecteur peut être CSS, ou « text:Libellé » pour viser un bouton par son texte.
  function findBySelector(sel, visibleOnly = true) {
    if (sel.startsWith('text:')) {
      const want = sel.slice(5).trim().toLowerCase();
      const cands = [...document.querySelectorAll('button, [role="button"], a, [role="menuitem"], [role="option"], li, [class*="menu-item"]')];
      return cands.find((b) => (!visibleOnly || isVisible(b)) && (b.innerText || b.getAttribute('aria-label') || '')
        .trim().toLowerCase().includes(want)) || null;
    }
    let list;
    try { list = document.querySelectorAll(sel); } catch { return null; }
    for (const el of list) if (!visibleOnly || isVisible(el)) return el;
    return null;
  }

  function firstVisible(selectors) {
    for (const sel of selectors) {
      const el = findBySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function findInput(cfg, custom) {
    return firstVisible([...splitSelectors(custom), ...cfg.input]);
  }

  function findSubmit(cfg, custom, input) {
    const btn = firstVisible([...splitSelectors(custom), ...cfg.submit]);
    if (btn) return btn;
    const buttons = [...document.querySelectorAll('button')].filter(isVisible);
    const byIcon = buttons.find((b) => {
      const t = (b.innerText || '').trim().toLowerCase();
      return cfg.submitIcons.some((n) => t === n || t.startsWith(n + '\n') || t.endsWith('\n' + n));
    });
    if (byIcon) return byIcon;
    if (input) {
      const ir = input.getBoundingClientRect();
      let best = null, bestD = Infinity;
      for (const b of buttons) {
        const r = b.getBoundingClientRect();
        const d = Math.hypot(r.left - ir.right, r.top - ir.bottom);
        if (r.left >= ir.left && d < bestD && d < 200) { best = b; bestD = d; }
      }
      return best;
    }
    return null;
  }

  function isBusy(cfg, custom) {
    if (firstVisible([...splitSelectors(custom), ...cfg.busy])) return true;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n, count = 0;
    while ((n = walker.nextNode()) && count < 5000) {
      count++;
      const t = n.nodeValue.trim();
      if (/^\d{1,2}\s?%$/.test(t) && isVisible(n.parentElement)) return true;
    }
    return false;
  }

  async function setText(el, text) {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('delete');
      const ok = document.execCommand('insertText', false, text);
      if (!ok || !el.innerText.trim()) {
        el.textContent = text;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
      }
    }
    await sleep(400);
  }

  // Envoie le prompt puis vérifie qu'il est vraiment parti (la case de saisie se vide).
  // Le nouveau Flow (flow.google.com) active la flèche avec un temps de retard : on attend qu'elle soit cliquable,
  // on clique, et on réessaie (clic puis touche Entrée) tant que le texte est encore dans la case.
  async function sendAndConfirm(cfg, opts, input, prompt) {
    const enabled = (b) => b && !b.disabled && b.getAttribute('aria-disabled') !== 'true';
    const textOf = (el) => (el ? (el.value !== undefined ? el.value : el.innerText) || '' : '');
    const probe = prompt.slice(0, 40);
    for (let attempt = 0; attempt < 5; attempt++) {
      let btn = null;
      for (let k = 0; k < 24 && !enabled(btn); k++) {
        btn = findSubmit(cfg, opts.submitSelector, input);
        if (!enabled(btn)) await sleep(250);
      }
      if (enabled(btn) && attempt % 2 === 0) btn.click();
      else pressEnter(input);
      await sleep(2000);
      if (isBusy(cfg, opts.busySelector)) return true;   // la génération a démarré
      const cur = findInput(cfg, opts.inputSelector);
      if (!cur || !textOf(cur).includes(probe)) return true;
      input = cur;
    }
    return false;
  }

  function pressEnter(el) {
    const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    el.dispatchEvent(new KeyboardEvent('keydown', opts));
    el.dispatchEvent(new KeyboardEvent('keypress', opts));
    el.dispatchEvent(new KeyboardEvent('keyup', opts));
  }

  // ---------- Image de départ ----------
  async function dataUrlToFile(dataUrl, name) {
    const blob = await (await fetch(dataUrl)).blob();
    return new File([blob], name || 'image.png', { type: blob.type || 'image/png' });
  }

  async function clickList(selectors, gap) {
    let done = 0;
    for (const sel of selectors) {
      const el = findBySelector(sel);
      if (el) { el.click(); done++; await sleep(gap); }
    }
    return done;
  }

  function findFileInput(custom) {
    const list = [...splitSelectors(custom), 'input[type="file"][accept*="image"]', 'input[type="file"]'];
    for (const sel of list) {
      let els;
      try { els = [...document.querySelectorAll(sel)]; } catch { continue; }
      // Les champs fichier sont souvent cachés : on accepte les invisibles.
      const el = els.filter((e) => e.tagName === 'INPUT' && e.type === 'file').pop();
      if (el) return el;
    }
    return null;
  }

  function viaInput(file, custom) {
    const inp = findFileInput(custom);
    if (!inp) return false;
    const dt = new DataTransfer();
    dt.items.add(file);
    inp.files = dt.files;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function viaPaste(file, target) {
    if (!target) return false;
    const dt = new DataTransfer();
    dt.items.add(file);
    target.focus();
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    target.dispatchEvent(ev);
    return true;
  }

  function viaDrop(file, target) {
    const zone = target || document.body;
    const dt = new DataTransfer();
    dt.items.add(file);
    for (const type of ['dragenter', 'dragover', 'drop']) {
      zone.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }
    return true;
  }

  async function attachImage(cfg, opts, image, input) {
    const file = await dataUrlToFile(image.dataUrl, image.name);
    const gap = 900;
    // 1) Clics préalables (ex. ouvrir le sélecteur d'image de départ dans Flow).
    const pre = splitSelectors(opts.preClicks);
    if (pre.length) {
      const n = await clickList(pre, gap);
      if (n < pre.length) throw new Error(`Clic préalable introuvable (${n}/${pre.length}). Vérifiez les « clics avant l'image ».`);
    }
    // 2) Méthodes dans l'ordre du site (ou forcée dans les réglages).
    const order = opts.attachMethod && opts.attachMethod !== 'auto' ? [opts.attachMethod] : cfg.attach;
    let used = null;
    for (const m of order) {
      const ok = m === 'input' ? viaInput(file, opts.fileSelector)
        : m === 'paste' ? viaPaste(file, input)
          : viaDrop(file, input);
      if (ok) { used = m; break; }
    }
    if (!used) throw new Error("Impossible de joindre l'image. Essayez une autre méthode dans les réglages avancés.");
    // 3) Attente du chargement de l'image, puis clics après (ex. « Recadrer et enregistrer »).
    await sleep(Math.max(1, +opts.imageWait || 6) * 1000);
    const post = [...splitSelectors(opts.postClicks), ...(cfg.postClicks || [])];
    if (post.length) { await clickList(post, gap); await sleep(1200); }
    return used;
  }

  // ---------- Mode du site (ex. Qwen : « Créer une vidéo ») ----------
  async function selectMode(cfg, mode, input) {
    if (!mode || mode === 'none' || !cfg.modes || !cfg.modes[mode]) return null;
    const labels = cfg.modes[mode].map((l) => l.toLowerCase());
    // Déjà actif ? (le libellé apparaît comme une étiquette près de la zone de saisie)
    const box = input?.closest('[class*="input-container"], form') || input?.parentElement?.parentElement;
    if (box && labels.some((l) => (box.innerText || '').toLowerCase().includes(l))) return 'déjà actif';
    const opener = findBySelector(cfg.modeOpener);
    if (!opener) throw new Error('Bouton de choix du mode introuvable.');
    opener.click();
    await sleep(900);
    const item = labels.map((l) => findBySelector('text:' + l)).find(Boolean);
    if (!item) { document.body.click(); throw new Error(`Mode « ${cfg.modes[mode][0]} » introuvable dans le menu (connecté ?).`); }
    item.click();
    await sleep(1200);
    return cfg.modes[mode][0];
  }

  // ---------- Médias produits ----------
  function mediaSnapshot() {
    const set = new Set();
    document.querySelectorAll('img').forEach((img) => {
      if (img.src && img.naturalWidth >= 256 && img.naturalHeight >= 256) set.add(img.src);
    });
    document.querySelectorAll('video').forEach((v) => {
      const src = v.currentSrc || v.src || v.querySelector('source')?.src;
      if (src) set.add(src);
    });
    return set;
  }

  function newMedia(before, exclude) {
    const out = [];
    const seen = new Set();
    document.querySelectorAll('img').forEach((img) => {
      if (img.src && img.naturalWidth >= 256 && img.naturalHeight >= 256 && !before.has(img.src) && !exclude.has(img.src) && !seen.has(img.src)) {
        seen.add(img.src); out.push({ url: img.src, kind: 'image' });
      }
    });
    document.querySelectorAll('video').forEach((v) => {
      const src = v.currentSrc || v.src || v.querySelector('source')?.src;
      if (src && !before.has(src) && !exclude.has(src) && !seen.has(src)) { seen.add(src); out.push({ url: src, kind: 'video' }); }
    });
    return out;
  }

  function lastResponseText(cfg) {
    for (const sel of cfg.response) {
      const list = document.querySelectorAll(sel);
      if (list.length) return list[list.length - 1].innerText.trim();
    }
    return '';
  }

  async function toDataUrl(url) {
    const blob = await (await fetch(url)).blob();
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = rej;
      fr.readAsDataURL(blob);
    });
  }

  async function waitForCompletion(cfg, opts, before, exclude) {
    const start = Date.now();
    let lastMutation = Date.now();
    const obs = new MutationObserver(() => { lastMutation = Date.now(); });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
    try {
      await sleep(opts.minWait * 1000);
      while (true) {
        if (stopRequested) return { stopped: true };
        if (Date.now() - start > opts.timeout * 1000) return { timedOut: true };
        const busy = isBusy(cfg, opts.busySelector);
        const quiet = Date.now() - lastMutation > opts.stable * 1000;
        const mediaOk = !opts.waitForMedia || newMedia(before, exclude).length > 0;
        if (!busy && quiet && mediaOk) return { timedOut: false };
        await sleep(700);
      }
    } finally {
      obs.disconnect();
    }
  }

  async function runPrompt(prompt, opts, image) {
    stopRequested = false;
    const site = opts.site === 'auto' ? detectSite() : opts.site;
    const cfg = SITES[site] || SITES.generic;

    let input = findInput(cfg, opts.inputSelector);
    if (!input && !image) throw new Error("Zone de saisie introuvable. Ouvrez la bonne page ou renseignez un sélecteur dans les réglages avancés.");

    const modeUsed = await selectMode(cfg, opts.siteMode, input);
    if (modeUsed) input = findInput(cfg, opts.inputSelector) || input;
    const before = mediaSnapshot();
    let attachedWith = null;
    if (image) {
      attachedWith = await attachImage(cfg, opts, image, input);
      input = findInput(cfg, opts.inputSelector) || input;   // la page a pu changer
      if (!input) throw new Error('Zone de saisie introuvable après l\'ajout de l\'image.');
    }
    // L'aperçu de l'image de départ ne doit pas être pris pour un résultat.
    const exclude = mediaSnapshot();
    await setText(input, prompt);

    await sendAndConfirm(cfg, opts, input, prompt);

    const wait = await waitForCompletion(cfg, opts, before, exclude);
    if (wait.stopped) return { status: 'stopped' };

    let media = newMedia(before, exclude);
    if (opts.download) {
      media = await Promise.all(media.map(async (m) => {
        if (m.url.startsWith('blob:')) {
          try { return { ...m, url: await toDataUrl(m.url) }; } catch { return m; }
        }
        return m;
      }));
    }
    return { status: wait.timedOut ? 'timeout' : 'done', site, attachedWith, modeUsed, text: lastResponseText(cfg), media };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'fp:ping') {
      sendResponse({ ok: true, site: detectSite() });
      return;
    }
    if (msg.type === 'fp:stop') {
      stopRequested = true;
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'fp:run') {
      runPrompt(msg.prompt, msg.opts, msg.image)
        .then((r) => sendResponse({ ok: true, ...r }))
        .catch((e) => sendResponse({ ok: false, error: e.message || String(e) }));
      return true;
    }
  });
})();
